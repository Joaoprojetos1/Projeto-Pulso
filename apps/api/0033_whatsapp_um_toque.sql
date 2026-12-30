-- WhatsApp em um toque: o dono nao digita mais o proprio numero. O app abre o
-- WhatsApp com a mensagem pronta e o numero sai de quem mandou. O codigo passou a
-- dez digitos (sem o numero para amarrar, seis seria adivinhavel), entao os
-- codigos abertos, que valem minutos, sao descartados.
DELETE FROM whatsapp_links;
DROP INDEX IF EXISTS whatsapp_links_phone_idx;
ALTER TABLE whatsapp_links
  DROP COLUMN IF EXISTS phone,
  DROP COLUMN IF EXISTS attempts;
CREATE UNIQUE INDEX IF NOT EXISTS whatsapp_links_code_idx ON whatsapp_links (code);
