import { describe, expect, it, vi } from 'vitest';

import {
  answerIncoming,
  AUDIO_REPLY,
  FILE_REPLY,
  makeWhatsAppSender,
  MetaWhatsAppSender,
  normalizePhone,
  NOT_LINKED_REPLY,
  parseIncomingMessages,
  phoneVariants,
  toMetaReply,
  toWhatsAppText,
  type MetaWebhookPayload,
} from '../src/channels/whatsapp';

// payload de exemplo no formato da Meta Cloud API (mensagem de texto)
const textPayload: MetaWebhookPayload = {
  object: 'whatsapp_business_account',
  entry: [
    {
      changes: [
        {
          value: {
            messaging_product: 'whatsapp',
            messages: [{ from: '553199990000', type: 'text', text: { body: 'Quando meu caixa zera?' } }],
          },
        },
      ],
    },
  ],
};

// payload com uma foto
const imagePayload: MetaWebhookPayload = {
  object: 'whatsapp_business_account',
  entry: [{ changes: [{ value: { messaging_product: 'whatsapp', messages: [{ from: '553199990000', type: 'image' }] } }] }],
};

describe('parseIncomingMessages', () => {
  it('extrai remetente e texto de um payload da Meta', () => {
    expect(parseIncomingMessages(textPayload)).toEqual([
      { from: '553199990000', id: null, text: 'Quando meu caixa zera?', type: 'text' },
    ]);
  });

  it('foto entra com texto nulo; curtida e payload vazio ficam de fora', () => {
    expect(parseIncomingMessages(imagePayload)).toEqual([
      { from: '553199990000', id: null, text: null, type: 'image' },
    ]);
    expect(parseIncomingMessages({})).toEqual([]);
    expect(
      parseIncomingMessages({ entry: [{ changes: [{ value: { messages: [{ from: '55', type: 'reaction' }] } }] }] }),
    ).toEqual([]);
  });

  it('várias mensagens no mesmo envio: todas aparecem, na ordem, com o id', () => {
    const p: MetaWebhookPayload = {
      entry: [
        {
          changes: [
            {
              value: {
                messages: [
                  { from: '55', id: 'a', type: 'text', text: { body: 'oi' } },
                  { from: '55', id: 'b', type: 'text', text: { body: 'e o caixa?' } },
                ],
              },
            },
          ],
        },
      ],
    };
    expect(parseIncomingMessages(p).map((m) => [m.id, m.text])).toEqual([
      ['a', 'oi'],
      ['b', 'e o caixa?'],
    ]);
  });
});

describe('answerIncoming (cérebro compartilhado)', () => {
  const texto = parseIncomingMessages(textPayload)[0]!;

  it('resolve a empresa pelo telefone, chama o MESMO converse e responde no formato da Meta', async () => {
    const converse = vi.fn(async () => ({ reply: 'Seu caixa pode **zerar** em 29 de julho.' }));
    const resolveCompanyByPhone = vi.fn(async () => 'company-123');

    const out = await answerIncoming({ resolveCompanyByPhone, converse }, texto);

    expect(resolveCompanyByPhone).toHaveBeenCalledWith('553199990000');
    expect(converse).toHaveBeenCalledWith({
      companyId: 'company-123',
      userMessage: 'Quando meu caixa zera?',
      channel: 'whatsapp',
    });
    expect(out).toEqual(toMetaReply('553199990000', 'Seu caixa pode *zerar* em 29 de julho.'));
  });

  it('número não vinculado: responde o aviso e NÃO chama o cérebro', async () => {
    const converse = vi.fn(async () => ({ reply: 'não deveria' }));
    const out = await answerIncoming({ resolveCompanyByPhone: async () => null, converse }, texto);
    expect(converse).not.toHaveBeenCalled();
    expect(out.text.body).toBe(NOT_LINKED_REPLY);
  });

  it('áudio e arquivo: explica o que lê, sem gastar IA', async () => {
    const converse = vi.fn(async () => ({ reply: 'x' }));
    const deps = { resolveCompanyByPhone: async () => 'company-123', converse };
    const audio = await answerIncoming(deps, { from: '55', id: null, text: null, type: 'audio' });
    const pdf = await answerIncoming(deps, { from: '55', id: null, text: null, type: 'document' });
    expect(audio.text.body).toBe(AUDIO_REPLY);
    expect(pdf.text.body).toBe(FILE_REPLY);
    expect(converse).not.toHaveBeenCalled();
  });
});

describe('toWhatsAppText', () => {
  it('troca o markdown pelo formato do WhatsApp', () => {
    expect(toWhatsAppText('## Resumo\n**Caixa** ok\n- cobrar\n- negociar')).toBe(
      '*Resumo*\n*Caixa* ok\n• cobrar\n• negociar',
    );
  });

  it('não mexe em texto simples nem em valores', () => {
    const t = 'Seu caixa é de R$ 15.000.\n1. Cobre quem atrasou.';
    expect(toWhatsAppText(t)).toBe(t);
  });
});

describe('phoneVariants', () => {
  it('celular com e sem o 9 são o mesmo número', () => {
    expect(phoneVariants('5531999990000')).toEqual(['5531999990000', '553199990000']);
    expect(phoneVariants('553199990000')).toEqual(['553199990000', '5531999990000']);
  });
  it('fixo e número de fora do Brasil não ganham segunda grafia', () => {
    expect(phoneVariants('553133330000')).toEqual(['553133330000']);
    expect(phoneVariants('14155550100')).toEqual(['14155550100']);
  });
});

// ---------------------------------------------------------------
// TRANSPORTE — envio pela Graph API, normalização, idempotência, fábrica
// ---------------------------------------------------------------

describe('normalizePhone', () => {
  it('prefixa 55 num número BR sem país; mantém quando já tem país', () => {
    expect(normalizePhone('(31) 99999-0000')).toBe('5531999990000');
    expect(normalizePhone('31 3333-0000')).toBe('553133330000');
    expect(normalizePhone('553199990000')).toBe('553199990000');
  });
});

describe('MetaWhatsAppSender', () => {
  it('POSTa na Graph API com Bearer e devolve o id da mensagem', async () => {
    const fetchImpl = vi.fn(
      async (_url: string, _init: RequestInit) =>
        new Response(JSON.stringify({ messages: [{ id: 'wamid.OUT' }] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    );
    const sender = new MetaWhatsAppSender('PHONE_ID', 'TOKEN', fetchImpl as unknown as typeof fetch);
    const r = await sender.send(toMetaReply('553199990000', 'olá'));
    expect(r).toEqual({ ok: true, id: 'wamid.OUT' });
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toContain('/PHONE_ID/messages');
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer TOKEN');
    expect(JSON.parse(init.body as string)).toMatchObject({ to: '553199990000', text: { body: 'olá' } });
  });

  it('erro do provedor: ok=false com a mensagem', async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response(JSON.stringify({ error: { message: 'número inválido' } }), {
          status: 400,
          headers: { 'content-type': 'application/json' },
        }),
    );
    const sender = new MetaWhatsAppSender('P', 'T', fetchImpl as unknown as typeof fetch);
    expect(await sender.send(toMetaReply('x', 'y'))).toEqual({ ok: false, error: 'número inválido' });
  });

  it('falha de rede: ok=false, não estoura', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error('sem rede');
    });
    const sender = new MetaWhatsAppSender('P', 'T', fetchImpl as unknown as typeof fetch);
    expect(await sender.send(toMetaReply('x', 'y'))).toEqual({ ok: false, error: 'sem rede' });
  });
});

describe('makeWhatsAppSender', () => {
  it('com credenciais da Meta: liga o sender', () => {
    const cfg = makeWhatsAppSender({
      PULSO_WHATSAPP_PROVIDER: 'meta',
      PULSO_WHATSAPP_PHONE_ID: '123',
      PULSO_WHATSAPP_TOKEN: 'tok',
      PULSO_WHATSAPP_VERIFY_TOKEN: 'v',
      PULSO_WHATSAPP_APP_SECRET: 's',
    } as NodeJS.ProcessEnv);
    expect(cfg.sender).toBeInstanceOf(MetaWhatsAppSender);
    expect(cfg.provider).toBe('meta');
    expect(cfg.verifyToken).toBe('v');
  });

  it('sem o App Secret o canal NÃO liga: não daria para saber se quem chama é a Meta', () => {
    const cfg = makeWhatsAppSender({
      PULSO_WHATSAPP_PHONE_ID: '123',
      PULSO_WHATSAPP_TOKEN: 'tok',
    } as NodeJS.ProcessEnv);
    expect(cfg.sender).toBeNull();
  });

  it('ponte de teste: só liga com segredo comprido', () => {
    const com = (s: string) => makeWhatsAppSender({ PULSO_WHATSAPP_BRIDGE_SECRET: s } as NodeJS.ProcessEnv).bridgeSecret;
    expect(com('curto')).toBeNull();
    expect(com('a'.repeat(32))).toBe('a'.repeat(32));
  });

  it('sem credenciais: canal desligado (sender null)', () => {
    expect(makeWhatsAppSender({} as NodeJS.ProcessEnv).sender).toBeNull();
    expect(makeWhatsAppSender({ PULSO_WHATSAPP_PROVIDER: 'none' } as NodeJS.ProcessEnv).sender).toBeNull();
  });
});
