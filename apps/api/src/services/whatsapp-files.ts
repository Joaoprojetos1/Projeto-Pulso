/**
 * Extrato que chega pelo WhatsApp: o CÓDIGO lê, o Ivo conta o que leu e o DONO
 * confirma. Só depois do "sim" os lançamentos entram na conta, pelo mesmo caminho
 * do aplicativo (services/statement.ts). Nenhuma IA participa daqui.
 */

import { createHash } from 'node:crypto';

import { formatCentsBRL } from '../ai/format';
import type { Sql } from '../db';
import { findCompany } from '../http';
import { detectAndParseBankStatement } from '../parsers/detect';
import { ParseError } from '../parsers/types';
import { saveStatement, type StatementDeps, type StatementFile } from './statement';

/** Teto do arquivo cru pelo WhatsApp. Extrato é pequeno; isto é folga. */
export const MAX_FILE_BYTES = 15 * 1024 * 1024;
const VALE_HORAS = 24;

export interface ReceivedFile {
  filename: string;
  data: Buffer;
}

type Statement = StatementFile['result'];

export const FILE_TOO_BIG_REPLY = 'Esse arquivo é grande demais para mandar por aqui. Envie pelo aplicativo, na aba Dados.';
const UNREADABLE_REPLY = 'Não consegui abrir esse arquivo. Baixe o extrato de novo no site do banco e me mande.';
const OTHER_TYPES = 'Folha, maquininha e relatórios entram pelo aplicativo, na aba Dados.';
const DISCARDED_REPLY = 'Certo, não guardei nada.';

const dataBR = (iso: string) => iso.split('-').reverse().join('/');

/** Resumo do que foi lido, para o dono reconhecer o arquivo antes de confirmar. */
export function describeStatement({ entries, balances, meta }: Statement): string {
  const soma = (kind: string) =>
    entries.reduce((total, e) => (e.kind === kind ? total + e.amountCents : total), 0);
  const dias = entries.map((e) => e.settledOn ?? e.issuedOn).sort();
  const de = meta.period?.from ?? dias[0];
  const ate = meta.period?.to ?? dias.at(-1);
  const saldo = [...balances].sort((a, b) => a.observedOn.localeCompare(b.observedOn)).at(-1);
  return [
    de && ate ? `Li o extrato de ${dataBR(de)} a ${dataBR(ate)}.` : 'Li o extrato.',
    '',
    `Entrou: ${formatCentsBRL(soma('receivable'))}`,
    `Saiu: ${formatCentsBRL(soma('payable'))}`,
    ...(saldo ? [`Saldo em ${dataBR(saldo.observedOn)}: ${formatCentsBRL(saldo.balanceCents)}`] : []),
    '',
    'Está certo? Responda *sim* para eu guardar na sua conta, ou *não* para descartar.',
  ].join('\n');
}

/** Lê o arquivo e deixa a proposta esperando o dono. Devolve a mensagem para ele. */
export async function proposeFile(sql: Sql, companyId: string, file: ReceivedFile): Promise<string> {
  if (file.data.length === 0) return UNREADABLE_REPLY;
  if (file.data.length > MAX_FILE_BYTES) return FILE_TOO_BIG_REPLY;

  const fileHash = createHash('sha256').update(file.data).digest('hex');
  const [guardado] = await sql`
    SELECT 1 FROM imports
    WHERE company_id = ${companyId} AND file_hash = ${fileHash} AND status = 'processed'`;
  if (guardado) return 'Esse arquivo já está guardado na sua conta. Não precisa mandar de novo.';

  let lido;
  try {
    lido = await detectAndParseBankStatement(file.filename, file.data);
  } catch (e) {
    return e instanceof ParseError ? `${e.message}\n\n${OTHER_TYPES}` : UNREADABLE_REPLY;
  }
  if (lido.entries.length === 0 && lido.balances.length === 0) {
    return `Abri o arquivo, mas não achei nenhum movimento nele.\n\n${OTHER_TYPES}`;
  }

  const statement: Statement = {
    entries: lido.entries,
    balances: lido.balances,
    meta: { source: lido.meta.source, period: lido.meta.period },
  };
  await sql`DELETE FROM whatsapp_files WHERE expires_at < now()`;
  await sql`
    INSERT INTO whatsapp_files (company_id, filename, file_hash, statement, expires_at)
    VALUES (${companyId}, ${file.filename.slice(0, 200)}, ${fileHash}, ${sql.json(statement as never)},
            now() + make_interval(hours => ${VALE_HORAS}))
    ON CONFLICT (company_id, file_hash) DO UPDATE
      SET statement = EXCLUDED.statement, expires_at = EXCLUDED.expires_at`;
  return describeStatement(statement);
}

const SIM = new Set(['sim', 's', 'sim pode', 'pode', 'pode sim', 'pode guardar', 'guarda', 'guardar', 'confirmo', 'confere', 'esta certo', 'ta certo']);
const NAO = new Set(['nao', 'n', 'nao guarda', 'nao guardar', 'cancela', 'cancelar', 'descarta', 'descartar']);

/** Só resposta curta e inequívoca. "Sim, mas..." é conversa, não confirmação. */
export function readAnswer(text: string): 'sim' | 'nao' | null {
  const t = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return SIM.has(t) ? 'sim' : NAO.has(t) ? 'nao' : null;
}

/**
 * O dono respondeu ao que está esperando? Devolve a mensagem, ou null quando não
 * há arquivo pendente ou a mensagem não é um sim nem um não.
 */
export async function answerFile(
  sql: Sql,
  companyId: string,
  text: string,
  deps: StatementDeps,
): Promise<string | null> {
  const resposta = readAnswer(text);
  if (!resposta) return null;
  const pendentes = await sql`
    SELECT id, filename, file_hash, statement FROM whatsapp_files
    WHERE company_id = ${companyId} AND expires_at > now()
    ORDER BY received_at`;
  if (pendentes.length === 0) return null;

  if (resposta === 'nao') {
    await sql`DELETE FROM whatsapp_files WHERE company_id = ${companyId}`;
    return DISCARDED_REPLY;
  }

  const company = await findCompany(sql, companyId);
  if (!company) return null;
  let novos = 0;
  let repetidos = 0;
  for (const p of pendentes) {
    // o mesmo arquivo pode ter entrado pelo aplicativo enquanto esperava aqui; e
    // uma leitura que deu erro lá não pode impedir a que deu certo
    await sql`
      DELETE FROM imports
      WHERE company_id = ${companyId} AND file_hash = ${p.file_hash} AND status = 'error'`;
    const [jaEntrou] = await sql`
      SELECT 1 FROM imports WHERE company_id = ${companyId} AND file_hash = ${p.file_hash}`;
    if (!jaEntrou) {
      const r = await saveStatement(
        sql,
        company,
        { filename: p.filename as string, fileHash: p.file_hash as string, result: p.statement as Statement },
        deps,
      );
      novos += r.rowsImported;
      repetidos += r.rowsRepeated;
    }
    await sql`DELETE FROM whatsapp_files WHERE id = ${p.id}`;
  }
  if (novos === 0) return 'Esses movimentos já estavam na sua conta, então não contei de novo.';
  const lancamentos = novos === 1 ? '1 lançamento novo' : `${novos} lançamentos novos`;
  const aviso = repetidos > 0 ? ` Outros ${repetidos} já estavam lá e não contei de novo.` : '';
  return `Guardado: ${lancamentos}.${aviso} Seus números já estão atualizados. Quer saber como ficou o seu caixa?`;
}
