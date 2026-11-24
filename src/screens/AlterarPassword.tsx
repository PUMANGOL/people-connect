import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { AlertCircle, Lock, Eye, EyeOff } from 'lucide-react';
import { motion } from 'motion/react';
import { ThemeToggle } from '@/src/components/ThemeToggle';
import { Button } from '@/src/components/ui/button';
import { BotaoSair } from '@/src/components/auth/BotaoSair';
import { apiClient } from '@/src/services/api.client';
import { authClient } from '@/src/lib/auth-client';
import { useAuthStore } from '@/src/store';
import { ROUTES, homeForRole } from '@/lib/constants';
import type { AuthUser } from '@/lib/types';

/**
 * Troca obrigatória da palavra-passe inicial (fixa) no primeiro login.
 * O RoleGuard e a API mandam para aqui enquanto `password_temporaria` estiver activo.
 */
export default function AlterarPassword() {
  const navigate = useNavigate();
  const { user, isAuthenticated, setUser } = useAuthStore();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isAuthenticated || !user) return <Navigate to={ROUTES.LOGIN} replace />;
  if (!user.password_temporaria) return <Navigate to={homeForRole(user.role)} replace />;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (password.length < 8) {
      setError('A palavra-passe deve ter pelo menos 8 caracteres.');
      return;
    }
    if (password !== confirm) {
      setError('As palavras-passe não coincidem.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await apiClient.post<{ data: { email: string } }>('/alterar-password', { password });
      // Renova a sessão com a palavra-passe nova.
      await authClient.signIn.email({ email: res.data.data.email, password }).catch(() => undefined);
      const me = await apiClient.get<{ data: AuthUser }>('/sessao', { silencioso: true });
      setUser({ ...me.data.data, password_temporaria: false });
      navigate(homeForRole(me.data.data.role), { replace: true });
    } catch (err) {
      const resp = (err as { response?: { data?: { error?: string; message?: string } } })?.response;
      setError(resp?.data?.error ?? resp?.data?.message ?? 'Não foi possível alterar a palavra-passe.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      <div className="hidden lg:flex lg:w-[46%] xl:w-[42%] login-brand-panel">
        <div className="login-brand-mesh" />
        <div className="login-brand-grid" />
        <div className="login-brand-particles" />
        <div className="login-brand-vignette" />
        <div className="relative z-10 flex flex-col h-full w-full p-12 xl:p-16">
          <div className="flex-1 flex flex-col justify-center">
            <img src="/people-connect-emblema.png" alt="Pumangol People Connect" className="w-48 xl:w-60 h-auto self-start mb-8 drop-shadow-[0_0_24px_rgba(63,206,124,0.25)]" />
            <p className="text-gold-400 text-xs font-semibold uppercase tracking-[0.22em] mb-5">
              Primeiro acesso
            </p>
            <h1 className="text-3xl xl:text-[2.75rem] font-bold text-white leading-[1.15] tracking-tight max-w-lg">
              Escolha a sua palavra-passe pessoal.
            </h1>
          </div>
        </div>
      </div>

      <div className="relative flex-1 flex items-center justify-center bg-white p-6 sm:p-10">
        <div className="absolute top-4 right-4 flex items-center gap-2">
          <ThemeToggle />
          <BotaoSair className="text-navy-500 hover:bg-navy-50 hover:text-navy-800" />
        </div>
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-sm"
        >
          <div className="lg:hidden flex flex-col items-center text-center mb-8">
            <img src="/people-connect-emblema.png" alt="Pumangol People Connect" className="w-32 h-auto mb-4" />
          </div>

          <h2 className="text-2xl font-bold text-navy-900 tracking-tight">Alterar palavra-passe</h2>
          <p className="text-sm text-navy-400 mt-1.5 mb-8">
            Olá{user.nome ? `, ${user.nome.split(' ')[0]}` : ''}. Entrou com a palavra-passe inicial.
            Antes de continuar, escolha uma nova, com pelo menos 8 caracteres.
          </p>

          {error && (
            <div className="mb-5 p-3 rounded-lg bg-error-50 border border-error-100 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-error-500 flex-shrink-0 mt-0.5" />
              <p className="text-xs text-error-700">{error}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-navy-600 mb-1.5">Nova palavra-passe</label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-navy-300" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                  className="w-full h-12 rounded-xl border border-navy-200 bg-white pl-10 pr-10 text-sm text-navy-800 focus:outline-none focus:ring-4 focus:ring-gold-500/15 focus:border-gold-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-navy-300 hover:text-navy-500"
                  aria-label={showPassword ? 'Esconder palavra-passe' : 'Mostrar palavra-passe'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-navy-600 mb-1.5">Confirmar palavra-passe</label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-navy-300" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  autoComplete="new-password"
                  className="w-full h-12 rounded-xl border border-navy-200 bg-white pl-10 pr-3 text-sm text-navy-800 focus:outline-none focus:ring-4 focus:ring-gold-500/15 focus:border-gold-500"
                />
              </div>
            </div>
            <Button type="submit" variant="primary" className="w-full h-12 text-base rounded-xl" loading={saving}>
              Guardar e continuar
            </Button>
          </form>
        </motion.div>
      </div>
    </div>
  );
}
