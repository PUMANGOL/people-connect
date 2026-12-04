import 'dotenv/config';
import { createHash } from 'node:crypto';
import XLSX from 'xlsx';
import { sql } from '../netlify/functions/_shared/db';
import { PASSWORD_INICIAL } from '../netlify/functions/_shared/password-inicial';

/**
 * Regista os colaboradores que já trabalham na empresa, a partir da lista de RH
 * (EmployeeNumber, email profissional, função, unidade, gestor, local).
 *
 *   npx tsx scripts/importar-colaboradores.ts <ficheiro.xlsx>            resumo, sem gravar
 *   npx tsx scripts/importar-colaboradores.ts <ficheiro.xlsx> --aplicar  cria/actualiza
 *
 * A chave é o email profissional. Quem já tem conta mantém a password e o perfil
 * (administrador ou mentorado). Quem não tem conta entra como colaborador, com a
 * password inicial e a obrigação de a alterar no primeiro acesso.
 *
 * Não grava dados pessoais de RH (BI, NIF, segurança social, morada, telefone
 * pessoal, data de nascimento). Esses campos não fazem parte do directório.
 */

const DOMINIOS_IGNORAR = new Set(['example.ao', 'example.com', '28gmail.com']);

type Linha = Record<string, unknown>;

type Pessoa = {
  numero: string;
  nome: string;
  email: string | null;
  funcao: string | null;
  banda: string | null;
  unidade: string | null;
  direccao: string | null;
  local: string | null;
  entidade: string | null;
  gestorNumero: string | null;
  gestorNome: string | null;
  inicio: string | null;
  telefone: string | null;
  categorias: string[];
};

function norm(valor: string): string {
  return valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function limpar(valor: unknown): string | null {
  if (valor == null) return null;
  const v = String(valor).replace(/\s+/g, ' ').trim();
  return v || null;
}

function emailDe(valor: unknown): string | null {
  const e = limpar(valor)?.toLowerCase() ?? '';
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return null;
  const dominio = e.split('@')[1];
  if (DOMINIOS_IGNORAR.has(dominio)) return null;
  return e;
}

function telefoneDe(valor: unknown): string | null {
  const digitos = (limpar(valor) ?? '').replace(/[^\d+]/g, '');
  return digitos.replace(/\D/g, '').length >= 6 ? digitos : null;
}

/** Datas da lista vêm em M/D/AA (export Excel). 1/1/0001 é a data vazia do ERP. */
function dataIso(valor: unknown): string | null {
  const s = limpar(valor);
  if (!s || /^1\/1\/0+1/.test(s)) return null;
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (!m) return null;
  const mes = Number(m[1]);
  const dia = Number(m[2]);
  let ano = Number(m[3]);
  if (ano < 100) ano += ano >= 70 ? 1900 : 2000;
  if (ano < 1970 || ano > 2100 || mes < 1 || mes > 12 || dia < 1 || dia > 31) return null;
  return `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

function eDireccao(org: string): boolean {
  const k = norm(org);
  return k.startsWith('direccao') || k.startsWith('direcao') || k.startsWith('comissao executiva') || k.startsWith('gabinete do pce');
}

function canonDireccao(org: string): string {
  const k = norm(org);
  if (k.startsWith('comissao executiva')) return 'Comissão Executiva';
  if (k.startsWith('direccao comercial') || k.startsWith('direcao comercial')) return 'Direcção Comercial';
  if (k.startsWith('direccao de hse') || k.startsWith('direcao de hse')) return 'Direcção de HSE';
  if (k.startsWith('direccao da academia') || k.startsWith('direcao da academia')) return 'Direcção da Academia de Formação';
  if (k.startsWith('gabinete do pce')) return 'Gabinete do PCE';
  const hifen = org.split(/\s+-\s+/)[0]?.trim();
  return hifen || org;
}

function categoriasDe(banda: string | null): string[] {
  const k = norm(banda ?? '');
  if (k.startsWith('gestao') || k.startsWith('direccao') || k.startsWith('comissao')) return ['gestao'];
  return ['tecnicos'];
}

/** O local-part do email tem de aparecer no nome. Desempata emails repetidos na lista. */
function nomeCombina(nome: string, email: string): boolean {
  const tokens = norm(email.split('@')[0].replace(/[._]+/g, ' ')).split(' ').filter((t) => t.length > 2);
  if (!tokens.length) return false;
  const n = norm(nome);
  return tokens.every((t) => n.includes(t));
}

function uuidDeNumero(numero: string): string {
  const ns = Buffer.from('6ba7b8119dad11d180b400c04fd430c8', 'hex');
  const hash = createHash('sha1').update(Buffer.concat([ns, Buffer.from(`pumangol-colaborador:${numero}`)])).digest();
  const bytes = Buffer.from(hash.subarray(0, 16));
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function uniformizar(pessoas: Pessoa[], campo: 'funcao' | 'direccao' | 'unidade' | 'local') {
  const contagem = new Map<string, Map<string, number>>();
  for (const p of pessoas) {
    const v = p[campo];
    if (!v) continue;
    const variantes = contagem.get(norm(v)) ?? new Map<string, number>();
    variantes.set(v, (variantes.get(v) ?? 0) + 1);
    contagem.set(norm(v), variantes);
  }
  const canonica = new Map<string, string>();
  for (const [k, variantes] of contagem) {
    const [melhor] = [...variantes.entries()].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length);
    canonica.set(k, melhor[0]);
  }
  for (const p of pessoas) if (p[campo]) p[campo] = canonica.get(norm(p[campo]!))!;
}

type Bruto = {
  numero: string;
  nome: string;
  email: string | null;
  funcao: string | null;
  banda: string | null;
  org: string | null;
  local: string | null;
  entidade: string | null;
  gestorNome: string | null;
  inicio: string | null;
  telefone: string | null;
};

function lerLivro(ficheiro: string): Bruto[] {
  const wb = XLSX.readFile(ficheiro);
  const folha = wb.Sheets[wb.SheetNames[0]];
  const linhas = XLSX.utils.sheet_to_json<Linha>(folha, { defval: null, raw: false });
  const pessoas: Bruto[] = [];
  for (const l of linhas) {
    const numero = limpar(l.EmployeeNumber);
    const nome = limpar(l.EmployeeName);
    if (!numero || !nome) continue;
    pessoas.push({
      numero,
      nome,
      email: emailDe(l.ProfessionalEmail),
      funcao: limpar(l.Function),
      banda: limpar(l.FunctionalBand),
      org: limpar(l.OrganizationalUnit),
      local: limpar(l.Office),
      entidade: limpar(l.LegalEntity),
      gestorNome: limpar(l.HierarchialManager),
      inicio: dataIso(l.ContractStartDate) ?? dataIso(l.AdmissionDate),
      telefone: telefoneDe(l.ProfessionalPhone),
    });
  }
  return pessoas;
}

function resolver(brutos: Bruto[]): { pessoas: Pessoa[]; semEmail: number; partilhados: { email: string; ficou: string | null; excluidos: string[] }[] } {
  const porNumero = new Map<string, Bruto>();
  for (const b of brutos) porNumero.set(b.numero, b);
  const porNome = new Map<string, Bruto>();
  for (const b of porNumero.values()) porNome.set(norm(b.nome), b);

  function direccaoDe(b: Bruto): string | null {
    const visto = new Set<string>();
    let actual: Bruto | undefined = b;
    while (actual && !visto.has(actual.numero)) {
      visto.add(actual.numero);
      if (actual.org && eDireccao(actual.org)) return canonDireccao(actual.org);
      const gestor = actual.gestorNome ? porNome.get(norm(actual.gestorNome)) : undefined;
      if (!gestor || gestor.numero === actual.numero) break;
      actual = gestor;
    }
    return null;
  }

  function unidadeDe(org: string | null, direccao: string | null): string | null {
    if (!org) return null;
    if (!eDireccao(org)) return org;
    if (direccao && norm(direccao) === 'comissao executiva') {
      const paren = org.match(/\((.+)\)\s*$/);
      return paren ? limpar(paren[1]) : null;
    }
    return null;
  }

  const preparados: Pessoa[] = [...porNumero.values()].map((b) => {
    const gestor = b.gestorNome ? porNome.get(norm(b.gestorNome)) : undefined;
    const direccao = direccaoDe(b);
    return {
      numero: b.numero,
      nome: b.nome,
      email: b.email,
      funcao: b.funcao,
      banda: b.banda,
      unidade: unidadeDe(b.org, direccao),
      direccao,
      local: b.local,
      entidade: b.entidade,
      gestorNumero: gestor && gestor.numero !== b.numero ? gestor.numero : null,
      gestorNome: gestor && gestor.numero !== b.numero ? gestor.nome : null,
      inicio: b.inicio,
      telefone: b.telefone,
      categorias: categoriasDe(b.banda),
    };
  });
  for (const campo of ['funcao', 'direccao', 'unidade', 'local'] as const) uniformizar(preparados, campo);

  const porEmail = new Map<string, Pessoa[]>();
  let semEmail = 0;
  for (const p of preparados) {
    if (!p.email) { semEmail++; continue; }
    const grupo = porEmail.get(p.email) ?? [];
    grupo.push(p);
    porEmail.set(p.email, grupo);
  }

  const pessoas: Pessoa[] = [];
  const partilhados: { email: string; ficou: string | null; excluidos: string[] }[] = [];
  for (const [email, grupo] of porEmail) {
    if (grupo.length === 1) { pessoas.push(grupo[0]); continue; }
    const combinam = grupo.filter((p) => nomeCombina(p.nome, email));
    const ficou = combinam.length === 1 ? combinam[0] : null;
    if (ficou) pessoas.push(ficou);
    partilhados.push({
      email,
      ficou: ficou?.nome ?? null,
      excluidos: grupo.filter((p) => p !== ficou).map((p) => p.nome),
    });
  }
  pessoas.sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
  return { pessoas, semEmail, partilhados };
}

async function gravar(pessoas: Pessoa[]) {
  return sql.begin(async (tx) => {
    let novos = 0;
    let actualizados = 0;
    let passwordsNovas = 0;
    let passwordsMantidas = 0;

    for (const p of pessoas) {
      const email = p.email!;
      const departamento = p.direccao || p.unidade || p.entidade || 'Pumangol';
      const existentes = await tx<{ id: string; tem_password: boolean }[]>`
        SELECT id, (password_hash IS NOT NULL) AS tem_password
          FROM utilizadores
         WHERE lower(email) = ${email}
         LIMIT 1
      `;

      let utilizadorId: string;
      if (existentes.length) {
        utilizadorId = existentes[0].id;
        const temPassword = existentes[0].tem_password === true;
        await tx`
          UPDATE utilizadores
             SET nome = ${p.nome},
                 departamento = ${departamento},
                 estado = 'activo',
                 password_hash = COALESCE(password_hash, crypt(${PASSWORD_INICIAL}, gen_salt('bf'))),
                 password_temporaria = CASE WHEN password_hash IS NULL THEN true ELSE password_temporaria END
           WHERE id = ${utilizadorId}
        `;
        actualizados++;
        if (temPassword) passwordsMantidas++;
        else passwordsNovas++;
      } else {
        const criado = await tx<{ id: string }[]>`
          INSERT INTO utilizadores (nome, email, perfil, departamento, estado, password_hash, password_temporaria)
          VALUES (
            ${p.nome}, ${email}, 'mentor'::perfil_utilizador, ${departamento}, 'activo',
            crypt(${PASSWORD_INICIAL}, gen_salt('bf')), true
          )
          RETURNING id
        `;
        utilizadorId = criado[0].id;
        novos++;
        passwordsNovas++;
      }

      if (p.telefone) {
        await tx`
          INSERT INTO perfis_utilizador (utilizador_id, telefone)
          VALUES (${utilizadorId}, ${p.telefone})
          ON CONFLICT (utilizador_id) DO UPDATE
            SET telefone = COALESCE(NULLIF(btrim(perfis_utilizador.telefone), ''), EXCLUDED.telefone),
                updated_at = now()
        `;
      }

      const porUtilizador = await tx<{ id: string }[]>`
        SELECT id FROM mentors WHERE utilizador_id = ${utilizadorId} LIMIT 1
      `;
      const mentor = porUtilizador.length
        ? porUtilizador
        : await tx<{ id: string }[]>`
            SELECT id FROM mentors
             WHERE utilizador_id IS NULL AND lower(email) = ${email}
             LIMIT 1
          `;
      if (mentor.length) {
        await tx`
          UPDATE mentors
             SET utilizador_id = ${utilizadorId},
                 nome = ${p.nome},
                 email = ${email},
                 departamento = ${departamento},
                 area = ${p.local},
                 funcao = ${p.funcao},
                 data_inicio_contrato = ${p.inicio}::date,
                 activo = true
           WHERE id = ${mentor[0].id}
        `;
      } else {
        await tx`
          INSERT INTO mentors (utilizador_id, nome, email, departamento, area, funcao, data_inicio_contrato, categorias_suportadas, activo)
          VALUES (
            ${utilizadorId}, ${p.nome}, ${email}, ${departamento}, ${p.local}, ${p.funcao},
            ${p.inicio}::date, ${p.categorias}, true
          )
        `;
      }

      await tx`
        UPDATE colaboradores
           SET nome = ${p.nome},
               funcao = COALESCE(${p.funcao}, funcao),
               direccao = COALESCE(${p.direccao}, direccao),
               email = ${email},
               data_admissao = COALESCE(${p.inicio}::date, data_admissao),
               updated_at = now()
         WHERE utilizador_id = ${utilizadorId}
      `;

      await tx`
        INSERT INTO grupo_utilizador (grupo_id, utilizador_id)
        SELECT g.id, u.id
          FROM grupo g
          JOIN utilizadores u ON u.id = ${utilizadorId}
         WHERE g.chave = 'colaboradores'
           AND u.perfil::text <> 'novo_colaborador'
        ON CONFLICT DO NOTHING
      `;

      const idEstrutura = uuidDeNumero(p.numero);
      const ja = await tx<{ entra_object_id: string }[]>`
        SELECT entra_object_id
          FROM estrutura_organica
         WHERE numero_colaborador = ${p.numero}
            OR emails @> ARRAY[${email}]::text[]
         LIMIT 1
      `;
      if (ja.length) {
        await tx`
          UPDATE estrutura_organica
             SET nome = ${p.nome},
                 emails = (
                   SELECT COALESCE(array_agg(DISTINCT lower(e)), '{}')
                     FROM unnest(emails || ARRAY[${email}]::text[]) AS e
                    WHERE btrim(e) <> ''
                 ),
                 cargo = ${p.funcao},
                 direccao = ${p.direccao},
                 unidade = ${p.unidade},
                 local_trabalho = ${p.local},
                 numero_colaborador = ${p.numero},
                 gestor_numero = ${p.gestorNumero},
                 gestor_nome = ${p.gestorNome},
                 entidade = ${p.entidade},
                 importado_em = now()
           WHERE entra_object_id = ${ja[0].entra_object_id}
        `;
      } else {
        await tx`
          INSERT INTO estrutura_organica (
            entra_object_id, nome, emails, cargo, direccao, unidade, local_trabalho,
            numero_colaborador, gestor_numero, gestor_nome, entidade
          ) VALUES (
            ${idEstrutura}::uuid, ${p.nome}, ARRAY[${email}]::text[], ${p.funcao}, ${p.direccao}, ${p.unidade}, ${p.local},
            ${p.numero}, ${p.gestorNumero}, ${p.gestorNome}, ${p.entidade}
          )
        `;
      }
    }

    const direccoes = [...new Set(pessoas.map((p) => p.direccao).filter((d): d is string => Boolean(d)))];
    for (const nome of direccoes) {
      await tx`
        INSERT INTO direccoes (nome, sigla, ordem)
        SELECT ${nome}, 'X' || substr(md5(${nome}), 1, 8), 100
         WHERE NOT EXISTS (SELECT 1 FROM direccoes WHERE lower(nome) = lower(${nome}))
        ON CONFLICT (sigla) DO NOTHING
      `;
    }
    const funcoes = [...new Set(pessoas.map((p) => p.funcao).filter((f): f is string => Boolean(f)))];
    for (const nome of funcoes) {
      await tx`
        INSERT INTO funcoes (nome)
        SELECT ${nome}
         WHERE NOT EXISTS (SELECT 1 FROM funcoes WHERE lower(nome) = lower(${nome}))
        ON CONFLICT DO NOTHING
      `;
    }

    return { novos, actualizados, passwordsNovas, passwordsMantidas, direccoes: direccoes.length, funcoes: funcoes.length };
  });
}

async function main() {
  const args = process.argv.slice(2);
  const ficheiro = args.find((a) => !a.startsWith('--'));
  const aplicar = args.includes('--aplicar');
  if (!ficheiro) {
    console.error('Uso: npx tsx scripts/importar-colaboradores.ts <ficheiro.xlsx> [--aplicar]');
    process.exit(1);
  }

  const brutos = lerLivro(ficheiro);
  const { pessoas, semEmail, partilhados } = resolver(brutos);
  const comDireccao = pessoas.filter((p) => p.direccao).length;
  const comGestor = pessoas.filter((p) => p.gestorNumero).length;
  const unidades = new Map<string, number>();
  for (const p of pessoas) if (p.unidade) unidades.set(p.unidade, (unidades.get(p.unidade) ?? 0) + 1);

  console.log(`Linhas úteis: ${brutos.length}`);
  console.log(`Com email profissional único: ${pessoas.length}`);
  console.log(`Sem email utilizável: ${semEmail}`);
  console.log(`Emails partilhados ou ambíguos: ${partilhados.length}`);
  for (const p of partilhados) {
    console.log(`  ${p.email}: fica ${p.ficou ?? '(ninguém)'} | fora ${p.excluidos.join('; ')}`);
  }
  console.log(`Com direcção: ${comDireccao} | com gestor: ${comGestor} | unidades: ${unidades.size}`);

  const contas = await sql<{ email: string }[]>`SELECT lower(email) AS email FROM utilizadores WHERE email IS NOT NULL`;
  const ja = new Set(contas.map((c) => c.email));
  const existentes = pessoas.filter((p) => ja.has(p.email!)).length;
  console.log(`Já tinham conta: ${existentes} | contas novas: ${pessoas.length - existentes}`);

  if (!aplicar) {
    console.log('\nNada gravado. Volte a correr com --aplicar para importar.');
    await sql.end();
    return;
  }

  const coluna = await sql`
    SELECT 1 FROM information_schema.columns
     WHERE table_name = 'estrutura_organica' AND column_name = 'numero_colaborador'
  `;
  if (!coluna.length) {
    throw new Error('Falta a migração 0032_estrutura_colaboradores. Corre npm run db:migrate primeiro.');
  }

  // Lotes curtos: a ligação remota fecha transacções demasiado longas.
  const totais = { novos: 0, actualizados: 0, passwordsNovas: 0, passwordsMantidas: 0 };
  const tamanho = 20;
  for (let i = 0; i < pessoas.length; i += tamanho) {
    const lote = pessoas.slice(i, i + tamanho);
    let resultado;
    try {
      resultado = await gravar(lote);
    } catch (erro) {
      const msg = erro instanceof Error ? erro.message : String(erro);
      if (!/CONNECTION_CLOSED|ECONNRESET|timeout|ETIMEDOUT/i.test(msg)) throw erro;
      console.log('  ligação interrompida, a repetir o lote...');
      resultado = await gravar(lote);
    }
    totais.novos += resultado.novos;
    totais.actualizados += resultado.actualizados;
    totais.passwordsNovas += resultado.passwordsNovas;
    totais.passwordsMantidas += resultado.passwordsMantidas;
    console.log(`  ${Math.min(i + tamanho, pessoas.length)}/${pessoas.length}`);
  }
  console.log(`\nGravado: ${totais.novos} contas novas, ${totais.actualizados} actualizadas.`);
  console.log(`Passwords: ${totais.passwordsNovas} iniciais (a alterar no primeiro acesso), ${totais.passwordsMantidas} mantidas.`);

  const [amostra] = await sql<{ unidade: string; n: number }[]>`
    SELECT unidade, COUNT(*)::int AS n
      FROM estrutura_organica
     WHERE numero_colaborador IS NOT NULL AND unidade IS NOT NULL
     GROUP BY unidade
     ORDER BY n DESC
     LIMIT 1
  `;
  if (amostra) {
    const colegas = await sql<{ nome: string; direccao: string }[]>`
      SELECT nome, direccao FROM estrutura_organica
       WHERE unidade = ${amostra.unidade}
       ORDER BY nome
       LIMIT 5
    `;
    console.log(`Maior unidade (${amostra.n}): ${amostra.unidade}`);
    for (const c of colegas) console.log(`  ${c.nome} — ${c.direccao}`);
  }
  await sql.end();
}

main().catch(async (e) => {
  console.error('Erro:', e instanceof Error ? e.message : e);
  await sql.end().catch(() => undefined);
  process.exit(1);
});
