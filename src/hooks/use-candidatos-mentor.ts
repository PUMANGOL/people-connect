import { useEffect, useState } from 'react';
import { utilizadoresService } from '@/src/services/utilizadores.service';
import { mentorsService } from '@/src/services/mentoria.service';

/** Utilizador que pode ser escolhido como mentor de um novo colaborador. */
export interface CandidatoMentor {
  utilizador_id: string;
  nome: string;
  email: string;
  departamento: string | null;
  funcao: string | null;
  data_inicio_contrato: string | null;
}

/**
 * Mentores escolhem-se da lista de utilizadores existentes, no momento da atribuição.
 * Ficam de fora os inactivos e os novos colaboradores (mentorados).
 * Função e início de contrato vêm do directório (`mentors`), quando existe.
 */
export function useCandidatosMentor() {
  const [candidatos, setCandidatos] = useState<CandidatoMentor[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let vivo = true;
    Promise.all([
      utilizadoresService.list(true),
      mentorsService.list(true).catch(() => []),
    ])
      .then(([utilizadores, directorio]) => {
        if (!vivo) return;
        const porUtilizador = new Map(
          directorio.filter((m) => m.utilizador_id).map((m) => [m.utilizador_id as string, m]),
        );
        setCandidatos(
          utilizadores
            .filter((u) => u.estado === 'activo' && u.perfil !== 'novo_colaborador' && u.nome)
            .map((u) => {
              const ficha = porUtilizador.get(u.id);
              return {
                utilizador_id: u.id,
                nome: u.nome,
                email: u.email,
                departamento: u.departamento || ficha?.departamento || null,
                funcao: ficha?.funcao ?? null,
                data_inicio_contrato: ficha?.data_inicio_contrato ?? null,
              };
            })
            .sort((a, b) => a.nome.localeCompare(b.nome, 'pt')),
        );
      })
      .catch(() => vivo && setCandidatos([]))
      .finally(() => vivo && setLoading(false));
    return () => { vivo = false; };
  }, []);

  return { candidatos, loading };
}
