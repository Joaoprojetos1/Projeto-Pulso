import { createHmac } from 'node:crypto';
import { readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import EmbeddedPostgres from 'embedded-postgres';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { NO_DATA_REPLY } from '../src/ai/chat';
import { buildApp } from '../src/app';
import {
  AUDIO_REPLY,
  NOT_LINKED_REPLY,
  type MetaOutbound,
  type MetaWebhookPayload,
  type WhatsAppSender,
} from '../src/channels/whatsapp';
import { createSql, type Sql } from '../src/db';
import { migrate } from '../src/migrate';
import { ALREADY_LINKED_REPLY, LINKED_REPLY, WRONG_CODE_REPLY } from '../src/services/whatsapp-link';
import { bearer, seedAdminToken } from './helpers';

/**
 * Integração do canal WhatsApp: verificação do webhook, opt-in do dono, e o fluxo
 * de entrada (telefone → empresa → MESMO cérebro → envio da resposta). O provedor
 * é um dublê (fakeSender) que só guarda o que seria enviado — nada fala com a Meta.
 */

const PORT = 5512;
const DATA_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.pgdata-whatsapp');
const OFX = readFileSync(path.join(path.dirname(DATA_DIR), '../../fixtures/parsers/extrato.ofx'));
const VERIFY = 'verify-seg';
const P1 = '5531999990000'; // '(31) 99999-0000' normalizado

const sent: MetaOutbound[] = [];
const fakeSender: WhatsAppSender = {
  name: 'fake',
  async send(msg) {
    sent.push(msg);
    return { ok: true, id: 'fake-id' };
  },
  async download(mediaId) {
    return mediaId === 'enorme' ? null : OFX;
  },
};

/** Payload da Meta com uma mensagem de texto (id opcional para idempotência). */
function inbound(from: string, text: string, id?: string): MetaWebhookPayload {
  return {
    object: 'whatsapp_business_account',
    entry: [{ changes: [{ value: { messaging_product: 'whatsapp', messages: [{ from, id, type: 'text', text: { body: text } }] } }] }],
  };
}

let pg: EmbeddedPostgres;
let sql: Sql;
let app: ReturnType<typeof buildApp>;
let TOKEN: string;

/** Informa o número no app e devolve o código que a tela mostra. */
async function pedirCodigo(phone: string, token = TOKEN): Promise<string> {
  const res = await app.inject({ method: 'POST', url: '/me/whatsapp', headers: bearer(token), payload: { phone } });
  return res.json().pending.code as string;
}
const estado = async (token = TOKEN) =>
  (await app.inject({ method: 'GET', url: '/me/whatsapp', headers: bearer(token) })).json();

/** Manda ao webhook e espera a resposta que sai por trás do 200. */
async function receber(payload: MetaWebhookPayload) {
  const res = await app.inject({ method: 'POST', url: '/webhooks/whatsapp', payload });
  await app.whatsappIdle();
  return res;
}

beforeAll(async () => {
  rmSync(DATA_DIR, { recursive: true, force: true });
  pg = new EmbeddedPostgres({ databaseDir: DATA_DIR, user: 'pulso', password: 'pulso', port: PORT, persistent: false });
  await pg.initialise();
  await pg.start();
  await pg.createDatabase('pulso_test');

  sql = createSql(`postgres://pulso:pulso@localhost:${PORT}/pulso_test`);
  await migrate(sql);
  app = buildApp(sql, { whatsappSender: fakeSender, whatsappVerifyToken: VERIFY, chatModel: null });
  await app.ready();
  TOKEN = await seedAdminToken(sql);
});

afterAll(async () => {
  await app?.close();
  await sql?.end();
  await pg?.stop();
  rmSync(DATA_DIR, { recursive: true, force: true });
});

beforeEach(() => {
  sent.length = 0;
});

describe('verificação do webhook (Meta handshake)', () => {
  it('devolve o challenge quando o verify_token confere', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=${VERIFY}&hub.challenge=42`,
    });
    expect(res.statusCode).toBe(200);
    expect(res.body).toBe('42');
  });

  it('recusa (403) quando o token não confere', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=errado&hub.challenge=42',
    });
    expect(res.statusCode).toBe(403);
  });
});

describe('opt-in do dono (/me/whatsapp)', () => {
  it('informar o número só abre um código: nada é ligado ainda', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/me/whatsapp',
      headers: bearer(TOKEN),
      payload: { phone: '(31) 99999-0000' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ linked: false, pending: { phone: P1, code: expect.stringMatching(/^\d{6}$/) } });
    // a tela consegue mostrar o código de novo quando o dono volta do WhatsApp
    expect(await estado()).toMatchObject({ linked: false, pending: res.json().pending });

    await receber(inbound(P1, 'Como está meu caixa?'));
    expect(sent[0]!.text.body).toBe(NOT_LINKED_REPLY);
  });

  it('o código certo, mandado de OUTRO número, não liga nada', async () => {
    const code = await pedirCodigo(P1);
    await receber(inbound('5511888887777', `IVO ${code}`));
    expect(sent[0]!.text.body).toBe(WRONG_CODE_REPLY);
    expect((await estado()).linked).toBe(false);
  });

  it('erra o código: avisa, e depois de cinco tentativas nem o certo vale', async () => {
    const code = await pedirCodigo(P1);
    const errado = code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) await receber(inbound(P1, errado));
    await receber(inbound(P1, code));
    expect(sent.map((m) => m.text.body)).toEqual(Array(6).fill(WRONG_CODE_REPLY));
    expect((await estado()).linked).toBe(false);
  });

  it('código vencido não vale', async () => {
    const code = await pedirCodigo(P1);
    await sql`UPDATE whatsapp_links SET expires_at = now() - interval '1 minute'`;
    await receber(inbound(P1, `IVO ${code}`));
    expect(sent[0]!.text.body).toBe(WRONG_CODE_REPLY);
    expect(await estado()).toMatchObject({ linked: false, pending: null });
  });

  it('o código certo, do próprio número (mesmo sem o 9), liga a conta uma vez só', async () => {
    const code = await pedirCodigo('(31) 99999-0000');
    await receber(inbound('553199990000', `ivo ${code}`));
    expect(sent[0]!.text.body).toBe(LINKED_REPLY);
    await receber(inbound(P1, `IVO ${code}`));
    expect(sent[1]!.text.body).toBe(ALREADY_LINKED_REPLY);
    expect(await estado()).toMatchObject({ linked: true, phone: P1, pending: null });
  });

  it('outra conta que informa o mesmo número não o toma', async () => {
    const outro = await seedAdminToken(sql, 'outro@pulso.teste');
    await pedirCodigo(P1, outro);
    expect((await estado()).linked).toBe(true);
    expect((await estado(outro)).linked).toBe(false);
    await receber(inbound(P1, 'Como está meu caixa?'));
    expect(sent[0]!.text.body).toBe(NO_DATA_REPLY);
  });

  it('sem canal no ar, nem abre código', async () => {
    const semCanal = buildApp(sql, { chatModel: null });
    const res = await semCanal.inject({ method: 'POST', url: '/me/whatsapp', headers: bearer(TOKEN), payload: { phone: P1 } });
    expect(res.statusCode).toBe(409);
    await semCanal.close();
  });

  it('mostra o vínculo atual', async () => {
    const res = await app.inject({ method: 'GET', url: '/me/whatsapp', headers: bearer(TOKEN) });
    expect(res.json()).toMatchObject({ linked: true, phone: P1 });
  });

  it('diz se o CANAL está de pé, para o app não prometer o que não entrega', async () => {
    // este app tem número configurado (fakeSender)
    const comCanal = await app.inject({ method: 'GET', url: '/me/whatsapp', headers: bearer(TOKEN) });
    expect(comCanal.json().available).toBe(true);

    // sem credenciais da Meta, o canal está desligado: a tela do app mostra "em breve"
    const semCanal = buildApp(sql, { chatModel: null });
    await semCanal.ready();
    const res = await semCanal.inject({ method: 'GET', url: '/me/whatsapp', headers: bearer(TOKEN) });
    expect(res.json().available).toBe(false);
    await semCanal.close();
  });

  it('recusa número curto demais (422)', async () => {
    // passa no schema (>= 8 chars) mas normaliza para menos de 12 dígitos
    const res = await app.inject({
      method: 'POST',
      url: '/me/whatsapp',
      headers: bearer(TOKEN),
      payload: { phone: '12345678' },
    });
    expect(res.statusCode).toBe(422);
  });

  it('exige login', async () => {
    const res = await app.inject({ method: 'POST', url: '/me/whatsapp', payload: { phone: '(31) 99999-0000' } });
    expect(res.statusCode).toBe(401);
  });
});

describe('mensagem recebida (fluxo de entrada)', () => {
  it('número vinculado: resolve a empresa, conversa e ENVIA a resposta', async () => {
    const res = await receber(inbound(P1, 'Como está meu caixa?'));
    expect(res.statusCode).toBe(200);
    // sem snapshot ainda, o cérebro responde o aviso honesto — mas o TRANSPORTE entregou
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ to: P1, text: { body: NO_DATA_REPLY } });
  });

  it('número NÃO vinculado: responde o aviso de vínculo, sem tocar no cérebro', async () => {
    const res = await receber(inbound('5511888887777', 'oi'));
    expect(res.statusCode).toBe(200);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.text.body).toBe(NOT_LINKED_REPLY);
  });

  it('confirmação de entrega: 200 e nada enviado', async () => {
    const payload = {
      entry: [{ changes: [{ value: { statuses: [{ id: 'wamid.X', status: 'delivered' }] } }] }],
    } as unknown as MetaWebhookPayload;
    expect((await receber(payload)).statusCode).toBe(200);
    expect(sent).toHaveLength(0);
  });

  it('áudio: o dono recebe um aviso em vez de silêncio', async () => {
    await receber({ entry: [{ changes: [{ value: { messages: [{ from: P1, type: 'audio' }] } }] }] });
    expect(sent.map((m) => m.text.body)).toEqual([AUDIO_REPLY]);
  });

  it('número que a Meta manda sem o 9: é a mesma conta', async () => {
    await receber(inbound('553199990000', 'Como está meu caixa?'));
    expect(sent[0]).toMatchObject({ to: '553199990000', text: { body: NO_DATA_REPLY } });
  });

  it('idempotência: a mesma mensagem (mesmo id) não é respondida duas vezes', async () => {
    const p = inbound(P1, 'e agora?', 'wamid.DEDUP');
    const r1 = await receber(p);
    expect(r1.statusCode).toBe(200);
    expect(sent).toHaveLength(1);

    const r2 = await receber(p);
    expect(r2.statusCode).toBe(200);
    expect(r2.json()).toMatchObject({ duplicate: true });
    expect(sent).toHaveLength(1); // não enviou de novo
  });
});

describe('extrato pelo WhatsApp: lê, conta o que leu e só guarda com o sim', () => {
  const arquivo = (from: string, mediaId = 'm1'): MetaWebhookPayload => ({
    entry: [{ changes: [{ value: { messages: [{ from, type: 'document', document: { id: mediaId, filename: 'extrato.ofx' } }] } }] }],
  });
  const lancamentos = async () => (await sql`SELECT count(*)::int AS n FROM entries`)[0]!.n;
  const corpo = () => sent.at(-1)!.text.body.replace(/\u00a0/g, ' ');

  it('resume o arquivo e espera: nada entra na conta', async () => {
    await receber(arquivo(P1));
    expect(corpo()).toContain('01/06/2026 a 03/06/2026');
    expect(corpo()).toContain('Entrou: R$ 300\nSaiu: R$ 152,60\nSaldo em 03/06/2026: R$ 1.147,40');
    expect(await lancamentos()).toBe(0);
  });

  it('"não" descarta; um "sim" depois é só conversa', async () => {
    await receber(inbound(P1, 'Não!'));
    expect(corpo()).toMatch(/não guardei nada/);
    await receber(inbound(P1, 'sim'));
    expect(corpo()).toBe(NO_DATA_REPLY);
    expect(await lancamentos()).toBe(0);
  });

  it('"sim" guarda, recalcula o painel, e o mesmo arquivo não entra de novo', async () => {
    await receber(arquivo(P1));
    await receber(inbound(P1, 'Sim 👍'));
    expect(corpo()).toMatch(/^Guardado: 3 lançamentos novos\./);
    expect(await lancamentos()).toBe(3);
    const [snap] = await sql`SELECT count(*)::int AS n FROM indicator_snapshots`;
    expect(snap!.n).toBeGreaterThan(0);

    await receber(arquivo(P1));
    expect(corpo()).toMatch(/já está guardado/);
    expect(await lancamentos()).toBe(3);
  });

  it('arquivo de quem não provou o número não é nem baixado', async () => {
    await receber(arquivo('5511888887777'));
    expect(corpo()).toBe(NOT_LINKED_REPLY);
  });

  it('arquivo grande demais: explica o caminho pelo app', async () => {
    await receber(arquivo(P1, 'enorme'));
    expect(corpo()).toMatch(/grande demais/);
  });

  afterAll(async () => {
    // os próximos blocos partem de uma conta sem números
    await sql`DELETE FROM imports`;
    await sql`DELETE FROM cash_balances`;
    await sql`DELETE FROM indicator_snapshots`;
  });
});

describe('webhook com App Secret exige assinatura da Meta (A2)', () => {
  const APP_SECRET = 'segredo-app-teste';
  let appSec: ReturnType<typeof buildApp>;

  beforeAll(async () => {
    appSec = buildApp(sql, { whatsappSender: fakeSender, whatsappAppSecret: APP_SECRET, chatModel: null });
    await appSec.ready();
  });
  afterAll(async () => {
    await appSec.close();
  });

  it('recusa (401) sem assinatura', async () => {
    const raw = JSON.stringify(inbound('5511888887777', 'oi'));
    const res = await appSec.inject({
      method: 'POST',
      url: '/webhooks/whatsapp',
      headers: { 'content-type': 'application/json' },
      payload: raw,
    });
    expect(res.statusCode).toBe(401);
    expect(sent).toHaveLength(0);
  });

  it('aceita com a assinatura correta', async () => {
    const raw = JSON.stringify(inbound('5511888887777', 'oi'));
    const sig = 'sha256=' + createHmac('sha256', APP_SECRET).update(raw).digest('hex');
    const res = await appSec.inject({
      method: 'POST',
      url: '/webhooks/whatsapp',
      headers: { 'content-type': 'application/json', 'x-hub-signature-256': sig },
      payload: raw,
    });
    await appSec.whatsappIdle();
    expect(res.statusCode).toBe(200);
    expect(sent).toHaveLength(1); // número não vinculado → NOT_LINKED entregue
  });
});

describe('ponte de teste (número próprio, fora da Meta)', () => {
  const SEGREDO = 'segredo-da-ponte-com-mais-de-32-caracteres';
  let ponte: ReturnType<typeof buildApp>;
  const mandar = (payload: Record<string, unknown>, segredo = SEGREDO) =>
    ponte.inject({ method: 'POST', url: '/channels/whatsapp/bridge', headers: { 'x-bridge-secret': segredo }, payload });

  beforeAll(async () => {
    ponte = buildApp(sql, { chatModel: null, whatsappBridgeSecret: SEGREDO });
    await ponte.ready();
  });
  afterAll(async () => {
    await ponte.close();
  });

  it('sem o segredo no ambiente a rota não existe; com segredo errado, 401', async () => {
    const semPonte = await app.inject({
      method: 'POST',
      url: '/channels/whatsapp/bridge',
      headers: { 'x-bridge-secret': SEGREDO },
      payload: { from: P1, id: 'x', type: 'text', text: 'oi' },
    });
    expect(semPonte.statusCode).toBe(404);
    expect((await mandar({ from: P1, id: 'x', type: 'text', text: 'oi' }, 'errado')).statusCode).toBe(401);
  });

  it('número ligado: devolve a resposta do mesmo cérebro, uma vez só', async () => {
    const msg = { from: '553199990000', id: 'p1', type: 'text', text: 'Como está meu caixa?' };
    expect((await mandar(msg)).json()).toEqual({ reply: NO_DATA_REPLY });
    expect((await mandar(msg)).json()).toEqual({ reply: null, duplicate: true });
  });

  it('áudio recebe o aviso', async () => {
    expect((await mandar({ from: P1, id: 'p2', type: 'audio' })).json()).toEqual({ reply: AUDIO_REPLY });
  });

  it('arquivo em dois tempos: só pede o conteúdo a quem é cliente', async () => {
    const doc = { from: P1, id: 'p4', type: 'document', filename: 'nota.txt' };
    expect((await mandar(doc)).json()).toEqual({ reply: null, sendFile: true });
    expect((await mandar({ ...doc, from: '5511888887777' })).json()).toEqual({ reply: null, linked: false });
    const r = await mandar({ ...doc, contentBase64: Buffer.from('nada aqui').toString('base64') });
    expect(r.json().reply).toMatch(/Formato não reconhecido/);
  });

  it('seis números soltos de um desconhecido: silêncio', async () => {
    const r = await mandar({ from: '5511888887777', id: 'p5', type: 'text', text: '123456' });
    expect(r.json()).toEqual({ reply: null, linked: false });
  });

  it('quem não é cliente fica em silêncio: o aparelho é de uma pessoa', async () => {
    const r = await mandar({ from: '5511888887777', id: 'p3', type: 'text', text: 'oi, tudo bem?' });
    expect(r.json()).toEqual({ reply: null, linked: false });
  });

  it('a tela do app abre para quem opera e continua fechada para o cliente', async () => {
    const admin = await ponte.inject({ method: 'GET', url: '/me/whatsapp', headers: bearer(TOKEN) });
    expect(admin.json().available).toBe(true);
    await sql`UPDATE users SET role = 'owner' WHERE email = 'operador@pulso.teste'`;
    try {
      const dono = await ponte.inject({ method: 'GET', url: '/me/whatsapp', headers: bearer(TOKEN) });
      expect(dono.json().available).toBe(false);
    } finally {
      await sql`UPDATE users SET role = 'admin' WHERE email = 'operador@pulso.teste'`;
    }
  });
});

describe('GET /companies/:id exige admin — não vaza o cadastro (A1)', () => {
  it('sem token: recusado (não devolve CNPJ/sócios)', async () => {
    const [row] = await sql`SELECT company_id FROM users WHERE role = 'admin' LIMIT 1`;
    const res = await app.inject({ method: 'GET', url: `/companies/${row!.company_id}` });
    expect(res.statusCode).not.toBe(200);
  });

  it('com token de admin: 200', async () => {
    const [row] = await sql`SELECT company_id FROM users WHERE role = 'admin' LIMIT 1`;
    const res = await app.inject({ method: 'GET', url: `/companies/${row!.company_id}`, headers: bearer(TOKEN) });
    expect(res.statusCode).toBe(200);
    expect(res.json().id).toBe(row!.company_id);
  });
});

describe('opt-out do dono (/me/whatsapp DELETE)', () => {
  it('desliga o vínculo — e aí a mensagem cai no aviso de não-vinculado', async () => {
    const del = await app.inject({ method: 'DELETE', url: '/me/whatsapp', headers: bearer(TOKEN) });
    expect(del.json()).toEqual({ linked: false });

    const res = await receber(inbound(P1, 'oi de novo'));
    expect(res.statusCode).toBe(200);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.text.body).toBe(NOT_LINKED_REPLY);
  });
});
