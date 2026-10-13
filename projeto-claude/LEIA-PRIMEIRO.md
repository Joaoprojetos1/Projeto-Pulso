# Oficina do Ivo no Claude

Gerado em 2026-10-13. Esta pasta é o pacote para montar um projeto no Claude (claude.ai) onde o especialista rascunha o que vai ensinar ao Ivo.

## O que é e o que não é

O projeto é um lugar de rascunho. O especialista conversa, vê como o Ivo responderia, escreve do jeito dele e sai com fichas prontas. **Nada do que acontece no Claude muda o Ivo.** O ajuste passa a valer quando a ficha é colada e publicada na bancada do especialista (seuivo.com.br/app/admin/especialista).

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
- "Lista tudo que fizemos até agora."

As empresas de teste: Clínica Vida Plena (Saudável), Clínica Bem Viver (Atenção), Clínica Santa Clara (Pressão), Clínica São Lucas (Crítico), Clínica Horizonte (UTI), Oficina Dois Irmãos (só o saldo informado).

## Levar para o Ivo

Cada ficha ORIENTAÇÃO:

1. Abrir a bancada (aplicativo, aba Operação, Bancada do especialista).
2. Aba Orientações, **Nova orientação**. Preencher os campos com o que está na ficha e **Salvar rascunho**.
3. Aba **Testar**: escolher uma empresa, marcar "Usar também os meus rascunhos" e fazer a pergunta. Esta é a resposta do Ivo de verdade.
4. Gostou: voltar à orientação e **Publicar**. Vale na conversa seguinte.

Cada ficha EXEMPLO: na aba Testar, fazer a pergunta da ficha, tocar em **Eu diria assim** e colar a resposta aprovada.

Cada ficha PEDIDO PARA O JOÃO: mandar para o João. São mudanças de código (réguas, avisos, perguntas, médias de mercado).

## Para a bancada funcionar

- O especialista precisa de conta no aplicativo com o e-mail cadastrado como administrador.
- O servidor precisa estar sempre ligado. No plano gratuito, a primeira resposta demora de 30 a 50 segundos.
- A aba Testar só lista empresas que já têm números calculados.

## Limites

- O ensaio no Claude é uma aproximação. Lá não rodam os dois fiscais do Ivo (o de números e o de juízo) e o modelo pode não ser o mesmo. A prova é a aba Testar.
- O Claude só conhece o Ivo de fábrica. O que já foi publicado na bancada não aparece lá, a não ser que o especialista cole na conversa.
- As empresas de teste são seis, cinco delas clínicas. Não há caso de varejo nem de restaurante com números de segmento, nem empresa com conta a pagar em aberto ou cliente inadimplente.
- Não colar dados reais de cliente dentro de orientação ou de exemplo.

## Manter em dia

O pacote é gerado a partir do código do Ivo. Quando o produto mudar (aviso novo, régua nova, campo novo na bancada), rodar `pnpm pacote-claude` na raiz do repositório e trocar os dois arquivos de conhecimento no projeto (e as instruções, se mudaram). A data no topo de cada arquivo diz de quando ele é.
