/**
 * IVO — design tokens.
 * Fonte ÚNICA de verdade. App, site e docs derivam daqui.
 *
 * Regra da marca: estrutura sóbria (cinzas neutros) + o verde do check como
 * acento e sinal (função, não decoração). Se o verde não está sinalizando
 * nada, use cinza.
 */

export const color = {
  // --- estrutura: cinzas sóbrios ---
  letras: '#37373F', // texto principal, wordmark em fundo claro, superfície escura
  descritor: '#838993', // texto secundário, rótulos, descritor da marca
  tinta: '#2A2A31', // texto forte
  papel: '#F5F4F2', // fundo do app
  branco: '#FFFFFF',
  linha: '#E0DEDA', // bordas, hairlines

  // --- acento e sinal: o check do IVO ---
  acento: '#0F7A69', // verde de marca sobre fundo CLARO: check, ação principal, positivo
  acentoClaro: '#3FBFA6', // verde de marca sobre fundo ESCURO; nunca como texto em fundo claro
  alerta: '#E39A26', // severidade média (não usar como texto pequeno em fundo claro)
  alertaTexto: '#8A5A0B', // atenção quando for TEXTO sobre fundo claro
  critico: '#D8503F', // risco de caixa — uso raríssimo
  criticoTexto: '#B23A2B', // crítico quando for TEXTO pequeno sobre fundo claro
} as const;

/** O app no escuro (29/12/2026). Espelhado em apps/mobile/src/theme.ts. */
export const escuro = {
  fundo: '#17171B',
  superficie: '#212127',
  superficieAlta: '#2D2D34',
  ligado: '#45454F',
  linha: '#3A3A43',
  texto: '#F5F4F2',
  apoio: '#A9ADB6',
  acao: '#F5F4F2',
  sobreAcao: '#17171B',
  vivo: color.acentoClaro,
  vivoFundo: '#1D302D',
  alerta: '#EBA83A',
  alertaFundo: '#322A1C',
  critico: '#EC6A57',
  criticoTexto: '#FF9C8A',
  criticoFundo: '#382321',
} as const;

/** Mapa semântico do app. Use ESTES nomes na UI, nunca o hex cru. */
export const semantic = {
  bg: escuro.fundo,
  surface: escuro.superficie,
  surfaceRaised: escuro.superficieAlta,
  textPrimary: escuro.texto,
  textSecondary: escuro.apoio,
  border: escuro.linha,
  action: escuro.acao,
  onAction: escuro.sobreAcao,
  positive: escuro.vivo,
  warning: escuro.alerta,
  critical: escuro.critico,
} as const;

/** Severidade -> cor. O motor de regras devolve a severidade; a UI mapeia aqui. */
export const severityColor = {
  ok: escuro.vivo,
  warn: escuro.alerta,
  critical: escuro.critico,
} as const;

export const font = {
  display: 'Besley', // títulos e números: a voz do Seu Ivo (OFL, uso comercial livre)
  body: 'Figtree', // corpo, botões e rótulos
} as const;
export const weight = {
  thin: '300', // títulos institucionais
  regular: '400',
  medium: '500',
  semibold: '600', // display padrão
  bold: '700', // números
} as const;

/** Escala tipográfica (px). Números sempre com tabular-nums. */
export const type = {
  displayXl: 34,
  displayL: 27,
  displayM: 20,
  numberHero: 30,
  body: 16,
  small: 13,
  micro: 11, // mono/rótulos
} as const;

export const radius = { sm: 2, md: 10, lg: 14, pill: 999 } as const;

/**
 * Escala de espaço VERTICAL (ritmo). Nomes que dizem a INTENÇÃO, não o tamanho.
 *
 * Regra que rege tudo: espaço PEQUENO dentro de um grupo, espaço GRANDE entre
 * grupos. Se dois blocos têm o mesmo espaço entre si que têm dos vizinhos, a
 * hierarquia não existe.
 */
export const space = {
  tight: 8, // entre elementos colados (rótulo e valor, ícone e texto)
  item: 12, // entre itens irmãos de uma mesma lista
  group: 16, // entre blocos relacionados dentro do mesmo grupo
  section: 32, // entre seções distintas da tela
  block: 40, // antes e depois de um bloco herói (cartão principal, folha de formulário)
} as const;

export type ColorToken = keyof typeof color;
export type Severity = keyof typeof severityColor;
