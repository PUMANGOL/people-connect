import { create } from 'zustand';
import type { CandidatoImportado, EstadoCandidatoImportado, RegistoSemanal } from '@/lib/types';
import { erroPedido } from '@/src/lib/erro-pedido';
import { recrutamentoSemanalService, type PainelSemanal } from '@/src/services/recrutamento-semanal.service';
import { toast } from '@/src/store/ui.store';

interface RecrutamentoSemanalState {
  registos: RegistoSemanal[];
  candidatos: CandidatoImportado[];
  importadoEm: string | null;
  carregado: boolean;

  carregar: () => Promise<void>;
  importar: (registos: RegistoSemanal[], candidatos: CandidatoImportado[]) => Promise<PainelSemanal>;
  updateCandidato: (id: string, patch: Partial<Pick<CandidatoImportado, 'estado' | 'admissao_id' | 'colaborador_id'>>) => Promise<void>;
  updateEstado: (id: string, estado: EstadoCandidatoImportado) => Promise<void>;
}

const CHAVE_LOCAL = 'pumangol-recrutamento-semanal';

let emCurso: Promise<void> | null = null;

function lerLocal(): { registos: RegistoSemanal[]; candidatos: CandidatoImportado[] } | null {
  try {
    const raw = localStorage.getItem(CHAVE_LOCAL);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { state?: { registos?: unknown; candidatos?: unknown } };
    const state = parsed.state ?? {};
    if (!Array.isArray(state.registos) || state.registos.length === 0) return null;
    return {
      registos: state.registos as RegistoSemanal[],
      candidatos: Array.isArray(state.candidatos) ? state.candidatos as CandidatoImportado[] : [],
    };
  } catch {
    return null;
  }
}

function limparLocal() {
  try { localStorage.removeItem(CHAVE_LOCAL); } catch { /* storage indisponível */ }
}

function aplicar(set: (partial: Partial<RecrutamentoSemanalState>) => void, painel: PainelSemanal) {
  set({
    registos: painel.registos,
    candidatos: painel.candidatos,
    importadoEm: painel.importado_em,
    carregado: true,
  });
}

export const useRecrutamentoSemanalStore = create<RecrutamentoSemanalState>()((set, get) => ({
  registos: [],
  candidatos: [],
  importadoEm: null,
  carregado: false,

  carregar: () => {
    if (get().carregado) return Promise.resolve();
    if (!emCurso) {
      emCurso = (async () => {
        try {
          const painel = await recrutamentoSemanalService.obter();
          if (painel.importado_em) {
            limparLocal();
            aplicar(set, painel);
            return;
          }
          const local = lerLocal();
          if (local) {
            try {
              const gravado = await recrutamentoSemanalService.importar(local.registos, local.candidatos);
              limparLocal();
              aplicar(set, gravado);
              return;
            } catch (err) {
              const { msg, jaNotificado } = erroPedido(err, 'Não foi possível partilhar o dashboard já importado neste browser.');
              if (!jaNotificado) toast.error('Dashboard semanal', msg);
              aplicar(set, { importado_em: null, registos: local.registos, candidatos: local.candidatos });
              return;
            }
          }
          aplicar(set, painel);
        } catch (err) {
          const { msg, jaNotificado } = erroPedido(err, 'Não foi possível carregar o dashboard semanal.');
          if (!jaNotificado) toast.error('Dashboard semanal', msg);
          set({ carregado: true });
        } finally {
          emCurso = null;
        }
      })();
    }
    return emCurso;
  },

  importar: async (registos, candidatos) => {
    const painel = await recrutamentoSemanalService.importar(registos, candidatos);
    limparLocal();
    aplicar(set, painel);
    return painel;
  },

  updateCandidato: async (id, patch) => {
    try {
      const actualizado = await recrutamentoSemanalService.actualizarCandidato(id, patch);
      set((state) => ({
        candidatos: state.candidatos.map((c) => (c.id === id ? actualizado : c)),
      }));
    } catch (err) {
      const { msg, jaNotificado } = erroPedido(err, 'Não foi possível actualizar o candidato.');
      if (!jaNotificado) toast.error('Candidato', msg);
    }
  },

  updateEstado: (id, estado) => get().updateCandidato(id, { estado }),
}));
