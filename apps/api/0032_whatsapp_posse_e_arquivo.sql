-- WhatsApp: prova de posse do numero + arquivo aguardando o "sim" do dono.
--
-- Antes, informar um numero no app bastava para liga-lo a conta. Agora o vinculo
-- so vale (verified_at) depois que o dono manda, DAQUELE numero, o codigo que o
-- app mostrou. Os vinculos antigos ficam guardados, sem valer, ate confirmar.
ALTER TABLE whatsapp_contacts
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ;

-- Codigo aberto, um por empresa. Guardado legivel de proposito: ele so serve se
-- chegar do proprio numero informado, vence em minutos, e o app precisa mostra-lo
-- de novo quando o dono volta do WhatsApp.
CREATE TABLE IF NOT EXISTS whatsapp_links (
  company_id  UUID PRIMARY KEY REFERENCES companies(id) ON DELETE CASCADE,
  phone       TEXT NOT NULL,
  code        TEXT NOT NULL,
  attempts    INTEGER NOT NULL DEFAULT 0,
  expires_at  TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS whatsapp_links_phone_idx ON whatsapp_links (phone);

-- Extrato que chegou pelo WhatsApp e foi LIDO, mas ainda nao entrou em conta
-- nenhuma: espera o dono confirmar. Nada daqui alimenta o motor.
CREATE TABLE IF NOT EXISTS whatsapp_files (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id  UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  filename    TEXT NOT NULL,
  file_hash   TEXT NOT NULL,
  statement   JSONB NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at  TIMESTAMPTZ NOT NULL,
  UNIQUE (company_id, file_hash)
);
