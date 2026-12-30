# IVO: próximos passos

Atualizado em 30/12/2026. Leia isto ao começar uma sessão nova, junto com o
[`CLAUDE.md`](CLAUDE.md). O mapa completo, tarefa por tarefa, está na
[página de andamento](https://joaoprojetos1.github.io/Projeto-Pulso/)
(fonte: `docs/andamento.html`). As versões anteriores deste arquivo (julho e
agosto) estão no histórico do git.

## Onde estamos

Tudo no ar: site em seuivo.com.br, app no navegador em seuivo.com.br/app,
servidor no Render (`pulso-api`) com banco Neon, IA ligada. O último trabalho
de produto foi em 23/09 (ajustes do site e CNPJ).

**Retomada em 29/12/2026.** O João pediu para avançar até o app pronto sem
esperar o Marco, que está sem tempo: usar o que ele já deixou escrito, sem perder
a essência. Já feito: a conversa da IA (teto de resposta, memória, tom de
conselho, formato do WhatsApp), o WhatsApp de teste (conectado) e a identidade nova do app: fundo escuro, rosto do Ivo, letra
Besley e menu flutuante com cinco áreas. Regras em `packages/tokens/DESIGN.md`
("seu Ivo" é "o Ivo que é seu", não um senhor). O site já usa a mesma
letra, o rosto e as telas atuais; a capa fica sem imagem (a ilustração de balcão
feita no Gemini foi recusada pelo João). Falta refazer `site/og.png`, que ainda tem a arte antiga.
Falta conferir as telas de operação. A IA nova ainda não foi conferida em produção
com uma empresa de verdade; o primeiro teste pelo WhatsApp (30/12) foi com números de julho
e mostrou que faltava a idade do dado (`packages/core/src/freshness.ts`).

O código não é mais o gargalo. Das 21 tarefas abertas no mapa, a maioria espera
uma decisão ou uma pessoa, não programação.

## 1. Voltar a ter um caminho de compra (decisão do CEO)

Os planos e as perguntas frequentes saíram do site em 18/09. Hoje a página
termina num formulário de contato e num botão de WhatsApp.

- **Definir os planos** (nomes, preços, o que cada um inclui). O HTML da seção
  antiga está guardado em `rascunhos/planos-faq.html`; os valores vivem em
  `site/precos.js` e na tabela `plans` do servidor.
- **Escolher o meio de pagamento** (Asaas, Pagar.me ou Stripe). O servidor já
  tem a porta pronta (`POST /webhooks/subscription`, protegida por
  `PULSO_WEBHOOK_SECRET`); falta só o adaptador do provedor escolhido.
- **Desligar o modo de teste de assinatura** quando a cobrança real existir.
  Hoje ele está ligado: ativa o plano na hora, sem cobrar.

## 2. O que espera o especialista (Marco)

Nenhum destes itens trava o produto de funcionar, mas todos travam dizer que
ele está calibrado.

**Desde 08/10 ele tem a bancada do especialista** (app → aba Operação →
"Bancada do especialista", ou direto em seuivo.com.br/app/admin/especialista).
Ali ele escreve o que o Ivo deve recomendar, testa com os números de uma
empresa e publica, sem passar por código. Isso cobre os textos da IA (item 5).
Os itens 1 a 4 ainda dependem de código e são as próximas fatias da bancada,
nesta ordem: limiares do diagnóstico com prévia do efeito, depois as perguntas
do diagnóstico de gestão e as médias de mercado.

Para ele usar: precisa de conta no app com papel admin (ver item 3) e do
servidor sempre ligado. A bancada ainda não foi usada com a IA de verdade por
ninguém; o primeiro uso dele é também o primeiro teste em produção.

**Desde 13/10 existe a oficina no Claude** (pasta [`projeto-claude/`](projeto-claude/LEIA-PRIMEIRO.md)).
É um pacote de três arquivos para montar um projeto em claude.ai, onde ele já
trabalha: conversa, vê como o Ivo responderia a seis empresas de teste e, ao
final, o Claude gera um **arquivo de mudanças** (`mudancas-ivo-AAAA-MM-DD.md`)
com orientações, exemplos e mudanças no sistema. **Decisão do João (14/10): por
enquanto o Marco não usa a bancada.** Ele manda o arquivo ao João, e quem
aplica somos nós: orientações e exemplos entram pela bancada depois de testados
com o Ivo de verdade (o campo "Como testar" de cada item diz a pergunta e o que
ele espera), e as mudanças no sistema viram código. Falta: ele criar o projeto
na conta dele (cinco minutos, passo a passo no `LEIA-PRIMEIRO.md`). O pacote é
gerado do código com `pnpm pacote-claude`; regerar e trocar os arquivos no
projeto sempre que mudar aviso, régua ou campo da bancada.

1. **Limiares do diagnóstico e prescrição por estágio.** As réguas de Saudável
   a UTI são premissas (`PREMISSA_V1` em `packages/core/src/diagnosis.ts`). A
   forma combinada de calibrar é uma sessão de casos: 6 a 8 empresas fictícias,
   o Ivo dá o veredito e o Marco concorda ou corrige.
2. **Regras de juízo** (`packages/core/src/claims.ts`): o que o produto pode ou
   não afirmar com os dados que tem.
3. **Referência de mercado.** A IA pesquisa a média do setor e guarda com a
   fonte. Falta conferir os primeiros números contra as amostras dele. Hoje
   cobre clínica e varejo.
4. **As 15 perguntas do diagnóstico de gestão.** Revisar o conteúdo. Defeito
   conhecido: as perguntas de setor não filtram pelo segmento escolhido (a 15ª
   é de delivery mesmo para varejo).
5. **Textos da IA** e **auditoria final das fórmulas** contra a planilha dele.
6. **Pró-labore:** hoje conta como custo. A decisão final é dele.

## 3. O que espera o João (operacional)

- **Render sempre ligado** (US$ 7/mês). No plano gratuito o servidor hiberna e o
  primeiro toque demora de 30 a 50 segundos. É a causa da lentidão apontada no
  teste de fluxo.
- **WhatsApp:** conta WhatsApp Business verificada na Meta, depois as variáveis
  `PULSO_WHATSAPP_PHONE_ID`, `PULSO_WHATSAPP_TOKEN`,
  `PULSO_WHATSAPP_VERIFY_TOKEN` e `PULSO_WHATSAPP_APP_SECRET` (sem este último o
  canal não liga, de propósito) no Render e o cadastro do webhook
  (`/webhooks/whatsapp`). O canal está construído e desligado; a tela do app
  abre sozinha quando houver credencial. `PULSO_WHATSAPP_NUMBER` é
  o número do Ivo: sem ele, o botão "Conectar WhatsApp" não tem para onde abrir
  (no teste, a ponte informa o número sozinha).
- **O que o WhatsApp já faz** (na ponte e na Meta, mesmo código): conexão
  em um toque, com mensagem pronta (`services/whatsapp-link.ts`), extrato com resumo e "sim"
  do dono (`services/whatsapp-files.ts`) e conversa. Só o extrato entra por lá;
  folha, maquininha, relatório e foto ainda não. Próxima fatia: foto de documento.
- **WhatsApp de teste (fora da Meta).** O servidor já tem a porta
  (`POST /channels/whatsapp/bridge`), ligada
  desde 30/12/2026 pelo `PULSO_WHATSAPP_BRIDGE_SECRET` no Render. O
  programa que conecta o número à parte está em `ferramentas/whatsapp-teste`  (ler
  o `LEIA.md`) e precisa ficar aberto no computador para o
  Ivo responder. Só para teste: contraria os
  termos do WhatsApp e o número pode ser bloqueado.
- **Republicar o app do navegador:** `pnpm publicar-app` na raiz, depois
  `git add -f -A site/app`, commit e push.
- **Aplicativo instalável novo (APK).** O de julho tinha o nome antigo e o link
  expirou. O próximo junta tudo que só entra em versão instalável: nome e ícone
  do Ivo, aviso automático (Firebase), envio de arquivo pelo celular, biometria
  e relatório em PDF nativo. Precisa de um token da Expo.
- **Administradores:** quem estiver em `PULSO_ADMIN_EMAILS` vira admin ao
  entrar. Conferir se o e-mail do Marco está lá e se ele já criou a conta.
- **Arquivos reais de mais empresas** para calibrar folha, maquininha e
  relatórios, e PDFs de outros bancos (hoje só Inter e Santander em PDF; OFX, CSV
  e Excel servem para qualquer banco). Os dois PDFs fecham o saldo centavo por
  centavo em 14 extratos reais. Dado real nunca entra no repositório.
- **Santander enviado antes de 29/12/2026:** o leitor antigo errava valores. Quem
  mandou PDF do Santander antes disso precisa apagar e mandar de novo.
- **Limpar as contas de teste** deixadas em produção (`*@teste.pulso`), pelo
  painel de operação.
- **Rodapé do site:** a razão social contém "Oliveira Alves". Foi publicada por
  ser a identificação legal de quem vende; dá para deixar só o CNPJ.

## 4. O piloto

Nenhuma empresa real usa o Ivo ainda. É a frente com mais valor e a única em
zero. Ela precisa de: servidor sempre ligado, uma empresa disposta, os arquivos
de um mês fechado dela, e alguém acompanhando (o painel de operação mostra o
dossiê de cada empresa).

## 5. Código que dá para fazer sem esperar ninguém

- **Arquivo e foto pelo WhatsApp**, com o dono confirmando antes de guardar.
  Antes disso, confirmar a posse do telefone com um código: hoje qualquer conta
  pode cadastrar qualquer número.
- PDF dos outros bancos e saldo de duas contas no mesmo dia (hoje um sobrescreve
  o outro).
- Filtrar as perguntas de setor do diagnóstico pelo segmento escolhido.
- Distribuição visual da segunda tela do app (ficou sem direção no teste).
- Referência de mercado para restaurante.
- Endurecimentos listados em [`docs/SEGURANCA.md`](docs/SEGURANCA.md).

## Como trabalhar (lembretes)

- Seguir o `CLAUDE.md` (regras inegociáveis, marca e voz). Ele pode mudar: reler
  no início da sessão.
- Commit e push a cada entrega, direto na `main`. `git pull --rebase` antes do
  push e nunca `git add -A` cego: só os arquivos tocados.
- **A cada entrega, atualizar `docs/andamento.html`** (marcar a tarefa na frente
  certa, somar o contador, acrescentar ao diário) e este arquivo. Foi o que
  ficou sem ser feito entre agosto e outubro.
- Publicar o app no navegador: exportar o web e copiar para `site/app`
  (`git add -f site/app`).
- DNS do seuivo.com.br: mexer só no registro A da raiz e no CNAME do `www`. Os
  registros MX, TXT, `mail` e `webmail` são do e-mail e não se toca.
- Arquivo com acento não se reescreve com `Get-Content` no PowerShell 5.1
  (corrompe). Usar a ferramenta de edição ou `[IO.File]::ReadAllText`.
- Linguagem simples com o João, que não é desenvolvedor.
