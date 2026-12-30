# WhatsApp de teste do Ivo

Liga um número à parte ao mesmo Ivo do aplicativo, para testar antes do número
oficial da Meta. **Não é o canal de produção**: contraria os termos do WhatsApp e
o número pode ser bloqueado. Nunca usar com dado de cliente real.

## Ligar

1. Uma vez só: `npm ci --ignore-scripts` nesta pasta.
2. `npm start` (ou dois cliques em `LIGAR.cmd`). Na primeira vez aparece um QR code.
3. No celular do número de teste: WhatsApp > Aparelhos conectados > Conectar aparelho.
4. No Render (serviço `pulso-api`), a variável `PULSO_WHATSAPP_BRIDGE_SECRET` tem de
   ser igual ao conteúdo de `~\insumos-pulso\whatsapp-teste\segredo.txt`.
5. No app, com conta de operação, em Conta > Ivo no WhatsApp, informar o número de
   onde você vai **escrever** (não o número de teste).
6. O app mostra um código. Desse WhatsApp, mandar `IVO` e o código para o número de
   teste. O Ivo responde que ligou.

O Ivo só responde a número ligado. Para qualquer outro, fica em silêncio, e arquivo
de quem não está ligado não é baixado.

## O que testar

Perguntas ("como está meu caixa?") e o extrato do banco em OFX, Excel, CSV ou PDF
(Inter e Santander): ele resume o que leu e só guarda com o "sim".

## Onde ficam as coisas

- Sessão do QR code e segredo: `~\insumos-pulso\whatsapp-teste\`, fora do repositório.
  A sessão vale como senha do WhatsApp.
- Biblioteca: `baileys` 7.3.1 (MIT, github.com/WhiskeySockets/Baileys) e
  `qrcode-terminal` (Apache-2.0), só nesta pasta. O servidor e o app não dependem delas.

## Migrar para a Meta

Desligar a ponte, apagar `PULSO_WHATSAPP_BRIDGE_SECRET` e preencher as variáveis
`PULSO_WHATSAPP_*` da Meta. O cérebro, a cota e os números cadastrados são os mesmos.
