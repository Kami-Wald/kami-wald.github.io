import {
  ArrowLeft,
  Bell,
  BookOpen,
  Compass,
  Gamepad2,
  Heart,
  Palette,
  Users,
  Waves,
} from 'lucide-react';
import { RelatedProjects } from './RelatedProjects';
import type { SiteRoute } from './seo';

interface ArvorProjectPageProps {
  onNavigate: (route: SiteRoute) => void;
  onJumpToSupport: () => void;
}

const ARVOR_ARTWORK_SRC = `${import.meta.env.BASE_URL}assets/aistudio/02_arvor_cote_hameau_kermor_53747cdd.webp`;

const ARVOR_ALERT_MAILTO =
  'mailto:contact@kamiwald.fr?subject=' +
  encodeURIComponent('Me prévenir de la sortie d’Arvor : L’Archipel des Granits') +
  '&body=' +
  encodeURIComponent(
    'Bonjour Kami Wald,\n\nJe souhaite recevoir un petit e-mail lorsque Arvor : L’Archipel des Granits sortira.\n\nMerci !'
  );

const PILLARS = [
  {
    icon: Compass,
    surfaceClass: 'bg-[#D4F755] border-[#111111] text-[#111111]',
    bodyClass: 'text-[#18181B]',
    iconColor: 'text-[#111111]',
    title: 'Exploration libre par terre, mer et vent',
    description:
      'Escaladez les falaises et les vieux remparts, déployez votre voile-planeur dans le vent marin, nagez dans les criques et naviguez d’île en île à la barre d’un petit voilier breton.',
  },
  {
    icon: Waves,
    surfaceClass: 'bg-[var(--kw-surface)] border-[var(--kw-border)] text-[var(--kw-ink)]',
    bodyClass: 'text-[var(--kw-body)]',
    iconColor: 'text-[#FF6B35]',
    title: 'Un archipel qui vit au rythme des marées',
    description:
      'À marée basse, l’océan se retire et dévoile des passages cachés, des criques inaccessibles, une vieille épave et des secrets oubliés au fond de la baie.',
  },
  {
    icon: BookOpen,
    surfaceClass: 'bg-[#C4B5FD] border-[#111111] text-[#111111]',
    bodyClass: 'text-[#18181B]',
    iconColor: 'text-[#111111]',
    title: 'Carnet d’aquarelles & notes de harpe',
    description:
      'Aucun combat ni course contre la montre : le carnet illustré de votre grand-mère vous guide au fil de vos découvertes, tandis que quelques notes de harpe éveillent l’archipel et ses créatures.',
  },
  {
    icon: Users,
    surfaceClass: 'bg-[var(--kw-surface-alt)] border-[var(--kw-border)] text-[var(--kw-ink)]',
    bodyClass: 'text-[var(--kw-body)]',
    iconColor: 'text-[#FF6B35]',
    title: 'Des rencontres chaleureuses sur les îles',
    description:
      'De l’Auberge de Jeunesse à la crêperie du port, faites connaissance avec les habitants, donnez-leur un coup de main et redonnez doucement vie aux villages de l’archipel.',
  },
] as const;

export function ArvorProjectPage({
  onNavigate,
  onJumpToSupport,
}: ArvorProjectPageProps) {
  return (
    <div className="space-y-10 sm:space-y-12">
      {/* Top Action Row: Back + Don libre */}
      <nav aria-label="Fil d’Ariane" className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border-[2.5px] border-[var(--kw-border)] bg-[var(--kw-surface)] text-sm font-bold text-[var(--kw-ink)] shadow-[3px_3px_0_var(--kw-shadow)] hover:-translate-y-0.5 active:translate-y-0 transition-transform cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Retour à l’accueil</span>
        </button>

        <button
          type="button"
          onClick={onJumpToSupport}
          className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl border-[2.5px] border-[#111111] bg-[#FFD43B] text-sm font-extrabold text-[#111111] shadow-[3px_3px_0_var(--kw-shadow)] hover:-translate-y-0.5 active:translate-y-0 transition-transform cursor-pointer"
        >
          <Heart className="w-4 h-4 text-[#FF6B35] fill-[#FF6B35]" aria-hidden="true" />
          <span>Don libre</span>
        </button>
      </nav>

      {/* Main Arvor Hero Card */}
      <section
        aria-labelledby="arvor-page-title"
        className="rounded-3xl border-[3px] border-[var(--kw-border)] bg-[var(--kw-surface)] p-6 sm:p-10 shadow-[6px_6px_0_var(--kw-shadow)] space-y-7"
      >
        <div className="flex flex-wrap items-center gap-3">
          <span
            className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#111111] bg-[#C4B5FD] px-3 py-1 text-xs font-extrabold text-[#111111]"
            style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
          >
            <Gamepad2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>EN COURS DE CRÉATION</span>
          </span>
          <p className="text-xs sm:text-sm font-bold text-[var(--kw-muted)]">
            Exploration 3D sans combat · Android · 100 % gratuit, sans pub
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Concise, spoiler-free pitch */}
          <div className="lg:col-span-6 space-y-4">
            <h1
              id="arvor-page-title"
              className="text-3xl sm:text-5xl font-black tracking-tight text-[var(--kw-ink)] leading-[1.08]"
              style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
            >
              Arvor : <span className="text-[#FF6B35]">L’Archipel des Granits</span>
            </h1>

            <p className="text-base sm:text-lg font-semibold text-[var(--kw-ink)] leading-relaxed">
              Un jeu d’exploration 3D en monde ouvert, sans combat, dans une Bretagne insulaire
              douce et lumineuse des années 80–90.
            </p>

            <p className="text-sm sm:text-base text-[var(--kw-body)] leading-relaxed">
              Maloan débarque sur l’île de Ker-Mor avec, dans sa sacoche, le carnet d’aquarelles
              inachevé de sa grand-mère. Depuis que le Grand Phare s’est éteint, une brume salée
              isole les îlots entre eux… Parcourez librement l’archipel, allez à la rencontre des
              habitants et réveillez peu à peu la magie de ces côtes bretonnes.
            </p>

            <div className="pt-1">
              <a
                href={ARVOR_ALERT_MAILTO}
                className="inline-flex items-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl border-2 border-[#111111] bg-[#D4F755] text-sm font-extrabold text-[#111111] shadow-[3px_3px_0_var(--kw-shadow)] hover:-translate-y-0.5 active:translate-y-0 transition-transform"
              >
                <Bell className="w-4 h-4" aria-hidden="true" />
                <span>Être prévenu à la sortie</span>
              </a>
            </div>
          </div>

          {/* Key Art */}
          <div className="lg:col-span-6">
            <div className="rounded-2xl border-[3px] border-[var(--kw-border)] overflow-hidden shadow-[5px_5px_0_var(--kw-shadow)] aspect-[16/9] bg-[#DCEAF0]">
              <img
                src={ARVOR_ARTWORK_SRC}
                alt="Illustration côtière du hameau de Ker-Mor dans Arvor : L’Archipel des Granits, avec un petit voilier aux voiles ocre, une chaumière, des maisons en granit et des hortensias"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Ambiance & univers visuel (grand public) */}
      <section
        aria-labelledby="arvor-da-title"
        className="rounded-3xl border-[3px] border-[var(--kw-border)] bg-[var(--kw-surface-alt)] p-6 sm:p-8 shadow-[5px_5px_0_var(--kw-shadow)] space-y-3"
      >
        <div className="flex items-center gap-2.5">
          <span className="w-10 h-10 rounded-xl border-2 border-[#111111] bg-[#FFD43B] inline-flex items-center justify-center shadow-[2px_2px_0_var(--kw-shadow)]">
            <Palette className="w-5 h-5 text-[#111111]" aria-hidden="true" />
          </span>
          <h2
            id="arvor-da-title"
            className="text-2xl sm:text-3xl font-black text-[var(--kw-ink)]"
            style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
          >
            Une parenthèse lumineuse en Bretagne
          </h2>
        </div>
        <p className="text-sm sm:text-base text-[var(--kw-body)] leading-relaxed max-w-4xl">
          Pensé comme une bande dessinée dans laquelle on pourrait se promener, Arvor mise sur des
          couleurs franches et une vraie lumière de bord de mer. Des maisons en granit aux
          chaumières fleuries, de la petite crêperie du port à l’auberge de jeunesse, tout invite à
          flâner hors du temps — sans smartphone, sans stress et à votre rythme.
        </p>
      </section>

      {/* Ce que propose l'aventure */}
      <section aria-labelledby="arvor-pillars-title" className="space-y-4">
        <h2
          id="arvor-pillars-title"
          className="text-2xl sm:text-3xl font-black text-[var(--kw-ink)]"
          style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
        >
          Ce que propose l’aventure
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <article
                key={pillar.title}
                className={`rounded-2xl border-[2.5px] ${pillar.surfaceClass} p-5 sm:p-6 shadow-[4px_4px_0_var(--kw-shadow)] space-y-2`}
              >
                <Icon className={`w-6 h-6 ${pillar.iconColor}`} aria-hidden="true" />
                <h3 className="text-base sm:text-lg font-extrabold">{pillar.title}</h3>
                <p className={`text-sm ${pillar.bodyClass} leading-relaxed`}>
                  {pillar.description}
                </p>
              </article>
            );
          })}
        </div>
      </section>

      {/* Support CTA */}
      <section className="rounded-2xl border-[2.5px] border-[#111111] bg-[#FFD43B] p-6 shadow-[4px_4px_0_var(--kw-shadow)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg font-extrabold text-[#111111]">
            Envie de suivre la sortie d’Arvor ?
          </h2>
          <p className="text-sm text-[#18181B]">
            Le jeu est actuellement en cours de création et sortira 100 % gratuitement, sans
            publicité. Un petit don libre aide directement à lui donner vie !
          </p>
        </div>
        <button
          type="button"
          onClick={onJumpToSupport}
          className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl border-2 border-[#111111] bg-[#111111] text-sm font-extrabold text-[#FAF9F5] hover:bg-[#27272A] transition-colors cursor-pointer shrink-0"
        >
          <Heart className="w-4 h-4 text-[#FF6B35]" aria-hidden="true" />
          <span>Soutenir la créatrice</span>
        </button>
      </section>

      {/* Cross-navigation to other projects */}
      <RelatedProjects currentRoute="arvor" onNavigate={onNavigate} />
    </div>
  );
}
