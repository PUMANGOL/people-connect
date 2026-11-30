import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Bell, CheckCheck, Megaphone, Plus, RefreshCw } from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { Dialog, ConfirmDialog } from '@/src/components/ui/dialog';
import { Paginacao } from '@/src/components/ui/paginacao';
import { SkeletonCard } from '@/src/components/ui/skeleton';
import { toast } from '@/src/store';
import { useAuthStore } from '@/src/store/auth.store';
import { useNotificationsStore } from '@/src/store/notifications.store';
import { NotificacoesLista, useMarcarTodasLidas } from '@/src/components/NotificacoesLista';
import {
  comunidadeService, type ComunidadePost, type Reacao,
} from '@/src/services/comunidade.service';
import { NoticiaCartao, NoticiaDestaque, PostForm } from './noticias';

const POR_PAGINA = 3;


/** Feed de notícias. Vive na página de início; /noticias redirecciona para lá. */
export function FeedNoticias() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const isAdmin = user?.role === 'rh_admin';
  // ?post=<id> — vindo de uma notificação do sino
  const [searchParams] = useSearchParams();
  const postAlvo = searchParams.get('post');

  const [posts, setPosts] = useState<ComunidadePost[]>([]);
  const [pagina, setPagina] = useState(0);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState(false);
  const pedidoActual = useRef(0);
  const [criar, setCriar] = useState(false);
  const [editar, setEditar] = useState<ComunidadePost | null>(null);
  const [confirmar, setConfirmar] = useState<ComunidadePost | null>(null);
  const [removendo, setRemovendo] = useState(false);

  const abrir = (post: ComunidadePost) => navigate(`/noticias/publicacao/${post.id}`);

  async function carregar(paginaAlvo = 0) {
    const pedido = ++pedidoActual.current;
    const tinhaPosts = posts.length > 0;
    setLoading(true);
    setErro(false);
    try {
      let destino = Math.max(0, paginaAlvo);
      let r = await comunidadeService.feed(destino * POR_PAGINA, POR_PAGINA);
      if (pedido !== pedidoActual.current) return;
      let dados = Array.isArray(r?.data) ? r.data : [];
      let totalFeed = Number(r?.total ?? dados.length);
      const ultima = Math.max(0, Math.ceil(totalFeed / POR_PAGINA) - 1);
      if (dados.length === 0 && destino > ultima) {
        destino = ultima;
        r = await comunidadeService.feed(destino * POR_PAGINA, POR_PAGINA);
        if (pedido !== pedidoActual.current) return;
        dados = Array.isArray(r?.data) ? r.data : [];
        totalFeed = Number(r?.total ?? dados.length);
      }
      setPagina(destino);
      setPosts(dados);
      setTotal(totalFeed);
    } catch {
      if (pedido !== pedidoActual.current) return;
      if (tinhaPosts) toast.error('Não foi possível actualizar as publicações', 'Continuas a ver a última versão carregada.');
      else setErro(true);
    } finally {
      if (pedido === pedidoActual.current) setLoading(false);
    }
  }

  useEffect(() => {
    // Vindo de uma notificação (?post=<id>): abre directamente a página da publicação.
    if (postAlvo) {
      navigate(`/noticias/publicacao/${postAlvo}`, { replace: true });
      return;
    }
    void carregar(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postAlvo]);

  function irParaPagina(proxima: number) {
    if (proxima === pagina || loading) return;
    document.getElementById('noticias-titulo')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    void carregar(proxima);
  }

  function patchPost(id: string, patch: Partial<ComunidadePost>) {
    setPosts((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }

  async function gostar(post: ComunidadePost) {
    const novo: Reacao | null = post.minha_reacao === 'like' ? null : 'like';
    // Actualização optimista
    const anterior = { likes: post.likes, minha_reacao: post.minha_reacao };
    patchPost(post.id, { likes: post.likes + (novo ? 1 : -1), minha_reacao: novo });
    try {
      const r = await comunidadeService.reagir(post.id, novo);
      patchPost(post.id, r);
    } catch {
      patchPost(post.id, anterior);
      toast.error('Erro', 'Não foi possível registar a reacção.');
    }
  }

  async function alternarFixado(post: ComunidadePost) {
    try {
      await comunidadeService.actualizar(post.id, { fixado: !post.fixado });
      toast.success(post.fixado ? 'Publicação desafixada' : 'Publicação fixada');
      void carregar(pagina);
    } catch {
      toast.error('Erro', 'Não foi possível actualizar a publicação.');
    }
  }

  async function confirmarRemocao() {
    if (!confirmar) return;
    setRemovendo(true);
    try {
      await comunidadeService.remover(confirmar.id);
      setPosts((prev) => prev.filter((p) => p.id !== confirmar.id));
      toast.success('Publicação removida');
      setConfirmar(null);
      void carregar(posts.length === 1 ? Math.max(0, pagina - 1) : pagina);
    } catch {
      toast.error('Erro ao remover', 'Tenta novamente.');
    } finally {
      setRemovendo(false);
    }
  }

  return (
    <>
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex flex-wrap items-end justify-between gap-3 lg:col-start-1 lg:row-start-1">
        <div>
          <h2 id="noticias-titulo" className="scroll-mt-24 text-lg font-extrabold tracking-tight text-[#0A0A0A] dark:text-white">Notícias</h2>
          <p className="mt-1 text-sm text-navy-500">Publicações e comunicados da Pumangol.</p>
        </div>
        {isAdmin && (
          <Button variant="primary" onClick={() => setCriar(true)} leftIcon={<Plus className="h-4 w-4" />}>
            Adicionar
          </Button>
        )}
      </div>

      <div className="min-w-0 lg:col-start-1 lg:row-start-2">
      {loading ? (
        <div className="space-y-4">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : erro ? (
        <div className="rounded-xl border border-navy-100 bg-white p-10 text-center">
          <Megaphone className="mx-auto h-8 w-8 text-navy-300" />
          <p className="mt-3 text-sm font-medium text-navy-800">Não foi possível carregar as publicações.</p>
          <p className="mt-1 text-sm text-navy-500">Verifica a ligação e tenta outra vez.</p>
          <Button
            variant="secondary"
            size="sm"
            className="mt-4"
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={() => void carregar()}
          >
            Tentar novamente
          </Button>
        </div>
      ) : posts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-navy-200 bg-white p-10 text-center">
          <Megaphone className="mx-auto h-8 w-8 text-navy-300" />
          <p className="mt-3 text-sm text-navy-500">Ainda não há publicações na comunidade.</p>
          {isAdmin && <p className="mt-1 text-xs text-navy-400">Usa Adicionar para criar a primeira publicação.</p>}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Na primeira página, a publicação fixada ou mais recente fica em destaque. */}
          {pagina === 0 && (
            <NoticiaDestaque
              post={posts[0]}
              isAdmin={isAdmin}
              onAbrir={() => abrir(posts[0])}
              onGostar={() => gostar(posts[0])}
              onEditar={() => setEditar(posts[0])}
              onFixar={() => alternarFixado(posts[0])}
              onRemover={() => setConfirmar(posts[0])}
            />
          )}
          {(pagina === 0 ? posts.slice(1) : posts).length > 0 && (
            <div className="grid gap-4 sm:grid-cols-2">
              {(pagina === 0 ? posts.slice(1) : posts).map((post) => (
                <NoticiaCartao
                  key={post.id}
                  post={post}
                  isAdmin={isAdmin}
                  onAbrir={() => abrir(post)}
                  onGostar={() => gostar(post)}
                  onEditar={() => setEditar(post)}
                  onFixar={() => alternarFixado(post)}
                  onRemover={() => setConfirmar(post)}
                />
              ))}
            </div>
          )}
        </div>
      )}
      {!loading && !erro && (
        <Paginacao
          pagina={pagina}
          totalPaginas={Math.max(1, Math.ceil(total / POR_PAGINA))}
          total={total}
          tamanho={POR_PAGINA}
          onChange={irParaPagina}
        />
      )}
      </div>

      <NotificacoesColuna />
    </div>

      {criar && (
        <Dialog open onClose={() => setCriar(false)} className="max-w-4xl">
          <h2 className="mb-4 text-lg font-semibold text-foreground">Nova publicação</h2>
          <PostForm
            onCancel={() => setCriar(false)}
            onSaved={() => {
              setCriar(false);
              void carregar(0);
            }}
          />
        </Dialog>
      )}

      {editar && (
        <Dialog open onClose={() => setEditar(null)} className="max-w-4xl">
          <h2 className="mb-4 text-lg font-semibold text-foreground">Editar publicação</h2>
          <PostForm
            post={editar}
            onCancel={() => setEditar(null)}
            onSaved={() => {
              setEditar(null);
              void carregar(pagina);
            }}
          />
        </Dialog>
      )}

      <ConfirmDialog
        open={!!confirmar}
        onClose={() => setConfirmar(null)}
        onConfirm={confirmarRemocao}
        title="Remover publicação?"
        description="A publicação, as reacções e os comentários serão removidos permanentemente."
        confirmLabel="Sim, remover"
        destructive
        loading={removendo}
      />
    </>
  );
}

/** Coluna direita do início: as mesmas notificações do sino. */
export function NotificacoesColuna() {
  const unreadCount = useNotificationsStore((st) => st.unreadCount);
  const marcarTodasLidas = useMarcarTodasLidas();

  return (
    <aside className="hidden flex-col rounded-xl border border-navy-100 bg-white lg:col-start-2 lg:row-start-2 lg:flex">
      <div className="flex items-center justify-between border-b border-navy-50 px-6 pb-4 pt-6">
        <div className="flex items-center gap-2">
          <Bell className="h-4 w-4 text-navy-500" />
          <h2 className="text-sm font-semibold text-navy-800">Notificações</h2>
          {unreadCount > 0 && (
            <span className="rounded-full bg-brand-red-500 px-1.5 py-0.5 text-[10px] font-bold text-white">{unreadCount}</span>
          )}
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={marcarTodasLidas}
            className="flex items-center gap-1 text-xs text-navy-500 transition-colors hover:text-navy-700"
          >
            <CheckCheck className="h-3.5 w-3.5" /> Marcar todas
          </button>
        )}
      </div>
      <div>
        <NotificacoesLista limite={15} />
      </div>
    </aside>
  );
}
