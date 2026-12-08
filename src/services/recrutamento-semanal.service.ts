import type { CandidatoImportado, RegistoSemanal } from '@/lib/types';
import { apiClient } from './api.client';

export interface PainelSemanal {
  importado_em: string | null;
  registos: RegistoSemanal[];
  candidatos: CandidatoImportado[];
}

function data<T>(p: Promise<{ data: { data: T } }>): Promise<T> {
  return p.then((r) => r.data.data);
}

export const recrutamentoSemanalService = {
  obter: () => data<PainelSemanal>(apiClient.get('/recrutamento-semanal')),
  importar: (registos: RegistoSemanal[], candidatos: CandidatoImportado[]) =>
    data<PainelSemanal>(apiClient.post('/recrutamento-semanal', { registos, candidatos })),
  actualizarCandidato: (id: string, patch: Partial<Pick<CandidatoImportado, 'estado' | 'admissao_id' | 'colaborador_id'>>) =>
    data<CandidatoImportado>(apiClient.patch(`/recrutamento-semanal/candidatos/${id}`, patch)),
};
