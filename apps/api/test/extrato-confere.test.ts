/**
 * O extrato tem que FECHAR com o saldo do banco. Dados inventados, com a mesma
 * forma dos extratos reais em que a leitura errava (dezembro/2026).
 */
import { describe, expect, it } from 'vitest';

import { conferirSaldos, exigirQueFeche } from '../src/parsers/conferencia';
import { detectAndParseBankStatement } from '../src/parsers/detect';
import { parseInterStatement } from '../src/parsers/inter-pdf';
import { parseSantanderStatement, separarDocumento } from '../src/parsers/santander-pdf';

const sinal = (e: { kind: string; amountCents: number }) => (e.kind === 'receivable' ? e.amountCents : -e.amountCents);

describe('Santander: documento colado no valor', () => {
  it('separa os 6 dígitos do documento, com e sem milhar, e com CPF ou CNPJ antes', () => {
    const valor = (l: string) => separarDocumento(l).split(' ').at(-1);
    expect(valor('9103321.042,08')).toBe('1.042,08');
    expect(valor('91033212.042,08')).toBe('12.042,08');
    expect(valor('910332155,95')).toBe('155,95');
    expect(valor('PIX RECEBIDO 1112223334491033285,00')).toBe('85,00'); // CPF + documento
    expect(valor('PIX RECEBIDO 112223330001449103321.085,00')).toBe('1.085,00'); // CNPJ + documento
    expect(separarDocumento('910332-1.042,08')).toBe('910332-1.042,08'); // o sinal já separa
  });

  it('saldo só no fim do dia: os lançamentos somam a diferença', () => {
    const r = parseSantanderStatement(
      [
        'Período: 01/06/2026 a 02/06/2026',
        '01/06/2026PIX RECEBIDO 11122233344910332100,00',
        '01/06/2026PIX RECEBIDO 11122233344910333100,001.000,00',
        '02/06/2026PAGAMENTO CARTAO DE DEBITO',
        '9103321.042,08',
        '02/06/2026PIX RECEBIDO 1112223334491033285,00',
        '02/06/2026PIX RECEBIDO 1112223334491033215,00',
        '02/06/2026TARIFA MENSAL',
        '910332-42,082.100,00',
      ].join('\n'),
    );
    expect(r.entries.map(sinal)).toEqual([10000, 10000, 104208, 8500, 1500, -4208]);
    expect(conferirSaldos(r)).toMatchObject({ conferidos: 1, errados: 0 });
  });

  it('modelo que lista do dia mais novo para o mais antigo', () => {
    const r = parseSantanderStatement(
      [
        'Período: 01/06/2026 a 03/06/2026',
        '03/06/2026PIX RECEBIDO 11122233344910332300,001.500,00',
        '02/06/2026TARIFA MENSAL 910332-50,001.200,00',
        '02/06/2026PIX RECEBIDO 11122233344910332250,001.250,00',
        '01/06/2026PIX RECEBIDO 11122233344910332100,001.000,00',
      ].join('\n'),
    );
    expect(r.entries.map((e) => [e.settledOn, sinal(e)])).toEqual([
      ['2026-06-01', 10000],
      ['2026-06-02', 25000],
      ['2026-06-02', -5000],
      ['2026-06-03', 30000],
    ]);
    // o saldo do dia 02 é o do fim do dia, não o do meio
    expect(r.balances.find((b) => b.observedOn === '2026-06-02')?.balanceCents).toBe(120000);
    expect(conferirSaldos(r).errados).toBe(0);
  });
});

describe('Inter: linhas que ficavam de fora', () => {
  it('lê a linha sem aspas e o nome quebrado em duas', () => {
    const r = parseInterStatement(
      [
        '1 de Março de 2026 Saldo do dia: R$ 1.000,00',
        'Pix recebido: "Cp :99999999-CLIENTE"R$ 1.000,00R$ 1.000,00',
        '2 de Março de 2026 Saldo do dia: R$ 850,00',
        'Pagamento fatura-R$ 99,90R$ 900,10',
        'Pix enviado: "Cp :99999999-EMPRESA DE NOME MUITO',
        'COMPRIDO"',
        '-R$ 50,10R$ 850,00',
      ].join('\n'),
    );
    expect(r.entries.map(sinal)).toEqual([100000, -9990, -5010]);
    expect(r.entries[2]!.counterparty).toBe('EMPRESA DE NOME MUITO COMPRIDO');
    expect(conferirSaldos(r)).toMatchObject({ conferidos: 1, errados: 0 });
  });
});

describe('prova real', () => {
  const base = {
    warnings: [],
    meta: { source: 'inter_pdf' as const, rowsParsed: 1 },
    balances: [
      { observedOn: '2026-06-01', balanceCents: 100000 },
      { observedOn: '2026-06-02', balanceCents: 200000 },
    ],
  };
  const lanc = (amountCents: number) => [
    { id: '1', kind: 'receivable' as const, amountCents, issuedOn: '2026-06-02', dueOn: '2026-06-02', settledOn: '2026-06-02' },
  ];
  it('recusa leitura que não fecha, avisa quando a diferença é pequena', () => {
    expect(() => exigirQueFeche({ ...base, entries: lanc(32_100_000) })).toThrow(/não fecha com o saldo/);
    expect(exigirQueFeche({ ...base, entries: lanc(99_500) }).warnings).toHaveLength(1);
    expect(exigirQueFeche({ ...base, entries: lanc(100_000) }).warnings).toHaveLength(0);
  });
});

describe('planilhas dos bancos', () => {
  const ler = (t: string, enc: BufferEncoding = 'utf8') => detectAndParseBankStatement('x.csv', Buffer.from(t, enc));

  it('cabeçalho depois de linhas soltas, em latin-1, com crédito e débito separados', async () => {
    const r = await ler(
      'Extrato de: Agência 1 Conta 2\r\nData;Histórico;Docto.;Crédito (R$);Débito (R$);Saldo (R$)\r\n' +
        '01/08/2026;PIX JOÃO;1;1.200,50;;3.200,50\r\n02/08/2026;TARIFA;2;;-35,00;3.165,50\r\n',
      'latin1',
    );
    expect(r.entries.map(sinal)).toEqual([120050, -3500]);
    expect(r.entries[0]!.counterparty).toBe('PIX JOÃO');
  });

  it('valor com D ou C no fim', async () => {
    const r = await ler('Data Mov.;Histórico;Valor;Saldo\n01/08/2026;CRED PIX;1.200,50 C;3.200,50 C\n02/08/2026;DEB;35,00 D;3.165,50 C\n');
    expect(r.entries.map(sinal)).toEqual([120050, -3500]);
  });

  it('texto sem cabeçalho: data, histórico e valor', async () => {
    const r = await ler('01/08/2026;PIX TRANSF;1200,50\r\n02/08/2026;TAR CONTA;-35,00\r\n');
    expect(r.entries.map(sinal)).toEqual([120050, -3500]);
  });

  it('do mais novo para o mais antigo: guarda o saldo do fim do dia', async () => {
    const r = await ler('Data;Descrição;Valor;Saldo\n02/08/2026;B;50,00;350,00\n01/08/2026;A2;200,00;300,00\n01/08/2026;A1;100,00;100,00\n');
    expect(r.balances).toEqual([
      { observedOn: '2026-08-01', balanceCents: 30000 },
      { observedOn: '2026-08-02', balanceCents: 35000 },
    ]);
  });

  it('foto e Excel antigo dizem o que fazer', async () => {
    await expect(detectAndParseBankStatement('f.jpg', Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).rejects.toThrow(/foto/);
    await expect(detectAndParseBankStatement('x.xls', Buffer.from([0xd0, 0xcf, 0x11, 0xe0]))).rejects.toThrow(/formato antigo/);
  });
});