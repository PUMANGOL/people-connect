import { LogOut } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '@/src/store';
import { cn } from '@/lib/utils';

/** Termina a sessão (e a da Microsoft, se configurada) e volta ao login. */
export async function terminarSessao(logout: () => void): Promise<void> {
  try {
    const { logoutMsal, MSAL_CONFIGURED } = await import('@/src/services/msal.service');
    if (MSAL_CONFIGURED) await logoutMsal();
  } catch {
    // ignore
  }
  logout();
}

/** Botão "Sair" para ecrãs sem a barra de navegação (welcome, troca de palavra-passe). */
export function BotaoSair({ className }: { className?: string }) {
  const logout = useAuthStore((s) => s.logout);
  const navigate = useNavigate();
  return (
    <button
      type="button"
      onClick={async () => {
        await terminarSessao(logout);
        navigate('/login', { replace: true });
      }}
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
        className,
      )}
    >
      <LogOut className="h-4 w-4" /> Sair
    </button>
  );
}
