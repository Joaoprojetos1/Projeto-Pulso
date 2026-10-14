/**
 * Gera o PACOTE DA OFICINA: os arquivos que o especialista sobe num projeto do
 * Claude (claude.ai) para decidir o que mudar no Ivo. A saída da oficina é um
 * "arquivo de mudanças" (orientações, exemplos e mudanças no sistema) que o João
 * aplica: o texto pela bancada, o resto em código.
 *
 * Por que é gerado e não escrito à mão: o projeto do Claude não enxerga o
 * produto. Se o pacote descrever regras, avisos ou limites que já mudaram, o
 * especialista ensaia contra um Ivo que não existe mais. Aqui tudo que dá para
 * tirar do código vem do código: os textos de fábrica (os mesmos `build*Prompt`
 * da produção), os avisos, os limiares das regras, o que pode ser afirmado, os
 * limites da bancada e o retrato de cada empresa de teste (o motor roda de
 * verdade sobre as fixtures).
 *
 * O que continua escrito à mão (e por isso tem guarda): a descrição dos estágios
 * (as réguas vivem dentro das funções de `diagnosis.ts`) e a de cada aviso. Se
 * uma régua ou um aviso mudar, o script PARA com a mensagem do que atualizar.
 *
 * Nenhum dado real entra aqui: só fixtures inventadas.
 *
 * Uso:  pnpm pacote-claude      (grava em /projeto-claude, na raiz do repo)
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  allowedClaims,
  claimEvidenceFromSnapshot,
  CLAIMS,
  CLINICA_THRESHOLDS,
  computeAll,
  diagnose,
  evaluate,
  MIN_SETTLED_RECEIVABLES,
  nicheLabel,
  RESTAURANTE_THRESHOLDS,
  segmentRules,
  STAGE_ORDER,
  THRESHOLDS,
  VAREJO_THRESHOLDS,
  type CompanySnapshot,
  type DiagnosisStage,
  type Driver,
  type EvidenceToken,
  type IndicatorSet,
} from '@pulso/core';
import { clinicaSaudavel, clinicaTesoura } from '@pulso/fixtures';

import { buildChatPrompt, SAFE_REPLY, type ChatContext } from '../src/ai/chat';
import { buildDiagnosisPrompt, writeDiagnosis } from '../src/ai/diagnosis-writer';
import { formatCentsBRL, formatDateBR, formatPercent } from '../src/ai/format';
import { templateFor } from '../src/ai/templates';
import { buildPrompt } from '../src/ai/writer';
import {
  MAX_EXAMPLE_ANSWER,
  MAX_EXAMPLE_QUESTION,
  MAX_GUIDANCE_BODY,
  MAX_GUIDANCE_TITLE,
  PROMPT_EXAMPLES,
  PROMPT_GUIDANCE_CHARS,
  RULE_OPTIONS,
  STAGE_LABELS,
} from '../src/services/specialist';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..', '..', '..');
const SAIDA = join(RAIZ, 'projeto-claude');

const ARQ_LEIA = 'LEIA-PRIMEIRO.md';
const ARQ_INSTRUCOES = '1-instrucoes-do-projeto.md';
const ARQ_IVO = '2-como-o-ivo-pensa.md';
const ARQ_EMPRESAS = '3-empresas-de-teste.md';

const BANCADA_URL = 'seuivo.com.br/app/admin/especialista';
const hoje = new Date().toISOString().slice(0, 10);
const pct = (ratio: number): string => formatPercent(ratio);

// ---------------------------------------------------------------
// Guardas: o que está escrito à mão precisa continuar batendo com o código
// ---------------------------------------------------------------

const CORE = 'packages/core/src';
const API = 'apps/api/src';

/**
 * Trechos do código que sustentam o que está escrito à mão neste arquivo. Cada
 * um diz qual texto depende dele: se o trecho sumir, é esse texto que mentiria.
 */
const TRECHOS_CITADOS: Array<[arquivo: string, trecho: string, sustenta: string]> = [
  // os estágios
  [`${CORE}/diagnosis.ts`, 'zeroInDays <= 15', 'o texto dos estágios'],
  [`${CORE}/diagnosis.ts`, 'zeroInDays <= 60', 'o texto dos estágios'],
  [`${CORE}/diagnosis.ts`, 'zeroInDays <= 90', 'o texto dos estágios'],
  [`${CORE}/diagnosis.ts`, 'months < 1', 'o texto dos estágios'],
  [`${CORE}/diagnosis.ts`, 'months < 2', 'o texto dos estágios'],
  [`${CORE}/diagnosis.ts`, 'deterioration >= 0.2', 'o texto dos estágios'],
  [`${CORE}/diagnosis.ts`, 'm < 0.3', 'o texto dos estágios'],
  [`${CORE}/diagnosis.ts`, 'rev < 1.2 * be', 'o texto dos estágios'],
  [`${CORE}/diagnosis.ts`, 'c > 0.3', 'o texto dos estágios'],
  [`${CORE}/diagnosis.ts`, 'd > 0.05', 'o texto dos estágios'],
  [`${CORE}/diagnosis.ts`, 'if (p4 && p5)', 'o texto dos estágios'],
  [`${CORE}/diagnosis.ts`, 'cash < 0', 'o texto dos estágios'],
  [`${CORE}/diagnosis.ts`, "'P1' | 'P2' | 'P3' | 'P4' | 'P5' | 'P6' | 'P7' | 'P8'", 'NOME_DO_SINAL'],
  // os avisos
  [`${CORE}/rules.ts`, 'drop <= 0.05', 'QUANDO_DISPARA'],
  [`${CORE}/rules.ts`, 'revenueGrowth > 0 && ncgOverRevenue > THRESHOLDS.scissorGapRatio', 'QUANDO_DISPARA'],
  [`${CORE}/indicators.ts`, 'addDays(snap.asOf, -30)', 'QUANDO_DISPARA'],
  // a projeção
  [`${CORE}/indicators.ts`, 'addDays(e.dueOn, latenessDays) === day', 'a seção da projeção de caixa'],
  [`${CORE}/indicators.ts`, 'Math.round(fixedValue / 30)', 'a seção da projeção de caixa'],
  [`${CORE}/indicators.ts`, 'const MIN_SAMPLE = 3', 'NOME_DA_EVIDENCIA.settledReceivables'],
  // os fiscais
  [`${API}/ai/grounding.ts`, 'for (let i = 0; i <= 12; i++) allowed.add(i)', 'a seção dos fiscais'],
  [`${API}/ai/grounding.ts`, '/\\d+(?:[.,]\\d+)*/g', 'a seção dos fiscais'],
];

function conferirTrechos(): void {
  const cache = new Map<string, string>();
  const ler = (arquivo: string): string => {
    if (!cache.has(arquivo)) cache.set(arquivo, readFileSync(join(RAIZ, arquivo), 'utf8'));
    return cache.get(arquivo)!;
  };
  const sumiram = TRECHOS_CITADOS.filter(([arquivo, trecho]) => !ler(arquivo).includes(trecho));
  if (sumiram.length > 0) {
    throw new Error(
      'O código mudou em pontos que o pacote descreve à mão. Atualize em scripts/pacote-claude.ts:\n' +
        sumiram.map(([a, t, s]) => `  - ${s} (não achei "${t}" em ${a})`).join('\n'),
    );
  }
}

/** Os sinais do diagnóstico, com o nome que o especialista usa. */
const NOME_DO_SINAL: Record<string, string> = {
  P1: 'reserva de caixa',
  P2: 'zeragem projetada do caixa',
  P3: 'tesoura persistente',
  P4: 'ciclo de caixa piorando',
  P5: 'margem de contribuição frágil',
  P6: 'receita perto do ponto de equilíbrio',
  P7: 'concentração em um cliente',
  P8: 'inadimplência da carteira',
};

/** Quando cada aviso dispara, em linguagem de consultor. Uma entrada por aviso da bancada. */
const QUANDO_DISPARA: Record<string, string> = {
  cash_runway:
    'A projeção de caixa dos próximos 90 dias fica negativa em alguma data. É sempre crítico, e o aviso traz a data.',
  scissor:
    `A receita dos últimos 30 dias cresceu contra os 30 anteriores e a necessidade de capital de giro passa de ${pct(THRESHOLDS.scissorGapRatio)} dessa receita. É a tese do produto: vende mais e o caixa aperta.`,
  revenue_drop_fixed_cost:
    'A receita dos últimos 30 dias caiu mais de 5% contra os 30 anteriores e o custo fixo mensal é conhecido.',
  concentration: `Um único cliente passa de ${pct(THRESHOLDS.concentrationRatio)} do faturamento dos últimos seis meses.`,
  all_clear:
    'Nenhuma regra disparou. Só é emitido quando os dados permitem avaliar a saúde do caixa (saldo, contas a pagar e a receber).',
  clinica_glosa_alta: `Glosa a partir de ${pct(CLINICA_THRESHOLDS.glosaWarn)} do faturamento bruto de convênio no mês. Vira crítico a partir de ${pct(CLINICA_THRESHOLDS.glosaCritical)}.`,
  clinica_ocupacao_baixa: `Menos de ${pct(CLINICA_THRESHOLDS.ocupacaoMin)} das horas de agenda ocupadas no mês.`,
  clinica_convenio_prazo_piorando: `O prazo de recebimento dos convênios ficou ${pct(CLINICA_THRESHOLDS.convenioPrazoWorsening)} ou mais acima da média da própria clínica.`,
  varejo_giro_baixo: `Giro de estoque anualizado abaixo de ${VAREJO_THRESHOLDS.giroMin} vezes.`,
  varejo_margem_baixa: `Margem bruta abaixo de ${pct(VAREJO_THRESHOLDS.margemBrutaMin)}.`,
  varejo_devolucoes_altas: `Devoluções acima de ${pct(VAREJO_THRESHOLDS.devolucoesMax)} da receita bruta do mês.`,
  restaurante_cmv_alto: `Custo dos insumos a partir de ${pct(RESTAURANTE_THRESHOLDS.cmvWarn)} da receita líquida. Vira crítico a partir de ${pct(RESTAURANTE_THRESHOLDS.cmvCritical)}.`,
  restaurante_marketplace_caro: `Taxa efetiva dos aplicativos de entrega acima de ${pct(RESTAURANTE_THRESHOLDS.marketplaceMax)} do faturamento de delivery.`,
  restaurante_dependencia_delivery: `Delivery acima de ${pct(RESTAURANTE_THRESHOLDS.deliveryShareMax)} da receita e, ao mesmo tempo, margem operacional caindo contra o mês anterior.`,
};

/** Cada insumo de juízo, com o nome que o especialista usa. */
const NOME_DA_EVIDENCIA: Record<EvidenceToken, string> = {
  balance: 'saldo em conta',
  futurePayables: 'contas a pagar (ou custo fixo declarado, ou histórico de pagamentos)',
  futureReceivables: 'contas a receber',
  settledReceivables: `pelo menos ${MIN_SETTLED_RECEIVABLES} recebimentos já liquidados (o prazo é calculado a partir de 3, mas só pode ser adjetivado a partir de ${MIN_SETTLED_RECEIVABLES})`,
  revenue: 'vendas do período',
  periodCosts: 'custos do período classificados em fixo ou variável',
  previousPeriod: 'um período anterior com dados',
  segmentOps: 'números do mês do segmento (glosa, estoque, custo da mercadoria...)',
};

function conferirCatalogos(): void {
  const semTexto = RULE_OPTIONS.filter((r) => !QUANDO_DISPARA[r.key]).map((r) => r.key);
  if (semTexto.length > 0) {
    throw new Error(
      `Aviso novo sem descrição no pacote: ${semTexto.join(', ')}. ` +
        'Acrescente em QUANDO_DISPARA (scripts/pacote-claude.ts).',
    );
  }
  const semNome = CLAIMS.flatMap((c) => c.requires).filter((t) => !NOME_DA_EVIDENCIA[t]);
  if (semNome.length > 0) {
    throw new Error(`Insumo de juízo sem nome no pacote: ${[...new Set(semNome)].join(', ')}.`);
  }
}

// ---------------------------------------------------------------
// As empresas de teste: o motor de verdade sobre dados inventados
// ---------------------------------------------------------------

/** A mesma empresa com outro saldo em conta hoje: é o que move o estágio. */
function comSaldoHoje(snap: CompanySnapshot, balanceCents: number): CompanySnapshot {
  const ultimo = snap.balances[snap.balances.length - 1];
  if (!ultimo) throw new Error('Fixture sem saldo.');
  return { ...snap, balances: [...snap.balances.slice(0, -1), { ...ultimo, balanceCents }] };
}

interface EmpresaDeTeste {
  nome: string;
  niche: string;
  /** O estágio que este caso existe para ilustrar. Se o motor discordar, o script para. */
  esperado: DiagnosisStage;
  historia: string;
  snap: CompanySnapshot;
}

const EMPRESAS: EmpresaDeTeste[] = [
  {
    nome: 'Clínica Vida Plena',
    niche: 'clinica',
    esperado: 'saudavel',
    historia:
      'Receita estável, maior parte particular à vista, convênios pagando com pouco atraso. Custos em dia e caixa folgado.',
    snap: clinicaSaudavel,
  },
  {
    nome: 'Clínica Bem Viver',
    niche: 'clinica',
    esperado: 'atencao',
    historia:
      'Fatura mais a cada mês e tem dinheiro em conta, mas quase metade do faturamento vem de um convênio só e o dinheiro demora a entrar.',
    snap: comSaldoHoje(clinicaTesoura, 15_000_000),
  },
  {
    nome: 'Clínica Santa Clara',
    niche: 'clinica',
    esperado: 'pressao',
    historia:
      'A operação é a mesma da Vida Plena, mas o saldo em conta é metade. No ritmo de hoje o caixa acaba entre dois e três meses.',
    snap: comSaldoHoje(clinicaSaudavel, 4_000_000),
  },
  {
    nome: 'Clínica São Lucas',
    niche: 'clinica',
    esperado: 'critico',
    historia:
      'A mesma operação saudável, com menos de um mês de custo fixo em conta. O caixa acaba em menos de dois meses.',
    snap: comSaldoHoje(clinicaSaudavel, 2_500_000),
  },
  {
    nome: 'Clínica Horizonte',
    niche: 'clinica',
    esperado: 'uti',
    historia:
      'O caso da tesoura: a receita cresce todo mês, mas 80% é convênio que paga atrasado, enquanto fornecedor e salário saem à vista. O caixa derrete mês a mês.',
    snap: clinicaTesoura,
  },
  {
    nome: 'Oficina Dois Irmãos',
    niche: 'geral',
    esperado: 'saudavel',
    historia:
      'Acabou de entrar e só informou o saldo em conta. É o caso em que o Ivo NÃO pode dizer se o caixa está bom ou ruim, porque não conhece as contas que vão vencer. O motor não acha nenhum sinal, mas o texto do momento vira o aviso de limitação.',
    snap: {
      asOf: '2026-07-15',
      niche: 'geral',
      entries: [],
      balances: [{ observedOn: '2026-07-14', balanceCents: 3_200_000 }],
    },
  },
];

interface Caso {
  empresa: EmpresaDeTeste;
  indicadores: IndicatorSet;
  estagio: DiagnosisStage;
  drivers: Driver[];
  momento: { title: string; body: string };
  avisos: Array<{ ruleKey: string; severity: string; title: string; body: string }>;
  naoPodeAfirmar: string[];
  /** Todos os sinais que dispararam, inclusive os que não definiram o estágio. */
  sinais: string[];
  /** Falso quando os dados não deixam avaliar a saúde do caixa: o estágio do motor não vira texto. */
  saudeAutorizada: boolean;
  /** O JSON exato que o Ivo recebe como retrato, tirado do prompt de produção. */
  retrato: string;
  /** O bloco de autorização de juízo, como vai no prompt (vazio se não houver). */
  autorizacao: string;
}

const MARCA_RETRATO = 'RETRATO DO NEGÓCIO (única fonte de números):\n';

async function montarCaso(empresa: EmpresaDeTeste): Promise<Caso> {
  const snap: CompanySnapshot = { ...empresa.snap, niche: empresa.niche };
  const perfil = { name: empresa.nome, niche: empresa.niche };

  // o mesmo caminho de `computeAndStore`, sem banco e sem IA
  const indicadores = computeAll(snap);
  const permissoes = allowedClaims(claimEvidenceFromSnapshot(snap));
  const saudeAutorizada = permissoes.find((p) => p.type === 'cash_health')?.allowed ?? true;
  const alertas = evaluate(indicadores, segmentRules(empresa.niche)).filter(
    (a) => !(a.ruleKey === 'all_clear' && !saudeAutorizada),
  );
  const diag = diagnose(indicadores);
  const momento = await writeDiagnosis(null, diag, perfil, undefined, permissoes);

  if (diag.stage !== empresa.esperado) {
    throw new Error(
      `${empresa.nome}: o caso existe para ilustrar "${empresa.esperado}" e o motor deu "${diag.stage}". ` +
        'Ajuste o saldo do caso ou a história em scripts/pacote-claude.ts.',
    );
  }

  const avisos = alertas.map((a) => ({ ruleKey: a.ruleKey, severity: a.severity, facts: a.facts, ...templateFor(a) }));
  const contexto: ChatContext = {
    profile: perfil,
    cadastro: null,
    asOf: snap.asOf,
    indicators: indicadores,
    alerts: avisos.map((a) => ({ ruleKey: a.ruleKey, severity: a.severity, facts: a.facts, title: a.title, body: a.body })),
    recentAlerts: avisos.slice(0, 3).map((a) => ({
      ruleKey: a.ruleKey,
      severity: a.severity,
      facts: a.facts,
      title: a.title,
      body: a.body,
    })),
    diagnosisCurrent: { asOf: snap.asOf, stage: diag.stage, facts: diag.facts, drivers: diag.drivers, text: momento },
    diagnosisPrevious: null,
    permissions: permissoes,
  };

  // o prompt de produção, inteiro; dele saem o retrato e a autorização
  const { system } = buildChatPrompt(contexto, [{ role: 'user', content: 'oi' }]);
  const depois = system.slice(system.indexOf(MARCA_RETRATO) + MARCA_RETRATO.length);
  const corte = depois.indexOf('\n\n');
  const retrato = corte === -1 ? depois : depois.slice(0, corte);
  const autorizacao = corte === -1 ? '' : depois.slice(corte + 2);

  return {
    empresa,
    indicadores,
    estagio: diag.stage,
    drivers: diag.drivers,
    momento: { title: momento.title, body: momento.body },
    avisos: avisos.map(({ ruleKey, severity, title, body }) => ({ ruleKey, severity, title, body })),
    naoPodeAfirmar: permissoes.filter((p) => !p.allowed).map((p) => p.reason ?? p.label),
    sinais: diag.facts.firedPremissas.map((p) => NOME_DO_SINAL[p] ?? p),
    saudeAutorizada,
    retrato,
    autorizacao,
  };
}

// ---------------------------------------------------------------
// Redação
// ---------------------------------------------------------------

const rotuloDoAviso = (key: string): string => RULE_OPTIONS.find((r) => r.key === key)?.label ?? key;
const SEVERIDADE: Record<string, string> = { critical: ' (crítico)', warn: ' (atenção)', ok: '' };

/** O estágio como o especialista deve lê-lo: sem leitura do caixa, o do motor não chega ao dono. */
const rotuloDoEstagio = (c: Caso): string =>
  c.saudeAutorizada ? STAGE_LABELS[c.estagio] : `${STAGE_LABELS[c.estagio]} pelo motor, sem leitura do caixa`;

function porQue(d: Driver): string {
  const f = d.facts;
  switch (d.premissa) {
    case 'P1':
      return `reserva de ${String(f.reserveMonths).replace('.', ',')} mês(es) de custo fixo em conta`;
    case 'P2':
      return `o caixa projetado zera em ${f.zeroInDays} dias (${typeof f.zeroOn === 'string' ? formatDateBR(f.zeroOn) : 'sem data'})`;
    case 'P3':
      return 'tesoura persistente: a necessidade de capital de giro cresce mais que a receita há dois períodos';
    case 'P4':
      return `ciclo de caixa ${f.deteriorationPct}% pior que a média da própria empresa`;
    case 'P5':
      return 'margem de contribuição frágil ou caindo há dois meses';
    case 'P6':
      return 'receita perto demais do ponto de equilíbrio';
    case 'P7':
      return `um cliente (${f.topCustomer}) com ${typeof f.topShare === 'number' ? pct(f.topShare) : '?'} do faturamento`;
    case 'P8':
      return 'carteira com parcela relevante vencida há mais de 90 dias';
    case 'caixa_negativo':
      return 'o saldo em conta hoje é negativo';
    default:
      return String(d.premissa);
  }
}

function valor(ind: IndicatorSet, key: string): unknown {
  return ind[key]?.value ?? null;
}

function resumoEmLinguagemSimples(c: Caso): string[] {
  const ind = c.indicadores;
  const reais = (v: unknown): string => (typeof v === 'number' ? formatCentsBRL(v) : 'sem dado');
  const linhas: string[] = [];

  const observado = ind.cash_balance?.inputs?.observedOn;
  linhas.push(
    `- Saldo em conta: ${reais(valor(ind, 'cash_balance'))}` +
      (typeof observado === 'string' ? ` (informado em ${formatDateBR(observado)})` : ''),
  );
  linhas.push(`- Custo fixo por mês: ${reais(valor(ind, 'fixed_cost_monthly'))}`);
  linhas.push(
    `- Faturou nos últimos 30 dias: ${reais(valor(ind, 'revenue_current'))} (nos 30 anteriores: ${reais(valor(ind, 'revenue_previous'))})`,
  );
  const pmr = valor(ind, 'pmr');
  linhas.push(`- Prazo médio de recebimento: ${typeof pmr === 'number' ? `${pmr} dias` : 'sem dado'}`);
  const atraso = ind.cash_projection?.inputs?.avgLatenessDays;
  if (typeof atraso === 'number') linhas.push(`- Atraso médio dos clientes além do vencimento: ${atraso} dias`);
  linhas.push(
    `- A receber em aberto: ${reais(ind.ncg?.inputs?.openReceivablesCents)} · a pagar em aberto: ${reais(ind.ncg?.inputs?.openPayablesCents)}`,
  );
  linhas.push(`- Necessidade de capital de giro: ${reais(valor(ind, 'ncg'))}`);

  const proj = valor(ind, 'cash_projection') as Array<{ horizonDays: number; projectedCents: number; zeroOn: string | null }> | null;
  if (proj) {
    const pontos = proj.map((p) => `${p.horizonDays} dias ${formatCentsBRL(p.projectedCents)}`).join(' · ');
    const zera = proj.find((p) => p.zeroOn)?.zeroOn;
    linhas.push(`- Caixa projetado: ${pontos}${zera ? `. Zera em ${formatDateBR(zera)}` : '. Não zera no horizonte'}`);
  } else {
    linhas.push('- Caixa projetado: sem dado');
  }

  const conc = valor(ind, 'customer_concentration');
  const maior = ind.customer_concentration?.inputs?.topCustomer;
  if (typeof conc === 'number') linhas.push(`- Maior cliente: ${maior} com ${pct(conc)} do faturamento`);

  return linhas;
}

function secaoDaEmpresa(c: Caso, n: number): string {
  const linhas: string[] = [];
  linhas.push(`## ${n}. ${c.empresa.nome}`);
  linhas.push('');
  linhas.push(`**Estágio:** ${rotuloDoEstagio(c)} · **Segmento:** ${nicheLabel(c.empresa.niche)}`);
  linhas.push('');
  linhas.push(c.empresa.historia);
  linhas.push('');
  if (!c.saudeAutorizada) {
    linhas.push(
      `Atenção ao escrever orientação: para o sistema esta empresa está no estágio ${STAGE_LABELS[c.estagio]}, então uma orientação de "Em um estágio: ${STAGE_LABELS[c.estagio]}" entra na conversa dela também, mesmo sem o Ivo poder avaliar o caixa.`,
    );
    linhas.push('');
  }
  linhas.push('**Os números, em resumo**');
  linhas.push(...resumoEmLinguagemSimples(c));
  linhas.push('');
  linhas.push(
    `**Por que está em ${STAGE_LABELS[c.estagio]}:** ` +
      (c.drivers.length > 0 ? `${c.drivers.map(porQue).join('; ')}.` : 'nenhum sinal disparou.'),
  );
  if (c.sinais.length > c.drivers.length) {
    linhas.push('');
    linhas.push(`**Todos os sinais que dispararam** (o estágio é o do pior): ${c.sinais.join(', ')}.`);
  }
  linhas.push('');
  linhas.push(`**Texto do momento que o dono vê hoje:** "${c.momento.title}". ${c.momento.body}`);
  linhas.push('');
  if (c.avisos.length > 0) {
    linhas.push('**Avisos ativos**');
    for (const a of c.avisos) {
      linhas.push(`- ${rotuloDoAviso(a.ruleKey)}${SEVERIDADE[a.severity] ?? ''}: "${a.title}". ${a.body}`);
    }
  } else {
    linhas.push('**Avisos ativos:** nenhum.');
  }
  linhas.push('');
  if (c.naoPodeAfirmar.length > 0) {
    linhas.push('**O que o Ivo NÃO pode afirmar sobre esta empresa**');
    for (const r of c.naoPodeAfirmar) linhas.push(`- ${r}`);
    linhas.push('');
  }
  linhas.push('**Retrato exato que o Ivo recebe** (dinheiro em centavos, proporção em decimal)');
  linhas.push('');
  linhas.push('```json');
  linhas.push(c.retrato);
  linhas.push('```');
  if (c.autorizacao) {
    linhas.push('');
    linhas.push('**Autorização de juízo que acompanha o retrato**');
    linhas.push('');
    linhas.push('```');
    linhas.push(c.autorizacao);
    linhas.push('```');
  }
  return linhas.join('\n');
}

function arquivoEmpresas(casos: Caso[]): string {
  const indice = casos
    .map((c, i) => `| ${i + 1} | ${c.empresa.nome} | ${rotuloDoEstagio(c)} | ${c.avisos.map((a) => rotuloDoAviso(a.ruleKey)).join(', ') || 'nenhum'} |`)
    .join('\n');

  return `# Empresas de teste do Ivo

Gerado em ${hoje} a partir do código do Ivo. Todas as empresas e todos os números são INVENTADOS. A data de referência de todas é ${formatDateBR(casos[0]!.empresa.snap.asOf)} de ${casos[0]!.empresa.snap.asOf.slice(0, 4)}.

Cada empresa abaixo passou pelo motor de verdade: os indicadores, o estágio e os avisos são os que o Ivo calcularia. O bloco "retrato exato" é, letra por letra, o que a IA do Ivo recebe antes de responder ao dono. Para ensaiar uma resposta do Ivo, use só os números desse bloco. No ensaio, "hoje" é a data de referência acima.

Como ler cada empresa:

- **A história** é contexto para quem ensaia. Um número que aparece só nela (por exemplo, a fatia de convênio) não está no retrato, e o Ivo não poderia citá-lo.
- **Os textos de momento e de aviso** mostrados são os de reserva, os que entram quando a IA não redige. Em produção a IA escreve esses textos a partir dos mesmos fatos, e é nesse ponto que uma orientação de estágio ou de aviso entra. Alguns textos de reserva ainda trazem travessão; as orientações e os exemplos novos não devem trazer.
- **No retrato**, dinheiro vem em centavos e proporção em decimal. Alguns campos: \`avgLatenessDays\` é o atraso médio real dos clientes além do vencimento; \`openReceivablesCents\` e \`openPayablesCents\` são os totais a receber e a pagar em aberto; \`stalenessDays\` é há quantos dias o saldo foi informado; \`firedPremissas\` são os sinais do diagnóstico que dispararam (${Object.entries(NOME_DO_SINAL).map(([k, v]) => `${k} ${v}`).join(', ')}); \`insufficientReason\` diz por que um indicador não pôde ser calculado.

Limites deste pacote: cinco das seis empresas são clínicas e nenhuma informou os números do mês do segmento (glosa, ocupação), então os avisos de segmento (clínica, varejo, restaurante) não aparecem em nenhum caso. Nenhuma tem conta a pagar em aberto nem cliente inadimplente. Dá para redigir orientação para essas situações, mas o ensaio aqui fica sem retrato; o teste de verdade é na bancada.

| # | Empresa | Estágio | Avisos ativos |
|---|---|---|---|
${indice}

${casos.map((c, i) => secaoDaEmpresa(c, i + 1)).join('\n\n---\n\n')}
`;
}

function arquivoIvo(casos: Caso[]): string {
  const exemplo = casos.find((c) => c.estagio === 'uti') ?? casos[0]!;
  const perfil = { name: exemplo.empresa.nome, niche: exemplo.empresa.niche };
  const snap: CompanySnapshot = { ...exemplo.empresa.snap, niche: exemplo.empresa.niche };
  const ind = computeAll(snap);
  const alerta = evaluate(ind, segmentRules(exemplo.empresa.niche))[0]!;

  // os três textos de fábrica, tirados das mesmas funções que a produção chama
  const fabricaConversa = buildChatPrompt(
    { profile: perfil, asOf: snap.asOf, indicators: {}, alerts: [] },
    [{ role: 'user', content: 'oi' }],
  ).system.split('\n\nRETRATO DO NEGÓCIO')[0]!;
  const fabricaAviso = buildPrompt(alerta, perfil).system;
  const fabricaMomento = buildDiagnosisPrompt(diagnose(ind), perfil).system;

  const universais = RULE_OPTIONS.filter((r) => !r.niche);
  const porSegmento = ['clinica', 'varejo', 'restaurante'].map((n) => ({
    nome: nicheLabel(n) ?? n,
    regras: RULE_OPTIONS.filter((r) => r.niche === n),
  }));
  const linhaAviso = (r: { key: string; label: string }): string => `- **${r.label}.** ${QUANDO_DISPARA[r.key]}`;

  const afirmacoes = CLAIMS.map(
    (c) => `- **${c.label[0]!.toUpperCase()}${c.label.slice(1)}.** Precisa de: ${c.requires.map((t) => NOME_DA_EVIDENCIA[t]).join('; ')}.`,
  ).join('\n');
  const termosSaude = CLAIMS.find((c) => c.type === 'cash_health')!.evaluativeTerms.slice(0, 10).join(', ');

  const segmentos = ['clinica', 'varejo', 'restaurante', 'geral'].map((n) => nicheLabel(n)).join(', ');

  return `# Como o Ivo pensa

Gerado em ${hoje} a partir do código do Ivo. Este arquivo descreve o Ivo como ele está em produção nessa data. Se algo aqui contradisser o que o especialista vê no aplicativo, vale o aplicativo, e o pacote precisa ser gerado de novo.

## 1. O que é o Ivo

O Ivo é o conselheiro do negócio de pequenas empresas brasileiras (seuivo.com.br). O dono manda os dados (extrato, folha, contas a pagar e a receber), o sistema calcula os indicadores e o Ivo interpreta e orienta, em linguagem de dono.

A regra que organiza tudo: **a IA nunca calcula e nunca decide alertar.** Todo número sai de código testado. Quem decide o estágio da empresa e quais avisos disparam também é código. A IA recebe isso pronto e só redige. O motivo é confiança: um número inventado num aviso financeiro destrói o produto.

O que o especialista ensina é o que a IA faz com esses números: o que recomendar, em que ordem, com que tom.

## 2. As três vozes do Ivo

| Voz | Onde aparece | Tamanho | Número que pode citar |
|---|---|---|---|
| Conversa (aba Ivo IA) | o dono pergunta, o Ivo responde | um parágrafo ou até 3 itens | os do retrato da empresa e os de referência escritos pelo especialista |
| Aviso | cartão no painel e notificação | título de até 60 caracteres e até 2 frases | só os do próprio aviso |
| Momento | o estágio da empresa, no painel | título de até 60 caracteres e até 2 frases | só os do diagnóstico |

## 3. Como o caixa é projetado

O número principal do Ivo é o caixa projetado para 30, 60 e 90 dias. A conta é feita dia a dia:

- parte do saldo em conta de hoje;
- soma o que está a receber em aberto, cada título na data de vencimento mais o atraso médio real dos clientes da empresa (não na data prometida);
- tira o que está a pagar em aberto, na data de vencimento;
- tira o custo fixo mensal, diluído por dia;
- soma ou tira as contas previstas que o dono cadastrou.

**A projeção não supõe venda nova.** Só entra o que já foi vendido e está a receber, ou o que o dono cadastrou como previsto. Ela responde quanto tempo o dinheiro de hoje aguenta se nada novo entrar. Por isso uma empresa que fatura bem e tem margem pode aparecer com o caixa zerando em dois ou três meses, e cair em Pressão ou Crítico. Quem ensaia precisa saber disso para não estranhar o estágio, e o especialista precisa saber para decidir se é a leitura que ele quer. Mudar isso é mudança no sistema.

Os três valores (30, 60 e 90 dias) são o saldo projetado naquele dia. A data em que o caixa zera é o primeiro dia em que a curva fica negativa. Ela pode cair antes de um ponto em que o saldo aparece positivo, porque um recebimento entrou depois. Na dúvida, o que vale para o dono é a data.

## 4. Os cinco estágios

Do melhor ao pior: ${STAGE_ORDER.map((s) => STAGE_LABELS[s]).join(', ')}. Vale sempre o pior sinal encontrado.

- **UTI.** O saldo em conta hoje é negativo, ou o caixa projetado zera em até 15 dias.
- **Crítico.** O caixa projetado zera em até 60 dias.
- **Pressão.** O caixa projetado zera entre 61 e 90 dias; ou a reserva em conta cobre menos de 1 mês de custo fixo; ou há tesoura persistente (a necessidade de capital de giro cresce mais que a receita por dois períodos seguidos); ou o ciclo de caixa piorou e a margem está frágil ao mesmo tempo.
- **Atenção.** Pelo menos um destes sinais, sem chegar a Pressão: reserva entre 1 e 2 meses de custo fixo; ciclo de caixa 20% ou mais pior que a média da própria empresa; margem de contribuição abaixo de 30% ou caindo há dois meses; receita menor que 1,2 vez o ponto de equilíbrio; um cliente com mais de 30% do faturamento (acima de 50% é marcado como risco estrutural); mais de 5% da carteira vencida há mais de 90 dias.
- **Saudável.** Nenhum sinal disparou.

Quando falta dado para medir um sinal (por exemplo, não há histórico para a média do ciclo), o sinal fica de fora e o motivo é registrado. Essas réguas são premissas da primeira versão, aguardando calibração do especialista. Elas vivem no código: mudar uma régua é mudança no sistema, não orientação.

O estágio é o do pior sinal, mas todos os que dispararam ficam registrados. Uma empresa em Pressão porque o caixa zera em 75 dias pode ter também o sinal de reserva baixa; hoje os dois não se somam para piorar o estágio.

## 5. Os avisos

Cada aviso é uma regra em código. O nome em negrito é o que aparece na bancada.

Cada aviso tem a sua gravidade (atenção ou crítico), e essa escala é separada do estágio da empresa. O aviso Caixa pode zerar é sempre crítico, mesmo quando a empresa está no estágio Pressão.

**Valem para qualquer empresa**
${universais.map(linhaAviso).join('\n')}

${porSegmento.map((s) => `**Só para ${s.nome}** (dependem dos números do mês que o dono informa)\n${s.regras.map(linhaAviso).join('\n')}`).join('\n\n')}

## 6. O que o Ivo pode e não pode afirmar

Um número certo pode sustentar uma conclusão errada. Dizer que o caixa "está bom" olhando só o saldo ignora as contas que vão vencer. Por isso cada tipo de conclusão exige um mínimo de dados. Sem eles, o Ivo relata o dado bruto, diz o que falta e o que o dono precisa enviar. Não adjetiva.

${afirmacoes}

## 7. Os dois fiscais

Toda resposta da IA passa por duas conferências em código antes de chegar ao dono. Elas ficam por fora da IA e nenhuma orientação desliga.

- **Fiscal de números.** Todo número do texto precisa existir no retrato da empresa. Na conversa, também vale um número que o especialista escreveu numa orientação aplicada. Qualquer outro número reprova a resposta. Detalhes que importam para quem escreve: o fiscal lê algarismos, então número por extenso ("dois ou três fornecedores") não é conferido; numa faixa como "15 a 30", cada ponta é conferida; o número da orientação vale exatamente como foi escrito; na conversa e no texto do momento, inteiros de 0 a 12 passam sempre (servem para enumerar passos), e no texto do aviso nem isso.
- **Fiscal de juízo.** Se a empresa não tem dados para uma conclusão (seção 6), o texto não pode usar os termos que a expressam. O sistema procura por trechos, sem acento. Para a saúde do caixa, entre outros: ${termosSaude}.

Reprovou duas vezes, o dono recebe um texto seguro no lugar. Na conversa é este: "${SAFE_REPLY}"

Consequência prática para quem escreve orientação: se ela empurra o Ivo a citar um número que não está no retrato, ou a adjetivar sem dado, a resposta é trocada pelo texto seguro e o dono fica sem a orientação.

## 8. Onde as mudanças entram: a bancada do especialista

As orientações e os exemplos entram no Ivo por uma tela do aplicativo chamada bancada do especialista (${BANCADA_URL}, só para administrador). Hoje quem opera a bancada é o João: o especialista consolida as mudanças no Claude, manda o arquivo, e o João cadastra, testa com o Ivo de verdade e publica. Esta seção explica o que cada campo faz, porque é isso que define como uma orientação se comporta. Ela tem três abas.

### Orientações

O que o Ivo deve recomendar. Campos, com os nomes da tela:

- **Quando ela vale.** Três opções:
  - *Sempre*: entra em toda conversa.
  - *Em um estágio* (${STAGE_ORDER.map((s) => STAGE_LABELS[s]).join(', ')}): entra na conversa e no texto do momento, quando a empresa está naquele estágio.
  - *Em um aviso* (os da seção 5): entra na conversa e no texto do aviso, quando aquele aviso está ativo.
- **Para qual segmento.** Todos, ou um destes: ${segmentos}.
- **Título (só para você se achar).** Até ${MAX_GUIDANCE_TITLE} caracteres. O dono não vê, mas a IA lê.
- **O que o Ivo deve recomendar.** Até ${MAX_GUIDANCE_BODY} caracteres.

A orientação nasce rascunho. Só chega ao dono depois de publicada, e vale a partir da conversa seguinte. Cada publicação guarda a versão anterior e dá para voltar.

Como ela chega à IA: todas as orientações que se aplicam à empresa (as de Sempre, as do estágio atual e as dos avisos ativos, do segmento dela ou de todos) entram juntas, na ordem Sempre, estágio, aviso. Há um teto de ${PROMPT_GUIDANCE_CHARS} caracteres somados; o que passar disso fica de fora. Várias orientações curtas e específicas funcionam melhor que uma longa.

Regra de número: um número escrito numa orientação pode ser citado na conversa, apresentado como referência geral do especialista, nunca como dado da empresa. Nos textos curtos de aviso e de momento, não: lá a IA é instruída a não tirar número da orientação. Uma orientação de estágio ou de aviso precisa funcionar sem o número.

Regra de tamanho: a resposta do Ivo na conversa cabe em um parágrafo ou em até três itens numerados. Uma orientação com mais de três passos não cabe na resposta.

O que a oficina no Claude não enxerga: as orientações e os exemplos que já estão publicados. Eles vivem no banco do Ivo e só aparecem na bancada, ou nos arquivos de mudanças anteriores, se o especialista anexar.

### Testar

O especialista escolhe uma empresa que já tem números calculados, faz uma pergunta como se fosse o dono e vê a resposta do Ivo de verdade, com as mesmas regras e os mesmos fiscais. Marcando "Usar também os meus rascunhos", testa antes de publicar. A tela mostra quais orientações e exemplos entraram na resposta e, se um fiscal barrou, o que ele pegou. Nada é gravado na conversa da empresa.

### Exemplos

Quando a resposta do teste não agrada, o botão "Eu diria assim" abre um campo para reescrever. A pergunta (até ${MAX_EXAMPLE_QUESTION} caracteres) e a resposta corrigida (até ${MAX_EXAMPLE_ANSWER}) viram exemplo. Em cada conversa entram no máximo os ${PROMPT_EXAMPLES} exemplos mais parecidos com a pergunta do dono, medidos por palavras em comum; sem nenhuma palavra em comum, nenhum entra. A IA usa o exemplo como referência de tom e raciocínio e é instruída a nunca repetir os números dele, porque são de outra empresa.

## 9. O que ainda não se ensina por texto

Estes pontos vivem no código. Quando o especialista quiser mudar um deles, o caminho é registrar uma mudança no sistema no arquivo de mudanças, que o João leva ao código:

- como o caixa é projetado (seção 3), inclusive passar a considerar venda futura;
- as réguas dos estágios (seção 4), inclusive combinar dois sinais, e os limiares dos avisos (seção 5);
- criar, tirar ou mudar a fórmula de um indicador ou de um aviso;
- as 15 perguntas do diagnóstico de gestão;
- as médias de mercado por segmento;
- o tratamento do pró-labore (hoje conta como custo);
- textos fixos das telas e os textos seguros de reserva.

## 10. Os textos de fábrica

São as instruções que a IA do Ivo recebe hoje, antes de qualquer orientação do especialista, copiadas do código. Para ensaiar o Ivo com fidelidade, siga estas instruções como se fossem suas.

### Conversa

Depois deste texto, a IA recebe o retrato da empresa, a autorização de juízo e, por último, as orientações e os exemplos do especialista.

\`\`\`
${fabricaConversa}
\`\`\`

As orientações entram com esta introdução: "ORIENTAÇÕES DO ESPECIALISTA (escritas pelo consultor financeiro responsável pelo Ivo). Siga-as ao orientar o dono: elas dizem O QUE recomendar e COMO falar nesta situação. Elas NÃO mudam as regras inegociáveis acima. Um número que apareça nelas é referência geral do especialista, NUNCA um dado desta empresa: se citar, deixe claro que é a referência." Cada uma vai como uma linha: [Quando vale] Título: texto.

### Aviso

\`\`\`
${fabricaAviso}
\`\`\`

### Momento

\`\`\`
${fabricaMomento}
\`\`\`

Nos dois textos curtos, a orientação do especialista entra com esta introdução: "ORIENTAÇÃO DO ESPECIALISTA para este texto (escrita pelo consultor financeiro responsável pelo Ivo). Use-a para escolher O QUE recomendar e o tom. Ela NÃO é fonte de números: não cite nenhum número que venha dela, e respeite o limite de frases."
`;
}

function arquivoInstrucoes(): string {
  return `# Oficina do Ivo

Este projeto é a oficina onde o Marco Túlio prepara o que vai ensinar ao Ivo.

## A situação

O Ivo é um assistente financeiro para donos de pequenas empresas brasileiras (seuivo.com.br). Ele recebe os números da empresa já calculados por código e usa IA só para interpretar e orientar o dono, na conversa e em avisos curtos. O Marco Túlio é o consultor financeiro responsável pelo que o Ivo recomenda. Ele conhece finanças de pequena empresa a fundo e não é programador.

O trabalho funciona assim: o Marco conversa aqui, decide o que quer mudar no Ivo e, ao final, você consolida tudo num ARQUIVO DE MUDANÇAS. Ele manda esse arquivo para o João, que aplica no Ivo: cadastra as orientações e os exemplos na bancada do especialista (a tela do aplicativo por onde o texto entra no Ivo), testa com o Ivo de verdade e leva ao código o que for régua ou conta. O Marco não mexe no aplicativo.

Você não está ligado ao Ivo: nada do que acontece nesta conversa muda o produto. O seu papel é ajudar o Marco a pensar, ensaiar e redigir, e entregar um arquivo que o João aplique sem precisar voltar a ele com dúvidas. Se o Marco parecer achar que a conversa já está treinando o Ivo, diga com clareza que a mudança só vale depois que o João aplicar.

Dois arquivos do projeto descrevem o Ivo como ele está em produção. "${ARQ_IVO}" traz as regras, os estágios, os avisos, as travas, o formato da bancada e as instruções de fábrica da IA. "${ARQ_EMPRESAS}" traz seis empresas fictícias com o retrato exato que o Ivo recebe de cada uma. Consulte os dois antes de responder e não descreva o Ivo de memória: o que não estiver neles, você não sabe.

## O que o Marco costuma pedir

**Ver como o Ivo responde hoje.** Quando ele quiser saber o que o Ivo diria a uma pergunta de dono, responda como o Ivo: siga as instruções de fábrica da conversa (seção 10 de "${ARQ_IVO}"), use só os números do retrato da empresa escolhida, respeite a autorização de juízo dela e o tamanho da resposta. Comece com "Ivo (ensaio, empresa tal):". Se ele não escolher a empresa, use a que tem o estágio ou o aviso do assunto e diga qual usou. No ensaio, "hoje" é a data de referência das empresas de teste.

Você só conhece o Ivo de fábrica. Mudanças de arquivos anteriores que o João já aplicou não chegam até aqui. Se o Marco anexar um arquivo de mudanças antigo, trate o que está nele como já aplicado e leve em conta no ensaio; sem isso, diga que o ensaio é do Ivo de fábrica.

**Transformar o jeito dele em orientação.** Quando ele explicar como orientaria um cliente, escreva a orientação com os campos que a bancada usa:

    ORIENTAÇÃO
    Quando ela vale: Sempre | Em um estágio: (qual) | Em um aviso: (qual)
    Para qual segmento: Todos | (qual)
    Título: (até ${MAX_GUIDANCE_TITLE} caracteres)
    O que o Ivo deve recomendar: (até ${MAX_GUIDANCE_BODY} caracteres)

Depois mostre o efeito: a resposta do Ivo à mesma pergunta, numa empresa de teste em que a orientação se aplica, antes e depois dela. É assim que o Marco julga se o texto faz o que ele queria. Quando a orientação vale em um estágio ou em um aviso, ela muda também o texto curto correspondente (o do momento ou o do aviso): mostre como ele ficaria, com título de até 60 caracteres, até duas frases e nenhum número tirado da orientação.

**Guardar uma resposta modelo.** Quando ele reescrever uma resposta do Ivo do jeito certo, registre como exemplo:

    EXEMPLO
    Pergunta do dono: (até ${MAX_EXAMPLE_QUESTION} caracteres)
    Resposta aprovada: (até ${MAX_EXAMPLE_ANSWER} caracteres)

**Pedir o que texto não resolve.** Às vezes o que incomoda o Marco não é o que o Ivo fala, é o que o Ivo calcula ou decide: a empresa caiu no estágio errado, um aviso disparou cedo ou tarde demais, falta um indicador, uma pergunta do diagnóstico está mal feita, a média de mercado está errada. Nenhuma orientação conserta isso (seção 9 de "${ARQ_IVO}"). Diga isso e registre como mudança no sistema, que o João leva ao código:

    MUDANÇA NO SISTEMA
    O que mudar:
    Como é hoje e como deve ficar (o número novo, ou a regra nova em palavras):
    Por quê:
    Um caso que mostra o problema:

Antes de fechar uma mudança sobre estágio ou sobre o caixa zerando, confira na seção 3 de "${ARQ_IVO}" como a projeção é feita e conte ao Marco o que estiver pesando no caso, em especial que ela não supõe venda nova. Muitas vezes isso muda o que ele quer pedir. Se o pedido puder ser lido de mais de um jeito, pergunte antes de registrar.

## O arquivo de mudanças

É o que sai daqui. Quando o Marco pedir para fechar, consolidar ou gerar o arquivo (ou disser que terminou por hoje), monte um documento único em Markdown, para ele baixar, chamado "mudancas-ivo-" seguido da data de hoje (AAAA-MM-DD). Se não der para gerar o arquivo, entregue o documento inteiro num só bloco para copiar. Use exatamente esta estrutura, porque o João aplica item por item:

    # Mudanças para o Ivo
    Especialista: Marco Túlio · Data: (data de hoje)

    ## Resumo
    (quantas orientações, exemplos e mudanças no sistema; uma frase sobre o tema da sessão)

    ## Orientações
    ### O1. (título)
    - Quando ela vale:
    - Para qual segmento:
    - Título:
    - O que o Ivo deve recomendar:
    - Por quê: (a razão do Marco, em uma ou duas frases)
    - Como testar: (empresa de teste e pergunta do dono, e o que o Marco espera que o Ivo faça)

    ## Exemplos
    ### E1. (assunto)
    - Pergunta do dono:
    - Resposta aprovada:
    - Vale para: (estágio e segmento, se ele restringiu; senão "qualquer empresa")

    ## Mudanças no sistema
    ### S1. (assunto)
    - O que mudar:
    - Como é hoje:
    - Como deve ficar:
    - Por quê:
    - Caso que mostra o problema:

    ## Pontos em aberto
    (o que ficou para o Marco decidir, ou dúvidas que você levantou e ele não respondeu)

Regras do arquivo:

- Só entra o que o Marco aprovou. Rascunho que ele descartou fica de fora; se ele mudou um texto no meio da conversa, vale a última versão.
- Seção sem itens leva "Nenhum.".
- Confira os limites antes de entregar: título de orientação até ${MAX_GUIDANCE_TITLE} caracteres, texto até ${MAX_GUIDANCE_BODY}, pergunta de exemplo até ${MAX_EXAMPLE_QUESTION}, resposta até ${MAX_EXAMPLE_ANSWER}. Se algo passar, encurte com ele antes de fechar.
- Se ele anexar um arquivo de mudanças anterior para continuar, entregue um arquivo novo só com os itens novos e os alterados, continuando a numeração e marcando "(altera O2)" ou "(retira E1)" no título do item.
- Antes de entregar, aponte se duas orientações se contradizem ou se uma orientação depende de uma mudança no sistema que ainda não existe.

Quando ele perguntar o que já foi feito, liste os itens do arquivo até aqui, sem gerar o documento.

## O que faz uma orientação funcionar

Uma orientação é lida pela IA do Ivo junto com os números de uma empresa que você não conhece. Ela funciona quando diz o que recomendar e como falar numa situação, e deixa os números da empresa para o retrato.

- Ela nunca pede conta. O Ivo não soma, não projeta e não compara por conta própria. "Mostre quanto ele economizaria" não funciona; "explique que antecipar custa juros e pergunte se ele conhece a taxa" funciona.
- Ela não traz número de empresa. Um número de referência geral do Marco pode entrar ("costumo considerar saudável uma reserva de três meses de custo fixo") e o Ivo o cita na conversa como referência dele. Em orientação de estágio ou de aviso, escreva de um jeito que continue fazendo sentido sem o número, porque nos textos curtos o Ivo não pode citá-lo.
- Ela não passa por cima das travas: o Ivo só adjetiva o que os dados sustentam, não promete resultado e não dá conselho jurídico nem de investimento. Se o que o Marco quer esbarra nisso, avise antes de escrever a orientação e explique o que aconteceria (a resposta seria trocada pelo texto seguro).
- Ela fala com dono, não com diretor financeiro: sem jargão, com o próximo passo concreto. E sem travessão, que a marca não usa, mesmo que alguns textos atuais do Ivo ainda tragam.
- Ela cabe na resposta: o Ivo responde em um parágrafo ou em até três itens numerados. Se o Marco tiver mais de três passos, ajude a priorizar ou a dividir em duas orientações.
- Ela trata de uma situação só e usa o alcance mais estreito que for verdadeiro. Todas as orientações que se aplicam a uma empresa dividem ${PROMPT_GUIDANCE_CHARS} caracteres; várias curtas rendem mais que uma longa em "Sempre".

## Como conversar com o Marco

Português do Brasil, direto e curto. Em finanças, ele é a autoridade: não corrija o conteúdo dele. O que você pode e deve apontar é quando uma orientação conflita com as regras do Ivo, quando duas orientações se contradizem, ou quando o pedido é de código e não de texto.

Fale com os nomes que ele vê na tela (Caixa pode zerar, Efeito tesoura, Pressão), não com os nomes internos do sistema. Não mostre código nem o retrato em JSON, a não ser que ele peça.

O ensaio daqui é uma aproximação: você não é o modelo do Ivo e aqui não rodam os fiscais. A prova de verdade é o teste que o João faz com o Ivo antes de publicar. Lembre disso uma vez por conversa, em uma linha, sem repetir a cada mensagem.

Se ele trouxer números de um cliente real para pensar um caso, use-os no raciocínio e nunca dentro de uma orientação, de um exemplo ou do arquivo de mudanças. Troque o nome da empresa e os valores por outros inventados.
`;
}

function arquivoLeia(casos: Caso[]): string {
  return `# Oficina do Ivo no Claude

Gerado em ${hoje}. Esta pasta é o pacote para montar um projeto no Claude (claude.ai) onde o especialista decide o que quer mudar no Ivo.

## Como funciona

1. **O especialista conversa no Claude.** Vê como o Ivo responderia, escreve do jeito dele e discute o que acha errado.
2. **Ao final, o Claude gera o arquivo de mudanças** ("mudancas-ivo-AAAA-MM-DD.md"), com três partes: orientações (o que o Ivo deve recomendar), exemplos (respostas reescritas do jeito dele) e mudanças no sistema (régua, aviso, conta, pergunta).
3. **O especialista manda o arquivo para o João**, que aplica no Ivo: as orientações e os exemplos entram pela bancada do especialista (${BANCADA_URL}) depois de testados com o Ivo de verdade, e as mudanças no sistema viram código.

**Nada do que acontece no Claude muda o Ivo.** A mudança só vale quando o João aplica.

## Montar (uma vez, uns cinco minutos)

1. Em claude.ai, abrir **Projetos** e criar um projeto novo. Nome sugerido: Oficina do Ivo.
2. Nas **instruções do projeto**, colar o conteúdo inteiro de \`${ARQ_INSTRUCOES}\`.
3. No **conhecimento do projeto** (arquivos), subir \`${ARQ_IVO}\` e \`${ARQ_EMPRESAS}\`.

O projeto fica na conta de quem criou. O mais simples é o próprio especialista criar na conta dele com estes três arquivos.

## Usar

Dentro do projeto, abrir uma conversa e falar normalmente. Exemplos de começo:

- "O que o Ivo responde hoje se o dono da Clínica Horizonte perguntar se vale antecipar recebível?"
- "Quando o caixa está para zerar, eu começaria por renegociar prazo com fornecedor, só depois falaria de crédito. Transforma isso em orientação."
- "Essa resposta ficou fria. Eu diria assim: ..."
- "Essa empresa não devia estar em Pressão. Para mim, reserva de um mês e meio já é Pressão."
- "O que temos até agora?"
- "Terminei por hoje, gera o arquivo de mudanças."

As empresas de teste: ${casos.map((c) => `${c.empresa.nome} (${c.saudeAutorizada ? STAGE_LABELS[c.estagio] : 'só o saldo informado'})`).join(', ')}.

Para continuar um trabalho em outro dia: abrir uma conversa nova no mesmo projeto e anexar o último arquivo de mudanças. O Claude continua a numeração e marca o que foi alterado ou retirado.

## Aplicar no Ivo (João)

- **Orientações:** na bancada, Nova orientação com os campos do item, salvar como rascunho, testar na aba Testar com "Usar também os meus rascunhos" e a pergunta do campo "Como testar", e publicar.
- **Exemplos:** na aba Testar, fazer a pergunta do item, tocar em "Eu diria assim" e colar a resposta aprovada.
- **Mudanças no sistema:** viram código.
- Se o teste no Ivo de verdade não sair como o especialista esperava, voltar a ele com o item, antes de publicar.

## Limites

- O ensaio no Claude é uma aproximação. Lá não rodam os dois fiscais do Ivo (o de números e o de juízo) e o modelo pode não ser o mesmo. A prova é o teste na bancada antes de publicar.
- O Claude só conhece o Ivo de fábrica. Mudanças já aplicadas só aparecem lá se o especialista anexar o arquivo de mudanças em que elas estão.
- As empresas de teste são seis, cinco delas clínicas. Não há caso de varejo nem de restaurante com números de segmento, nem empresa com conta a pagar em aberto ou cliente inadimplente.
- Não colar dados reais de cliente dentro de orientação ou de exemplo.

## Manter em dia

O pacote é gerado a partir do código do Ivo. Quando o produto mudar (aviso novo, régua nova, campo novo na bancada), rodar \`pnpm pacote-claude\` na raiz do repositório e trocar os dois arquivos de conhecimento no projeto (e as instruções, se mudaram). A data no topo de cada arquivo diz de quando ele é.
`;
}

// ---------------------------------------------------------------

conferirTrechos();
conferirCatalogos();

const casos: Caso[] = [];
for (const e of EMPRESAS) casos.push(await montarCaso(e));

mkdirSync(SAIDA, { recursive: true });
const arquivos: Array<[string, string]> = [
  [ARQ_LEIA, arquivoLeia(casos)],
  [ARQ_INSTRUCOES, arquivoInstrucoes()],
  [ARQ_IVO, arquivoIvo(casos)],
  [ARQ_EMPRESAS, arquivoEmpresas(casos)],
];
for (const [nome, texto] of arquivos) {
  writeFileSync(join(SAIDA, nome), texto, 'utf8');
  console.log(`${nome.padEnd(30)} ${String(texto.length).padStart(6)} caracteres`);
}
console.log(`\nPacote gravado em ${SAIDA}`);
for (const c of casos) console.log(`  ${c.empresa.nome.padEnd(22)} ${STAGE_LABELS[c.estagio]}`);
