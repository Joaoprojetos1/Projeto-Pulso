/**
 * A PROVA REAL do extrato: entre dois saldos, os lançamentos têm que somar a
 * diferença. Se não somam, o leitor errou, e número errado no caixa é pior que
 * número nenhum. Puro: recebe o resultado do leitor e devolve a conferência.
 */

import { ParseError, type BankStatementResult } from './types';

export interface Conferencia {
  /** Intervalos entre dois saldos seguidos que deu para conferir. */
  conferidos: number;
  errados: number;
  /** Soma das diferenças (sem sinal) e do dinheiro movimentado, em centavos. */
  diferencaCents: number;
  volumeCents: number;
}

export function conferirSaldos(r: Pick<BankStatementResult, 'entries' | 'balances'>): Conferencia {
  const saldos = [...r.balances].sort((a, b) => (a.observedOn < b.observedOn ? -1 : 1));
  const out: Conferencia = { conferidos: 0, errados: 0, diferencaCents: 0, volumeCents: 0 };
  for (let i = 1; i < saldos.length; i++) {
    const antes = saldos[i - 1]!;
    const depois = saldos[i]!;
    let soma = 0;
    for (const e of r.entries) {
      const dia = e.settledOn ?? e.issuedOn;
      if (dia <= antes.observedOn || dia > depois.observedOn) continue;
      soma += e.kind === 'receivable' ? e.amountCents : -e.amountCents;
      out.volumeCents += e.amountCents;
    }
    const diferenca = Math.abs(depois.balanceCents - antes.balanceCents - soma);
    out.conferidos++;
    out.diferencaCents += diferenca;
    if (diferenca !== 0) out.errados++;
  }
  return out;
}

/** Diferença tolerada sobre o dinheiro movimentado. Acima disso, o arquivo é recusado. */
const TOLERANCIA = 0.02;

/** Recusa leitura que não fecha com o saldo; diferença pequena vira aviso. */
export function exigirQueFeche(r: BankStatementResult): BankStatementResult {
  const c = conferirSaldos(r);
  if (c.errados === 0) return r;
  if (c.diferencaCents > c.volumeCents * TOLERANCIA) {
    throw new ParseError(
      'Li o extrato, mas a soma dos lançamentos não fecha com o saldo do banco, então não usei ' +
        'os números. Envie o mesmo período em OFX, que o banco também oferece.',
    );
  }
  return {
    ...r,
    warnings: [...r.warnings, { line: 0, message: `${c.errados} de ${c.conferidos} dias não fecham com o saldo` }],
  };
}