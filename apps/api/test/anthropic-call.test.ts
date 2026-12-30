import type Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it, vi } from 'vitest';

import { effortFor, MAX_OUTPUT_TOKENS, responseText } from '../src/ai/anthropic-call';
import { AnthropicChatModel } from '../src/ai/chat';
import { AnthropicTextProvider } from '../src/ai/providers';
import { AnthropicAlertWriter } from '../src/ai/writer';

/**
 * O pedido que sai para a Anthropic. Os outros testes usam dublês do MODELO; aqui
 * o dublê é o CLIENTE, para conferir o teto, o esforço e a leitura da resposta.
 */

type Res = Pick<Anthropic.Message, 'stop_reason' | 'content'>;
const texto = (t: string) => ({ type: 'text', text: t, citations: null }) as Anthropic.TextBlock;
const pensamento = { type: 'thinking', thinking: '', signature: 's' } as Anthropic.ThinkingBlock;

function cliente(res: Res) {
  const create = vi.fn(async (_req: Record<string, unknown>) => ({
    model: 'claude-x',
    usage: { input_tokens: 10, output_tokens: 20 },
    ...res,
  }));
  return { create, client: { messages: { create } } as unknown as Anthropic };
}
const ok = (t: string): Res => ({ stop_reason: 'end_turn', content: [pensamento, texto(t)] });

describe('responseText', () => {
  it('pula o pensamento e devolve só o texto', () => {
    expect(responseText(ok(' Tudo certo. '))).toBe('Tudo certo.');
  });
  it('resposta cortada pelo teto é erro, nunca meia frase', () => {
    expect(() => responseText({ stop_reason: 'max_tokens', content: [texto('Seu caixa não')] })).toThrow(/cortada/);
  });
  it('só pensamento, sem texto, é erro', () => {
    expect(() => responseText({ stop_reason: 'end_turn', content: [pensamento] })).toThrow(/vazia/);
  });
  it('recusa é erro', () => {
    expect(() => responseText({ stop_reason: 'refusal', content: [] })).toThrow(/recusou/);
  });
});

describe('effortFor', () => {
  it('só manda o esforço para modelo que aceita', () => {
    expect(effortFor('claude-sonnet-5', 'medium')).toEqual({ effort: 'medium' });
    expect(effortFor('claude-haiku-4-5', 'medium')).toEqual({});
  });
});

describe('o pedido que sai', () => {
  it('conversa: teto com folga para pensar', async () => {
    const { create, client } = cliente(ok('Oi.'));
    const r = await new AnthropicChatModel({ client, model: 'claude-sonnet-5' }).reply({
      system: 's',
      turns: [{ role: 'user', content: 'oi' }],
    });
    expect(r.text).toBe('Oi.');
    expect(create.mock.calls[0]![0]).toMatchObject({
      max_tokens: MAX_OUTPUT_TOKENS,
      output_config: { effort: 'medium' },
    });
  });

  it('aviso: mantém o formato e ganha a mesma folga', async () => {
    const { create, client } = cliente(ok('{"title":"T","body":"B."}'));
    const r = await new AnthropicAlertWriter({ client, model: 'claude-opus-5' }).write({ system: 's', user: 'u' });
    expect(r).toMatchObject({ title: 'T', body: 'B.' });
    expect(create.mock.calls[0]![0]).toMatchObject({
      max_tokens: MAX_OUTPUT_TOKENS,
      output_config: { effort: 'low', format: { type: 'json_schema' } },
    });
  });

  it('leitura de arquivo cortada no meio vira erro, não lista incompleta', async () => {
    const { client } = cliente({ stop_reason: 'max_tokens', content: [texto('{"items":[')] });
    await expect(
      new AnthropicTextProvider({ client }).generate({ system: 's', user: 'u', jsonSchema: { type: 'object' } }),
    ).rejects.toThrow(/cortada/);
  });
});
