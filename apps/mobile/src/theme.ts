/**
 * Tema do app: a marca IVO no escuro, igual ao site.
 *
 * A fonte da verdade é `@pulso/tokens` (nome interno; ver packages/tokens/DESIGN.md).
 * Aqui os valores são ESPELHADOS de lá: se um mudar nos tokens, mude também aqui.
 * (Espelhamos em vez de importar para não exigir configuração de monorepo no Metro.)
 *
 * O app é burro: zero lógica financeira. Isto aqui é só aparência.
 */

export const colors = {
  fundo: '#17171B', // fundo do app
  superficie: '#212127', // cartão, campo, barra
  superficieAlta: '#2D2D34', // o que fica por cima do cartão: fala do dono, avatar
  ligado: '#45454F', // o item ligado dentro do menu
  linha: '#3A3A43', // bordas e pautas
  texto: '#F5F4F2', // texto principal e o traço do Seu Ivo
  apoio: '#A9ADB6', // texto secundário
  acao: '#F5F4F2', // botão principal e item ligado (claro sobre o escuro)
  sobreAcao: '#17171B', // texto sobre a ação e sobre qualquer cor de sinal
  vivo: '#3FBFA6', // o visto: conferido, positivo. É sinal, nunca decoração
  vivoFundo: '#1D302D',
  alerta: '#EBA83A', // a caneta que circula: "olha isto"
  alertaFundo: '#322A1C',
  critico: '#EC6A57', // só risco real de caixa
  criticoTexto: '#FF9C8A', // crítico em texto pequeno
  criticoFundo: '#382321',
} as const;

/** Relatórios em PDF saem em papel branco: seguem a paleta clara da marca. */
export const coresImpressao = {
  mata: '#37373F',
  vivo: '#0F7A69',
  papel: '#F5F4F2',
  tinta: '#2A2A31',
  cinza: '#838993',
  linha: '#E0DEDA',
  alerta: '#E39A26',
  alertaTexto: '#8A5A0B',
  critico: '#D8503F',
  criticoTexto: '#B23A2B',
  branco: '#FFFFFF',
  okEscuro: '#0F7A69',
  papelSobreMata: '#C7CBD1',
  rotuloSobreMata: '#A5AAB3',
} as const;

export const fonts = {
  // Besley: letra de impresso antigo, a voz do Seu Ivo (títulos e números)
  display: 'Besley_500Medium',
  displayBlack: 'Besley_500Medium', // número herói: o peso vem do tamanho
  displayMedio: 'Figtree_600SemiBold', // botões
  corpo: 'Figtree_400Regular',
  corpoMedio: 'Figtree_500Medium',
  corpoForte: 'Figtree_600SemiBold',
  mono: 'Figtree_600SemiBold', // rótulos (nome antigo do token)
} as const;
/**
 * Escala de espaço VERTICAL (ritmo). Espelhada de packages/tokens. Nomes de
 * INTENÇÃO: use ESTES na UI, nunca um número avulso.
 *
 * Regra: espaço PEQUENO dentro de um grupo, espaço GRANDE entre grupos. Se dois
 * blocos têm o mesmo espaço entre si que têm dos vizinhos, a hierarquia some.
 */
export const space = {
  tight: 8, // rótulo e valor, ícone e texto (elementos colados)
  item: 12, // itens irmãos de uma mesma lista
  group: 16, // blocos relacionados dentro do mesmo grupo
  section: 32, // seções distintas da tela
  block: 40, // antes/depois de um bloco herói (cartão principal, folha de formulário)
} as const;

export type Severity = 'ok' | 'warn' | 'critical';

export const severityColor: Record<Severity, string> = {
  ok: colors.vivo,
  warn: colors.alerta,
  critical: colors.critico,
};

export const severityLabel: Record<Severity, string> = {
  ok: 'Tudo bem',
  warn: 'Atenção',
  critical: 'Crítico',
};
