import type { FastifyBaseLogger, FastifyInstance } from 'fastify';

import type { ChatModel } from '../ai/chat';
import { companyFromRequest, userFromRequest } from '../auth';
import {
  answerIncoming,
  normalizePhone,
  parseIncomingMessages,
  phoneVariants,
  toMetaReply,
  verifyMetaSignature,
  type IncomingMessage,
  type MetaWebhookPayload,
  type WhatsAppSender,
} from '../channels/whatsapp';
import type { Sql } from '../db';
import { constantTimeEqual } from '../http';
import { QuotaExceededError } from '../quota';
import { CompanyNotFoundError, converse } from '../services/conversation';

/**
 * Canal WHATSAPP — o TRANSPORTE que faltava para ligar o canal.
 *
 * O adaptador puro (channels/whatsapp.ts) já traduz Meta ⇄ cérebro; aqui só
 * ligamos os fios: verificação do webhook, receber a mensagem real, resolver o
 * telefone → empresa (opt-in), chamar o MESMO `converse` e ENVIAR a resposta pela
 * Graph API. NUNCA uma segunda IA. Fica ativo só quando há credenciais (o `sender`
 * vem da fábrica por ambiente); sem elas, as rotas existem mas o canal não entrega.
 */

/** Mensagem quando a cota de conversa do plano estourou. */
const MSG_LIMITE =
  'Você chegou ao limite de conversas do seu plano neste mês. Seus alertas e números seguem no ' +
  'aplicativo, e no próximo ciclo a conversa por aqui volta.';

/** Deu errado do nosso lado: o dono não pode ficar falando sozinho. */
const MSG_FALHA = 'Tive um problema para responder agora. Me pergunte de novo daqui a pouco.';

declare module 'fastify' {
  interface FastifyInstance {
    /** Espera terminar as respostas de WhatsApp em andamento (desligamento e testes). */
    whatsappIdle: () => Promise<void>;
  }
}

/** O que a ponte de teste manda: uma mensagem por vez, já sem o formato da Meta. */
const bridgeBodySchema = {
  type: 'object',
  required: ['from', 'id', 'type'],
  additionalProperties: false,
  properties: {
    from: { type: 'string', pattern: '^\\d{8,15}$' },
    id: { type: 'string', minLength: 1, maxLength: 200 },
    type: { type: 'string', minLength: 1, maxLength: 40 },
    text: { type: ['string', 'null'], maxLength: 8000 },
  },
} as const;

const linkBodySchema = {
  type: 'object',
  required: ['phone'],
  additionalProperties: false,
  properties: { phone: { type: 'string', minLength: 8, maxLength: 20 } },
} as const;

export function registerWhatsApp(
  app: FastifyInstance,
  sql: Sql,
  chatModel: ChatModel | null = null,
  sender: WhatsAppSender | null = null,
  verifyToken: string | null = null,
  appSecret: string | null = null,
  bridgeSecret: string | null = null,
) {
  // fecha o cérebro sobre (sql, chatModel): o WhatsApp é só mais um canal dele.
  const converseWhatsApp = (input: { companyId: string; userMessage: string; channel: 'whatsapp' }) =>
    converse({ sql, chatModel, log: app.log }, input);

  // respostas em andamento: o webhook confirma na hora e o trabalho segue por trás
  const pending = new Set<Promise<void>>();
  app.decorate('whatsappIdle', async () => {
    while (pending.size > 0) await Promise.all(pending);
  });
  // ao desligar o servidor, termina de responder quem já perguntou
  app.addHook('onClose', () => app.whatsappIdle());

  // resolve o telefone do remetente → empresa, pelo opt-in em whatsapp_contacts.
  const resolveCompanyByPhone = async (phone: string): Promise<string | null> => {
    const [row] = await sql`
      SELECT company_id FROM whatsapp_contacts
      WHERE phone IN ${sql(phoneVariants(phone))}
      ORDER BY (phone = ${phone}) DESC
      LIMIT 1`;
    return (row?.company_id as string | undefined) ?? null;
  };

  /** Responde uma mensagem. Nunca lança: erro vira log e um aviso ao dono. */
  const processar = async (msg: IncomingMessage, log: FastifyBaseLogger): Promise<void> => {
    const enviar = async (body: string) => {
      if (!sender) return;
      const r = await sender.send(toMetaReply(msg.from, body));
      if (!r.ok) log.warn({ err: r.error }, 'whatsapp: falha ao enviar resposta');
    };
    try {
      const out = await answerIncoming({ resolveCompanyByPhone, converse: converseWhatsApp }, msg);
      await enviar(out.text.body);
    } catch (e) {
      if (e instanceof CompanyNotFoundError) {
        log.warn('whatsapp: empresa some do contato');
        return;
      }
      const cota = e instanceof QuotaExceededError;
      if (!cota) log.error({ err: e }, 'whatsapp: falha ao processar mensagem recebida');
      await enviar(cota ? MSG_LIMITE : MSG_FALHA).catch((err) =>
        log.error({ err }, 'whatsapp: falha ao avisar o dono'),
      );
    }
  };

  /** Primeira vez que esta mensagem aparece? (o provedor pode entregar de novo) */
  const mensagemNova = async (id: string): Promise<boolean> => {
    const inserted = await sql`
      INSERT INTO whatsapp_inbound (message_id) VALUES (${id})
      ON CONFLICT (message_id) DO NOTHING RETURNING message_id`;
    return inserted.length > 0;
  };

  /**
   * PONTE DE TESTE: um programa no computador de quem opera, conectado a um
   * número próprio de WhatsApp, entrega a mensagem aqui e envia a resposta que
   * voltar. Existe só para testar antes do número oficial; o cérebro, a cota e o
   * vínculo do telefone são os MESMOS. Sem o segredo no ambiente, a rota nem existe.
   *
   * Diferente do canal oficial, número não ligado fica em SILÊNCIO (`reply: null`):
   * o aparelho é de uma pessoa, e quem escrever para ela não pode receber um robô.
   */
  if (bridgeSecret) {
    app.post<{ Body: { from: string; id: string; type: string; text?: string | null } }>(
      '/channels/whatsapp/bridge',
      { schema: { body: bridgeBodySchema } },
      async (req, reply) => {
        const segredo = req.headers['x-bridge-secret'];
        if (typeof segredo !== 'string' || !constantTimeEqual(segredo, bridgeSecret)) {
          req.log.warn('whatsapp: ponte com segredo inválido');
          return reply.code(401).send({ error: 'não autorizado' });
        }
        const { from, id, type } = req.body;
        const texto = req.body.text?.trim() ?? '';
        if (type === 'text' && !texto) return { reply: null };
        if (!(await resolveCompanyByPhone(from))) return { reply: null, linked: false };
        if (!(await mensagemNova(`ponte:${id}`))) return { reply: null, duplicate: true };
        try {
          const out = await answerIncoming(
            { resolveCompanyByPhone, converse: converseWhatsApp },
            { from, id, type, text: type === 'text' ? texto : null },
          );
          return { reply: out.text.body };
        } catch (e) {
          if (e instanceof QuotaExceededError) return { reply: MSG_LIMITE };
          req.log.error({ err: e }, 'whatsapp: falha ao responder pela ponte');
          return { reply: MSG_FALHA };
        }
      },
    );
  }

  // Handshake de verificação (Meta): GET com hub.mode/hub.verify_token/hub.challenge.
  // Comparação do token em tempo constante.
  app.get<{ Querystring: Record<string, string> }>('/webhooks/whatsapp', async (req, reply) => {
    const q = req.query;
    if (q['hub.mode'] === 'subscribe' && verifyToken && constantTimeEqual(q['hub.verify_token'] ?? '', verifyToken)) {
      return reply.type('text/plain').send(q['hub.challenge'] ?? '');
    }
    req.log.warn({ temToken: Boolean(verifyToken) }, 'verificação do webhook do whatsapp recusada');
    return reply.code(403).send({ error: 'verificação falhou' });
  });

  // Entrada: mensagens recebidas. Registrada num ESCOPO isolado com parser que
  // guarda o corpo CRU (rawBody) — necessário para conferir a assinatura HMAC da
  // Meta sem alterar o parser JSON global das outras rotas.
  app.register(async (scope) => {
    scope.addContentTypeParser('application/json', { parseAs: 'buffer' }, (_req, body, done) => {
      const buf = body as Buffer;
      (_req as unknown as { rawBody?: Buffer }).rawBody = buf;
      if (buf.length === 0) return done(null, undefined);
      try {
        done(null, JSON.parse(buf.toString('utf8')));
      } catch (e) {
        (e as { statusCode?: number }).statusCode = 400;
        done(e as Error, undefined);
      }
    });

    // Confirma 200 logo e responde por trás: a IA leva segundos, e a Meta reentrega
    // quando a confirmação demora. A resposta é da conversa (o mesmo cérebro do
    // app), nunca uma segunda IA.
    scope.post<{ Body: MetaWebhookPayload }>('/webhooks/whatsapp', async (req, reply) => {
    // assinatura da Meta: com o App Secret configurado, corpo forjado é recusado.
    if (appSecret) {
      const raw = (req as unknown as { rawBody?: Buffer }).rawBody ?? Buffer.alloc(0);
      const sig = req.headers['x-hub-signature-256'];
      if (!verifyMetaSignature(raw, typeof sig === 'string' ? sig : undefined, appSecret)) {
        req.log.warn('whatsapp: assinatura do webhook inválida');
        return reply.code(401).send({ error: 'assinatura inválida' });
      }
    }
    let duplicadas = 0;
    const novas: IncomingMessage[] = [];
    for (const msg of parseIncomingMessages(req.body)) {
      // idempotência: a Meta reentrega; não responder/gravar a mesma mensagem 2x.
      if (msg.id && !(await mensagemNova(msg.id))) {
        duplicadas++;
        continue;
      }
      novas.push(msg);
    }

    if (novas.length > 0) {
      // em ordem, uma de cada vez: a segunda pergunta precisa enxergar a primeira
      const job = (async () => {
        for (const msg of novas) await processar(msg, req.log);
      })();
      pending.add(job);
      void job.finally(() => pending.delete(job));
    }
    return reply.code(200).send(duplicadas > 0 ? { ok: true, duplicate: true } : { ok: true });
    });
  });

  // Opt-in do dono logado: liga este WhatsApp à empresa dele (um telefone → uma empresa).
  app.post<{ Body: { phone: string } }>(
    '/me/whatsapp',
    { schema: { body: linkBodySchema } },
    async (req, reply) => {
      const company = await companyFromRequest(sql, req);
      if (!company) return reply.code(401).send({ error: 'Faça login.' });
      const phone = normalizePhone(req.body.phone);
      // BR: 55 + DDD(2) + número(8-9) = 12 ou 13 dígitos
      if (phone.length < 12 || phone.length > 13) {
        return reply.code(422).send({ error: 'Informe um número de WhatsApp válido com DDD.' });
      }
      await sql`
        INSERT INTO whatsapp_contacts (company_id, phone) VALUES (${company.id}, ${phone})
        ON CONFLICT (phone) DO UPDATE SET company_id = ${company.id}, opted_in_at = now()`;
      req.log.info({ companyId: company.id }, 'whatsapp ligado à conta');
      return { linked: true, phone };
    },
  );

  // Estado do vínculo do dono logado.
  //
  // `available` diz se o CANAL está de pé (número oficial configurado no
  // ambiente). O app usa isso para não prometer o que não entrega: sem canal,
  // mostra "em breve" em vez de um campo que liga o dono a lugar nenhum. No dia
  // em que as credenciais entrarem no servidor, a tela se abre sozinha.
  app.get('/me/whatsapp', async (req, reply) => {
    const company = await companyFromRequest(sql, req);
    if (!company) return reply.code(401).send({ error: 'Faça login.' });
    const [row] = await sql`
      SELECT phone, opted_in_at::text AS opted_in_at
      FROM whatsapp_contacts WHERE company_id = ${company.id}
      ORDER BY opted_in_at DESC LIMIT 1`;
    // com a ponte de teste, a tela abre só para quem opera: cliente não pode ligar
    // o número a um canal que depende de um computador ligado
    const emTeste = sender === null && bridgeSecret !== null;
    const podeTestar = emTeste && (await userFromRequest(sql, req))?.role === 'admin';
    return {
      available: sender !== null || podeTestar,
      linked: Boolean(row),
      phone: (row?.phone as string | undefined) ?? null,
      optedInAt: (row?.opted_in_at as string | undefined) ?? null,
    };
  });

  // Desliga o WhatsApp da conta (opt-out).
  app.delete('/me/whatsapp', async (req, reply) => {
    const company = await companyFromRequest(sql, req);
    if (!company) return reply.code(401).send({ error: 'Faça login.' });
    await sql`DELETE FROM whatsapp_contacts WHERE company_id = ${company.id}`;
    req.log.info({ companyId: company.id }, 'whatsapp desligado da conta');
    return { linked: false };
  });
}
