import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Compass,
  ExternalLink,
  Gamepad2,
  Heart,
  Maximize2,
  Minimize2,
  Music,
  Play,
  Rocket,
  Shield,
  Sparkles,
  Stars,
} from 'lucide-react';
import { RelatedProjects } from './RelatedProjects';
import type { SiteRoute } from './seo';

interface VolVersPlutonProjectPageProps {
  onNavigate: (route: SiteRoute) => void;
  onJumpToSupport: () => void;
}

const PLUTON_ARTWORK_SRC = `${import.meta.env.BASE_URL}assets/aistudio/pluton_4765ca0b.webp`;

const PLUTON_GAME_URL = `${import.meta.env.BASE_URL}jeux/vol-vers-pluton/index.html`;

const HEROES = [
  {
    name: 'Astronaute',
    tag: 'Équilibre & sérénité',
    bg: 'bg-[#D4F755]',
    description:
      'Idéal pour découvrir le voyage : ralentit les dangers qui s’approchent avec un halo discret et prolonge l’effet du Casque antibruit.',
  },
  {
    name: 'Dinosaure à jetpack',
    tag: 'Résistance & collecte',
    bg: 'bg-[#FFD43B]',
    description:
      'Décolle avec 4 cœurs au lieu de 3 pour encaisser plus sereinement, et attire les étoiles et papillons de plus loin.',
  },
  {
    name: 'Licorne',
    tag: 'Vitesse & Hyperfocus',
    bg: 'bg-[#C4B5FD]',
    description:
      'Vole plus vite à travers les étoiles et remplit sa jauge d’Hyperfocus 25 % plus rapidement pour traverser les nuages sans crainte.',
  },
] as const;

const GAME_HIGHLIGHTS = [
  {
    icon: Compass,
    surfaceClass: 'bg-[#D4F755] border-[#111111] text-[#111111]',
    bodyClass: 'text-[#18181B]',
    iconColor: 'text-[#111111]',
    title: 'Mode Traversée (6 chapitres) & Mode Infini',
    description:
      'Traversez la Plaine du Zèbre, le Viaduc du Train Céleste, la Forêt du Hibou, l’Observatoire du Télescope, la Nébuleuse de l’Infini et l’Orbite de Pluton — avec sauvegarde de chaque chapitre atteint, ou envolez-vous en Mode Infini.',
  },
  {
    icon: Stars,
    surfaceClass: 'bg-[var(--kw-surface)] border-[var(--kw-border)] text-[var(--kw-ink)]',
    bodyClass: 'text-[var(--kw-body)]',
    iconColor: 'text-[#FF6B35]',
    title: 'Papillons, Hyperfocus & Carnet du Télescope',
    description:
      'Attrapez les papillons lumineux pour enchaîner les combos et activer l’Hyperfocus au moment choisi, illuminez 10 constellations dans le ciel et utilisez le Casque antibruit, le Caméléon et le Prisme.',
  },
  {
    icon: Music,
    surfaceClass: 'bg-[#C4B5FD] border-[#111111] text-[#111111]',
    bodyClass: 'text-[#18181B]',
    iconColor: 'text-[#111111]',
    title: 'Pixel-art 16-bit & 6 thèmes musicaux',
    description:
      'Une esthétique rétro nette aux transitions de ciel progressives, portée par un thème musical différent pour chaque chapitre — et une fête musicale surprise à l’atterrissage sur Pluton.',
  },
  {
    icon: Shield,
    surfaceClass: 'bg-[var(--kw-surface-alt)] border-[var(--kw-border)] text-[var(--kw-ink)]',
    bodyClass: 'text-[var(--kw-body)]',
    iconColor: 'text-[#FF6B35]',
    title: 'Pensé pour le confort sensoriel & l’accessibilité',
    description:
      '3 ambiances visuelles à tout moment (Couleurs vives, Couleurs douces, Nuit calme), option Rythme doux (+1 cœur et vitesse apaisée), pause automatique et reprise en douceur — jouable au clavier, à la souris ou au doigt.',
  },
] as const;

export function VolVersPlutonProjectPage({
  onNavigate,
  onJumpToSupport,
}: VolVersPlutonProjectPageProps) {
  const [isPlaying, setIsPlaying] = useState(Boolean(PLUTON_GAME_URL));
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isCssFullscreen, setIsCssFullscreen] = useState(false);
  const stageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  useEffect(() => {
    if (!isCssFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsCssFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isCssFullscreen]);

  const toggleFullscreen = async () => {
    if (isCssFullscreen) {
      setIsCssFullscreen(false);
      return;
    }

    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        setIsFullscreen(false);
      }
      return;
    }

    if (stageRef.current?.requestFullscreen) {
      try {
        await stageRef.current.requestFullscreen();
        return;
      } catch {
        // Fallback to CSS fullscreen (e.g. iOS Safari or restricted iframe)
      }
    }
    setIsCssFullscreen(true);
  };

  const expanded = isFullscreen || isCssFullscreen;
  const hasPlayableUrl = PLUTON_GAME_URL.trim().length > 0;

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

      {/* Main Hero & Integrated Game Frame */}
      <section
        aria-labelledby="pluton-page-title"
        className="rounded-3xl border-[3px] border-[var(--kw-border)] bg-[var(--kw-surface)] p-6 sm:p-10 shadow-[6px_6px_0_var(--kw-shadow)] space-y-6"
      >
        <div className="flex flex-wrap items-center gap-3">
          <span
            className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#111111] bg-[#D4F755] px-3 py-1 text-xs font-extrabold text-[#111111]"
            style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
          >
            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>FINALISÉ · JOUABLE DANS LE NAVIGATEUR</span>
          </span>
          <p className="text-xs sm:text-sm font-bold text-[var(--kw-muted)]">
            Arcade poétique 16-bit · Ordinateur, tablette &amp; mobile · Gratuit, sans pub, sans
            compte
          </p>
        </div>

        <div className="space-y-3 max-w-4xl">
          <h1
            id="pluton-page-title"
            className="text-3xl sm:text-5xl font-black tracking-tight text-[var(--kw-ink)] leading-[1.06]"
            style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
          >
            Le Vol vers <span className="text-[#FF6B35]">Pluton</span>
          </h1>

          <p className="text-base sm:text-lg font-semibold text-[var(--kw-ink)] leading-relaxed">
            Un jeu d’arcade poétique d’esquive et de collecte en pixel-art, pensé comme une
            aventure ludique, bienveillante et accessible autour des symboles geek et de la
            neuroatypie.
          </p>

          <p className="text-sm sm:text-base text-[var(--kw-body)] leading-relaxed">
            Choisissez votre compagnon de vol — Astronaute, Dinosaure à jetpack ou Licorne — et
            traversez 6 chapitres nocturnes et cosmiques peuplés de papillons lumineux, de
            constellations et de clins d’œil bienveillants jusqu’au cœur glacé de Pluton.
          </p>
        </div>

        {/* Playable 16:9 Stage with Fullscreen Support */}
        <div
          ref={stageRef}
          className={
            isCssFullscreen
              ? 'fixed inset-0 z-50 bg-[#0B0A1A] p-3 sm:p-5 flex flex-col gap-3'
              : 'space-y-3 pt-1'
          }
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-extrabold text-[var(--kw-ink)]">
              <Gamepad2
                className={`w-4 h-4 ${isCssFullscreen ? 'text-[#D4F755]' : 'text-[#FF6B35]'}`}
                aria-hidden="true"
              />
              <span className={isCssFullscreen ? 'text-[#FAF9F5]' : ''}>
                {hasPlayableUrl
                  ? 'Jouer au Vol vers Pluton'
                  : 'Espace de jeu intégré (format 16:9)'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {hasPlayableUrl && (
                <a
                  href={PLUTON_GAME_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-xl border-2 border-[var(--kw-border)] bg-[var(--kw-surface-alt)] text-xs font-extrabold text-[var(--kw-ink)] hover:bg-[#D4F755] hover:text-[#111111] hover:border-[#111111] transition-colors"
                >
                  <span>Ouvrir seul</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              )}

              {hasPlayableUrl && (
                <button
                  type="button"
                  onClick={() => void toggleFullscreen()}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-xl border-2 border-[#111111] bg-[#D4F755] text-xs font-extrabold text-[#111111] shadow-[2px_2px_0_var(--kw-shadow)] hover:-translate-y-0.5 transition-transform cursor-pointer"
                >
                  {expanded ? (
                    <>
                      <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Quitter le plein écran</span>
                    </>
                  ) : (
                    <>
                      <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Plein écran</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          <div
            className={`relative rounded-2xl border-[3px] border-[#111111] overflow-hidden shadow-[5px_5px_0_var(--kw-shadow)] bg-[#0E0B24] ${
              isCssFullscreen ? 'flex-1 w-full' : 'aspect-[16/9] w-full'
            }`}
          >
            {hasPlayableUrl && isPlaying ? (
              <iframe
                src={PLUTON_GAME_URL}
                title="Le Vol vers Pluton — Jeu jouable en ligne"
                allow="fullscreen"
                allowFullScreen
                className="w-full h-full border-0 block"
              />
            ) : (
              <>
                <img
                  src={PLUTON_ARTWORK_SRC}
                  alt="Illustration pixel-art du jeu Le Vol vers Pluton : un astronaute, un dinosaure à jetpack et une licorne volant sur des arcs-en-ciel vers Pluton sous des constellations"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B0820]/85 via-[#0B0820]/30 to-transparent flex flex-col items-center justify-end p-5 sm:p-8 text-center">
                  {hasPlayableUrl ? (
                    <button
                      type="button"
                      onClick={() => setIsPlaying(true)}
                      className="inline-flex items-center gap-2.5 min-h-[54px] px-7 py-3 rounded-2xl border-[3px] border-[#111111] bg-[#D4F755] text-base sm:text-lg font-black text-[#111111] shadow-[5px_5px_0_#111111] hover:-translate-y-0.5 active:translate-y-0 transition-transform cursor-pointer"
                    >
                      <Play className="w-5 h-5 fill-[#111111]" aria-hidden="true" />
                      <span>Lancer le vol vers Pluton</span>
                    </button>
                  ) : (
                    <div className="rounded-2xl border-[2.5px] border-[#111111] bg-[#FAF9F5]/95 px-5 py-3.5 shadow-[4px_4px_0_#111111] max-w-md space-y-1">
                      <p className="inline-flex items-center gap-1.5 text-sm font-black text-[#111111]">
                        <Rocket className="w-4 h-4 text-[#FF6B35]" aria-hidden="true" />
                        <span>Prêt pour le décollage !</span>
                      </p>
                      <p className="text-xs font-medium text-[#27272A]">
                        Le jeu jouable en plein écran sera branché dans cet espace dès que son lien
                        de mise en ligne ou son dossier sera relié.
                      </p>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Les 3 héros jouables */}
      <section aria-labelledby="pluton-heroes-title" className="space-y-4">
        <div className="space-y-1">
          <p
            className="text-xs font-extrabold uppercase tracking-wider text-[var(--kw-accent-text)]"
            style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
          >
            Avant le décollage
          </p>
          <h2
            id="pluton-heroes-title"
            className="text-2xl sm:text-3xl font-black text-[var(--kw-ink)]"
            style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
          >
            Choisissez votre héros
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {HEROES.map((hero) => (
            <article
              key={hero.name}
              className={`rounded-2xl border-[2.5px] border-[#111111] ${hero.bg} p-5 shadow-[4px_4px_0_var(--kw-shadow)] space-y-2`}
            >
              <span
                className="inline-block rounded-md border-[1.5px] border-[#111111] bg-white px-2 py-0.5 text-[10.5px] font-extrabold text-[#111111]"
                style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
              >
                {hero.tag}
              </span>
              <h3
                className="text-xl font-black text-[#111111]"
                style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
              >
                {hero.name}
              </h3>
              <p className="text-sm text-[#18181B] leading-relaxed">{hero.description}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Ce que propose le voyage */}
      <section aria-labelledby="pluton-features-title" className="space-y-4">
        <h2
          id="pluton-features-title"
          className="text-2xl sm:text-3xl font-black text-[var(--kw-ink)]"
          style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
        >
          Ce que propose le voyage
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {GAME_HIGHLIGHTS.map((item) => {
            const Icon = item.icon;
            return (
              <article
                key={item.title}
                className={`rounded-2xl border-[2.5px] ${item.surfaceClass} p-5 sm:p-6 shadow-[4px_4px_0_var(--kw-shadow)] space-y-2`}
              >
                <Icon className={`w-6 h-6 ${item.iconColor}`} aria-hidden="true" />
                <h3 className="text-base sm:text-lg font-extrabold">{item.title}</h3>
                <p className={`text-sm ${item.bodyClass} leading-relaxed`}>{item.description}</p>
              </article>
            );
          })}
        </div>
      </section>

      {/* Support CTA */}
      <section className="rounded-2xl border-[2.5px] border-[#111111] bg-[#FFD43B] p-6 shadow-[4px_4px_0_var(--kw-shadow)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg font-extrabold text-[#111111] flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#FF6B35]" aria-hidden="true" />
            <span>Vous avez aimé le voyage jusqu’à Pluton ?</span>
          </h2>
          <p className="text-sm text-[#18181B]">
            Le jeu est 100 % gratuit, sans pub et sans compte. Un petit coup de pouce sur Ko-fi aide
            directement à imaginer les prochains univers !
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
      <RelatedProjects currentRoute="vol-vers-pluton" onNavigate={onNavigate} />
    </div>
  );
}
