import 'dotenv/config';
import { sql } from '../netlify/functions/_shared/db';
import { ensureCredentialForEmail } from '../src/lib/auth-sync';

/**
 * Cria ou actualiza no better-auth as contas dos colaboradores importados.
 * O id e a hash da password são os de `utilizadores` — a password não é recalculada.
 *
 *   npx tsx scripts/sincronizar-better-auth.ts
 */

async function main() {
  const pessoas = await sql<{ email: string }[]>`
    SELECT u.email
      FROM utilizadores u
     WHERE u.estado = 'activo'
       AND u.password_hash IS NOT NULL
       AND EXISTS (
         SELECT 1 FROM estrutura_organica e
          WHERE e.numero_colaborador IS NOT NULL
            AND e.emails @> ARRAY[lower(u.email)]
       )
     ORDER BY u.email
  `;

  console.log(`A sincronizar ${pessoas.length} contas para o better-auth...`);
  let ok = 0;
  const falhas: string[] = [];
  for (const pessoa of pessoas) {
    try {
      await ensureCredentialForEmail(pessoa.email);
      ok++;
      if (ok % 25 === 0) console.log(`  ${ok}/${pessoas.length}`);
    } catch (erro) {
      const msg = erro instanceof Error ? erro.message : String(erro);
      falhas.push(`${pessoa.email}: ${msg}`);
      console.error(`  falhou ${pessoa.email}: ${msg}`);
    }
  }
  console.log(`\nProntas: ${ok}. Falhas: ${falhas.length}.`);
  await sql.end();
  if (falhas.length) process.exit(1);
}

main().catch(async (erro) => {
  console.error('Erro:', erro instanceof Error ? erro.message : erro);
  await sql.end().catch(() => undefined);
  process.exit(1);
});
