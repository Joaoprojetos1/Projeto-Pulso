import { describe, expect, it } from 'vitest';

import { dataFreshness } from './freshness';

const ind = (observedOn: string, zeroOn: string | null) => ({
  cash_balance: { inputs: { observedOn } },
  cash_projection: { inputs: { zeroOn } },
});

describe('dataFreshness', () => {
  it('números de julho lidos em dezembro estão vencidos, e o prazo antigo some', () => {
    expect(dataFreshness(ind('2026-07-23', '2026-08-30'), '2026-07-23', '2026-12-30')).toEqual({
      dataOn: '2026-07-23',
      ageDays: 160,
      level: 'vencido',
      zeroInDays: null,
    });
  });

  it('o prazo até zerar conta a partir de hoje, não do dia do cálculo', () => {
    const f = dataFreshness(ind('2026-12-28', '2027-02-04'), '2026-12-28', '2026-12-30');
    expect(f).toMatchObject({ level: 'recente', ageDays: 2, zeroInDays: 36 });
  });

  it('fronteiras: 7 dias envelhece, 30 vence, e data de risco que passou vence antes', () => {
    const nivel = (obs: string, zero: string | null = null) => dataFreshness(ind(obs, zero), obs, '2026-12-30').level;
    expect(nivel('2026-12-24')).toBe('recente');
    expect(nivel('2026-12-23')).toBe('antigo');
    expect(nivel('2026-12-01')).toBe('antigo');
    expect(nivel('2026-11-30')).toBe('vencido');
    expect(nivel('2026-12-20', '2026-12-29')).toBe('vencido');
  });

  it('recalcular hoje com saldo velho não rejuvenesce o dado; sem saldo, vale o dia do cálculo', () => {
    expect(dataFreshness(ind('2026-07-23', null), '2026-12-30', '2026-12-30').ageDays).toBe(160);
    expect(dataFreshness({}, '2026-12-30', '2026-12-30')).toMatchObject({ level: 'recente', ageDays: 0 });
  });
});
