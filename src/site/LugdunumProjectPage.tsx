import {
  ArrowLeft,
  Bell,
  Compass,
  Gamepad2,
  Heart,
  PawPrint,
  Sparkles,
} from 'lucide-react';
import { RelatedProjects } from './RelatedProjects';
import type { SiteRoute } from './seo';

interface LugdunumProjectPageProps {
  onNavigate: (route: SiteRoute) => void;
  onJumpToSupport: () => void;
}

const LUGDUNUM_ARTWORK_SRC = `${import.meta.env.BASE_URL}assets/aistudio/choix_heros_118259db.webp`;

const LUGDUNUM_ALERT_MAILTO =
  'mailto:contact@kamiwald.fr?subject=' +
  encodeURIComponent('Me prévenir de la sortie de Lugdunum') +
  '&body=' +
  encodeURIComponent(
    'Bonjour Kami Wald,\n\nJe souhaite recevoir un petit e-mail lorsque Lugdunum — Les échos de Lyon sortira.\n\nMerci !'
  );

export function LugdunumProjectPage({
  onNavigate,
  onJumpToSupport,
}: LugdunumProjectPageProps) {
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

      {/* Main Lugdunum Card */}
      <section
        aria-labelledby="lugdunum-page-title"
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
            Aventure &amp; enquête pixel-art · 100 % gratuit, zéro pub, zéro monétisation
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-4">
            <h1
              id="lugdunum-page-title"
              className="text-3xl sm:text-5xl font-black tracking-tight text-[var(--kw-ink)] leading-[1.08]"
              style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
            >
              Lugdunum — <span className="text-[#FF6B35]">Les échos de Lyon</span>
            </h1>

            <p className="text-base sm:text-lg font-semibold text-[var(--kw-ink)] leading-relaxed">
              Un jeu d’aventure et d’enquête en pixel-art où les rues de Lyon s’ouvrent sur leur
              passé : explorez la ville avec votre compagnon animal et réveillez les souvenirs
              oubliés cachés dans ses murs.
            </p>

            <p className="text-sm sm:text-base text-[var(--kw-body)] leading-relaxed">
              Malgré l’ampleur du projet — pensé pour rendre la géographie de Lyon et ses monuments
              les plus réalistes et fidèles possible — Lugdunum sera entièrement gratuit, sans
              aucune publicité et sans aucune monétisation.
            </p>

            <div className="pt-1">
              <a
                href={LUGDUNUM_ALERT_MAILTO}
                className="inline-flex items-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl border-2 border-[#111111] bg-[#D4F755] text-sm font-extrabold text-[#111111] shadow-[3px_3px_0_var(--kw-shadow)] hover:-translate-y-0.5 active:translate-y-0 transition-transform"
              >
                <Bell className="w-4 h-4" aria-hidden="true" />
                <span>Être prévenu à la sortie</span>
              </a>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-2xl border-[3px] border-[var(--kw-border)] overflow-hidden shadow-[5px_5px_0_var(--kw-shadow)] aspect-[16/9] bg-[#2A2344]">
              <img
                src={LUGDUNUM_ARTWORK_SRC}
                alt="Les personnages jouables de Lugdunum — Les échos de Lyon dans une cour pavée lyonnaise en pixel-art"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 3 Pillars of the Game */}
      <section aria-labelledby="lugdunum-features-title" className="space-y-4">
        <h2
          id="lugdunum-features-title"
          className="text-2xl sm:text-3xl font-black text-[var(--kw-ink)]"
          style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
        >
          Ce qui vous attend dans les rues de Lyon
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <article className="rounded-2xl border-[2.5px] border-[var(--kw-border)] bg-[var(--kw-surface-alt)] p-5 shadow-[4px_4px_0_var(--kw-shadow)] space-y-2">
            <Compass className="w-6 h-6 text-[#FF6B35]" aria-hidden="true" />
            <h3 className="text-base font-extrabold text-[var(--kw-ink)]">
              Un Lyon réaliste &amp; fidèle
            </h3>
            <p className="text-sm text-[var(--kw-body)] leading-relaxed">
              Parcourez une reconstitution ambitieuse en pixel-art qui respecte au mieux la vraie
              géographie de Lyon, ses quartiers et ses monuments emblématiques.
            </p>
          </article>

          <article className="rounded-2xl border-[2.5px] border-[#111111] bg-[#D4F755] p-5 shadow-[4px_4px_0_var(--kw-shadow)] space-y-2">
            <PawPrint className="w-6 h-6 text-[#111111]" aria-hidden="true" />
            <h3 className="text-base font-extrabold text-[#111111]">Avec votre compagnon animal</h3>
            <p className="text-sm text-[#18181B] leading-relaxed">
              Menez l’enquête en duo : votre compagnon repère des indices discrets et vous aide à
              débloquer des passages cachés.
            </p>
          </article>

          <article className="rounded-2xl border-[2.5px] border-[#111111] bg-[#C4B5FD] p-5 shadow-[4px_4px_0_var(--kw-shadow)] space-y-2">
            <Sparkles className="w-6 h-6 text-[#111111]" aria-hidden="true" />
            <h3 className="text-base font-extrabold text-[#111111]">Réveiller les souvenirs</h3>
            <p className="text-sm text-[#18181B] leading-relaxed">
              Faites surgir les échos du passé enfouis dans les pierres pour reconstituer des récits
              oubliés au fil de votre enquête.
            </p>
          </article>
        </div>
      </section>

      {/* Support CTA */}
      <section className="rounded-2xl border-[2.5px] border-[#111111] bg-[#FFD43B] p-6 shadow-[4px_4px_0_var(--kw-shadow)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg font-extrabold text-[#111111]">
            Le projet vous intrigue ?
          </h2>
          <p className="text-sm text-[#18181B]">
            Lugdunum est actuellement en cours de développement. Un petit don libre aide directement
            à donner vie au jeu !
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
      <RelatedProjects currentRoute="lugdunum" onNavigate={onNavigate} />
    </div>
  );
}
