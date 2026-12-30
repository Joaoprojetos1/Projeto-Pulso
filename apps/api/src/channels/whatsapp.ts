import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Canal WhatsApp: a tradução entre o formato da Meta Cloud API e o cérebro.
 *
 * O WhatsApp é um CANAL do MESMO cérebro (services/conversation.ts), nunca uma
 * segunda IA. Aqui mora só tradução: ler o que chegou, escolher a resposta de
 * cada tipo de mensagem e entregar pela Graph API. Sem credencial no ambiente, o
 * canal fica desligado.
 *
 * Dependências injetadas (para testar sem banco nem rede):
 *  - resolveCompanyByPhone: telefone do remetente → companyId (opt-in do dono).
 *  - converse: o cérebro. Em produção, um closure sobre services/conversation.ts.
 */

/** Formato (simplificado) do webhook de mensagens da Meta Cloud API. */
export interface MetaWebhookPayload {
  object?: string;
  entry?: Array<{
    changes?: Array<{
      value?: {
        messaging_product?: string;
        messages?: Array<{
          from?: string; // telefone do remetente (E.164 sem '+')
          id?: string; // id da mensagem no provedor (idempotência)
          type?: string;
          text?: { body?: string };
          document?: { id?: string; filename?: string };
        }>;
      };
    }>;
  }>;
}

/** Mensagem de saída no formato que a Graph API espera (quando o transporte ligar). */
export interface MetaOutbound {
  messaging_product: 'whatsapp';
  to: string;
  type: 'text';
  text: { body: string };
}

export interface IncomingMessage {
  from: string;
  /** Id no provedor (idempotência). null se a Meta não mandou. */
  id: string | null;
  /** Texto da mensagem; null quando é áudio, foto, arquivo etc. */
  text: string | null;
  /** Tipo informado pela Meta: 'text', 'audio', 'image', 'document'... */
  type: string;
  /** Arquivo enviado: o id para baixar do provedor e o nome que o dono vê. */
  file?: { mediaId: string; filename: string };
}

export interface WhatsAppConverse {
  (input: { companyId: string; userMessage: string; channel: 'whatsapp' }): Promise<{ reply: string }>;
}

export interface WhatsAppAdapterDeps {
  resolveCompanyByPhone: (phone: string) => Promise<string | null>;
  converse: WhatsAppConverse;
}

/** Mensagem para quem escreve de um número ainda não vinculado a uma conta. */
export const NOT_LINKED_REPLY =
  'Oi! Eu sou o Ivo, o conselheiro do seu negócio. Este número ainda não está ligado a uma conta. ' +
  'Se você já usa o Ivo, abra o aplicativo, entre em Conta, Ivo no WhatsApp, e me mande daqui o código que aparece lá. Se ainda não usa, conheça em seuivo.com.br.';

/**
 * Áudio e foto: o Ivo ainda não lê por aqui, e DIZ isso. Antes a mensagem era
 * ignorada e o dono ficava esperando uma resposta que não vinha. Arquivo de
 * extrato tem caminho próprio (services/whatsapp-files.ts).
 */
export const AUDIO_REPLY =
  'Ainda não consigo ouvir áudio por aqui. Me escreve a pergunta em uma frase que eu respondo.';
export const FILE_REPLY =
  'Ainda não leio foto nem vídeo por aqui. Se for o extrato do banco, me mande o arquivo (OFX, Excel, CSV ou PDF). Se for uma pergunta, me escreve que eu respondo.';
export const OTHER_REPLY = 'Por aqui eu só entendo mensagem escrita. Me conta em uma frase o que você quer saber.';

/** Resposta fixa para mensagem que não é texto. */
export function replyForNonText(type: string): string {
  if (type === 'audio' || type === 'voice') return AUDIO_REPLY;
  if (type === 'image' || type === 'document' || type === 'video') return FILE_REPLY;
  return OTHER_REPLY;
}

/** Eventos que não pedem resposta (curtida, aviso do sistema, figurinha). */
const SEM_RESPOSTA = new Set(['reaction', 'system', 'unsupported', 'sticker', 'ephemeral']);

/**
 * TODAS as mensagens do payload que merecem resposta (a Meta pode juntar várias
 * num só envio). Confirmação de entrega/leitura não vem em `messages`, então cai
 * fora sozinha.
 */
export function parseIncomingMessages(payload: MetaWebhookPayload): IncomingMessage[] {
  const out: IncomingMessage[] = [];
  for (const entry of payload?.entry ?? []) {
    for (const change of entry.changes ?? []) {
      for (const msg of change.value?.messages ?? []) {
        if (typeof msg.from !== 'string' || typeof msg.type !== 'string') continue;
        if (SEM_RESPOSTA.has(msg.type)) continue;
        const id = typeof msg.id === 'string' ? msg.id : null;
        if (msg.type === 'text') {
          const body = msg.text?.body;
          if (typeof body === 'string' && body.trim()) out.push({ from: msg.from, id, text: body, type: 'text' });
        } else {
          const doc = msg.type === 'document' ? msg.document : undefined;
          const file = doc?.id ? { file: { mediaId: doc.id, filename: doc.filename ?? 'arquivo' } } : {};
          out.push({ from: msg.from, id, text: null, type: msg.type, ...file });
        }
      }
    }
  }
  return out;
}

/**
 * O WhatsApp não entende markdown: `**negrito**` apareceria com os asteriscos.
 * O prompt já pede texto simples; isto é a garantia em código.
 */
export function toWhatsAppText(text: string): string {
  return text
    .replace(/^#{1,6}\s+(.+)$/gm, '*$1*')
    .replace(/\*\*(.+?)\*\*/g, '*$1*')
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '$1: $2')
    .replace(/^[ \t]*[-*][ \t]+/gm, '• ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, 4096); // limite da Meta para uma mensagem de texto
}

export function toMetaReply(to: string, body: string): MetaOutbound {
  return { messaging_product: 'whatsapp', to, type: 'text', text: { body } };
}

/**
 * Uma mensagem → uma resposta. Resolve a empresa pelo telefone e, se for texto,
 * chama o cérebro; se não for, explica o que o Ivo consegue ler por aqui.
 */
export async function answerIncoming(deps: WhatsAppAdapterDeps, msg: IncomingMessage): Promise<MetaOutbound> {
  const companyId = await deps.resolveCompanyByPhone(msg.from);
  if (!companyId) return toMetaReply(msg.from, NOT_LINKED_REPLY);
  if (msg.text === null) return toMetaReply(msg.from, replyForNonText(msg.type));

  const { reply } = await deps.converse({ companyId, userMessage: msg.text, channel: 'whatsapp' });
  return toMetaReply(msg.from, toWhatsAppText(reply));
}

// ---------------------------------------------------------------
// TRANSPORTE — envio pela Graph API (Meta) + fábrica por ambiente
//
// O que faltava para "ligar o canal": ENVIAR a resposta e RECEBER de verdade.
// Espelha os padrões do projeto: `PushSender` (quem sabe entregar, real + dublê)
// e `makeAiModels` (fábrica por ambiente). Sem credenciais, o sender é null e o
// canal fica desligado — nada mais do produto muda.
// ---------------------------------------------------------------

/** Resultado do envio (espelha o "id da mensagem" do provedor). */
export interface WhatsAppSendResult {
  ok: boolean;
  id?: string;
  error?: string;
}

/** Quem sabe ENTREGAR no WhatsApp. Meta (real) e o dublê de teste implementam isto. */
export interface WhatsAppSender {
  /** Nome curto do provedor (log/métrica): 'meta', ... */
  readonly name: string;
  send(msg: MetaOutbound): Promise<WhatsAppSendResult>;
  /** Baixa um arquivo recebido. `null` quando passa do teto; lança se falhar. */
  download?(mediaId: string, maxBytes: number): Promise<Buffer | null>;
}

/**
 * Normaliza um telefone para "só dígitos com país". Se vier sem código do país e
 * parecer brasileiro (10-11 dígitos = DDD + número), prefixa 55. O `from` que a
 * Meta manda já vem com país (ex.: 553199990000), então passa direto.
 */
export function normalizePhone(raw: string): string {
  const d = (raw ?? '').replace(/\D/g, '');
  if (d.length >= 10 && d.length <= 11) return `55${d}`;
  return d;
}

/**
 * As duas grafias do MESMO celular brasileiro. O dono cadastra com o 9 na frente
 * e a Meta muitas vezes identifica a conta sem ele (cadastros antigos). Telefone
 * fixo (começa em 2 a 5) não tem segunda grafia. O exato vem primeiro.
 */
export function phoneVariants(phone: string): string[] {
  const m = phone.match(/^55(\d{2})(\d{8,9})$/);
  if (!m) return [phone];
  const ddd = m[1]!;
  const num = m[2]!;
  if (num.length === 9 && num.startsWith('9')) return [phone, `55${ddd}${num.slice(1)}`];
  if (num.length === 8 && /^[6-9]/.test(num)) return [phone, `55${ddd}9${num}`];
  return [phone];
}

const META_GRAPH_VERSION = 'v20.0';

/**
 * Envia texto pela WhatsApp Cloud API da Meta. HTTP puro via fetch, sem SDK.
 * Precisa do id do número (phoneNumberId) e de um token de acesso.
 */
export class MetaWhatsAppSender implements WhatsAppSender {
  readonly name = 'meta';
  private readonly url: string;

  /** Dois passos da Meta: o id vira um endereço temporário, e o endereço, o arquivo. */
  async download(mediaId: string, maxBytes: number): Promise<Buffer | null> {
    const headers = { authorization: `Bearer ${this.accessToken}` };
    const meta = await this.fetchImpl(
      `https://graph.facebook.com/${META_GRAPH_VERSION}/${encodeURIComponent(mediaId)}`,
      { headers, signal: AbortSignal.timeout(15_000) },
    );
    if (!meta.ok) throw new Error(`mídia: HTTP ${meta.status}`);
    const { url, file_size } = (await meta.json()) as { url?: string; file_size?: number };
    // o token só vai para endereço da própria Meta
    if (!url || !/^https:\/\/([a-z0-9-]+\.)*(fbsbx|facebook|fbcdn)\.(com|net)\//i.test(url)) {
      throw new Error('mídia: endereço inesperado');
    }
    if (Number(file_size) > maxBytes) return null;
    const res = await this.fetchImpl(url, { headers, signal: AbortSignal.timeout(60_000) });
    if (!res.ok) throw new Error(`mídia: HTTP ${res.status}`);
    const data = Buffer.from(await res.arrayBuffer());
    return data.length > maxBytes ? null : data;
  }

  constructor(
    phoneNumberId: string,
    private readonly accessToken: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {
    this.url = `https://graph.facebook.com/${META_GRAPH_VERSION}/${phoneNumberId}/messages`;
  }

  async send(msg: MetaOutbound): Promise<WhatsAppSendResult> {
    try {
      const res = await this.fetchImpl(this.url, {
        method: 'POST',
        headers: { authorization: `Bearer ${this.accessToken}`, 'content-type': 'application/json' },
        body: JSON.stringify(msg),
        signal: AbortSignal.timeout(15_000),
      });
      const json = (await res.json().catch(() => ({}))) as {
        messages?: Array<{ id?: string }>;
        error?: { message?: string };
      };
      if (!res.ok) return { ok: false, error: json.error?.message ?? `HTTP ${res.status}` };
      return { ok: true, id: json.messages?.[0]?.id };
    } catch (err) {
      return { ok: false, error: (err as Error).message };
    }
  }
}

/**
 * Confere a assinatura `X-Hub-Signature-256` da Meta: HMAC-SHA256 do CORPO CRU
 * (bytes recebidos, não o JSON re-serializado) com o App Secret. Comparação em
 * tempo constante. Sem isso, um POST forjado faria nosso número enviar WhatsApp
 * para qualquer telefone e injetar mensagens na conversa.
 */
export function verifyMetaSignature(
  rawBody: Buffer,
  signatureHeader: string | undefined,
  appSecret: string,
): boolean {
  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) return false;
  const expected = 'sha256=' + createHmac('sha256', appSecret).update(rawBody).digest('hex');
  const a = Buffer.from(signatureHeader);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export interface WhatsAppConfig {
  sender: WhatsAppSender | null;
  provider: string;
  /** token do handshake de verificação do webhook (GET). */
  verifyToken: string | null;
  /** App Secret da Meta para conferir a assinatura do webhook (POST). */
  appSecret: string | null;
  /** Segredo da ponte de TESTE (número próprio, fora da Meta). null = desligada. */
  bridgeSecret: string | null;
  /** Número do Ivo (só dígitos), para o app abrir a conversa. null = não mostra atalho. */
  number: string | null;
}

/** Segredo curto não protege: abaixo disso a ponte nem liga. */
export const BRIDGE_SECRET_MIN = 32;

/**
 * Escolhe o provedor de WhatsApp pelo ambiente. Sem as credenciais, `sender` é
 * null (canal desligado). Espelha `makeAiModels`.
 *
 * O App Secret é OBRIGATÓRIO para ligar: sem ele não dá para saber se quem chama
 * o webhook é mesmo a Meta, e qualquer um poderia se passar por um dono.
 *
 * Variáveis:
 *   PULSO_WHATSAPP_PROVIDER      'meta' (padrão) | 'none'
 *   PULSO_WHATSAPP_PHONE_ID      id do número (Meta)
 *   PULSO_WHATSAPP_TOKEN         token de acesso (Meta)
 *   PULSO_WHATSAPP_VERIFY_TOKEN  segredo do handshake do webhook (GET)
 *   PULSO_WHATSAPP_APP_SECRET    segredo do app (assinatura do webhook, POST)
 *   PULSO_WHATSAPP_BRIDGE_SECRET segredo da ponte de teste (32+ caracteres)
 *   PULSO_WHATSAPP_NUMBER        número do Ivo com DDD (atalho no app, opcional)
 */
export function makeWhatsAppSender(env: NodeJS.ProcessEnv = process.env): WhatsAppConfig {
  const provider = (env.PULSO_WHATSAPP_PROVIDER ?? 'meta').toLowerCase();
  const verifyToken = env.PULSO_WHATSAPP_VERIFY_TOKEN ?? null;
  const appSecret = env.PULSO_WHATSAPP_APP_SECRET ?? null;
  const ponte = env.PULSO_WHATSAPP_BRIDGE_SECRET ?? '';
  const bridgeSecret = ponte.length >= BRIDGE_SECRET_MIN ? ponte : null;
  const number = normalizePhone(env.PULSO_WHATSAPP_NUMBER ?? '') || null;
  if (provider === 'meta') {
    const phoneId = env.PULSO_WHATSAPP_PHONE_ID;
    const token = env.PULSO_WHATSAPP_TOKEN;
    if (phoneId && token && appSecret) {
      return { sender: new MetaWhatsAppSender(phoneId, token), provider, verifyToken, appSecret, bridgeSecret, number };
    }
  }
  return { sender: null, provider, verifyToken, appSecret, bridgeSecret, number };
}
