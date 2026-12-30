/** A página em volta do app no navegador: português e fundo escuro desde o primeiro instante. */
import { ScrollViewStyleReset } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

import { colors } from '@/theme';

export default function Html({ children }: PropsWithChildren) {
  return (
    <html lang="pt-BR" style={{ backgroundColor: colors.fundo }}>
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="theme-color" content={colors.fundo} />
        <ScrollViewStyleReset />
      </head>
      <body style={{ backgroundColor: colors.fundo }}>{children}</body>
    </html>
  );
}