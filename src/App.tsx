'use client';

import { lazy, Suspense, type ComponentType } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useParams, useSearchParams } from 'react-router-dom';
// Side-effect: regista o token provider JWT no cliente HTTP
import './services/auth.service';
import { Layout } from './components/Layout';
import { RoleGuard } from './components/auth/RoleGuard';
import { AppLoader } from './components/AppLoader';
import { WelcomeGuard } from './components/auth/WelcomeGuard';
import { StoreToaster, ToastProvider } from './components/ui/toast';

/** O dev server, ao recompilar, falha o primeiro pedido do chunk. Tenta outra vez antes de mostrar o erro. */
function carregarPagina<T extends ComponentType<any>>(carregador: () => Promise<{ default: T }>) {
  return lazy(() => tentarPagina(carregador, 0));
}

async function tentarPagina<T>(
  carregador: () => Promise<{ default: T }>,
  vez: number,
): Promise<{ default: T }> {
  try {
    return await carregador();
  } catch (erro) {
    const texto = erro instanceof Error ? `${erro.name} ${erro.message}` : '';
    const chunk = /ChunkLoadError|Loading chunk|Failed to fetch dynamically imported module/i.test(texto);
    if (!chunk || vez >= 2) throw erro;
    await new Promise((resolver) => setTimeout(resolver, 600 * (vez + 1)));
    return tentarPagina(carregador, vez + 1);
  }
}

const Login = carregarPagina(() => import('./screens/Login'));
const DefinirPassword = carregarPagina(() => import('./screens/DefinirPassword'));
const AlterarPassword = carregarPagina(() => import('./screens/AlterarPassword'));
const RecuperarPassword = carregarPagina(() => import('./screens/RecuperarPassword'));
const PrimeiroAcesso = carregarPagina(() => import('./screens/PrimeiroAcesso'));
const Dashboard = carregarPagina(() => import('./screens/Dashboard'));
const InicioPage = carregarPagina(() => import('./screens/inicio/InicioPage'));
const PublicacaoPage = carregarPagina(() => import('./screens/comunidade/PublicacaoPage'));
const EventosPage = carregarPagina(() => import('./screens/eventos/EventosPage'));
const ReconhecimentoPage = carregarPagina(() => import('./screens/comunidade/ReconhecimentoPage'));
const PerfilPage = carregarPagina(() => import('./screens/pessoas/PerfilPage'));
const MeuPerfilPage = carregarPagina(() => import('./screens/pessoas/MeuPerfilPage'));
const Onboarding = carregarPagina(() => import('./screens/Onboarding'));
const Unauthorized = carregarPagina(() => import('./screens/Unauthorized'));
const NotFound = carregarPagina(() => import('./screens/NotFound'));

const CandidatosPage = carregarPagina(() => import('./screens/recrutamento/CandidatosPage'));
const DashboardSemanalPage = carregarPagina(() => import('./screens/recrutamento/DashboardSemanalPage'));
const AdmissaoListaPage = carregarPagina(() => import('./screens/admissao/AdmissaoListaPage'));
const AdmissaoDetalhePage = carregarPagina(() => import('./screens/admissao/AdmissaoDetalhePage'));
const CandidaturaDocumentosPage = carregarPagina(() => import('./screens/admissao/CandidaturaDocumentosPage'));

const TrilhosPage = carregarPagina(() => import('./screens/onboarding/TrilhosPage'));
const CatalogosPage = carregarPagina(() => import('./screens/onboarding/CatalogosPage'));
const ColaboradorProgressoPage = carregarPagina(() => import('./screens/onboarding/ColaboradorProgressoPage'));
const MeuTrilhoPage = carregarPagina(() => import('./screens/onboarding/MeuTrilhoPage'));
const QuizAdminPage = carregarPagina(() => import('./screens/onboarding/QuizAdminPage'));
const VideosAdminPage = carregarPagina(() => import('./screens/onboarding/VideosAdminPage'));
const EvolucaoPage = carregarPagina(() => import('./screens/onboarding/EvolucaoPage'));
const DocumentosExigidosAdminPage = carregarPagina(() => import('./screens/onboarding/DocumentosExigidosAdminPage'));
const FichasTrabalhadorAdminPage = carregarPagina(() => import('./screens/onboarding/FichasTrabalhadorAdminPage'));

const WelcomeFlow = carregarPagina(() => import('./screens/welcome/WelcomeFlow'));
const DocumentosEmpresaPage = carregarPagina(() => import('./screens/colaborador/DocumentosEmpresaPage'));
const SubmissoesPage = carregarPagina(() => import('./screens/colaborador/SubmissoesPage'));
const TimelineColaboradorPage = carregarPagina(() => import('./screens/colaborador/TimelineColaboradorPage'));
const FeedbackColaboradorPage = carregarPagina(() => import('./screens/colaborador/FeedbackColaboradorPage'));
const FichaTrabalhadorPage = carregarPagina(() => import('./screens/colaborador/FichaTrabalhadorPage'));

// Assistente Virtual = Pumuki (Dify). As páginas antigas do assistente interno (Base de
// Conhecimento, Documentos KB, Escalações) saíram do menu e redireccionam para aqui.
const AssistentePumukiPage = carregarPagina(() => import('./screens/assistente/AssistentePumukiPage'));

const DefinicoesPage = carregarPagina(() => import('./screens/configuracoes/DefinicoesPage'));
const AuditLogPage = carregarPagina(() => import('./screens/configuracoes/AuditLogPage'));

// Admin — Utilizadores
const UtilizadoresPage = carregarPagina(() => import('./screens/admin/UtilizadoresPage'));
const AcessosPage = carregarPagina(() => import('./screens/dev/AcessosPage'));

// Admin — Mentoria (Fase 4)
const MentoresPage = carregarPagina(() => import('./screens/admin/MentoresPage'));
const CentroAvaliacoesPage = carregarPagina(() => import('./screens/admin/CentroAvaliacoesPage'));
const Comparacao360Page = carregarPagina(() => import('./screens/admin/Comparacao360Page'));

// Portal do Mentor (Fase 3 — Master Prompt Enterprise)
const DashboardMentor = carregarPagina(() => import('./screens/mentor/DashboardMentor'));
const MeusMentorados = carregarPagina(() => import('./screens/mentor/MeusMentorados'));
const TimelineMentorado = carregarPagina(() => import('./screens/mentor/TimelineMentorado'));
const AvaliacoesMentor = carregarPagina(() => import('./screens/mentor/AvaliacoesMentor'));
const AvaliacaoMentor = carregarPagina(() => import('./screens/mentor/AvaliacaoMentor'));
const NotificacoesMentor = carregarPagina(() => import('./screens/mentor/NotificacoesMentor'));

/** Rota de módulo do novo colaborador: RoleGuard + Layout (Outlet). */
function ColaboradorRoute() {
  return (
    <RoleGuard roles={['novo_colaborador', 'rh_admin']}>
      <Layout />
    </RoleGuard>
  );
}

/** Rota do Portal do Mentor: RoleGuard + Layout (Outlet). */
function MentorRoute() {
  return (
    <RoleGuard roles={['mentor', 'rh_admin']}>
      <Layout />
    </RoleGuard>
  );
}

function RedirigirPublicacao() {
  const { id } = useParams();
  return <Navigate to={`/noticias/publicacao/${id ?? ''}`} replace />;
}

/** O feed vive no início. Um link antigo com ?post= abre a publicação. */
function RedirigirNoticias() {
  const [searchParams] = useSearchParams();
  const post = searchParams.get('post');
  if (post) return <Navigate to={`/noticias/publicacao/${post}`} replace />;
  return <Navigate to="/inicio" replace />;
}

export default function App() {
  return (
    <ToastProvider>
      <StoreToaster />
      <BrowserRouter>
        <Suspense fallback={<AppLoader />}>
          <Routes>
            <Route
              path="/inicio"
              element={
                <RoleGuard roles={['rh_admin', 'mentor', 'novo_colaborador']}>
                  <Layout />
                </RoleGuard>
              }
            >
              <Route index element={<WelcomeGuard><InicioPage /></WelcomeGuard>} />
              <Route path="publicacao/:id" element={<RedirigirPublicacao />} />
            </Route>

            <Route
              path="/noticias"
              element={
                <RoleGuard roles={['rh_admin', 'mentor', 'novo_colaborador']}>
                  <Layout />
                </RoleGuard>
              }
            >
              <Route index element={<WelcomeGuard><RedirigirNoticias /></WelcomeGuard>} />
              <Route path="publicacao/:id" element={<WelcomeGuard><PublicacaoPage /></WelcomeGuard>} />
            </Route>

            {/* Eventos e Agenda — todos os perfis (o admin regista) */}
            <Route
              path="/eventos"
              element={
                <RoleGuard roles={['rh_admin', 'mentor', 'novo_colaborador']}>
                  <Layout />
                </RoleGuard>
              }
            >
              <Route index element={<WelcomeGuard><EventosPage /></WelcomeGuard>} />
            </Route>

            <Route
              path="/reconhecimento"
              element={
                <RoleGuard roles={['rh_admin', 'mentor', 'novo_colaborador']}>
                  <Layout />
                </RoleGuard>
              }
            >
              <Route index element={<WelcomeGuard><ReconhecimentoPage /></WelcomeGuard>} />
            </Route>

            {/* Assistente Virtual (Pumuki) — todos os perfis */}
            <Route
              path="/assistente"
              element={
                <RoleGuard roles={['rh_admin', 'mentor', 'novo_colaborador']}>
                  <Layout />
                </RoleGuard>
              }
            >
              <Route index element={<WelcomeGuard><AssistentePumukiPage /></WelcomeGuard>} />
            </Route>

            {/* Perfil de uma pessoa (colaborador, mentor ou admin) — todos os perfis */}
            <Route
              path="/perfil/:id"
              element={
                <RoleGuard roles={['rh_admin', 'mentor', 'novo_colaborador']}>
                  <Layout />
                </RoleGuard>
              }
            >
              <Route index element={<WelcomeGuard><PerfilPage /></WelcomeGuard>} />
            </Route>

            {/* Gestão de grupos e páginas — só a conta DEV */}
            <Route
              path="/acessos"
              element={
                <RoleGuard roles={['rh_admin', 'mentor', 'novo_colaborador']}>
                  <Layout />
                </RoleGuard>
              }
            >
              <Route index element={<AcessosPage />} />
            </Route>

            {/* O meu perfil (foto, contactos e interesses) — todos os perfis */}
            <Route
              path="/meu-perfil"
              element={
                <RoleGuard roles={['rh_admin', 'mentor', 'novo_colaborador']}>
                  <Layout />
                </RoleGuard>
              }
            >
              <Route index element={<WelcomeGuard><MeuPerfilPage /></WelcomeGuard>} />
            </Route>

            {/* RH Admin — acesso total */}
            <Route
              path="/"
              element={
                <RoleGuard roles={['rh_admin']}>
                  <Layout />
                </RoleGuard>
              }
            >
              <Route index element={<Dashboard />} />

              {/* Recrutamento (v2.0 — apenas Dashboard Semanal e Candidatos) */}
              <Route path="recrutamento/dashboard-semanal" element={<DashboardSemanalPage />} />
              <Route path="recrutamento/candidatos" element={<CandidatosPage />} />
              <Route path="admissao" element={<AdmissaoListaPage />} />
              <Route path="admissao/:id" element={<AdmissaoDetalhePage />} />
              {/* Submódulos descontinuados — redireccionados */}
              <Route path="recrutamento/vagas" element={<Navigate to="/recrutamento/dashboard-semanal" replace />} />
              <Route path="recrutamento/pipeline" element={<Navigate to="/recrutamento/dashboard-semanal" replace />} />
              <Route path="recrutamento/entrevistas" element={<Navigate to="/recrutamento/dashboard-semanal" replace />} />

              {/* Onboarding (admin) */}
              <Route path="onboarding" element={<Onboarding />} />
              <Route path="onboarding/trilhos" element={<TrilhosPage />} />
              <Route path="onboarding/catalogos" element={<CatalogosPage />} />
              <Route path="onboarding/quiz" element={<QuizAdminPage />} />
              <Route path="onboarding/videos" element={<VideosAdminPage />} />
              <Route path="onboarding/evolucao" element={<EvolucaoPage />} />
              <Route path="onboarding/documentos" element={<Navigate to="/politicas" replace />} />
              <Route path="onboarding/documentos-exigidos" element={<DocumentosExigidosAdminPage />} />
              <Route path="onboarding/fichas" element={<FichasTrabalhadorAdminPage />} />
              <Route path="onboarding/colaborador/:id" element={<ColaboradorProgressoPage />} />

              {/* Admin — Utilizadores */}
              <Route path="utilizadores" element={<UtilizadoresPage />} />

              {/* Admin — Mentoria (Fase 4) */}
              <Route path="colaboradores" element={<MentoresPage modo="colaboradores" />} />
              <Route path="mentores" element={<MentoresPage modo="mentores" />} />
              <Route path="avaliacoes" element={<CentroAvaliacoesPage />} />
              <Route path="comparacao-360" element={<Comparacao360Page />} />

              {/* Assistente IA — páginas retiradas do menu: redireccionam para o Assistente Virtual */}
              <Route path="base-conhecimento" element={<Navigate to="/assistente" replace />} />
              <Route path="base-conhecimento/faqs" element={<Navigate to="/assistente" replace />} />
              <Route path="admin/kb-documentos" element={<Navigate to="/assistente" replace />} />
              <Route path="assistente/escalacoes" element={<Navigate to="/assistente" replace />} />

              {/* Analítica & Relatórios — descontinuados; redireccionados para o Dashboard */}
              <Route path="analitica" element={<Navigate to="/" replace />} />
              <Route path="relatorios" element={<Navigate to="/" replace />} />

              {/* Configurações */}
              <Route path="configuracoes" element={<DefinicoesPage />} />
              <Route path="configuracoes/audit" element={<AuditLogPage />} />
            </Route>

            {/* Portal do Mentor (Fase 3 — Master Prompt Enterprise) */}
            <Route path="/mentor" element={<MentorRoute />}>
              <Route index element={<DashboardMentor />} />
              <Route path="mentorados" element={<MeusMentorados />} />
              <Route path="mentorados/:colaboradorId" element={<TimelineMentorado />} />
              <Route path="avaliacoes" element={<AvaliacoesMentor />} />
              <Route path="avaliacoes/nova" element={<AvaliacaoMentor />} />
              <Route path="avaliacoes/:avaliacaoId" element={<AvaliacaoMentor />} />
              <Route path="notificacoes" element={<NotificacoesMentor />} />
            </Route>

            {/* Welcome Flow (novo colaborador) — ecrã completo, sem layout */}
            <Route
              path="/welcome"
              element={
                <RoleGuard roles={['novo_colaborador', 'rh_admin']}>
                  <WelcomeFlow />
                </RoleGuard>
              }
            />

            {/* Novo Colaborador — módulos (com guard de welcome) */}
            <Route path="/onboarding/meu-trilho" element={<ColaboradorRoute />}>
              <Route index element={<WelcomeGuard><MeuTrilhoPage /></WelcomeGuard>} />
            </Route>
            <Route path="/assistente-colaborador" element={<Navigate to="/assistente" replace />} />
            <Route
              path="/politicas"
              element={
                <RoleGuard roles={['rh_admin', 'mentor', 'novo_colaborador']}>
                  <Layout />
                </RoleGuard>
              }
            >
              <Route index element={<WelcomeGuard><DocumentosEmpresaPage /></WelcomeGuard>} />
            </Route>
            <Route path="/colaborador/documentos" element={<Navigate to="/politicas" replace />} />
            <Route path="/colaborador/submissoes" element={<ColaboradorRoute />}>
              <Route index element={<WelcomeGuard><SubmissoesPage /></WelcomeGuard>} />
            </Route>
            <Route path="/colaborador/timeline" element={<ColaboradorRoute />}>
              <Route index element={<WelcomeGuard><TimelineColaboradorPage /></WelcomeGuard>} />
            </Route>
            <Route path="/colaborador/comentarios" element={<ColaboradorRoute />}>
              <Route index element={<WelcomeGuard><TimelineColaboradorPage /></WelcomeGuard>} />
            </Route>
            <Route path="/colaborador/feedback" element={<ColaboradorRoute />}>
              <Route index element={<WelcomeGuard><FeedbackColaboradorPage /></WelcomeGuard>} />
            </Route>
            <Route path="/colaborador/ficha" element={<ColaboradorRoute />}>
              <Route index element={<WelcomeGuard><FichaTrabalhadorPage /></WelcomeGuard>} />
            </Route>

            {/* Login */}
            <Route path="/login" element={<Login />} />
            <Route path="/recuperar-password" element={<RecuperarPassword />} />
            <Route path="/primeiro-acesso" element={<PrimeiroAcesso />} />
            <Route path="/definir-password" element={<DefinirPassword />} />
            <Route path="/alterar-password" element={<AlterarPassword />} />
            <Route path="/candidatura/:token" element={<CandidaturaDocumentosPage />} />

            {/* Redirects de retrocompatibilidade */}
            <Route path="/chat" element={<Navigate to="/login" replace />} />
            <Route path="/meu-onboarding/:token" element={<Navigate to="/onboarding/meu-trilho" replace />} />

            {/* Páginas de erro */}
            <Route path="/unauthorized" element={<Unauthorized />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </ToastProvider>
  );
}
