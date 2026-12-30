import {
  addDays,
  allowedClaims,
  cashProjectionBreakdown,
  claimEvidenceFromSnapshot,
  compareToMarket,
  computeAll,
  CORE_VERSION,
  dataFreshness,
  diagnose,
  evaluate,
  getSegment,
  missingInfoRecommendations,
  projectCash,
  segmentRules,
} from '@pulso/core';
import type { CashProjection, CompanySnapshot, DiagnosisHistoryPoint, DiagnosisStage } from '@pulso/core';
import type { FastifyInstance } from 'fastify';

import { writeDiagnosis } from '../ai/diagnosis-writer';
import { writeWeekly, type WeeklyFacts } from '../ai/weekly-writer';
import { recordAiUsage, type AiCallUsage } from '../ai/usage';
import { writeAlert, type AlertWriterModel } from '../ai/writer';
import { companyFromRequest } from '../auth';
import type { Sql } from '../db';
import { companyParamsSchema, DATE_PATTERN, findCompany, toCompanyJson, type CompanyRow } from '../http';
import type { PushMessage, PushSender } from '../push';
import { loadMarketReference } from '../services/market';
import {
  EMPTY_SPECIALIST,
  loadSpecialistContext,
  renderSpecialistForWriter,
  type SpecialistContext,
} from '../services/specialist';
import { saoPauloToday } from '../quota';
import { requireAdmin } from './admin/guard';

/**
 * Cálculo e leitura.
 *
 * REGRA: nenhuma conta financeira aqui. Esta rota carrega dados do banco,
 * entrega ao core (computeAll + evaluate) e persiste o resultado. Se uma
 * soma de dinheiro aparecer neste arquivo, ela está no lugar errado.
 */

export async function loadCompanySnapshot(
  sql: Sql,
  company: CompanyRow,
  asOf: string,
): Promise<CompanySnapshot> {
  // Movimentos de sócio classificados como aporte/retirada NÃO alimentam o motor
  // (aporte não é receita, retirada não é custo) — mas seguem no caixa, que vem do
  // banco. A regra vive AQUI, na fronteira; o core continua puro e não muda. Classes
  // 'pro_labore' e 'nao_socio' (e NULL) contam normalmente. Ver services/partners.ts.
  const entryRows = await sql`
    SELECT id::text AS id, kind::text AS kind, amount_cents,
           issued_on::text AS issued_on, due_on::text AS due_on, settled_on::text AS settled_on,
           counterparty, category, cost_type::text AS cost_type
    FROM entries
    WHERE company_id = ${company.id}
      AND (party_class IS NULL OR party_class NOT IN ('aporte', 'retirada'))`;

  const balanceRows = await sql`
    SELECT observed_on::text AS observed_on, balance_cents
    FROM cash_balances WHERE company_id = ${company.id}
    ORDER BY observed_on`;

  // Fase 2: contas PREVISTAS alimentam a projeção. Só as 'prevista' importam —
  // a confirmada já virou realidade e vive em `entries` (a dedup R5 do core
  // também barra, mas nem carregamos o irrelevante).
  const plannedRows = await sql`
    SELECT id::text AS id, kind::text AS kind, amount_cents, due_on::text AS due_on,
           counterparty, category, recurrence::text AS recurrence, status::text AS status,
           confirmed_on::text AS confirmed_on
    FROM planned_entries
    WHERE company_id = ${company.id} AND status = 'prevista'`;

  // Números do mês (insumo dos indicadores de SEGMENTO). O core compõe núcleo +
  // pacote do segmento a partir do `niche` e destes `monthlyOps`.
  const opsRows = await sql`
    SELECT to_char(ref_month, 'YYYY-MM') AS month, field, value_num
    FROM monthly_operations WHERE company_id = ${company.id}`;

  return {
    asOf,
    entries: entryRows.map((r) => ({
      id: r.id as string,
      kind: r.kind as 'receivable' | 'payable',
      amountCents: r.amount_cents as number,
      issuedOn: r.issued_on as string,
      dueOn: r.due_on as string,
      settledOn: (r.settled_on as string | null) ?? null,
      counterparty: (r.counterparty as string | null) ?? undefined,
      category: (r.category as string | null) ?? undefined,
      costType: (r.cost_type as 'fixed' | 'variable' | null) ?? undefined,
    })),
    balances: balanceRows.map((r) => ({
      observedOn: r.observed_on as string,
      balanceCents: r.balance_cents as number,
    })),
    planned: plannedRows.map((r) => ({
      id: r.id as string,
      kind: r.kind as 'receivable' | 'payable',
      amountCents: r.amount_cents as number,
      dueOn: r.due_on as string,
      recurrence: r.recurrence as 'none' | 'monthly',
      status: r.status as 'prevista' | 'realizada',
      confirmedOn: (r.confirmed_on as string | null) ?? null,
      counterparty: (r.counterparty as string | null) ?? undefined,
      category: (r.category as string | null) ?? undefined,
    })),
    declaredFixedCostCents: company.declared_fixed_cost_cents ?? undefined,
    niche: company.niche,
    monthlyOps: opsRows.map((r) => ({
      month: r.month as string,
      field: r.field as string,
      value: Number(r.value_num),
    })),
  };
}

/**
 * Entrega no celular os alertas sérios (warn/critical) que ainda não foram
 * avisados. Trava anti-spam: o mesmo tipo de alerta (rule_key) não repete
 * em 12h. Nunca falha o snapshot — push é entrega, não cálculo.
 */
/** Tipos de alerta já entregues nas últimas 12h. Lido ANTES de recalcular
 *  (o recálculo apaga e recria os alertas do dia, junto do pushed_at). */
async function recentlyPushedRuleKeys(sql: Sql, companyId: string): Promise<Set<string>> {
  const rows = await sql`
    SELECT DISTINCT rule_key FROM alerts
    WHERE company_id = ${companyId} AND pushed_at IS NOT NULL AND pushed_at > now() - interval '12 hours'`;
  return new Set(rows.map((r) => r.rule_key as string));
}

async function notifyNewAlerts(
  sql: Sql,
  pushSender: PushSender,
  companyId: string,
  written: Array<{ id: string; ruleKey: string; severity: string; title: string | null; body: string | null }>,
  jaAvisado: Set<string>,
): Promise<void> {
  const serios = written.filter((a) => a.severity === 'warn' || a.severity === 'critical');
  if (serios.length === 0) return;

  const tokenRows = await sql`SELECT token FROM device_tokens WHERE company_id = ${companyId}`;
  if (tokenRows.length === 0) return;
  const tokens = tokenRows.map((r) => r.token as string);

  const aEnviar = serios.filter((a) => !jaAvisado.has(a.ruleKey));
  if (aEnviar.length === 0) return;

  const messages: PushMessage[] = [];
  for (const a of aEnviar) {
    for (const to of tokens) {
      messages.push({
        to,
        title: a.title ?? 'IVO',
        body: a.body ?? 'Há um sinal importante no seu caixa.',
        data: { kind: 'alert', ruleKey: a.ruleKey },
      });
    }
  }

  await pushSender.send(messages);
  const ids = aEnviar.map((a) => a.id);
  await sql`UPDATE alerts SET pushed_at = now() WHERE id = ANY(${ids})`;
}

type Payload = Record<string, { value?: unknown }> | null | undefined;

function valorInd(payload: Payload, key: string): number | null {
  const v = payload?.[key]?.value;
  return typeof v === 'number' ? v : null;
}

/**
 * Comparativo atual × anterior dos indicadores de topo (Ciclo, Margem, Receita).
 * TUDO já foi calculado pelo core — aqui só comparamos dois retratos. Receita
 * usa o mês anterior do próprio snapshot; Ciclo e Margem usam o snapshot
 * anterior (aparecem só quando já existe histórico — nunca inventamos).
 */
function montarComparativos(atual: Payload, anterior: Payload) {
  return {
    cash_cycle: { atual: valorInd(atual, 'cash_cycle'), anterior: valorInd(anterior, 'cash_cycle') },
    contribution_margin: {
      atual: valorInd(atual, 'contribution_margin'),
      anterior: valorInd(anterior, 'contribution_margin'),
    },
    revenue_current: {
      atual: valorInd(atual, 'revenue_current'),
      anterior: valorInd(atual, 'revenue_previous'),
    },
  };
}

/**
 * Histórico para o diagnóstico: resume os snapshots ANTERIORES (indicadores +
 * o estágio já gravado) para as premissas que dependem de períodos anteriores
 * (P3 tesoura, P4 média móvel do ciclo, P5 margem caindo). O core segue puro —
 * ele recebe isto pronto, nunca busca nada.
 */
async function loadDiagnosisHistory(
  sql: Sql,
  companyId: string,
  asOf: string,
): Promise<{ points: DiagnosisHistoryPoint[] }> {
  const rows = await sql`
    SELECT as_of::text AS as_of, payload, diagnosis
    FROM indicator_snapshots
    WHERE company_id = ${companyId} AND as_of < ${asOf}
    ORDER BY as_of DESC
    LIMIT 3`;

  // rows vêm do mais recente ao mais antigo; o core espera do mais ANTIGO ao recente
  const points: DiagnosisHistoryPoint[] = rows.reverse().map((r) => {
    const p = r.payload as Payload;
    const stage = (r.diagnosis as { stage?: DiagnosisStage } | null)?.stage ?? null;
    return {
      asOf: r.as_of as string,
      ncgCents: valorInd(p, 'ncg'),
      revenueCents: valorInd(p, 'revenue_current'),
      cashCycleDays: valorInd(p, 'cash_cycle'),
      contributionMargin: valorInd(p, 'contribution_margin'),
      stage,
    };
  });
  return { points };
}

/**
 * Monta a resposta do dashboard (último snapshot + alertas ordenados).
 * Retorna null quando a empresa ainda não tem nenhum cálculo (conta nova).
 * Fonte única usada tanto pela rota pública quanto pela rota logada (/me).
 */
export async function buildDashboard(sql: Sql, company: CompanyRow) {
  const [snapshot] = await sql`
    SELECT id, as_of::text AS as_of, core_version, payload, diagnosis, weekly_summary, computed_at
    FROM indicator_snapshots
    WHERE company_id = ${company.id}
    ORDER BY as_of DESC
    LIMIT 1`;
  if (!snapshot) return null;

  // snapshot anterior (para a tendência de Ciclo e Margem); pode não existir
  const [anterior] = await sql`
    SELECT payload
    FROM indicator_snapshots
    WHERE company_id = ${company.id} AND as_of < ${snapshot.as_of}
    ORDER BY as_of DESC
    LIMIT 1`;

  const alertRows = await sql`
    SELECT id, rule_key, severity::text AS severity, facts, text_title, text_body,
           created_at, opened_at, acted_at
    FROM alerts
    WHERE snapshot_id = ${snapshot.id}
    ORDER BY CASE severity::text WHEN 'critical' THEN 0 WHEN 'warn' THEN 1 ELSE 2 END, created_at`;

  // Recomendações de informação faltante em aberto (item 4): o que ainda não dá
  // para avaliar e o que fazer. O caixa (prioridade alta) vem primeiro.
  const recRows = await sql`
    SELECT claim_type, priority, title, why, action, first_recommended_on::text AS first_recommended_on
    FROM missing_info_recommendations
    WHERE company_id = ${company.id} AND resolved_on IS NULL
    ORDER BY CASE priority WHEN 'alta' THEN 0 WHEN 'media' THEN 1 ELSE 2 END, first_recommended_on`;

  // Curva DIÁRIA da projeção (item 14): o mesmo motor, pedindo todos os dias.
  // Fica FORA do payload (não vai para o prompt do chat, não infla o token);
  // é recalculada aqui, fresca, a partir dos mesmos dados do snapshot.
  const asOf = snapshot.as_of as string;
  const snapCurva = await loadCompanySnapshot(sql, company, asOf);
  const projDiaria = projectCash(snapCurva, Array.from({ length: 90 }, (_, i) => i + 1));
  const pontos = projDiaria.value as CashProjection[] | null;
  const abertura = projDiaria.inputs.openingBalanceCents;
  const projectionCurve = pontos
    ? [
        ...(typeof abertura === 'number' ? [{ day: asOf, cents: abertura }] : []),
        ...pontos.map((p) => ({ day: addDays(asOf, p.horizonDays), cents: p.projectedCents })),
      ]
    : [];

  // COMPOSIÇÃO da projeção de 30 dias (a "escada"): de onde vem o número — o que
  // entra de recebíveis, o que sai de contas e custo fixo, o que as previstas
  // mexem. Calculada no core (breakdown.ts) e conferida por teste contra a
  // própria projeção; o app só desenha os degraus que chegam prontos.
  const projectionBreakdown = cashProjectionBreakdown(snapCurva, 30);

  // MOTOR LÊ O CADASTRO (item 3.2): os sistemas declarados entram como contexto.
  // Quando o dono DECLARA não ter um sistema (formato 'none'), os indicadores que
  // dependem daquele dado nascem "não calculáveis POR DECLARAÇÃO", com o motivo —
  // em vez de ficarem esperando um dado que não virá.
  const systemRows = await sql`
    SELECT purpose, export_format FROM company_systems WHERE company_id = ${company.id}`;
  const systems = systemRows.map((r) => ({
    purpose: r.purpose as string,
    exportFormat: (r.export_format as string | null) ?? null,
  }));
  // 'none' = declarou explicitamente que NÃO tem (linha ausente = não informou).
  const declarouNao = (purpose: string): boolean =>
    systems.some((s) => s.purpose === purpose && s.exportFormat === 'none');
  const semEstoque = declarouNao('inventory');
  const ESTOQUE = /estoque|invent|cmv|insumo/i; // campos que dependem de controle de estoque

  // Indicadores do SEGMENTO da empresa, já rotulados (home focada no segmento —
  // item 3.5). Os valores vêm do payload; os rótulos, do pacote do segmento no core.
  const seg = getSegment(company.niche);
  // referência de mercado pesquisada pela IA (item 3.6): vem do banco. Vazio →
  // não compara (degrada elegante). Caixa SEPARADA dos números do caixa.
  const marketRef = await loadMarketReference(sql);
  const reqByKey = new Map((seg?.requirements ?? []).map((r) => [r.key, r.required]));
  const payloadInd = (snapshot.payload ?? {}) as Record<
    string,
    { value?: unknown; unit?: string; insufficientReason?: string } | undefined
  >;
  const segmentIndicators = seg
    ? Object.entries(seg.labels).map(([key, meta]) => {
        const ind = payloadInd[key];
        const value = typeof ind?.value === 'number' ? ind.value : null;
        const required = reqByKey.get(key) ?? [];
        const dependeEstoque = required.some((slug) => ESTOQUE.test(slug));
        const declaredUnavailable = value == null && semEstoque && dependeEstoque;
        // COMPARATIVO DE MERCADO (item 3.6): só quando há valor da empresa E um
        // benchmark validado na tabela (hoje vazia → não aparece; degrada elegante).
        const benchmark =
          value != null && seg ? marketRef.benchmarkFor(seg.id, key) : null;
        const cmp = benchmark && value != null ? compareToMarket(value, benchmark) : null;
        return {
          key,
          label: meta.label,
          hint: meta.hint,
          value,
          unit: ind?.unit ?? null,
          available: value != null,
          declaredUnavailable,
          reason: declaredUnavailable
            ? 'Você declarou não ter controle de estoque, então este indicador não é calculável.'
            : (ind?.insufficientReason ?? null),
          market: cmp
            ? {
                typicalValue: cmp.benchmark.typicalValue,
                source: cmp.benchmark.source,
                asOfMonth: cmp.benchmark.asOfMonth ?? null,
                position: cmp.position,
                favorable: cmp.favorable,
              }
            : null,
        };
      })
    : [];

  return {
    company: toCompanyJson(company),
    segment: seg ? { id: seg.id, label: seg.label } : null,
    segmentIndicators,
    // contexto do cadastro que o motor leva em conta (transparência)
    cadastro: { systems, semControleEstoque: semEstoque },
    snapshot: {
      asOf: snapshot.as_of,
      coreVersion: snapshot.core_version,
      computedAt: snapshot.computed_at,
      // idade dos números contra HOJE: o app avisa quando eles envelhecem
      freshness: dataFreshness(snapshot.payload, asOf, saoPauloToday()),
      indicators: snapshot.payload,
    },
    comparativos: montarComparativos(
      snapshot.payload as Payload,
      (anterior?.payload as Payload) ?? null,
    ),
    // diagnóstico do momento (null nos snapshots antigos, anteriores à 0008)
    diagnosis: snapshot.diagnosis ?? null,
    // resumo da semana (null quando não há snapshot anterior de >= 5 dias)
    weeklySummary: snapshot.weekly_summary ?? null,
    // curva diária da projeção, para a régua dos 90 dias no painel
    projectionCurve,
    // composição da projeção de 30 dias (a escada do "por que o caixa cai")
    projectionBreakdown,
    // o que ainda não dá para avaliar e o que fazer (informação faltante)
    recommendations: recRows.map((r) => ({
      claimType: r.claim_type,
      priority: r.priority,
      title: r.title,
      why: r.why,
      action: r.action,
      firstRecommendedOn: r.first_recommended_on,
    })),
    alerts: alertRows.map((a) => ({
      // id + opened/acted para o app marcar lido/agido a partir do próprio painel
      id: a.id,
      ruleKey: a.rule_key,
      severity: a.severity,
      facts: a.facts,
      textTitle: a.text_title,
      textBody: a.text_body,
      createdAt: a.created_at,
      openedAt: a.opened_at,
      actedAt: a.acted_at,
    })),
  };
}

/**
 * Roda o motor para uma empresa e persiste o snapshot do dia (indicadores +
 * diagnóstico + resumo da semana + alertas), entregando no celular os alertas
 * sérios ainda não avisados. Fonte ÚNICA usada tanto pela rota pública
 * (/companies/:id/snapshots) quanto pela rota do dono logado (/me/setup).
 * REGRA: nenhuma conta financeira aqui — o cálculo é todo do core.
 */
export async function computeAndStore(
  sql: Sql,
  company: CompanyRow,
  asOf: string,
  alertWriter: AlertWriterModel | null,
  pushSender: PushSender | null,
  log?: { error: (obj: unknown, msg?: string) => void; warn: (obj: unknown, msg?: string) => void },
) {
  // lido antes de recalcular: o recálculo do dia apaga os alertas (e o pushed_at)
  const jaAvisado = pushSender
    ? await recentlyPushedRuleKeys(sql, company.id)
    : new Set<string>();

  const snap = await loadCompanySnapshot(sql, company, asOf);
      const indicators = computeAll(snap);

      // REQUISITOS DE JUÍZO (determinístico): o que a cobertura de dados desta
      // empresa AUTORIZA afirmar. Não muda cálculo — decide o que o texto pode
      // concluir. É o que impede o "está bom" só com o saldo.
      const evidence = claimEvidenceFromSnapshot(snap);
      const permissions = allowedClaims(evidence);
      const cashHealthAllowed = permissions.find((p) => p.type === 'cash_health')?.allowed ?? true;

      // as regras do SEGMENTO da empresa entram no mesmo julgamento (e no all_clear).
      // "Tudo sob controle" (all_clear) É um juízo de saúde do caixa: se a
      // cobertura não o autoriza, ele NÃO é emitido (senão volta o bug — o
      // produto dizendo "tudo bem" sem conhecer as saídas). No lugar, ficam as
      // recomendações de informação faltante (gravadas abaixo).
      const alerts = evaluate(indicators, segmentRules(company.niche)).filter(
        (a) => !(a.ruleKey === 'all_clear' && !cashHealthAllowed),
      );

      // diagnóstico do momento: o core julga a partir dos indicadores + o
      // histórico dos snapshots anteriores (resumido pela API).
      const history = await loadDiagnosisHistory(sql, company.id, asOf);
      const diag = diagnose(indicators, history);

      // a voz do Pulso: a IA (ou o template) redige a partir dos facts —
      // e de NADA além dos facts; e só afirma o que as permissões autorizam.
      const profile = { name: company.name, niche: company.niche };

      // o que o especialista ensinou para o estágio e para os avisos desta
      // empresa (só o publicado). Best-effort e só quando há IA: sem writer, o
      // texto é o padrão e a orientação não teria onde entrar.
      let especialista: SpecialistContext = EMPTY_SPECIALIST;
      if (alertWriter) {
        try {
          especialista = await loadSpecialistContext(sql, {
            niche: company.niche,
            stage: diag.stage,
            ruleKeys: alerts.map((a) => a.ruleKey),
          });
        } catch (err) {
          log?.warn({ err }, 'falha ao ler as orientações do especialista; seguindo sem elas');
        }
      }

      const aiUsage: AiCallUsage[] = [];
      const written = await Promise.all(
        alerts.map(async (a) => ({
          alert: a,
          text: await writeAlert(
            alertWriter,
            a,
            profile,
            (u) => aiUsage.push(u),
            log,
            permissions,
            renderSpecialistForWriter(especialista, 'aviso', a.ruleKey),
          ),
        })),
      );

      // a voz do diagnóstico (mesmo writer + fiscal dos alertas).
      // NÃO medimos esta chamada em ai_usage por ora: a métrica de metering trata
      // kind='alert_writer' como "um por alerta". Se o custo do diagnóstico
      // precisar entrar, criar um kind='diagnosis' dedicado (enum + migração).
      const diagText = await writeDiagnosis(
        alertWriter,
        diag,
        profile,
        undefined,
        permissions,
        log,
        renderSpecialistForWriter(especialista, 'estagio', diag.stage),
      );
      // guardamos as permissões junto do diagnóstico: o chat e o painel leem daqui
      // (o chat usa para não adjetivar sem cobertura; o painel, para orientar).
      const diagnosisStored = { ...diag, text: diagText, permissions };

      // Resumo da semana: se existe um snapshot de >= 5 dias antes, o writer redige
      // o que mudou (não medido em ai_usage, como o diagnóstico — ver nota acima).
      const [prevSemana] = await sql`
        SELECT as_of::text AS as_of, payload
        FROM indicator_snapshots
        WHERE company_id = ${company.id} AND as_of <= (${asOf}::date - 5)
        ORDER BY as_of DESC
        LIMIT 1`;
      let weeklyStored: unknown = null;
      if (prevSemana) {
        const prevPayload = prevSemana.payload as Payload;
        const ivNow = (k: string): number | null => {
          const v = (indicators[k] as { value?: unknown } | undefined)?.value;
          return typeof v === 'number' ? v : null;
        };
        const facts: WeeklyFacts = {
          cashNowCents: ivNow('cash_balance'),
          cashPrevCents: valorInd(prevPayload, 'cash_balance'),
          cashCycleNow: ivNow('cash_cycle'),
          cashCyclePrev: valorInd(prevPayload, 'cash_cycle'),
          revenueNowCents: ivNow('revenue_current'),
          revenuePrevCents: valorInd(prevPayload, 'revenue_current'),
          daysBetween: Math.round(
            (Date.parse(`${asOf}T00:00:00Z`) - Date.parse(`${prevSemana.as_of}T00:00:00Z`)) / 86_400_000,
          ),
        };
        const weeklyText = await writeWeekly(alertWriter, facts, profile);
        weeklyStored = { text: weeklyText, facts, comparedTo: prevSemana.as_of };
      }

      const gravados: Array<{
        id: string;
        ruleKey: string;
        severity: string;
        title: string | null;
        body: string | null;
      }> = [];
      const snapshotId = await sql.begin(async (tx) => {
        const [s] = await tx`
          INSERT INTO indicator_snapshots (company_id, as_of, core_version, payload, diagnosis, weekly_summary)
          VALUES (${company.id}, ${asOf}, ${CORE_VERSION}, ${tx.json(indicators as never)},
                  ${tx.json(diagnosisStored as never)},
                  ${weeklyStored ? tx.json(weeklyStored as never) : null})
          ON CONFLICT (company_id, as_of)
          DO UPDATE SET core_version = EXCLUDED.core_version,
                        payload = EXCLUDED.payload,
                        diagnosis = EXCLUDED.diagnosis,
                        weekly_summary = EXCLUDED.weekly_summary,
                        computed_at = now()
          RETURNING id`;

        // recalcular o mesmo dia substitui os alertas daquele dia
        await tx`DELETE FROM alerts WHERE snapshot_id = ${s.id}`;
        for (const { alert: a, text } of written) {
          const [row] = await tx`
            INSERT INTO alerts (company_id, snapshot_id, rule_key, severity, facts,
                                text_title, text_body, model_version)
            VALUES (${company.id}, ${s.id}, ${a.ruleKey}, ${a.severity}, ${tx.json(a.facts as never)},
                    ${text.title}, ${text.body}, ${text.modelVersion})
            RETURNING id`;
          gravados.push({
            id: row.id as string,
            ruleKey: a.ruleKey,
            severity: a.severity,
            title: text.title,
            body: text.body,
          });
        }

        // item 4: recomendações de informação faltante. Uma linha por (empresa,
        // tipo de afirmação); `first_recommended_on` preserva a PRIMEIRA vez
        // (histórico consultável). Determinístico — o texto vem do core.
        const recs = missingInfoRecommendations(evidence);
        for (const r of recs) {
          await tx`
            INSERT INTO missing_info_recommendations
              (company_id, claim_type, priority, title, why, action, first_recommended_on, last_seen_on, resolved_on)
            VALUES (${company.id}, ${r.claimType}, ${r.priority}, ${r.title}, ${r.why}, ${r.action}, ${asOf}, ${asOf}, NULL)
            ON CONFLICT (company_id, claim_type)
            DO UPDATE SET priority = EXCLUDED.priority, title = EXCLUDED.title, why = EXCLUDED.why,
                          action = EXCLUDED.action, last_seen_on = ${asOf}, resolved_on = NULL`;
        }
        // juízos que agora estão AUTORIZADOS: fecha a recomendação em aberto (o
        // dado chegou). É o que permite dizer "resolvido em tal data".
        const autorizados = permissions.filter((p) => p.allowed).map((p) => p.type);
        if (autorizados.length > 0) {
          await tx`
            UPDATE missing_info_recommendations
            SET resolved_on = ${asOf}
            WHERE company_id = ${company.id} AND resolved_on IS NULL
              AND claim_type = ANY(${autorizados})`;
        }
        return s.id as string;
      });

  // medição do consumo da IA (best-effort): nunca derruba o snapshot
  try {
    await recordAiUsage(sql, company.id, 'alert_writer', aiUsage);
  } catch (err) {
    log?.error({ err }, 'falha ao registrar consumo de IA');
  }

  // entrega no celular (best-effort): nunca derruba o snapshot
  if (pushSender) {
    try {
      await notifyNewAlerts(sql, pushSender, company.id, gravados, jaAvisado);
    } catch (err) {
      log?.error({ err }, 'falha ao enviar push dos alertas');
    }
  }

  return {
    snapshotId,
    asOf,
    coreVersion: CORE_VERSION,
    diagnosis: diagnosisStored,
    alerts: written.map(({ alert: a, text }) => ({
      ruleKey: a.ruleKey,
      severity: a.severity,
      facts: a.facts,
      textTitle: text.title,
      textBody: text.body,
      modelVersion: text.modelVersion,
    })),
  };
}

export function registerSnapshots(
  app: FastifyInstance,
  sql: Sql,
  alertWriter: AlertWriterModel | null = null,
  pushSender: PushSender | null = null,
) {
  app.post<{ Params: { id: string }; Body: { asOf?: string } | undefined }>(
    '/companies/:id/snapshots',
    {
      schema: {
        params: companyParamsSchema,
        body: {
          type: ['object', 'null'],
          additionalProperties: false,
          properties: { asOf: { type: 'string', pattern: DATE_PATTERN } },
        },
      },
    },
    async (req, reply) => {
      const admin = await requireAdmin(sql, req, reply);
      if (!admin) return reply;
      const company = await findCompany(sql, req.params.id);
      if (!company) return reply.code(404).send({ error: 'Empresa não encontrada.' });
      const asOf = req.body?.asOf ?? saoPauloToday();
      const result = await computeAndStore(sql, company, asOf, alertWriter, pushSender, app.log);
      return reply.code(201).send(result);
    },
  );

  app.get<{ Params: { id: string } }>(
    '/companies/:id/dashboard',
    { schema: { params: companyParamsSchema } },
    async (req, reply) => {
      const admin = await requireAdmin(sql, req, reply);
      if (!admin) return reply;
      const company = await findCompany(sql, req.params.id);
      if (!company) return reply.code(404).send({ error: 'Empresa não encontrada.' });

      const dash = await buildDashboard(sql, company);
      if (!dash) {
        return reply.code(404).send({
          error: 'Nenhum cálculo feito ainda. Importe dados e crie um snapshot primeiro.',
        });
      }
      return dash;
    },
  );

  app.get<{ Params: { id: string } }>(
    '/companies/:id/alerts',
    { schema: { params: companyParamsSchema } },
    async (req, reply) => {
      const admin = await requireAdmin(sql, req, reply);
      if (!admin) return reply;
      const company = await findCompany(sql, req.params.id);
      if (!company) return reply.code(404).send({ error: 'Empresa não encontrada.' });

      const rows = await sql`
        SELECT id, rule_key, severity::text AS severity, facts, text_title, text_body,
               created_at, pushed_at, opened_at, acted_at
        FROM alerts
        WHERE company_id = ${company.id}
        ORDER BY created_at DESC
        LIMIT 100`;

      return {
        alerts: rows.map((a) => ({
          id: a.id,
          ruleKey: a.rule_key,
          severity: a.severity,
          facts: a.facts,
          textTitle: a.text_title,
          textBody: a.text_body,
          createdAt: a.created_at,
          pushedAt: a.pushed_at,
          openedAt: a.opened_at,
          actedAt: a.acted_at,
        })),
      };
    },
  );

  // ---- Insumo do dono logado: caixa hoje + custo fixo → o motor gira ----
  // Onboarding MÍNIMO. Com as Contas (a receber/pagar) já cadastradas, estes
  // dois números bastam para a projeção de caixa e os alertas rodarem numa
  // conta real, sem depender do import de arquivo do especialista. NENHUMA
  // conta aqui: só guardamos os números e chamamos o mesmo motor.
  app.get('/me/setup', async (req, reply) => {
    const company = await companyFromRequest(sql, req);
    if (!company) return reply.code(401).send({ error: 'Faça login.' });

    const [bal] = await sql`
      SELECT observed_on::text AS observed_on, balance_cents
      FROM cash_balances WHERE company_id = ${company.id}
      ORDER BY observed_on DESC LIMIT 1`;
    const [planned] = await sql`
      SELECT count(*)::int AS count FROM planned_entries
      WHERE company_id = ${company.id} AND status = 'prevista'`;
    const [snap] = await sql`
      SELECT 1 FROM indicator_snapshots WHERE company_id = ${company.id} LIMIT 1`;

    return {
      name: company.name,
      cashBalanceCents: (bal?.balance_cents as number | undefined) ?? null,
      cashBalanceOn: (bal?.observed_on as string | undefined) ?? null,
      fixedCostCents: company.declared_fixed_cost_cents ?? null,
      plannedCount: (planned?.count as number | undefined) ?? 0,
      hasSnapshot: Boolean(snap),
    };
  });

  app.post<{ Body: { cashBalanceCents: number; fixedCostCents: number } }>(
    '/me/setup',
    {
      schema: {
        body: {
          type: 'object',
          required: ['cashBalanceCents', 'fixedCostCents'],
          additionalProperties: false,
          properties: {
            cashBalanceCents: { type: 'integer' }, // pode ser negativo: cheque especial
            fixedCostCents: { type: 'integer', minimum: 0 },
          },
        },
      },
    },
    async (req, reply) => {
      const company = await companyFromRequest(sql, req);
      if (!company) return reply.code(401).send({ error: 'Faça login.' });

      const today = saoPauloToday();
      await sql`
        INSERT INTO cash_balances (company_id, observed_on, balance_cents)
        VALUES (${company.id}, ${today}, ${req.body.cashBalanceCents})
        ON CONFLICT (company_id, observed_on)
        DO UPDATE SET balance_cents = EXCLUDED.balance_cents`;
      await sql`
        UPDATE companies SET declared_fixed_cost_cents = ${req.body.fixedCostCents}
        WHERE id = ${company.id}`;

      // o motor lê o custo fixo do objeto company; atualizamos a cópia local
      company.declared_fixed_cost_cents = req.body.fixedCostCents;
      await computeAndStore(sql, company, today, alertWriter, pushSender, app.log);

      // devolve o painel já recalculado, para o app mostrar o resultado na hora
      const dash = await buildDashboard(sql, company);
      return reply.code(201).send(dash ?? { company: toCompanyJson(company), snapshot: null, alerts: [] });
    },
  );
}
