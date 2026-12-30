# IVO — Design System

Marca própria: **IVO, conselheiro do seu negócio**. `design-system.html` é o
board visual navegável. O nome anterior (Pulso) foi descartado por
inviabilidade de registro de marca; registro de IVO já iniciado.

## Nome e nomenclatura

- Produto: **IVO** (caixa alta no wordmark; "Ivo" em texto corrido)
- Descritor: CONSELHEIRO DO SEU NEGÓCIO
- IA do chat: **Ivo IA** (aba do app: "Ivo IA")
- Como a IA se apresenta: "Eu sou o Ivo, o conselheiro do seu negócio."
- Domínio: seuivo.com.br
- Nunca usar: Pulso, IA Pulso, ou qualquer variação do nome antigo em texto visível.

## Quem é o Ivo

**"Seu Ivo" quer dizer "o Ivo que é seu"**, como em meuivo.com.br. Não é um
senhor chamado Ivo (decisão do João, 29/12/2026). Na tela o nome é sempre
**Ivo**; "seu Ivo" só aparece como posse ("Garanta o seu Ivo").

O rosto (`brand/ivo-rosto.svg`, no app `components/rosto.tsx`): óculos redondos,
sobrancelhas e meio sorriso, em traço só, numa cor só. Sem bigode, sem ruga, sem
idade. O visto verde não entra no rosto: fica na logo e ao lado de número
conferido. A sobrancelha é a expressão: calma, erguida quando há algo a olhar,
alternando enquanto pensa.

## A regra da marca

O app é **escuro**, como o site: fundo `#17171B`, superfícies `#212127` e
`#2D2D34`, texto `#F5F4F2`, apoio `#A9ADB6`. Um número grande por tela, pouca
coisa por vez, a conversa sempre à mão. O impresso (PDF) continua claro.

As marcas de caneta são o jeito do Ivo apontar (`components/marcas.tsx`): visto
no que ele conferiu, volta em torno do número que importa, risco no valor antigo.
Só essas três, e só onde querem dizer isso.

**O verde `#3FBFA6` é sinal, nunca decoração**: conferido ou saudável. A ação
principal é branca. Se o verde não estiver sinalizando nada, use cinza.

## O menu

Cápsula flutuante, arredondada, só com ícones (`components/menu-flutuante.tsx`),
uma área de interesse por ícone, sem assunto repetido: Início (o que importa
hoje), Relatórios (o que passou), Ivo (a conversa, no centro), Dados (o que o
dono entrega) e Conta (a foto do negócio). Cinco, e não mais: área nova entra
dentro de uma delas. Operação, só de admin, abre pela Conta.

## Cores de severidade

Verde e vermelho ficam por usabilidade, não estética. O dono precisa
distinguir "tudo bem" de "seu caixa zera em setembro" num relance. O crítico
`#EC6A57` só aparece em risco real; o alerta `#EBA83A` na severidade média.
Crítico em texto usa `criticoTexto #FF9C8A`.
## Fonte única de verdade

Todos os valores vivem em `packages/tokens/src/index.ts`. App e site derivam
dali:
- App (Expo): o tema em `apps/mobile/src/theme.ts` espelha os tokens (mantendo os
  nomes que as telas já usam).
- Site: `site/index.html` usa as mesmas variáveis de cor/fonte.

Nunca escreva um hex cru na UI. Use o nome semântico (`semantic.accent`,
`severityColor.critical`).

## Convenção de conteúdo (regra permanente)

**Nunca use travessão (—) nem meia-risca (–) em nenhum texto visível**, no site ou
no app: copy, título, placeholder, botão, mensagem, rótulo. Reescreva com ponto,
vírgula, dois-pontos ou parênteses, ou quebre em duas frases. Motivo: consistência
de voz e leitura limpa em telas pequenas. Vale para todo texto novo, sempre.
(Hífen normal, em palavras compostas como "somente-leitura", segue permitido.)

## Fontes

**Besley** (títulos e números) e **Figtree** (corpo), as duas de licença aberta
(OFL). A troca é feita em UM ponto: `font` em `packages/tokens/src/index.ts`
(+ o espelho em `apps/mobile/src/theme.ts`). O site ainda usa as letras
anteriores e será alinhado na próxima passada.
Regras permanentes: nada de fonte monoespaçada em rótulo de interface; números
sempre com dígitos tabulares (`tabular-nums`).

## O símbolo

O wordmark é a palavra IVO com o **V desenhado como um check verde**.
Variações (todas em SVG, em `packages/tokens/brand/`): lockup com descritor
(fundo claro/escuro), marca sem descritor (fundo claro/escuro), monocromática,
ícone de app. Nos tamanhos pequenos (32/48px) o ícone usa a variação de
reconhecimento (ver brand/README.md).

## Pendências antes de material impresso

- Concluir o registro da marca IVO (já iniciado).
