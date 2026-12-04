-- Lista de colaboradores (RH): número, gestor directo e entidade legal.
-- A árvore (direcção, unidade, colegas) continua em direccao/unidade/cargo.
-- O número identifica a pessoa mesmo quando o Entra ID ainda não existe.

ALTER TABLE "estrutura_organica" ADD COLUMN IF NOT EXISTS "numero_colaborador" text;
ALTER TABLE "estrutura_organica" ADD COLUMN IF NOT EXISTS "gestor_numero" text;
ALTER TABLE "estrutura_organica" ADD COLUMN IF NOT EXISTS "gestor_nome" text;
ALTER TABLE "estrutura_organica" ADD COLUMN IF NOT EXISTS "entidade" text;

CREATE UNIQUE INDEX IF NOT EXISTS "estrutura_organica_numero_uidx"
  ON "estrutura_organica" ("numero_colaborador")
  WHERE "numero_colaborador" IS NOT NULL;

CREATE INDEX IF NOT EXISTS "estrutura_organica_gestor_idx"
  ON "estrutura_organica" ("gestor_numero");
