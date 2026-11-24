import type { Config } from './_shared/route-config';
import { jsonResponse, errorResponse, handleCors, publicErrorMessage } from './_shared/db';
import { requireAuth, authErrorResponse, AuthError } from './_shared/auth';
import { PASSWORD_INICIAL } from './_shared/password-inicial';
import { setPasswordForUtilizador } from '@/src/lib/auth-sync';

/**
 * POST /api/alterar-password — { password }
 * Troca obrigatória da palavra-passe inicial (fixa) no primeiro login.
 * Só disponível enquanto a conta tiver `password_temporaria`; para as restantes
 * existe a recuperação por email.
 */
export default async (req: Request): Promise<Response> => {
  const cors = handleCors(req);
  if (cors) return cors;
  if (req.method !== 'POST') return errorResponse('Método não suportado', 405);

  try {
    const user = await requireAuth(req, { permitirPasswordTemporaria: true });
    if (!user.passwordTemporaria) {
      return errorResponse('A palavra-passe já foi alterada. Use "Recuperar password" para a mudar de novo.', 409);
    }

    const body = await req.json().catch(() => ({}));
    const password = typeof body.password === 'string' ? body.password : '';
    if (password.length < 8) return errorResponse('A palavra-passe deve ter pelo menos 8 caracteres.', 400);
    if (password === PASSWORD_INICIAL) {
      return errorResponse('Escolha uma palavra-passe diferente da inicial.', 400);
    }

    // Grava a hash, limpa `password_temporaria` e sincroniza a conta de autenticação.
    await setPasswordForUtilizador(user.id, password);
    return jsonResponse({ data: { ok: true, email: user.email } });
  } catch (err) {
    if (err instanceof AuthError) return authErrorResponse(err);
    console.error('[alterar-password]', err);
    return errorResponse(publicErrorMessage(err, 'Não foi possível alterar a palavra-passe'));
  }
};

export const config: Config = {
  path: '/api/alterar-password',
};
