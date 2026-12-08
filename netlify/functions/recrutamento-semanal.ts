import type { Config } from './_shared/route-config';
import { sql, jsonResponse, errorResponse, handleCors, publicErrorMessage } from './_shared/db';
import { requireAuth, authErrorResponse, AuthError, type AuthUser } from './_shared/auth';
import { paginasDaSessao } from './_shared/controlo-acesso';

/**
 * Dashboard semanal de recrutamento (importação Excel partilhada).
 * GET   /api/recrutamento-semanal                  — última importação
 * POST  /api/recrutamento-semanal                  — substitui a importação (quem vê o dashboard)
 * PATCH /api/recrutamento-semanal/candidatos/:id   — estado / ligação à admissão
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_LINHAS = 5000;
const STATUS = ['Em Curso', 'Em Atraso', 'Fechado', 'Cancelado'] as const;
const PRIORIDADE = ['Alta', 'Média', 'Baixa'] as const;
const ESTADO = ['em_analise', 'aprovado', 'rejeitado'] as const;

const ROTAS_LEITURA = ['/recrutamento/dashboard-semanal', '/recrutamento/candidatos', '/'];
const ROTAS_IMPORTAR = ['/recrutamento/dashboard-semanal'];
const ROTAS_CANDIDATO = ['/recrutamento/dashboard-semanal', '/recrutamento/candidatos'];

type Registo = {
  referencia: string;
  funcao: string;
  direccao: string;
  departamento: string | null;
  tipo_vaga: string | null;
  orcamento: string | null;
  aprov_upst: string | null;
  aprov_fin: string | null;
  responsavel: string | null;
  status: (typeof STATUS)[number];
  prioridade: (typeof PRIORIDADE)[number];
  critica: boolean;
  candidatos: number;
  dias_aberto: number | null;
  sem_candidatos: boolean;
  sem_orcamento: boolean;
  data_abertura: string | null;
  data_fecho: string | null;
};

type CandidatoIn = {
  nome: string;
  funcao: string | null;
  departamento: string | null;
  email: string | null;
  telefone: string | null;
  origem: string | null;
  data: string | null;
  estado: (typeof ESTADO)[number];
  colaborador_id: string | null;
  admissao_id: string | null;
  observacoes: string | null;
};

function texto(valor: unknown, max: number): string | null {
  if (typeof valor !== 'string') return null;
  const t = valor.trim();
  return t ? t.slice(0, max) : null;
}

function booleano(valor: unknown): boolean {
  return valor === true;
}

function inteiro(valor: unknown): number | null {
  if (typeof valor !== 'number' || !Number.isFinite(valor)) return null;
  return Math.max(0, Math.round(valor));
}

function dia(valor: unknown): string | null {
  if (typeof valor !== 'string' || !valor.trim()) return null;
  const m = valor.trim().match(/^(\d{4}-\d{2}-\d{2})/);
  if (!m) return null;
  const d = new Date(`${m[1]}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? null : m[1];
}

function diaDe(valor: unknown): string | null {
  if (valor == null) return null;
  if (valor instanceof Date && !Number.isNaN(valor.getTime())) return valor.toISOString().slice(0, 10);
  return dia(String(valor));
}

function iso(valor: unknown): string {
  const d = valor instanceof Date ? valor : new Date(String(valor));
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

function registoDe(valor: unknown): Registo | null {
  if (!valor || typeof valor !== 'object') return null;
  const r = valor as Record<string, unknown>;
  const referencia = texto(r.referencia, 80);
  if (!referencia) return null;
  const status = STATUS.includes(r.status as (typeof STATUS)[number]) ? r.status as (typeof STATUS)[number] : 'Em Curso';
  const prioridade = PRIORIDADE.includes(r.prioridade as (typeof PRIORIDADE)[number]) ? r.prioridade as (typeof PRIORIDADE)[number] : 'Baixa';
  return {
    referencia,
    funcao: texto(r.funcao, 200) ?? '—',
    direccao: texto(r.direccao, 200) ?? '—',
    departamento: texto(r.departamento, 200),
    tipo_vaga: texto(r.tipo_vaga, 120),
    orcamento: texto(r.orcamento, 120),
    aprov_upst: texto(r.aprov_upst, 40),
    aprov_fin: texto(r.aprov_fin, 40),
    responsavel: texto(r.responsavel, 200),
    status,
    prioridade,
    critica: booleano(r.critica) && status !== 'Cancelado',
    candidatos: inteiro(r.candidatos) ?? 0,
    dias_aberto: inteiro(r.dias_aberto),
    sem_candidatos: booleano(r.sem_candidatos) && status !== 'Cancelado',
    sem_orcamento: booleano(r.sem_orcamento) && status !== 'Cancelado',
    data_abertura: dia(r.data_abertura),
    data_fecho: dia(r.data_fecho),
  };
}

function candidatoDe(valor: unknown): CandidatoIn | null {
  if (!valor || typeof valor !== 'object') return null;
  const c = valor as Record<string, unknown>;
  const nome = texto(c.nome, 200);
  if (!nome) return null;
  const admissao = typeof c.admissao_id === 'string' && UUID_RE.test(c.admissao_id) ? c.admissao_id : null;
  return {
    nome,
    funcao: texto(c.funcao, 200),
    departamento: texto(c.departamento, 200),
    email: texto(c.email, 200),
    telefone: texto(c.telefone, 40),
    origem: texto(c.origem, 120),
    data: dia(c.data),
    estado: ESTADO.includes(c.estado as (typeof ESTADO)[number]) ? c.estado as (typeof ESTADO)[number] : 'em_analise',
    colaborador_id: texto(c.colaborador_id, 80),
    admissao_id: admissao,
    observacoes: texto(c.observacoes, 2000),
  };
}

async function podeVer(user: AuthUser, rotas: string[]): Promise<boolean> {
  const { paginas } = await paginasDaSessao(user.id, user.role);
  return paginas.some((p) => p.visivel && rotas.includes(p.rota));
}

function mapRegisto(row: Record<string, unknown>): Registo {
  const status = STATUS.includes(row.status as (typeof STATUS)[number]) ? row.status as (typeof STATUS)[number] : 'Em Curso';
  const prioridade = PRIORIDADE.includes(row.prioridade as (typeof PRIORIDADE)[number]) ? row.prioridade as (typeof PRIORIDADE)[number] : 'Baixa';
  return {
    referencia: String(row.referencia),
    funcao: String(row.funcao),
    direccao: String(row.direccao),
    departamento: row.departamento == null ? null : String(row.departamento),
    tipo_vaga: row.tipo_vaga == null ? null : String(row.tipo_vaga),
    orcamento: row.orcamento == null ? null : String(row.orcamento),
    aprov_upst: row.aprov_upst == null ? null : String(row.aprov_upst),
    aprov_fin: row.aprov_fin == null ? null : String(row.aprov_fin),
    responsavel: row.responsavel == null ? null : String(row.responsavel),
    status,
    prioridade,
    critica: row.critica === true,
    candidatos: Number(row.candidatos) || 0,
    dias_aberto: row.dias_aberto == null ? null : Number(row.dias_aberto),
    sem_candidatos: row.sem_candidatos === true,
    sem_orcamento: row.sem_orcamento === true,
    data_abertura: diaDe(row.data_abertura),
    data_fecho: diaDe(row.data_fecho),
  };
}

function mapCandidato(row: Record<string, unknown>) {
  const estado = ESTADO.includes(row.estado as (typeof ESTADO)[number]) ? row.estado : 'em_analise';
  return {
    id: String(row.id),
    nome: String(row.nome),
    funcao: row.funcao == null ? null : String(row.funcao),
    departamento: row.departamento == null ? null : String(row.departamento),
    email: row.email == null ? null : String(row.email),
    telefone: row.telefone == null ? null : String(row.telefone),
    origem: row.origem == null ? null : String(row.origem),
    data: diaDe(row.data),
    estado,
    colaborador_id: row.colaborador_id == null ? null : String(row.colaborador_id),
    admissao_id: row.admissao_id == null ? null : String(row.admissao_id),
    observacoes: row.observacoes == null ? null : String(row.observacoes),
  };
}

async function lerAtual() {
  const imports = await sql<{ id: string; importado_em: Date }[]>`
    SELECT id, importado_em FROM recrutamento_semanal ORDER BY importado_em DESC LIMIT 1
  `;
  if (!imports.length) return { importado_em: null, registos: [], candidatos: [] };
  const id = imports[0].id;
  const [vagas, candidatos] = await Promise.all([
    sql`
      SELECT referencia, funcao, direccao, departamento, tipo_vaga, orcamento,
             aprov_upst, aprov_fin, responsavel, status, prioridade, critica,
             candidatos, dias_aberto, sem_candidatos, sem_orcamento, data_abertura, data_fecho
        FROM recrutamento_semanal_vaga
       WHERE importacao_id = ${id}
       ORDER BY ordem
    `,
    sql`
      SELECT id, nome, funcao, departamento, email, telefone, origem, data, estado,
             colaborador_id, admissao_id, observacoes
        FROM recrutamento_semanal_candidato
       WHERE importacao_id = ${id}
       ORDER BY ordem
    `,
  ]);
  return {
    importado_em: iso(imports[0].importado_em),
    registos: vagas.map((row) => mapRegisto(row as Record<string, unknown>)),
    candidatos: candidatos.map((row) => mapCandidato(row as Record<string, unknown>)),
  };
}

export default async (req: Request): Promise<Response> => {
  const cors = handleCors(req);
  if (cors) return cors;

  const url = new URL(req.url);
  const parts = url.pathname.split('/').filter(Boolean);
  // ['api', 'recrutamento-semanal', 'candidatos'?, id?]
  const recurso = parts[2] ?? null;
  const alvo = parts[3] ?? null;

  try {
    const user = await requireAuth(req);

    if (req.method === 'GET' && !recurso) {
      if (!(await podeVer(user, ROTAS_LEITURA))) return errorResponse('Sem permissão', 403);
      return jsonResponse({ data: await lerAtual() });
    }

    if (req.method === 'POST' && !recurso) {
      if (!(await podeVer(user, ROTAS_IMPORTAR))) return errorResponse('Sem permissão', 403);
      const body = await req.json().catch(() => null);
      if (!body || typeof body !== 'object') return errorResponse('Pedido inválido', 400);
      const bruto = body as { registos?: unknown; candidatos?: unknown };
      if (!Array.isArray(bruto.registos) || !Array.isArray(bruto.candidatos)) {
        return errorResponse('Indique as vagas e os candidatos', 400);
      }
      if (bruto.registos.length > MAX_LINHAS || bruto.candidatos.length > MAX_LINHAS) {
        return errorResponse(`A importação não pode ter mais de ${MAX_LINHAS} linhas`, 400);
      }
      const registos = bruto.registos.map(registoDe).filter((r): r is Registo => r != null);
      const candidatos = bruto.candidatos.map(candidatoDe).filter((c): c is CandidatoIn => c != null);

      await sql.begin(async (tx) => {
        await tx`DELETE FROM recrutamento_semanal`;
        const criado = await tx<{ id: string }[]>`
          INSERT INTO recrutamento_semanal (importado_por) VALUES (${user.id}) RETURNING id
        `;
        const importacaoId = criado[0].id;
        if (registos.length) {
          const linhas = registos.map((r, ordem) => ({ ordem, ...r }));
          await tx`
            INSERT INTO recrutamento_semanal_vaga (
              importacao_id, ordem, referencia, funcao, direccao, departamento, tipo_vaga, orcamento,
              aprov_upst, aprov_fin, responsavel, status, prioridade, critica, candidatos, dias_aberto,
              sem_candidatos, sem_orcamento, data_abertura, data_fecho
            )
            SELECT ${importacaoId}, ordem, referencia, funcao, direccao, departamento, tipo_vaga, orcamento,
                   aprov_upst, aprov_fin, responsavel, status, prioridade, critica, candidatos, dias_aberto,
                   sem_candidatos, sem_orcamento, data_abertura, data_fecho
              FROM jsonb_to_recordset(${sql.json(linhas)}) AS x(
                ordem int, referencia text, funcao text, direccao text, departamento text, tipo_vaga text,
                orcamento text, aprov_upst text, aprov_fin text, responsavel text, status text, prioridade text,
                critica boolean, candidatos int, dias_aberto int, sem_candidatos boolean, sem_orcamento boolean,
                data_abertura date, data_fecho date
              )
          `;
        }
        if (candidatos.length) {
          const linhas = candidatos.map((c, ordem) => ({ ordem, ...c }));
          await tx`
            INSERT INTO recrutamento_semanal_candidato (
              importacao_id, ordem, nome, funcao, departamento, email, telefone, origem, data, estado,
              colaborador_id, admissao_id, observacoes
            )
            SELECT ${importacaoId}, ordem, nome, funcao, departamento, email, telefone, origem, data, estado,
                   colaborador_id, admissao_id, observacoes
              FROM jsonb_to_recordset(${sql.json(linhas)}) AS x(
                ordem int, nome text, funcao text, departamento text, email text, telefone text, origem text,
                data date, estado text, colaborador_id text, admissao_id uuid, observacoes text
              )
          `;
        }
      });

      return jsonResponse({ data: await lerAtual() }, 201);
    }

    if (req.method === 'PATCH' && recurso === 'candidatos' && alvo && UUID_RE.test(alvo)) {
      if (!(await podeVer(user, ROTAS_CANDIDATO))) return errorResponse('Sem permissão', 403);
      const body = await req.json().catch(() => null);
      if (!body || typeof body !== 'object') return errorResponse('Pedido inválido', 400);
      const b = body as Record<string, unknown>;
      const estado = b.estado === undefined
        ? undefined
        : ESTADO.includes(b.estado as (typeof ESTADO)[number]) ? b.estado as (typeof ESTADO)[number] : null;
      if (estado === null) return errorResponse('Estado inválido', 400);
      const admissao = b.admissao_id === undefined
        ? undefined
        : b.admissao_id === null ? null
          : typeof b.admissao_id === 'string' && UUID_RE.test(b.admissao_id) ? b.admissao_id : null;
      if (b.admissao_id !== undefined && admissao === null && b.admissao_id !== null) {
        return errorResponse('Admissão inválida', 400);
      }
      const colaborador = b.colaborador_id === undefined ? undefined : texto(b.colaborador_id, 80);
      if (estado === undefined && admissao === undefined && colaborador === undefined) {
        return errorResponse('Nada para actualizar', 400);
      }
      const rows = await sql`
        UPDATE recrutamento_semanal_candidato SET
          estado = COALESCE(${estado ?? null}::text, estado),
          admissao_id = CASE WHEN ${admissao !== undefined} THEN ${admissao ?? null}::uuid ELSE admissao_id END,
          colaborador_id = CASE WHEN ${colaborador !== undefined} THEN ${colaborador ?? null}::text ELSE colaborador_id END
        WHERE id = ${alvo}
        RETURNING id, nome, funcao, departamento, email, telefone, origem, data, estado,
                  colaborador_id, admissao_id, observacoes
      `;
      if (!rows.length) return errorResponse('Candidato não encontrado', 404);
      return jsonResponse({ data: mapCandidato(rows[0] as Record<string, unknown>) });
    }

    return errorResponse('Método não suportado', 405);
  } catch (err) {
    if (err instanceof AuthError) return authErrorResponse(err);
    console.error('[recrutamento-semanal]', err);
    return errorResponse(publicErrorMessage(err, 'Erro interno'));
  }
};

export const config: Config = {
  path: ['/api/recrutamento-semanal', '/api/recrutamento-semanal/candidatos/:id'],
};
