-- Dashboard semanal: a última importação do Excel fica na base de dados,
-- visível a quem tem acesso à página (deixa de viver só no browser).

CREATE TABLE IF NOT EXISTS "recrutamento_semanal" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "importado_em" timestamp with time zone DEFAULT now() NOT NULL,
  "importado_por" uuid
);

CREATE TABLE IF NOT EXISTS "recrutamento_semanal_vaga" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "importacao_id" uuid NOT NULL,
  "ordem" integer NOT NULL,
  "referencia" text NOT NULL,
  "funcao" text NOT NULL,
  "direccao" text NOT NULL,
  "departamento" text,
  "tipo_vaga" text,
  "orcamento" text,
  "aprov_upst" text,
  "aprov_fin" text,
  "responsavel" text,
  "status" text NOT NULL,
  "prioridade" text NOT NULL,
  "critica" boolean DEFAULT false NOT NULL,
  "candidatos" integer DEFAULT 0 NOT NULL,
  "dias_aberto" integer,
  "sem_candidatos" boolean DEFAULT false NOT NULL,
  "sem_orcamento" boolean DEFAULT false NOT NULL,
  "data_abertura" date,
  "data_fecho" date
);

CREATE TABLE IF NOT EXISTS "recrutamento_semanal_candidato" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "importacao_id" uuid NOT NULL,
  "ordem" integer NOT NULL,
  "nome" text NOT NULL,
  "funcao" text,
  "departamento" text,
  "email" text,
  "telefone" text,
  "origem" text,
  "data" date,
  "estado" text DEFAULT 'em_analise' NOT NULL,
  "colaborador_id" text,
  "admissao_id" uuid,
  "observacoes" text
);

DO $$ BEGIN
  ALTER TABLE "recrutamento_semanal"
    ADD CONSTRAINT "recrutamento_semanal_importado_por_utilizadores_id_fk"
    FOREIGN KEY ("importado_por") REFERENCES "public"."utilizadores"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "recrutamento_semanal_vaga"
    ADD CONSTRAINT "recrutamento_semanal_vaga_importacao_id_fk"
    FOREIGN KEY ("importacao_id") REFERENCES "public"."recrutamento_semanal"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "recrutamento_semanal_candidato"
    ADD CONSTRAINT "recrutamento_semanal_candidato_importacao_id_fk"
    FOREIGN KEY ("importacao_id") REFERENCES "public"."recrutamento_semanal"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS "recrutamento_semanal_vaga_importacao_idx"
  ON "recrutamento_semanal_vaga" ("importacao_id", "ordem");

CREATE INDEX IF NOT EXISTS "recrutamento_semanal_candidato_importacao_idx"
  ON "recrutamento_semanal_candidato" ("importacao_id", "ordem");
