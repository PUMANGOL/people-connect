import { useEffect } from 'react';
import { useLoadingStore } from '@/src/store/loading.store';

/**
 * Ecrã enquanto o código da página ou um guard ainda não estão prontos.
 * Os dados de cada página carregam nos seus skeletons. Animações em `.app-loader-*` (src/index.css).
 */
export function AppLoader({ label = 'A carregar…' }: { label?: string }) {
  // Regista-se como visível: o chat do Pumuki esconde-se enquanto houver um loader no ecrã.
  useEffect(() => {
    const { mostrarLoader, esconderLoader } = useLoadingStore.getState();
    mostrarLoader();
    return () => esconderLoader();
  }, []);

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-background"
    >
      <div className="app-loader relative flex h-32 w-32 items-center justify-center">
        <span aria-hidden="true" className="app-loader-onda" />
        <span aria-hidden="true" className="app-loader-onda" style={{ animationDelay: '0.8s' }} />
        <span aria-hidden="true" className="app-loader-onda" style={{ animationDelay: '1.6s' }} />
        <img
          src="/people-connect-emblema.png"
          alt=""
          className="app-loader-emblema relative h-full w-full object-contain"
        />
      </div>
      <span className="sr-only">{label}</span>
    </div>
  );
}
