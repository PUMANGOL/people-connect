import { APP_NAME_TITLE, APP_SLOGAN } from '@/lib/constants';
import { podeVerRota } from '@/lib/paginas';
import { useAuthStore } from '@/src/store/auth.store';
import { FeedNoticias } from '@/src/screens/comunidade/ComunidadePage';

export default function InicioPage() {
  const user = useAuthStore((s) => s.user);
  const primeiro = user?.nome?.trim().split(/\s+/)[0];
  const agora = new Date();
  const hora = agora.getHours();
  const saudacao = hora < 12 ? 'Bom dia' : hora < 19 ? 'Boa tarde' : 'Boa noite';
  const cargo = [user?.funcao, user?.departamento].filter(Boolean).join(' · ');
  const verNoticias = podeVerRota('/noticias', user?.paginas);
  const diaSemana = agora.toLocaleDateString('pt-PT', { weekday: 'short' }).replace('.', '');
  const mes = agora.toLocaleDateString('pt-PT', { month: 'short' }).replace('.', '');

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-2xl bg-[#12343F] p-5 text-white shadow-card sm:p-6">
        <div aria-hidden="true" className="absolute -right-16 -top-20 h-64 w-64 rounded-full bg-[#1B4A4C]/70" />
        <div aria-hidden="true" className="absolute -bottom-24 -left-10 h-52 w-52 rounded-full bg-[#0B6B3A]/35" />

        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
          <div className="flex shrink-0 flex-row items-center justify-center gap-3 rounded-xl bg-[#3DD68C] px-4 py-3 text-[#0B2A1C] sm:w-[88px] sm:flex-col sm:gap-0 sm:self-stretch sm:py-6">
            <span className="text-[11px] font-bold uppercase tracking-widest">{diaSemana}</span>
            <span className="text-3xl font-extrabold leading-none sm:mt-1 sm:text-4xl">{agora.getDate()}</span>
            <span className="text-xs font-bold uppercase tracking-widest sm:mt-1">{mes}</span>
          </div>

          <img
            src="/people-connect-emblema.png"
            alt=""
            className="h-24 w-24 shrink-0 object-contain sm:h-28 sm:w-28"
          />

          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#3DD68C]">{APP_NAME_TITLE}</p>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
              {saudacao}{primeiro ? `, ${primeiro}` : ''}
            </h1>
            {cargo ? <p className="mt-2 text-sm text-white/80">{cargo}</p> : null}
            <p className="mt-3 max-w-xl text-base leading-relaxed text-white/90">
              Bem-vindo ao People Connect. {APP_SLOGAN}.
            </p>
            {verNoticias ? (
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/70">
                As notícias da Pumangol ficam aqui, logo abaixo.
              </p>
            ) : null}
          </div>
        </div>
      </section>

      {verNoticias && <FeedNoticias />}
    </div>
  );
}
