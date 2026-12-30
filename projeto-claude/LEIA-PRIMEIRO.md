# Oficina do Ivo no Claude

Gerado em 2026-12-30. Esta pasta é o pacote para montar um projeto no Claude (claude.ai) onde o especialista decide o que quer mudar no Ivo.

## Como funciona

1. **O especialista conversa no Claude.** Vê como o Ivo responderia, escreve do jeito dele e discute o que acha errado.
2. **Ao final, o Claude gera o arquivo de mudanças** ("mudancas-ivo-AAAA-MM-DD.md"), com três partes: orientações (o que o Ivo deve recomendar), exemplos (respostas reescritas do jeito dele) e mudanças no sistema (régua, aviso, conta, pergunta).
3. **O especialista manda o arquivo para o João**, que aplica no Ivo: as orientações e os exemplos entram pela bancada do especialista (seuivo.com.br/app/admin/especialista) depois de testados com o Ivo de verdade, e as mudanças no sistema viram código.

**Nada do que acontece no Claude muda o Ivo.** A mudança só vale quando o João aplica.

## Montar (uma vez, uns cinco minutos)

1. Em claude.ai, abrir **Projetos** e criar um projeto novo. Nome sugerido: Oficina do Ivo.
2. Nas **instruções do projeto**, colar o conteúdo inteiro de `1-instrucoes-do-projeto.md`.
3. No **conhecimento do projeto** (arquivos), subir `2-como-o-ivo-pensa.md` e `3-empresas-de-teste.md`.

O projeto fica na conta de quem criou. O mais simples é o próprio especialista criar na conta dele com estes três arquivos.

## Usar

Dentro do projeto, abrir uma conversa e falar normalmente. Exemplos de começo:

- "O que o Ivo responde hoje se o dono da Clínica Horizonte perguntar se vale antecipar recebível?"
- "Quando o caixa está para zerar, eu começaria por renegociar prazo com fornecedor, só depois falaria de crédito. Transforma isso em orientação."
- "Essa resposta ficou fria. Eu diria assim: ..."
- "Essa empresa não devia estar em Pressão. Para mim, reserva de um mês e meio já é Pressão."
- "O que temos até agora?"
- "Terminei por hoje, gera o arquivo de mudanças."

As empresas de teste: Clínica Vida Plena (Saudável), Clínica Bem Viver (Atenção), Clínica Santa Clara (Pressão), Clínica São Lucas (Crítico), Clínica Horizonte (UTI), Oficina Dois Irmãos (só o saldo informado).

Para continuar um trabalho em outro dia: abrir uma conversa nova no mesmo projeto e anexar o último arquivo de mudanças. O Claude continua a numeração e marca o que foi alterado ou retirado.

## Aplicar no Ivo (João)

- **Orientações:** na bancada, Nova orientação com os campos do item, salvar como rascunho, testar na aba Testar com "Usar também os meus rascunhos" e a pergunta do campo "Como testar", e publicar.
- **Exemplos:** na aba Testar, fazer a pergunta do item, tocar em "Eu diria assim" e colar a resposta aprovada.
- **Mudanças no sistema:** viram código.
- Se o teste no Ivo de verdade não sair como o especialista esperava, voltar a ele com o item, antes de publicar.

## Limites

- O ensaio no Claude é uma aproximação. Lá não rodam os dois fiscais do Ivo (o de números e o de juízo) e o modelo pode não ser o mesmo. A prova é o teste na bancada antes de publicar.
- O Claude só conhece o Ivo de fábrica. Mudanças já aplicadas só aparecem lá se o especialista anexar o arquivo de mudanças em que elas estão.
- As empresas de teste são seis, cinco delas clínicas. Não há caso de varejo nem de restaurante com números de segmento, nem empresa com conta a pagar em aberto ou cliente inadimplente.
- Não colar dados reais de cliente dentro de orientação ou de exemplo.

## Manter em dia

O pacote é gerado a partir do código do Ivo. Quando o produto mudar (aviso novo, régua nova, campo novo na bancada), rodar `pnpm pacote-claude` na raiz do repositório e trocar os dois arquivos de conhecimento no projeto (e as instruções, se mudaram). A data no topo de cada arquivo diz de quando ele é.
