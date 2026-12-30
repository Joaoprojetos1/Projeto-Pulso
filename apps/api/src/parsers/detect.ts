/**
 * Detector de formato de EXTRATO BANCÁRIO → escolhe o leitor certo.
 *
 * O dono sobe um arquivo; aqui decidimos, pelo CONTEÚDO (não pela extensão, que
 * mente), qual parser roda. Escopo: extrato bancário (Inter PDF, Santander PDF,
 * OFX de qualquer banco). Relatório de sistema (Microvix) e outros formatos são
 * recusados com mensagem clara — têm outro caminho.
 */

import { exigirQueFeche } from './conferencia';
import { decodeCsvBuffer } from './csv';
import { parseInterStatement } from './inter-pdf';
import { parseOfx } from './ofx';
import { parseSantanderStatement } from './santander-pdf';
import { parseBankSpreadsheet } from './statement-table';
import { extractPdfText } from './pdf-text';
import { ParseError, type BankStatementResult } from './types';

export async function detectAndParseBankStatement(
  filename: string,
  buf: Buffer,
): Promise<BankStatementResult> {
  const head = buf.subarray(0, 2048).toString('latin1');

  if (head.startsWith('%PDF')) {
    const text = await extractPdfText(buf);
    if (/banco inter|\binter\b.*ag[êe]ncia|Saldo do dia:/i.test(text)) {
      return exigirQueFeche(parseInterStatement(text));
    }
    if (/santander|internet banking empresarial|Conta Corrente > Extrato/i.test(text)) {
      return exigirQueFeche(parseSantanderStatement(text));
    }
    if (text.replace(/\s/g, '').length < 40) {
      throw new ParseError(
        'Este PDF é uma imagem (foto ou digitalização), e eu ainda não leio imagem. ' +
          'Baixe o extrato direto do site do banco, em OFX, Excel ou PDF.',
      );
    }
    throw new ParseError(
      'PDF de banco não reconhecido. Hoje leio extrato do Inter e do Santander; ' +
        'para outros bancos, envie o arquivo OFX.',
    );
  }

  // .xlsx é um ZIP (assinatura "PK"): extrato em Excel → leitor de planilha.
  const isZip = buf[0] === 0x50 && buf[1] === 0x4b;
  if (isZip) {
    return parseBankSpreadsheet(buf);
  }

  if (buf[0] === 0xd0 && buf[1] === 0xcf) {
    throw new ParseError(
      'Este é um Excel no formato antigo (.xls). Abra e salve como .xlsx ou CSV, ou baixe o OFX no banco.',
    );
  }
  if ((buf[0] === 0xff && buf[1] === 0xd8) || (buf[0] === 0x89 && buf[1] === 0x50)) {
    throw new ParseError('Isto é uma foto, e eu ainda não leio imagem. Baixe o extrato no site do banco, em OFX, Excel ou PDF.');
  }

  // não-PDF, não-ZIP: OFX é texto (ASCII/latin-1). HTML seria relatório de sistema.
  const text = decodeCsvBuffer(buf);
  if (/<OFX>|OFXHEADER/i.test(text)) {
    return parseOfx(text);
  }
  if (/^\s*<html/i.test(text) || /<table[\s>]/i.test(text)) {
    throw new ParseError(
      'Isto parece um relatório do sistema de gestão (planilha/HTML), não um extrato ' +
        'bancário. Esse tipo de arquivo entra por outro caminho.',
    );
  }
  // CSV: o cabeçalho pode vir depois de linhas soltas (nome, agência, conta).
  if (text.split(/\r?\n/, 25).some((l) => /[;,\t].*[;,\t]/.test(l))) {
    return parseBankSpreadsheet(buf);
  }
  throw new ParseError(
    `Formato não reconhecido${filename ? ` ("${filename}")` : ''}. ` +
      'Envie um extrato bancário em CSV, Excel (.xlsx), OFX ou PDF (Inter/Santander).',
  );
}
