-- Quem entra com a palavra-passe inicial (fixa) tem de a alterar antes de usar a plataforma.
ALTER TABLE "utilizadores" ADD COLUMN IF NOT EXISTS "password_temporaria" boolean NOT NULL DEFAULT false;
