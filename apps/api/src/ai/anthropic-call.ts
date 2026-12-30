/**
 * O que toda chamada à Anthropic tem em comum: quanto espaço dar à resposta,
 * quanto deixar o modelo pensar e como ler o que voltou.
 *
 * POR QUE EXISTE: na geração 5 o modelo PENSA antes de responder, por padrão, e
 * esse pensamento sai do MESMO `max_tokens` da resposta. Com um teto curto (a
 * conversa usava 700), o pensamento podia gastar tudo e a resposta voltava vazia
 * ou cortada no meio. Para o dono, isso aparecia como "não tenho esse número".
 *
 * `max_tokens` é limite, não consumo: só se paga o que o modelo escreve. Quem
 * controla o gasto é o esforço (`effort`).
 */

import type Anthropic from '@anthropic-ai/sdk';

/** Espaço para pensar E responder. Folgado de propósito (não é consumo). */
export const MAX_OUTPUT_TOKENS = 8000;

export type Effort = 'low' | 'medium' | 'high';

/** Modelos antigos que recusam o parâmetro `effort` (a chamada daria erro 400). */
const SEM_EFFORT = /haiku-4-5|sonnet-4-5|opus-4-1/;

/** `{ effort }` quando o modelo aceita; `{}` quando não. */
export function effortFor(model: string, effort: Effort): { effort?: Effort } {
  return SEM_EFFORT.test(model) ? {} : { effort };
}

/**
 * O texto da resposta, ou erro quando ela não serve: recusada, cortada pelo teto
 * ou vazia. Resposta cortada é erro DE PROPÓSITO: meia frase sobre dinheiro pode
 * dizer o contrário da frase inteira.
 */
export function responseText(res: Pick<Anthropic.Message, 'stop_reason' | 'content'>): string {
  if (res.stop_reason === 'refusal') throw new Error('Modelo recusou a solicitação.');
  if (res.stop_reason === 'max_tokens') throw new Error('Resposta cortada pelo teto de tokens.');
  const text = res.content
    .map((b) => (b.type === 'text' ? b.text : ''))
    .join('')
    .trim();
  if (!text) throw new Error('Resposta vazia do modelo.');
  return text;
}
