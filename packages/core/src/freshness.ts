/**
 * Pulso core: a IDADE dos números.
 *
 * O retrato é datado do último saldo que o dono entregou, não de hoje. Sem esta
 * conta, um cálculo de julho seria lido em dezembro como se fosse do dia ("zera em
 * 38 dias"). Aqui só se mede a idade; nenhum indicador muda.
 */

import { daysBetween } from './dates';
import type { IsoDate } from './types';

/** A partir daqui, vale lembrar que o saldo tem data. */
export const AGING_DAYS = 7;
/** A partir daqui a estimativa de 30 dias já passou inteira: não descreve mais o negócio. */
export const EXPIRED_DAYS = 30;

export interface DataFreshness {
  /** Dia do último saldo conhecido (sem saldo, o dia do cálculo). */
  dataOn: IsoDate;
  ageDays: number;
  level: 'recente' | 'antigo' | 'vencido';
  /** Dias de HOJE até o caixa zerar; null se não zera ou se a data já passou. */
  zeroInDays: number | null;
}

type Inputs = Record<string, { inputs?: Record<string, unknown> } | undefined>;
const isoOrNull = (v: unknown): IsoDate | null => (typeof v === 'string' ? v : null);

export function dataFreshness(indicators: unknown, asOf: IsoDate, today: IsoDate): DataFreshness {
  const ind = (indicators ?? {}) as Inputs;
  const dataOn = isoOrNull(ind.cash_balance?.inputs?.observedOn) ?? asOf;
  const zeroOn = isoOrNull(ind.cash_projection?.inputs?.zeroOn);
  const ageDays = Math.max(0, daysBetween(dataOn, today));
  const faltam = zeroOn ? daysBetween(today, zeroOn) : null;
  const riscoPassou = ageDays > 0 && faltam !== null && faltam < 0;
  return {
    dataOn,
    ageDays,
    level: ageDays >= EXPIRED_DAYS || riscoPassou ? 'vencido' : ageDays >= AGING_DAYS ? 'antigo' : 'recente',
    zeroInDays: faltam !== null && faltam >= 0 ? faltam : null,
  };
}
