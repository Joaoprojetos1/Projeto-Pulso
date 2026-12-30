/** A página em volta do app no navegador: português e fundo escuro desde o primeiro instante. */
import { ScrollViewStyleReset } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

import { colors } from '@/theme';

/**
 * Em tela larga (computador, tablet) o app continua do tamanho de um celular, numa
 * coluna no meio: um desenho só, sem tela esticada. O `transform` faz o que é preso
 * à janela ficar preso à coluna. Celular deitado (tela baixa) usa a largura toda.
 */
const COLUNA = `
@media (min-width: 600px) and (min-height: 500px) {
  #root {
    width: 100%; max-width: 430px; margin: 0 auto; box-sizing: border-box;
    overflow: hidden; transform: translateZ(0);
    border-left: 1px solid ${colors.linha}; border-right: 1px solid ${colors.linha};
  }
  * { scrollbar-width: thin; scrollbar-color: ${colors.linha} transparent; }
}`;

export default function Html({ children }: PropsWithChildren) {
  return (
    <html lang="pt-BR" style={{ backgroundColor: colors.fundo }}>
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="theme-color" content={colors.fundo} />
        <ScrollViewStyleReset />
        <style dangerouslySetInnerHTML={{ __html: COLUNA }} />
      </head>
      <body style={{ backgroundColor: colors.fundo }}>{children}</body>
    </html>
  );
}