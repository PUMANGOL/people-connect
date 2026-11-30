import { create } from 'zustand';

/**
 * Loaders de ecrã inteiro (código da página ou um guard ainda a verificar).
 * Enquanto `loadersVisiveis` > 0, o chat do Pumuki fica escondido.
 * O carregamento dos dados fica nos skeletons de cada página.
 */
interface LoadingState {
  loadersVisiveis: number;
  mostrarLoader: () => void;
  esconderLoader: () => void;
}

export const useLoadingStore = create<LoadingState>()((set) => ({
  loadersVisiveis: 0,
  mostrarLoader: () => set((s) => ({ loadersVisiveis: s.loadersVisiveis + 1 })),
  esconderLoader: () => set((s) => ({ loadersVisiveis: Math.max(0, s.loadersVisiveis - 1) })),
}));
