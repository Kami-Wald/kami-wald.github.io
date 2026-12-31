import {
  ArrowLeft,
  Bell,
  Disc3,
  Download,
  FileAudio,
  Heart,
  Laptop,
  Monitor,
  Music,
  Radio,
  Sliders,
  Smartphone,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import { RelatedProjects } from './RelatedProjects';
import type { SiteRoute } from './seo';

interface K1StudioProjectPageProps {
  onNavigate: (route: SiteRoute) => void;
  onJumpToSupport: () => void;
}

const K1_ARTWORK_SRC = `${import.meta.env.BASE_URL}assets/aistudio/k1_7a637828.webp`;

const K1_ALERT_MAILTO =
  'mailto:contact@kamiwald.fr?subject=' +
  encodeURIComponent('Me prévenir de la sortie de K1 Studio') +
  '&body=' +
  encodeURIComponent(
    'Bonjour Kami Wald,\n\nJe souhaite recevoir un petit e-mail dès que K1 Studio sera téléchargeable.\n\nMerci !'
  );

const STUDIO_FEATURES = [
  {
    icon: Radio,
    surfaceClass: 'bg-[#D4F755] border-[#111111] text-[#111111]',
    bodyClass: 'text-[#18181B]',
    iconColor: 'text-[#111111]',
    title: 'Looper 5 pistes en direct',
    description:
      'Enregistrez, superposez et combinez jusqu’à 5 boucles synchronisées au tempo avec métronome, décompte, anneaux lumineux, retour en arrière instantané, raccourcis clavier et compatibilité MIDI USB.',
  },
  {
    icon: Music,
    surfaceClass: 'bg-[var(--kw-surface)] border-[var(--kw-border)] text-[var(--kw-ink)]',
    bodyClass: 'text-[var(--kw-body)]',
    iconColor: 'text-[#FF6B35]',
    title: 'Un parc complet d’instruments',
    description:
      'Clavier et synthés vintage ou modernes, Harpe Laser et Thérémine sans fausse note, boîte à rythmes 16 pads, batterie acoustique, sampler micro, basses 808 & électriques, guitares, orchestre, handpan, cabine voix avec vocoder et atelier solfège.',
  },
  {
    icon: Sliders,
    surfaceClass: 'bg-[#C4B5FD] border-[#111111] text-[#111111]',
    bodyClass: 'text-[#18181B]',
    iconColor: 'text-[#111111]',
    title: 'Mixage, effets studio & platine DJ',
    description:
      'Console 6 tranches (5 pistes + Master), pédalier d’effets lumineux par piste (EQ, filtre DJ, Chorus, Delay, Reverb, Lo-Fi vinyle, 6 presets en un clic), pad tactile d’effets en direct et platine vinyle interactive pour scratcher.',
  },
  {
    icon: FileAudio,
    surfaceClass: 'bg-[var(--kw-surface-alt)] border-[var(--kw-border)] text-[var(--kw-ink)]',
    bodyClass: 'text-[var(--kw-body)]',
    iconColor: 'text-[#FF6B35]',
    title: 'Modèles à remixer & export WAV / MP3',
    description:
      'Démarrez en un clic avec 5 morceaux prêts à remixer (Lo-Fi Chill, French Touch, Trap 808, Funk 80s, Synthwave), sauvegardez vos projets en fichiers .kami et exportez votre mix complet ou vos pistes séparées pour votre logiciel de musique.',
  },
] as const;

export function K1StudioProjectPage({
  onNavigate,
  onJumpToSupport,
}: K1StudioProjectPageProps) {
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

      {/* Main K1 Studio Hero Card */}
      <section
        aria-labelledby="k1-page-title"
        className="rounded-3xl border-[3px] border-[var(--kw-border)] bg-[var(--kw-surface)] p-6 sm:p-10 shadow-[6px_6px_0_var(--kw-shadow)] space-y-7"
      >
        <div className="flex flex-wrap items-center gap-3">
          <span
            className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#111111] bg-[#FFD43B] px-3 py-1 text-xs font-extrabold text-[#111111]"
            style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
          >
            <Disc3 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>EN FINALISATION</span>
          </span>
          <p className="text-xs sm:text-sm font-bold text-[var(--kw-muted)]">
            100 % hors ligne · Gratuit, sans pub, sans compte, sans traceur
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Pitch & Key Promises */}
          <div className="lg:col-span-6 space-y-4">
            <h1
              id="k1-page-title"
              className="text-3xl sm:text-5xl font-black tracking-tight text-[var(--kw-ink)] leading-[1.06]"
              style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
            >
              K1 Studio : <span className="text-[#FF6B35]">Le looper créatif</span>
            </h1>

            <p className="text-base sm:text-lg font-semibold text-[var(--kw-ink)] leading-relaxed">
              Un studio musical tout-en-un, ludique pour les débutants et les plus jeunes, et
              suffisamment puissant pour les musiciens confirmés qui souhaitent esquisser,
              enregistrer, mixer et exporter leurs idées.
            </p>

            <ul className="space-y-2.5 text-sm sm:text-base text-[var(--kw-body)] leading-relaxed">
              <li className="flex items-start gap-2.5">
                <Sparkles className="w-4 h-4 text-[#FF6B35] shrink-0 mt-1" aria-hidden="true" />
                <span>
                  <strong className="text-[var(--kw-ink)]">Zéro fausse note possible :</strong> une
                  tonalité et une gamme globales harmonisent tous les instruments pour composer
                  immédiatement à l’oreille.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <WifiOff className="w-4 h-4 text-[var(--kw-ink)] shrink-0 mt-1" aria-hidden="true" />
                <span>
                  <strong className="text-[var(--kw-ink)]">
                    100 % hors ligne &amp; sans compte :
                  </strong>{' '}
                  vos créations restent chez vous sur votre appareil, avec sauvegarde automatique et
                  centre d’aide intégré.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <FileAudio className="w-4 h-4 text-[#FF6B35] shrink-0 mt-1" aria-hidden="true" />
                <span>
                  <strong className="text-[var(--kw-ink)]">
                    Prêt pour vos logiciels de musique :
                  </strong>{' '}
                  claviers et pads MIDI USB branchés en direct, console de mixage 5 pistes et export
                  WAV, MP3 ou pistes séparées (Ableton, FL Studio, Logic, Reaper…).
                </span>
              </li>
            </ul>
          </div>

          {/* Studio Artwork & Non-clickable Download Buttons */}
          <div className="lg:col-span-6 space-y-5">
            <div className="rounded-2xl border-[3px] border-[var(--kw-border)] overflow-hidden shadow-[5px_5px_0_var(--kw-shadow)] aspect-[16/9] bg-[#111317]">
              <img
                src={K1_ARTWORK_SRC}
                alt="Aperçu de K1 Studio : looper 5 pistes lumineux, boîte à rythmes 16 pads, console de mixage avec pédales d’effets, harpe laser, pad tactile et platine vinyle DJ"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>

            {/* Download Panel (Non-clickable buttons for Windows, Linux, Android) */}
            <div className="rounded-2xl border-[2.5px] border-[var(--kw-border)] bg-[var(--kw-surface-alt)] p-5 shadow-[4px_4px_0_var(--kw-shadow)] space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[var(--kw-ink)]">
                  <Download className="w-4 h-4 text-[#FF6B35]" aria-hidden="true" />
                  <span>Télécharger K1 Studio</span>
                </div>
                <span
                  className="rounded-md border-[1.5px] border-[#111111] bg-[#FFD43B] px-2 py-0.5 text-[10.5px] font-extrabold text-[#111111]"
                  style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                >
                  BIENTÔT DISPONIBLE
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  className="flex items-center justify-between sm:flex-col sm:items-start gap-2 rounded-xl border-2 border-[var(--kw-border)]/55 bg-[var(--kw-surface)] px-3.5 py-3 text-left text-[var(--kw-muted)] cursor-not-allowed opacity-80"
                >
                  <span className="inline-flex items-center gap-2 font-extrabold text-sm text-[var(--kw-ink)]">
                    <span className="w-8 h-8 rounded-lg border-2 border-[#111111]/60 bg-[#D4F755]/85 inline-flex items-center justify-center shrink-0">
                      <Monitor className="w-4 h-4 text-[#111111]" aria-hidden="true" />
                    </span>
                    <span>Windows</span>
                  </span>
                  <span
                    className="text-[10.5px] font-bold text-[var(--kw-muted)]"
                    style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                  >
                    Bientôt
                  </span>
                </button>

                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  className="flex items-center justify-between sm:flex-col sm:items-start gap-2 rounded-xl border-2 border-[var(--kw-border)]/55 bg-[var(--kw-surface)] px-3.5 py-3 text-left text-[var(--kw-muted)] cursor-not-allowed opacity-80"
                >
                  <span className="inline-flex items-center gap-2 font-extrabold text-sm text-[var(--kw-ink)]">
                    <span className="w-8 h-8 rounded-lg border-2 border-[#111111]/60 bg-[#FFD43B]/85 inline-flex items-center justify-center shrink-0">
                      <Laptop className="w-4 h-4 text-[#111111]" aria-hidden="true" />
                    </span>
                    <span>Linux</span>
                  </span>
                  <span
                    className="text-[10.5px] font-bold text-[var(--kw-muted)]"
                    style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                  >
                    Bientôt
                  </span>
                </button>

                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  className="flex items-center justify-between sm:flex-col sm:items-start gap-2 rounded-xl border-2 border-[var(--kw-border)]/55 bg-[var(--kw-surface)] px-3.5 py-3 text-left text-[var(--kw-muted)] cursor-not-allowed opacity-80"
                >
                  <span className="inline-flex items-center gap-2 font-extrabold text-sm text-[var(--kw-ink)]">
                    <span className="w-8 h-8 rounded-lg border-2 border-[#111111]/60 bg-[#C4B5FD]/85 inline-flex items-center justify-center shrink-0">
                      <Smartphone className="w-4 h-4 text-[#111111]" aria-hidden="true" />
                    </span>
                    <span>Android</span>
                  </span>
                  <span
                    className="text-[10.5px] font-bold text-[var(--kw-muted)]"
                    style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                  >
                    Bientôt
                  </span>
                </button>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <p className="text-xs text-[var(--kw-body)] leading-relaxed">
                  Pensé pour Windows, Linux et tablette Android en mode paysage dès la sortie.
                </p>
                <a
                  href={K1_ALERT_MAILTO}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl border-2 border-[#111111] bg-[#D4F755] text-xs font-extrabold text-[#111111] shadow-[2px_2px_0_var(--kw-shadow)] hover:-translate-y-0.5 transition-transform shrink-0"
                >
                  <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Être prévenu à la sortie</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Ce que propose K1 Studio */}
      <section aria-labelledby="k1-features-title" className="space-y-4">
        <h2
          id="k1-features-title"
          className="text-2xl sm:text-3xl font-black text-[var(--kw-ink)]"
          style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
        >
          Ce que vous pourrez faire dans K1 Studio
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {STUDIO_FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <article
                key={feature.title}
                className={`rounded-2xl border-[2.5px] ${feature.surfaceClass} p-5 sm:p-6 shadow-[4px_4px_0_var(--kw-shadow)] space-y-2`}
              >
                <Icon className={`w-6 h-6 ${feature.iconColor}`} aria-hidden="true" />
                <h3 className="text-base sm:text-lg font-extrabold">{feature.title}</h3>
                <p className={`text-sm ${feature.bodyClass} leading-relaxed`}>
                  {feature.description}
                </p>
              </article>
            );
          })}
        </div>
      </section>

      {/* Dedicated Privacy & CGU Legal Strip */}
      <section
        aria-labelledby="k1-legal-title"
        className="rounded-2xl border-[2.5px] border-[var(--kw-border)] bg-[var(--kw-surface-alt)] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[4px_4px_0_var(--kw-shadow)]"
      >
        <div className="space-y-1">
          <h2 id="k1-legal-title" className="text-base font-extrabold text-[var(--kw-ink)]">
            Transparence &amp; politique de confidentialité de K1 Studio
          </h2>
          <p className="text-sm text-[var(--kw-body)]">
            Consultez la politique zéro collecte (micro, MIDI et projets traités 100 % en local sur
            votre appareil) ainsi que les conditions générales d’utilisation.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('confidentialite')}
            className="min-h-[44px] px-4 py-2 rounded-xl border-2 border-[var(--kw-border)] bg-[var(--kw-surface)] text-xs font-extrabold text-[var(--kw-ink)] shadow-[3px_3px_0_var(--kw-shadow)] hover:-translate-y-0.5 transition-transform cursor-pointer"
          >
            Politique de confidentialité
          </button>
          <button
            type="button"
            onClick={() => onNavigate('cgu')}
            className="min-h-[44px] px-4 py-2 rounded-xl border-2 border-[var(--kw-border)] bg-[var(--kw-surface)] text-xs font-extrabold text-[var(--kw-ink)] shadow-[3px_3px_0_var(--kw-shadow)] hover:-translate-y-0.5 transition-transform cursor-pointer"
          >
            CGU
          </button>
        </div>
      </section>

      {/* Support CTA */}
      <section className="rounded-2xl border-[2.5px] border-[#111111] bg-[#FFD43B] p-6 shadow-[4px_4px_0_var(--kw-shadow)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg font-extrabold text-[#111111]">
            Hâte de créer vos premiers morceaux sur K1 Studio ?
          </h2>
          <p className="text-sm text-[#18181B]">
            L’application est en cours de finalisation et sera 100 % gratuite, sans pub et sans
            compte. Un petit don libre aide directement à soutenir sa sortie !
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
      <RelatedProjects currentRoute="k1-studio" onNavigate={onNavigate} />
    </div>
  );
}
