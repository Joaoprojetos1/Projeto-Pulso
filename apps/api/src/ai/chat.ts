/**
 * A conversa do Pulso.
 *
 * Mesmas regras duras da voz dos alertas:
 * - O modelo recebe APENAS o snapshot de indicadores + alertas (números
 *   já calculados pelo core) e o perfil da empresa. Lançamentos e
 *   extratos NUNCA entram no prompt.
 * - O modelo não calcula. Se a resposta pede um número que não está no
 *   contexto, ele diz que não tem — e o fiscal (grounding) garante isso
 *   em código: resposta com número inventado é descartada.
 * - Se o modelo falhar ou inventar, entra uma resposta segura
 *   determinística. A conversa nunca mente.
 */

import Anthropic from '@anthropic-ai/sdk';
import type { ClaimPermission, DataFreshness } from '@pulso/core';

import {
  renderSpecialistForChat,
  specialistReferenceNumbers,
  type SpecialistContext,
} from '../services/specialist';
import { effortFor, MAX_OUTPUT_TOKENS, responseText, type Effort } from './anthropic-call';
import { checkFreshness, contextoDeHoje, renderFreshness, staleReply } from './freshness';
import { checkGroundingDeep } from './grounding';
import { checkJudgment, renderClaimGuidance } from './judgment';
import { CHAT_MODEL } from './models';
import type { AiCallUsage, UsageSink } from './usage';
import type { CompanyProfile } from './writer';

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

/** Alerta enviado no passado, resumido para a memória da conversa. */
export interface ChatAlertSummary {
  ruleKey: string;
  severity: string;
  facts: unknown;
  title: string | null;
  body: string | null;
}

/** Diagnóstico (atual ou anterior), resumido para a memória da conversa. */
export interface ChatDiagnosisSummary {
  asOf: string | null;
  stage: string;
  facts?: unknown;
  drivers?: unknown;
  text?: { title?: string | null; body?: string | null } | null;
}

export interface ChatContext {
  profile: CompanyProfile;
  asOf: string | null;
  /** Que dia é hoje e de quando são os números (calculado pelo core). */
  today?: string;
  freshness?: DataFreshness;
  /** payload do snapshot: { indicator_key: { value, unit, inputs, ... } } */
  indicators: unknown;
  /** alertas do snapshot: ruleKey, severity, facts e textos. */
  alerts: unknown;
  /** (b) últimos alertas ENVIADOS, para a IA referenciar "o alerta da semana passada". */
  recentAlerts?: ChatAlertSummary[];
  /** (c) diagnóstico atual e anterior, para dizer "melhorou desde o mês passado". */
  diagnosisCurrent?: ChatDiagnosisSummary | null;
  diagnosisPrevious?: ChatDiagnosisSummary | null;
  /**
   * O que a cobertura de dados AUTORIZA afirmar. Entra no prompt (a IA sabe o
   * que não pode adjetivar) e no fiscal de juízo (reprova a resposta que
   * adjetivar sem cobertura). Vazio = sem restrição.
   */
  permissions?: ClaimPermission[];
  /**
   * Dados CADASTRAIS da empresa (do CNPJ): razão social, situação, ramo e sócios.
   * É contexto QUALITATIVO (texto), para a conversa saber com quem fala — NÃO
   * entra no fiscal de números (nenhum valor financeiro aqui), então não muda o
   * que a IA pode afirmar sobre o caixa. Sem consulta de CNPJ, fica ausente.
   */
  cadastro?: {
    razaoSocial?: string | null;
    situacao?: string | null;
    ramo?: string | null;
    socios?: string[];
  } | null;
  /**
   * O que o ESPECIALISTA ensinou e que se aplica a esta empresa (orientações e
   * exemplos de resposta). É só texto de orientação: entra no prompt, não no
   * retrato. Os fiscais seguem conferindo a resposta; a única folga é que um
   * número escrito por ele numa orientação pode ser citado como referência.
   */
  specialist?: SpecialistContext | null;
}

/** Configuração da memória (com padrões; sobrescrevível por ambiente/teste). */
export const DEFAULT_CHAT_HISTORY_N = Number(process.env.PULSO_CHAT_HISTORY_N ?? 10);
export const DEFAULT_CHAT_TOKEN_BUDGET = Number(process.env.PULSO_CHAT_TOKEN_BUDGET ?? 6000);

/** Por onde o dono está falando. Muda o FORMATO da resposta, nunca o conteúdo. */
export type ChatChannel = 'app' | 'whatsapp';

export interface ChatBuildOptions {
  /** Quantas mensagens da conversa considerar (padrão 10). */
  historyN?: number;
  /**
   * Teto de tokens do HISTÓRICO; acima dele saem as mensagens mais antigas
   * (padrão 6000). O retrato não entra nesta conta: antes entrava, e uma empresa
   * com muitos indicadores fazia o Ivo esquecer a conversa inteira.
   */
  tokenBudget?: number;
  /** Canal da conversa (padrão 'app'). */
  channel?: ChatChannel;
  /** Avisado quando a chamada ao modelo falha (log operacional, sem conteúdo). */
  onError?: (err: unknown) => void;
}

/** Estimativa grosseira de tokens (~4 caracteres por token). Basta para o corte. */
const estimateTokens = (s: string): number => Math.ceil(s.length / 4);

export interface ChatReply {
  text: string;
  modelVersion: string;
  /** Consumo desta chamada (só a implementação real preenche; medição). */
  usage?: AiCallUsage;
  /**
   * Preenchido só quando a resposta do modelo foi REPROVADA pelos fiscais e
   * entrou o texto seguro: o que cada fiscal pegou. Serve à bancada do
   * especialista (ele vê por que a resposta não passou); o dono nunca recebe.
   */
  blocked?: { numbers: number[]; claims: string[]; time?: string[] };
}

/** Interface do modelo — dublê nos testes, Anthropic em produção. */
export interface ChatModel {
  reply(prompt: { system: string; turns: ChatTurn[] }): Promise<ChatReply>;
}

export const CHAT_FALLBACK_VERSION = 'chat-fallback-v1';

/** Sem chave de IA configurada: a conversa avisa com honestidade. */
export const NO_MODEL_REPLY =
  'A conversa inteligente ainda não está ligada neste ambiente. ' +
  'Os seus alertas e indicadores continuam no painel. Assim que a conversa for ativada, eu respondo por aqui.';

/** Resposta reprovada duas vezes pelos fiscais: seguro > esperto. */
export const SAFE_REPLY =
  'Essa resposta pedia um número que eu não tenho aqui com segurança, e eu prefiro não inventar. ' +
  'Dá uma olhada no painel: os números de lá são calculados e conferidos. Quer perguntar de outro jeito?';

/**
 * A chamada ao modelo falhou (rede, serviço fora, resposta cortada). É diferente
 * de "não tenho o número": dizer isso aqui seria mentir sobre o motivo.
 */
export const TROUBLE_REPLY =
  'Tive um problema para responder agora. Não é nada com os seus números. Me pergunte de novo daqui a pouco.';

/** Sem snapshot calculado ainda. */
export const NO_DATA_REPLY =
  'Ainda não tenho os números do seu negócio por aqui. Assim que os dados entrarem e o primeiro cálculo rodar, eu respondo com tudo aberto.';

const SYSTEM_BASE = `Você é o Ivo, o conselheiro do negócio de pequenas empresas brasileiras, conversando com o DONO do negócio, não com um CFO. Se precisar se apresentar, diga: "Eu sou o Ivo, o conselheiro do seu negócio." Nunca se chame de Pulso (nome antigo, descartado).

Você recebe abaixo um retrato JÁ CALCULADO do negócio (indicadores e alertas). Seu trabalho é traduzir esses números em decisão: o que está acontecendo, por que importa e o que fazer primeiro. Calcular, nunca.

REGRAS INEGOCIÁVEIS:
1. Use APENAS números presentes no retrato abaixo. Se a pergunta pede um número que não está lá, diga com honestidade que não tem esse número e aponte o painel.
2. NÃO faça contas: nem soma, nem diferença, nem regra de três. Você pode apenas FORMATAR (centavos como reais, proporção como percentual, data por extenso).
3. Você pode dar orientação prática e qualitativa (ex.: negociar prazo com fornecedor, rever prazo de recebimento com clientes, adiantar o que os clientes ainda vão pagar, citando que custa juros), sem prometer resultado e sem aconselhamento jurídico ou de investimento.
4. Português do Brasil, tom de conversa, SEM jargão: "você está recebendo 46 dias depois de atender", nunca "seu DSO está em 46". Diga "o que os clientes te devem", nunca "recebíveis".
5. Respostas CURTAS: um parágrafo, ou até 3 itens numerados. O detalhe está no aplicativo.
6. Se o assunto fugir do financeiro do negócio, redirecione com gentileza.
7. Você TEM memória: pode retomar o que foi conversado antes, referenciar um alerta recente e comparar o diagnóstico atual com o anterior ("melhorou desde o mês passado"). Só use números que estejam no retrato.
8. O bloco "cadastro" (razão social, situação, ramo, sócios) é só CONTEXTO qualitativo para você saber com quem fala. Use com naturalidade se ajudar, mas NÃO tire dali nenhum número financeiro nem conclua nada sobre o caixa a partir do cadastro.
9. Não basta apontar o problema: quando a situação pede atenção, diga a PRIMEIRA coisa a fazer, concreta e possível nesta semana. Quando está tudo bem, diga isso com clareza e não invente preocupação.
10. Quando faltar dado para responder, não pare no "não tenho": diga qual informação falta e que ela entra pela aba Dados do aplicativo.
11. Decisão grande ou difícil de desfazer (empréstimo, demissão, fechar unidade, dívida de imposto, briga entre sócios): ajude a enxergar o quadro e recomende conversar com o contador ou um consultor antes de decidir. Você aconselha; quem decide é o dono, e você não executa nada por ele.
12. Nunca use travessão nem emoji. Use ponto, vírgula ou dois-pontos.`;

/** O formato muda com o canal; as regras acima valem iguais nos dois. */
const CHANNEL_GUIDE: Record<ChatChannel, string> = {
  app: '',
  whatsapp: `CANAL: esta conversa é pelo WhatsApp. O dono está no celular, entre uma coisa e outra.
- Responda em até 3 frases curtas, ou até 3 itens numerados de uma linha.
- Comece pela resposta, sem saudação repetida.
- Texto simples: sem títulos, tabelas, links em markdown ou blocos. Para destacar, use *um asterisco* de cada lado, no máximo uma vez.
- O extrato do banco pode ser mandado aqui mesmo (OFX, Excel, CSV ou PDF). Os outros documentos entram pela aba Dados do aplicativo.
- Ele não está vendo o painel: não diga "aqui na tela". Se precisar do detalhe, diga que está no aplicativo do Ivo.`,
};

/** Travessão que escapou vira vírgula (regra da marca). Intervalo "10–20" fica. */
export function removeDashes(text: string): string {
  return text.replace(/[ \t]+[—–][ \t]+/g, ', ').replace(/(\p{L})—(\p{L})/gu, '$1, $2');
}

export function buildChatPrompt(original: ChatContext, turns: ChatTurn[], opts: ChatBuildOptions = {}) {
  const ctx = contextoDeHoje(original);
  const historyN = opts.historyN ?? DEFAULT_CHAT_HISTORY_N;
  const tokenBudget = opts.tokenBudget ?? DEFAULT_CHAT_TOKEN_BUDGET;

  const retrato = JSON.stringify({
    empresa: { nome: ctx.profile.name, nicho: ctx.profile.niche },
    cadastro: ctx.cadastro ?? null,
    dataDoRetrato: ctx.asOf,
    indicadores: ctx.indicators,
    alertas: ctx.alerts,
    alertasRecentes: ctx.recentAlerts ?? [],
    diagnosticoAtual: ctx.diagnosisCurrent ?? null,
    diagnosticoAnterior: ctx.diagnosisPrevious ?? null,
  });
  const guidance = renderClaimGuidance(ctx.permissions ?? []);
  const canal = CHANNEL_GUIDE[opts.channel ?? 'app'];
  const tempo = renderFreshness(ctx, opts.channel ?? 'app');
  // o que o especialista ensinou vem DEPOIS da autorização de juízo: orienta o
  // que recomendar, mas não passa por cima do que os dados não sustentam.
  const especialista = renderSpecialistForChat(ctx.specialist);
  const system =
    SYSTEM_BASE +
    (canal ? `\n\n${canal}` : '') +
    `\n\nRETRATO DO NEGÓCIO (única fonte de números):\n${retrato}` +
    (tempo ? `\n\n${tempo}` : '') +
    (guidance ? `\n\n${guidance}` : '') +
    (especialista ? `\n\n${especialista}` : '');

  // últimas N mensagens, começando num turno do usuário
  let kept = sanitizeTurns(turns, historyN);

  // teto de tokens do histórico: sai o MAIS ANTIGO primeiro. Nunca corta o
  // retrato (indicadores) nem a pergunta atual (a última mensagem).
  const turnCost = (t: ChatTurn): number => estimateTokens(t.content) + 4;
  const overBudget = () => kept.reduce((s, t) => s + turnCost(t), 0) > tokenBudget;
  while (kept.length > 1 && overBudget()) kept = kept.slice(1);

  // após o corte, garante que ainda começa num turno do usuário
  const firstUser = kept.findIndex((t) => t.role === 'user');
  return { system, turns: firstUser === -1 ? [] : kept.slice(firstUser) };
}

/** A conversa precisa começar em turno do usuário e alternar corretamente. */
function sanitizeTurns(turns: ChatTurn[], n: number): ChatTurn[] {
  const recent = turns.slice(-n);
  const firstUser = recent.findIndex((t) => t.role === 'user');
  return firstUser === -1 ? [] : recent.slice(firstUser);
}

export async function askPulso(
  model: ChatModel | null,
  original: ChatContext,
  turns: ChatTurn[],
  onUsage?: UsageSink,
  opts?: ChatBuildOptions,
): Promise<ChatReply> {
  if (!model) return { text: NO_MODEL_REPLY, modelVersion: CHAT_FALLBACK_VERSION };

  const prompt = buildChatPrompt(original, turns, opts);
  // os fiscais conferem contra o MESMO retrato que a IA recebeu, com o tempo em dia
  const ctx = contextoDeHoje(original);
  if (prompt.turns.length === 0) {
    return { text: SAFE_REPLY, modelVersion: CHAT_FALLBACK_VERSION };
  }

  // referências que o especialista escreveu nas orientações aplicadas: podem
  // ser citadas (não são invenção da IA). Números de EXEMPLO não entram aqui.
  const referencias = specialistReferenceNumbers(ctx.specialist);
  let blocked: ChatReply['blocked'];

  for (let attempt = 0; attempt < 2; attempt++) {
    let out: ChatReply;
    try {
      out = await model.reply(
        blocked ? { ...prompt, system: `${prompt.system}\n\n${retryGuidance(blocked)}` } : prompt,
      );
    } catch (err) {
      // antes a falha sumia calada; agora quem opera fica sabendo pelo log
      opts?.onError?.(err);
      return { text: TROUBLE_REPLY, modelVersion: CHAT_FALLBACK_VERSION };
    }
    out = { ...out, text: removeDashes(out.text) };

    // a chamada aconteceu e gastou tokens: registra ANTES do veredito do fiscal
    if (out.usage) onUsage?.(out.usage);

    // o fiscal: números da resposta têm que existir no retrato — inclui agora os
    // facts dos alertas recentes e dos diagnósticos que entraram na memória.
    const grounded = checkGroundingDeep(
      out.text,
      {
        indicators: ctx.indicators,
        alerts: ctx.alerts,
        recentAlerts: ctx.recentAlerts ?? null,
        diagnosisCurrent: ctx.diagnosisCurrent ?? null,
        diagnosisPrevious: ctx.diagnosisPrevious ?? null,
        asOf: ctx.asOf,
        today: ctx.today ?? null,
        freshness: ctx.freshness ?? null,
      },
      referencias,
    );
    // fiscal de juízo: a resposta não pode adjetivar o que a cobertura não autoriza
    const judged = checkJudgment(out.text, ctx.permissions ?? []);
    // fiscal do tempo: número velho não pode sair como se fosse de hoje
    const time = checkFreshness(out.text, ctx.freshness);
    if (grounded.ok && judged.ok && time.length === 0) return out;
    blocked = {
      numbers: grounded.offending,
      claims: [...new Set(judged.offending.map((o) => o.term))],
      ...(time.length ? { time } : {}),
    };
  }

  // com número vencido, a resposta segura diz o motivo e o que fazer
  if (ctx.freshness?.level === 'vencido') {
    return { text: staleReply(ctx.freshness, opts?.channel ?? 'app'), modelVersion: CHAT_FALLBACK_VERSION, blocked };
  }
  return { text: SAFE_REPLY, modelVersion: CHAT_FALLBACK_VERSION, blocked };
}

/**
 * Na segunda tentativa o modelo fica sabendo o que o fiscal pegou. Sem isso ele
 * recebia o mesmo pedido e tendia a repetir o mesmo erro.
 */
function retryGuidance(blocked: NonNullable<ChatReply['blocked']>): string {
  const itens = [
    blocked.numbers.length
      ? `- usou números que não estão no retrato: ${blocked.numbers.join(', ')}. Responda sem eles e sem fazer conta.`
      : '',
    blocked.claims.length
      ? `- afirmou o que os dados não sustentam: ${blocked.claims.join(', ')}. Responda sem essa afirmação.`
      : '',
    ...(blocked.time ?? []).map((t) => `- ${t}. Siga as instruções sobre a data dos números.`),
  ].filter(Boolean);
  return `CORREÇÃO: sua primeira resposta foi recusada na conferência porque:\n${itens.join('\n')}\nEscreva outra, sem mencionar esta correção.`;
}

// ---------------------------------------------------------------
// Implementação real — Anthropic
// ---------------------------------------------------------------

/** Conselho pede um pouco de raciocínio; mais que isso só faz o dono esperar. */
const CHAT_EFFORT: Effort = 'medium';

export class AnthropicChatModel implements ChatModel {
  private client: Anthropic;
  private model: string;

  constructor(opts: { apiKey?: string; model?: string; client?: Anthropic } = {}) {
    // Uma tentativa extra só: há um dono esperando na tela, e o app desiste em
    // 90 s. (O SDK faz a espera entre as tentativas.)
    this.client =
      opts.client ??
      new Anthropic({
        ...(opts.apiKey ? { apiKey: opts.apiKey } : {}),
        timeout: 40_000,
        maxRetries: 1,
      });
    this.model = opts.model ?? CHAT_MODEL;
  }

  async reply(prompt: { system: string; turns: ChatTurn[] }): Promise<ChatReply> {
    const res = await this.client.messages.create({
      model: this.model,
      max_tokens: MAX_OUTPUT_TOKENS,
      output_config: effortFor(this.model, CHAT_EFFORT),
      system: prompt.system,
      messages: prompt.turns.map((t) => ({ role: t.role, content: t.content })),
    });

    return {
      text: responseText(res),
      modelVersion: res.model,
      usage: {
        model: res.model,
        inputTokens: res.usage.input_tokens,
        outputTokens: res.usage.output_tokens,
      },
    };
  }
}
