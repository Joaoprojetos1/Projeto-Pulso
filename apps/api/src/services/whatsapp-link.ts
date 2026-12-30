/**
 * Prova de posse do WhatsApp.
 *
 * O app mostra um código e o dono o ENVIA do próprio WhatsApp. Se o código certo
 * chega do número informado, o número é dele. Assim ninguém liga à própria conta
 * o telefone de outra pessoa, e o Ivo nunca precisa escrever primeiro para um
 * número que não o procurou.
 */

import { randomInt } from 'node:crypto';

import { phoneVariants } from '../channels/whatsapp';
import type { Sql } from '../db';

export const CODE_MINUTES = 15;
const MAX_ATTEMPTS = 5;

export const LINKED_REPLY =
  'Pronto, este WhatsApp está ligado à sua conta. Pode me perguntar sobre o seu negócio ou mandar o extrato do banco por aqui (OFX, Excel, CSV ou PDF).';
export const ALREADY_LINKED_REPLY = 'Este WhatsApp já está ligado à sua conta. Pode perguntar.';
export const WRONG_CODE_REPLY =
  'Esse código não confere ou já venceu. No aplicativo, em Conta, Ivo no WhatsApp, peça um código novo e me mande daqui.';

/** "IVO 482913", "ivo482913" ou só "482913". Qualquer outra coisa é conversa. */
export function readCode(text: string): { code: string; explicit: boolean } | null {
  const m = /^\s*(ivo[\s:.-]*)?(\d{6})[\s.!]*$/i.exec(text);
  return m ? { code: m[2]!, explicit: Boolean(m[1]) } : null;
}

/** Empresa dona deste telefone. Só vale vínculo com posse provada. */
export async function companyByPhone(sql: Sql, phone: string): Promise<string | null> {
  const [row] = await sql`
    SELECT company_id FROM whatsapp_contacts
    WHERE phone IN ${sql(phoneVariants(phone))} AND verified_at IS NOT NULL
    ORDER BY (phone = ${phone}) DESC
    LIMIT 1`;
  return (row?.company_id as string | undefined) ?? null;
}

/** Abre um código novo para a empresa (o anterior deixa de valer). */
export async function openCode(sql: Sql, companyId: string, phone: string): Promise<string> {
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  await sql`
    INSERT INTO whatsapp_links (company_id, phone, code, expires_at)
    VALUES (${companyId}, ${phone}, ${code}, now() + make_interval(mins => ${CODE_MINUTES}))
    ON CONFLICT (company_id) DO UPDATE
      SET phone = EXCLUDED.phone, code = EXCLUDED.code, attempts = 0, expires_at = EXCLUDED.expires_at`;
  return code;
}

/** Código ainda válido da empresa, para o app mostrar de novo. */
export async function openLink(sql: Sql, companyId: string): Promise<{ phone: string; code: string } | null> {
  const [row] = await sql`
    SELECT phone, code FROM whatsapp_links
    WHERE company_id = ${companyId} AND expires_at > now() AND attempts < ${MAX_ATTEMPTS}`;
  return row ? { phone: row.phone as string, code: row.code as string } : null;
}

/**
 * Tenta confirmar a posse com um código recebido de `from`. Devolve a resposta ao
 * dono, ou null quando aquilo não era um código (seis números soltos podem ser
 * uma conversa).
 */
export async function confirmCode(
  sql: Sql,
  from: string,
  { code, explicit }: { code: string; explicit: boolean },
): Promise<string | null> {
  const phones = phoneVariants(from);
  const confirmado = await sql.begin(async (tx) => {
    const [link] = await tx`
      DELETE FROM whatsapp_links
      WHERE phone IN ${tx(phones)} AND code = ${code} AND expires_at > now() AND attempts < ${MAX_ATTEMPTS}
      RETURNING company_id, phone`;
    if (!link) return false;
    // um número por conta, e uma conta por número: quem provou agora é quem vale
    await tx`DELETE FROM whatsapp_contacts WHERE phone IN ${tx(phones)} OR company_id = ${link.company_id}`;
    await tx`
      INSERT INTO whatsapp_contacts (company_id, phone, verified_at)
      VALUES (${link.company_id}, ${link.phone}, now())`;
    return true;
  });
  if (confirmado) return LINKED_REPLY;

  const errou = await sql`
    UPDATE whatsapp_links SET attempts = attempts + 1
    WHERE phone IN ${sql(phones)} AND expires_at > now() RETURNING company_id`;
  if (errou.length === 0 && !explicit) return null;
  if (errou.length === 0 && (await companyByPhone(sql, from))) return ALREADY_LINKED_REPLY;
  return WRONG_CODE_REPLY;
}
