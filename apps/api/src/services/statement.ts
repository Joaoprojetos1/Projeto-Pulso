/**
 * Guarda um extrato JÁ LIDO na conta da empresa e recalcula o painel.
 *
 * Um caminho só para todos os canais: o arquivo que chega pelo aplicativo e o que
 * chega pelo WhatsApp passam pela mesma conferência de repetidos e pela mesma
 * gravação. Quem lê o arquivo é o parser; quem faz conta de negócio é o core.
 */

import type { AlertWriterModel } from '../ai/writer';
import type { Sql } from '../db';
import type { CompanyRow } from '../http';
import type { BankStatementResult, Entry } from '../parsers/types';
import type { PushSender } from '../push';
import { saoPauloToday } from '../quota';
import { computeAndStore } from '../routes/snapshots';

/** Mesmo lançamento = mesmo dia, mesmo sentido, mesmo valor. */
const chave = (dia: string, kind: string, cents: number) => `${dia}|${kind}|${cents}`;

/**
 * Extratos que se SOBREPÕEM (julho e depois julho a agosto; ou o PDF e o OFX do
 * mesmo mês) trazem os mesmos lançamentos, e contá-los de novo dobraria a
 * receita. Tira os que já estão guardados, contando repetições: três Pix iguais
 * no dia continuam sendo três.
 *
 * Duas contas de bancos diferentes podem ter um valor igual no mesmo dia. Por
 * isso só descarta quando a maioria dos lançamentos dos dias em comum coincide:
 * aí é a mesma conta.
 */
async function semRepetidos(tx: Sql, companyId: string, novos: Entry[]): Promise<Entry[]> {
  const dia = (e: Entry) => e.settledOn ?? e.issuedOn;
  const dias = [...new Set(novos.map(dia))];
  if (dias.length === 0) return novos;
  const guardados = await tx`
    SELECT e.settled_on::text AS dia, e.kind::text AS kind, e.amount_cents::bigint AS cents, count(*)::int AS n
    FROM entries e JOIN imports i ON i.id = e.import_id
    WHERE e.company_id = ${companyId} AND i.doc_type = 'bank_statement' AND e.settled_on::text IN ${tx(dias)}
    GROUP BY 1, 2, 3`;
  if (guardados.length === 0) return novos;

  const sobra = new Map<string, number>();
  const diasGuardados = new Set<string>();
  let totalGuardado = 0;
  for (const g of guardados) {
    sobra.set(chave(g.dia as string, g.kind as string, Number(g.cents)), g.n as number);
    diasGuardados.add(g.dia as string);
    totalGuardado += g.n as number;
  }
  const emComum = novos.filter((e) => diasGuardados.has(dia(e))).length;
  const ineditos: Entry[] = [];
  for (const e of novos) {
    const k = chave(dia(e), e.kind, e.amountCents);
    const n = sobra.get(k) ?? 0;
    if (n > 0) sobra.set(k, n - 1);
    else ineditos.push(e);
  }
  const repetidos = novos.length - ineditos.length;
  return repetidos > Math.min(emComum, totalGuardado) * 0.6 ? ineditos : novos;
}

export interface StatementFile {
  filename: string;
  /** sha256 do arquivo: o mesmo arquivo não entra duas vezes */
  fileHash: string;
  result: Pick<BankStatementResult, 'entries' | 'balances'> & {
    meta: Pick<BankStatementResult['meta'], 'source' | 'period'>;
  };
}

export interface StatementDeps {
  alertWriter: AlertWriterModel | null;
  pushSender: PushSender | null;
  log: Parameters<typeof computeAndStore>[5];
}

export async function saveStatement(sql: Sql, company: CompanyRow, file: StatementFile, deps: StatementDeps) {
  const { result } = file;
  // amount_cents tem CHECK > 0 no schema: descarta lançamentos de valor zero
  const entries = result.entries.filter((e) => e.amountCents > 0);
  const today = saoPauloToday();
  const datas = entries.map((e) => e.settledOn ?? e.issuedOn).filter(Boolean).sort();
  const periodStart = result.meta.period?.from ?? datas[0] ?? today;
  const periodEnd = result.meta.period?.to ?? datas[datas.length - 1] ?? today;

  let repetidos = 0;
  await sql.begin(async (tx) => {
    const ineditos = await semRepetidos(tx as unknown as Sql, company.id, entries);
    repetidos = entries.length - ineditos.length;
    const [imp] = await tx`
      INSERT INTO imports (company_id, source, period_start, period_end, file_hash, row_count, doc_type, filename, status)
      VALUES (${company.id}, ${result.meta.source}, ${periodStart}, ${periodEnd}, ${file.fileHash}, ${ineditos.length}, 'bank_statement', ${file.filename}, 'processed')
      RETURNING id`;
    if (ineditos.length > 0) {
      const rows = ineditos.map((e) => ({
        company_id: company.id,
        import_id: imp!.id as string,
        kind: e.kind,
        amount_cents: e.amountCents,
        issued_on: e.issuedOn,
        due_on: e.dueOn,
        settled_on: e.settledOn ?? null,
        counterparty: e.counterparty ?? null,
        category: e.category ?? null,
        cost_type: e.costType ?? null,
        external_id: e.id,
      }));
      await tx`INSERT INTO entries ${tx(rows)}`;
    }
    for (const b of result.balances) {
      await tx`
        INSERT INTO cash_balances (company_id, observed_on, balance_cents)
        VALUES (${company.id}, ${b.observedOn}, ${b.balanceCents})
        ON CONFLICT (company_id, observed_on) DO UPDATE SET balance_cents = EXCLUDED.balance_cents`;
    }
  });

  // recalcula na data mais recente que temos saldo (o "hoje" do extrato)
  const asOf =
    result.balances.length > 0
      ? result.balances.map((b) => b.observedOn).sort().at(-1)!
      : periodEnd;
  await computeAndStore(sql, company, asOf, deps.alertWriter, deps.pushSender, deps.log);

  return {
    rowsImported: entries.length - repetidos,
    rowsRepeated: repetidos,
    period: { from: periodStart, to: periodEnd },
  };
}
