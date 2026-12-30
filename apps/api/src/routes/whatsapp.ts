import type { FastifyBaseLogger, FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

import type { ChatModel } from '../ai/chat';
import type { AlertWriterModel } from '../ai/writer';
import { companyFromRequest, userFromRequest } from '../auth';
import {
  answerIncoming,
  NOT_LINKED_REPLY,
  parseIncomingMessages,
  toMetaReply,
  verifyMetaSignature,
  type IncomingMessage,
  type MetaWebhookPayload,
  type WhatsAppSender,
} from '../channels/whatsapp';
import type { Sql } from '../db';
import { constantTimeEqual } from '../http';
import type { PushSender } from '../push';
import { QuotaExceededError } from '../quota';
import { CompanyNotFoundError, converse } from '../services/conversation';
import { answerFile, FILE_TOO_BIG_REPLY, MAX_FILE_BYTES, proposeFile } from '../services/whatsapp-files';
import {
  companyByPhone,
  confirmCode,
  openCode,
  openLink,
  readCode,
  saveTestNumber,
  testNumber,
} from '../services/whatsapp-link';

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
    filename: { type: 'string', maxLength: 512 },
    contentBase64: { type: 'string', minLength: 1 },
  },
} as const;

const helloBodySchema = {
  type: 'object',
  required: ['number'],
  additionalProperties: false,
  properties: { number: { type: 'string', pattern: '^\\d{8,15}$' } },
} as const;

export interface WhatsAppRouteOptions {
  chatModel?: ChatModel | null;
  sender?: WhatsAppSender | null;
  verifyToken?: string | null;
  appSecret?: string | null;
  bridgeSecret?: string | null;
  /** Número do Ivo, para o app abrir a conversa com o código pronto. */
  number?: string | null;
  /** Os mesmos do envio de arquivo pelo app: guardar um extrato recalcula o painel. */
  alertWriter?: AlertWriterModel | null;
  pushSender?: PushSender | null;
}

export function registerWhatsApp(app: FastifyInstance, sql: Sql, opts: WhatsAppRouteOptions = {}) {
  const { chatModel = null, sender = null, verifyToken = null, appSecret = null, bridgeSecret = null } = opts;
  const statementDeps = { alertWriter: opts.alertWriter ?? null, pushSender: opts.pushSender ?? null, log: app.log };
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

  // telefone do remetente → empresa: só vínculo com a posse do número provada.
  const resolveCompanyByPhone = (phone: string) => companyByPhone(sql, phone);

  /**
   * Uma mensagem → uma resposta, igual nos dois transportes. O que é regra fixa
   * (código de posse, arquivo, sim ou não) resolve em código, sem gastar IA; o
   * resto é conversa. `baixar` devolve null quando o arquivo passa do teto.
   */
  const responder = async (msg: IncomingMessage, baixar?: () => Promise<Buffer | null>): Promise<string> => {
    const codigo = msg.text === null ? null : readCode(msg.text);
    if (codigo) return confirmCode(sql, msg.from, codigo);
    const companyId = await resolveCompanyByPhone(msg.from);
    if (companyId && msg.type === 'document' && baixar) {
      const data = await baixar();
      if (!data) return FILE_TOO_BIG_REPLY;
      return proposeFile(sql, companyId, { filename: msg.file?.filename ?? 'arquivo', data });
    }
    if (companyId && msg.text !== null) {
      const r = await answerFile(sql, companyId, msg.text, statementDeps);
      if (r) return r;
    }
    const out = await answerIncoming({ resolveCompanyByPhone, converse: converseWhatsApp }, msg);
    return out.text.body;
  };

  /** Responde uma mensagem. Nunca lança: erro vira log e um aviso ao dono. */
  const processar = async (msg: IncomingMessage, log: FastifyBaseLogger): Promise<void> => {
    const enviar = async (body: string) => {
      if (!sender) return;
      const r = await sender.send(toMetaReply(msg.from, body));
      if (!r.ok) log.warn({ err: r.error }, 'whatsapp: falha ao enviar resposta');
    };
    try {
      const mediaId = msg.file?.mediaId;
      const baixar = mediaId && sender?.download ? () => sender.download!(mediaId, MAX_FILE_BYTES) : undefined;
      await enviar(await responder(msg, baixar));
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
   *
   * Arquivo vem em dois tempos: primeiro só o aviso (sem conteúdo), e o servidor
   * pede `sendFile` se o número for de cliente. Documento de quem não é cliente
   * nunca sai do computador da ponte.
   */
  if (bridgeSecret) {
    // antes de ler o corpo: sem o segredo, ninguém ocupa memória com arquivo
    const exigirSegredo = async (req: FastifyRequest, reply: FastifyReply) => {
      const segredo = req.headers['x-bridge-secret'];
      if (typeof segredo !== 'string' || !constantTimeEqual(segredo, bridgeSecret)) {
        req.log.warn('whatsapp: ponte com segredo inválido');
        return reply.code(401).send({ error: 'não autorizado' });
      }
    };

    // ao conectar, a ponte diz em que número está: é para lá que o app abre a conversa
    app.post<{ Body: { number: string } }>(
      '/channels/whatsapp/bridge/hello',
      { schema: { body: helloBodySchema }, onRequest: exigirSegredo },
      async (req) => {
        await saveTestNumber(sql, req.body.number);
        return { ok: true };
      },
    );

    app.post<{
      Body: { from: string; id: string; type: string; text?: string | null; filename?: string; contentBase64?: string };
    }>(
      '/channels/whatsapp/bridge',
      {
        // o arquivo vem em base64, que infla um terço
        bodyLimit: Math.ceil(MAX_FILE_BYTES * 1.4),
        schema: { body: bridgeBodySchema },
        onRequest: exigirSegredo,
      },
      async (req) => {
        const { from, id, type, filename, contentBase64 } = req.body;
        const texto = req.body.text?.trim() ?? '';
        if (type === 'text' && !texto) return { reply: null };
        const cliente = (await resolveCompanyByPhone(from)) !== null;
        if (!cliente && !readCode(texto)) return { reply: null, linked: false };
        if (type === 'document' && !contentBase64) return { reply: null, sendFile: true };
        if (!(await mensagemNova(`ponte:${id}`))) return { reply: null, duplicate: true };
        try {
          const body = await responder(
            {
              from,
              id,
              type,
              text: type === 'text' ? texto : null,
              ...(filename ? { file: { mediaId: id, filename } } : {}),
            },
            async () => Buffer.from(contentBase64 ?? '', 'base64'),
          );
          return body === NOT_LINKED_REPLY ? { reply: null, linked: false } : { reply: body };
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

  /**
   * O canal está de pé para ESTE usuário? Com a ponte de teste, só para quem opera:
   * cliente não pode ligar o número a um canal que depende de um computador ligado.
   */
  const canalAberto = async (req: Parameters<typeof userFromRequest>[1]) =>
    sender !== null || (bridgeSecret !== null && (await userFromRequest(sql, req))?.role === 'admin');

  /** Para onde o app abre a conversa: o número oficial ou, no teste, o da ponte. */
  const numeroDoIvo = async () => opts.number ?? (bridgeSecret !== null && sender === null ? testNumber(sql) : null);

  // Opt-in do dono logado: abre um código e devolve a conversa pronta para enviar.
  // O vínculo nasce quando a mensagem chega (services/whatsapp-link.ts).
  app.post('/me/whatsapp', async (req, reply) => {
    const company = await companyFromRequest(sql, req);
    if (!company) return reply.code(401).send({ error: 'Faça login.' });
    if (!(await canalAberto(req))) {
      return reply.code(409).send({ error: 'O WhatsApp do Ivo ainda não está no ar.' });
    }
    return { pending: await openCode(sql, company.id, await numeroDoIvo()) };
  });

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
      FROM whatsapp_contacts WHERE company_id = ${company.id} AND verified_at IS NOT NULL
      ORDER BY opted_in_at DESC LIMIT 1`;
    return {
      available: await canalAberto(req),
      linked: Boolean(row),
      phone: (row?.phone as string | undefined) ?? null,
      optedInAt: (row?.opted_in_at as string | undefined) ?? null,
      // código aberto: o app mostra de novo quando o dono volta do WhatsApp
      pending: await openLink(sql, company.id, await numeroDoIvo()),
    };
  });

  // Desliga o WhatsApp da conta (opt-out).
  app.delete('/me/whatsapp', async (req, reply) => {
    const company = await companyFromRequest(sql, req);
    if (!company) return reply.code(401).send({ error: 'Faça login.' });
    await sql.begin(async (tx) => {
      await tx`DELETE FROM whatsapp_contacts WHERE company_id = ${company.id}`;
      await tx`DELETE FROM whatsapp_links WHERE company_id = ${company.id}`;
      await tx`DELETE FROM whatsapp_files WHERE company_id = ${company.id}`;
    });
    req.log.info({ companyId: company.id }, 'whatsapp desligado da conta');
    return { linked: false };
  });
}
