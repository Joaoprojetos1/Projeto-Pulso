/**
 * O tempo na conversa: a IA fica sabendo que dia é hoje e de quando são os
 * números, e o CÓDIGO confere que ela não tratou número velho como atual.
 */

import type { DataFreshness } from '@pulso/core';

import type { ChatChannel, ChatContext } from './chat';
import { formatDateBR } from './format';

const ondeEnviar = (canal: ChatChannel) => (canal === 'whatsapp' ? 'por aqui mesmo' : 'pela aba Dados');

/** Refaz os "faltam N dias" gravados no cálculo, que contavam a partir daquele dia. */
function prazosDeHoje(valor: unknown, f: DataFreshness): unknown {
  if (Array.isArray(valor)) return valor.map((v) => prazosDeHoje(v, f));
  if (valor === null || typeof valor !== 'object') return valor;
  const saida: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(valor)) {
    if (k === 'stalenessDays') continue;
    saida[k] = k === 'zeroInDays' && typeof v === 'number' ? f.zeroInDays : prazosDeHoje(v, f);
  }
  return saida;
}

/**
 * O retrato como ele vale HOJE. Vencido: sai tudo o que era previsão ou
 * julgamento daquela época; ficam os números daquele dia, que são história.
 */
export function contextoDeHoje(ctx: ChatContext): ChatContext {
  const f = ctx.freshness;
  if (!f || f.ageDays === 0) return ctx;
  if (f.level !== 'vencido') {
    return {
      ...ctx,
      indicators: prazosDeHoje(ctx.indicators, f),
      alerts: prazosDeHoje(ctx.alerts, f),
      diagnosisCurrent: prazosDeHoje(ctx.diagnosisCurrent ?? null, f) as ChatContext['diagnosisCurrent'],
    };
  }
  const indicators = prazosDeHoje({ ...(ctx.indicators as object | null) }, f) as Record<string, unknown>;
  delete indicators.cash_projection;
  return {
    ...ctx,
    indicators,
    alerts: [],
    recentAlerts: [],
    diagnosisCurrent: null,
    diagnosisPrevious: null,
  };
}

export function renderFreshness(ctx: ChatContext, canal: ChatChannel): string {
  const f = ctx.freshness;
  if (!f || !ctx.today) return '';
  const quando = formatDateBR(f.dataOn);
  const hoje = `HOJE é ${formatDateBR(ctx.today)} de ${ctx.today.slice(0, 4)}. Os números do retrato são de ${quando} de ${f.dataOn.slice(0, 4)}`;
  if (f.level === 'recente') return `${hoje}.`;
  const idade = `${hoje}, há ${f.ageDays} dias.`;
  if (f.level === 'antigo') {
    return `${idade}
- Ao citar um valor, diga que ele é de ${quando}. Não diga "hoje você tem".
- Sugira mandar um extrato novo ${ondeEnviar(canal)}.`;
  }
  return `${idade} ELES VENCERAM: você NÃO sabe como o caixa está hoje.
- Se a pergunta depende dos números, comece dizendo, com naturalidade, que os últimos que você tem são de ${quando}.
- Pode citar um valor como passado ("em ${quando} você tinha..."), nunca como atual, e não faça previsão com ele.
- A primeira coisa a fazer é mandar um extrato novo ${ondeEnviar(canal)}; com ele você refaz a conta.
- Decisão que depende do caixa (contratar, comprar, retirar dinheiro) espera os números novos: diga isso, sem dizer sim nem não.
- Se respostas suas nesta conversa trataram esses números como atuais, corrija em uma frase e não repita.`;
}

const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** O que a resposta afirmou como atual sem poder. Vazio = passou. */
export function checkFreshness(texto: string, f: DataFreshness | null | undefined): string[] {
  if (!f || f.level === 'recente') return [];
  const t = semAcento(texto).replace(/\*/g, '');
  const quando = formatDateBR(f.dataOn);
  const [, mes, dia] = f.dataOn.split('-').map(Number);
  const citaData = t.includes(semAcento(quando)) || new RegExp(`\\b0?${dia}/0?${mes}\\b`).test(t);
  const erros: string[] = [];
  if (t.includes('r$') && !citaData) erros.push(`citou valor sem dizer que é de ${quando}`);
  if (/\bhoje (voce |seu caixa |o caixa )?(tem|esta)\b|\b(caixa|saldo) (de )?hoje (e|tem|esta)\b/.test(t)) {
    erros.push('tratou número antigo como de hoje');
  }
  if (f.level === 'vencido' && /\b(vai|deve|pode|previsto para) (zerar|acabar)\b|\bzera em\b/.test(t)) {
    erros.push('fez previsão com número vencido');
  }
  return erros;
}

/** Resposta segura quando a IA insiste em tratar número velho como atual. */
export function staleReply(f: DataFreshness, canal: ChatChannel): string {
  return (
    `Os últimos números que eu tenho são de ${formatDateBR(f.dataOn)}, há ${f.ageDays} dias. ` +
    `Com eles eu não consigo dizer como está hoje. Me mande um extrato novo ${ondeEnviar(canal)} e eu refaço a conta.`
  );
}
