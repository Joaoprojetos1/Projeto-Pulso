/**
 * Prova de posse do WhatsApp, em um toque.
 *
 * O app abre o WhatsApp com uma mensagem pronta, que leva um código da conta. O
 * dono só toca em enviar: o número é o de quem mandou, então ninguém digita nada
 * nem consegue ligar o telefone de outra pessoa.
 */

import { randomInt } from 'node:crypto';

import { phoneVariants } from '../channels/whatsapp';
import type { Sql } from '../db';

export const CODE_MINUTES = 15;

export const linkedReply = (empresa: string) =>
  `Pronto! Este WhatsApp está conectado à conta *${empresa}*. Pode me perguntar sobre o negócio ou mandar o extrato do banco por aqui (OFX, Excel, CSV ou PDF).`;
export const ALREADY_LINKED_REPLY = 'Este WhatsApp já está conectado à sua conta. Pode perguntar.';
export const WRONG_CODE_REPLY =
  'Esse código já venceu. No aplicativo, toque em Conectar WhatsApp de novo e envie a mensagem que aparecer.';

export interface OpenLink {
  /** a mensagem que o dono envia, já com o código */
  message: string;
  /** número do Ivo (só dígitos); null = o app não sabe para onde abrir */
  number: string | null;
  /** abre o WhatsApp com a mensagem pronta */
  url: string | null;
}

function toOpenLink(code: string, number: string | null): OpenLink {
  const message = `Oi, Ivo! Meu código é ${code.slice(0, 5)}-${code.slice(5)}`;
  return { message, number, url: number ? `https://wa.me/${number}?text=${encodeURIComponent(message)}` : null };
}

/** O código dentro da mensagem pronta, mesmo que o dono escreva algo em volta. */
export function readCode(text: string): string | null {
  const m = /c[oó]digo\D{0,5}(\d{5})[\s-]?(\d{5})(?!\d)/i.exec(text.normalize('NFC'));
  return m ? m[1]! + m[2]! : null;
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
export async function openCode(sql: Sql, companyId: string, number: string | null): Promise<OpenLink> {
  const code = String(randomInt(0, 10_000_000_000)).padStart(10, '0');
  await sql`
    INSERT INTO whatsapp_links (company_id, code, expires_at)
    VALUES (${companyId}, ${code}, now() + make_interval(mins => ${CODE_MINUTES}))
    ON CONFLICT (company_id) DO UPDATE SET code = EXCLUDED.code, expires_at = EXCLUDED.expires_at`;
  return toOpenLink(code, number);
}

/** Código ainda válido da empresa, para o app mostrar de novo. */
export async function openLink(sql: Sql, companyId: string, number: string | null): Promise<OpenLink | null> {
  const [row] = await sql`
    SELECT code FROM whatsapp_links WHERE company_id = ${companyId} AND expires_at > now()`;
  return row ? toOpenLink(row.code as string, number) : null;
}

/** Código recebido de `from`: liga o número à conta e devolve a resposta ao dono. */
export async function confirmCode(sql: Sql, from: string, code: string): Promise<string> {
  const phones = phoneVariants(from);
  const empresa = await sql.begin(async (tx) => {
    const [link] = await tx`
      DELETE FROM whatsapp_links l USING companies c
      WHERE l.code = ${code} AND l.expires_at > now() AND c.id = l.company_id
      RETURNING l.company_id, c.name`;
    if (!link) return null;
    // um número por conta, e uma conta por número: quem provou agora é quem vale
    await tx`DELETE FROM whatsapp_contacts WHERE phone IN ${tx(phones)} OR company_id = ${link.company_id}`;
    // guarda a grafia com o 9, que é a que o dono reconhece na tela
    const phone = [...phones].sort((a, b) => b.length - a.length)[0]!;
    await tx`
      INSERT INTO whatsapp_contacts (company_id, phone, verified_at)
      VALUES (${link.company_id}, ${phone}, now())`;
    return link.name as string;
  });
  if (empresa !== null) return linkedReply(empresa);
  return (await companyByPhone(sql, from)) ? ALREADY_LINKED_REPLY : WRONG_CODE_REPLY;
}

const CHAVE_NUMERO = 'whatsapp_test_number';

/** A ponte de teste conta em que número está ligada, para ninguém configurar à mão. */
export async function saveTestNumber(sql: Sql, number: string): Promise<void> {
  await sql`
    INSERT INTO app_settings (key, value) VALUES (${CHAVE_NUMERO}, ${sql.json(number)})
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`;
}

export async function testNumber(sql: Sql): Promise<string | null> {
  const [row] = await sql`SELECT value FROM app_settings WHERE key = ${CHAVE_NUMERO}`;
  return typeof row?.value === 'string' ? row.value : null;
}