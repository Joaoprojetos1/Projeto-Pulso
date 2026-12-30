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
5. No app, com conta de operação, em Conta > Avisos no WhatsApp, cadastrar o número
   de onde você vai **escrever** (não o número de teste).

O Ivo só responde a número cadastrado. Para qualquer outro, fica em silêncio.

## Onde ficam as coisas

- Sessão do QR code e segredo: `~\insumos-pulso\whatsapp-teste\`, fora do repositório.
  A sessão vale como senha do WhatsApp.
- Biblioteca: `baileys` 7.3.1 (MIT, github.com/WhiskeySockets/Baileys) e
  `qrcode-terminal` (Apache-2.0), só nesta pasta. O servidor e o app não dependem delas.

## Migrar para a Meta

Desligar a ponte, apagar `PULSO_WHATSAPP_BRIDGE_SECRET` e preencher as variáveis
`PULSO_WHATSAPP_*` da Meta. O cérebro, a cota e os números cadastrados são os mesmos.
