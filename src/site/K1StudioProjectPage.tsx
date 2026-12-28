import {
  ArrowLeft,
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
import type { SiteRoute } from './seo';

interface K1StudioProjectPageProps {
  onNavigate: (route: SiteRoute) => void;
  onJumpToSupport: () => void;
}

const K1_ARTWORK_SRC = `${import.meta.env.BASE_URL}assets/aistudio/k1_7a637828.jpg`;

const STUDIO_FEATURES = [
  {
    icon: Radio,
    bg: 'bg-[#D4F755]',
    iconColor: 'text-[#111111]',
    title: 'Looper 5 pistes en direct',
    description:
      'Enregistrez, superposez et combinez jusqu’à 5 boucles synchronisées au tempo avec métronome, décompte, anneaux lumineux, retour en arrière instantané, raccourcis clavier et compatibilité MIDI USB.',
  },
  {
    icon: Music,
    bg: 'bg-white',
    iconColor: 'text-[#FF6B35]',
    title: 'Un parc complet d’instruments',
    description:
      'Clavier et synthés vintage ou modernes, Harpe Laser et Thérémine sans fausse note, boîte à rythmes 16 pads, batterie acoustique, sampler micro, basses 808 & électriques, guitares, orchestre, handpan, cabine voix avec vocoder et atelier solfège.',
  },
  {
    icon: Sliders,
    bg: 'bg-[#C4B5FD]',
    iconColor: 'text-[#111111]',
    title: 'Mixage, effets studio & platine DJ',
    description:
      'Console 6 tranches (5 pistes + Master), pédalier d’effets lumineux par piste (EQ, filtre DJ, Chorus, Delay, Reverb, Lo-Fi vinyle, 6 presets en un clic), pad tactile d’effets en direct et platine vinyle interactive pour scratcher.',
  },
  {
    icon: FileAudio,
    bg: 'bg-[#FAF9F5]',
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
          className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border-[2.5px] border-[#111111] bg-white text-sm font-bold text-[#111111] shadow-[3px_3px_0_#111111] hover:-translate-y-0.5 active:translate-y-0 transition-transform cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Retour à l’accueil</span>
        </button>

        <button
          type="button"
          onClick={onJumpToSupport}
          className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl border-[2.5px] border-[#111111] bg-[#FFD43B] text-sm font-extrabold text-[#111111] shadow-[3px_3px_0_#111111] hover:-translate-y-0.5 active:translate-y-0 transition-transform cursor-pointer"
        >
          <Heart className="w-4 h-4 text-[#FF6B35] fill-[#FF6B35]" aria-hidden="true" />
          <span>Don libre</span>
        </button>
      </nav>

      {/* Main K1 Studio Hero Card */}
      <section
        aria-labelledby="k1-page-title"
        className="rounded-3xl border-[3px] border-[#111111] bg-white p-6 sm:p-10 shadow-[6px_6px_0_#111111] space-y-7"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#111111] bg-[#FFD43B] px-3 py-1 text-xs font-extrabold text-[#111111]"
            style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
          >
            <Disc3 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>EN FINALISATION</span>
          </span>
          <span
            className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#111111] bg-[#D4F755] px-3 py-1 text-xs font-extrabold text-[#111111]"
            style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
          >
            <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
            <span>100 % HORS LIGNE</span>
          </span>
          <span
            className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#111111] bg-[#FAF9F5] px-3 py-1 text-xs font-bold text-[#111111]"
            style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
          >
            <span>GRATUIT · SANS PUB · SANS COMPTE · SANS TRACEUR</span>
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Pitch & Key Promises */}
          <div className="lg:col-span-6 space-y-4">
            <h1
              id="k1-page-title"
              className="text-3xl sm:text-5xl font-black tracking-tight text-[#111111] leading-[1.06]"
              style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
            >
              K1 Studio : <span className="text-[#FF6B35]">Le looper créatif</span>
            </h1>

            <p className="text-base sm:text-lg font-semibold text-[#18181B] leading-relaxed">
              Un studio musical tout-en-un, ludique pour les débutants et les plus jeunes, et
              suffisamment puissant pour les musiciens confirmés qui souhaitent esquisser,
              enregistrer, mixer et exporter leurs idées.
            </p>

            <ul className="space-y-2.5 text-sm sm:text-base text-[#3F3F46] leading-relaxed">
              <li className="flex items-start gap-2.5">
                <Sparkles className="w-4 h-4 text-[#FF6B35] shrink-0 mt-1" aria-hidden="true" />
                <span>
                  <strong className="text-[#111111]">Zéro fausse note possible :</strong> une
                  tonalité et une gamme globales harmonisent tous les instruments pour composer
                  immédiatement à l’oreille.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <WifiOff className="w-4 h-4 text-[#111111] shrink-0 mt-1" aria-hidden="true" />
                <span>
                  <strong className="text-[#111111]">100 % hors ligne &amp; sans compte :</strong>{' '}
                  vos créations restent chez vous sur votre appareil, avec sauvegarde automatique et
                  centre d’aide intégré.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <FileAudio className="w-4 h-4 text-[#FF6B35] shrink-0 mt-1" aria-hidden="true" />
                <span>
                  <strong className="text-[#111111]">Prêt pour vos logiciels de musique :</strong>{' '}
                  claviers et pads MIDI USB branchés en direct, console de mixage 5 pistes et export
                  WAV, MP3 ou pistes séparées (Ableton, FL Studio, Logic, Reaper…).
                </span>
              </li>
            </ul>
          </div>

          {/* Studio Artwork & Non-clickable Download Buttons */}
          <div className="lg:col-span-6 space-y-5">
            <div className="rounded-2xl border-[3px] border-[#111111] overflow-hidden shadow-[5px_5px_0_#111111] aspect-[16/9] bg-[#111317]">
              <img
                src={K1_ARTWORK_SRC}
                alt="Aperçu de K1 Studio : looper 5 pistes lumineux, boîte à rythmes 16 pads, console de mixage avec pédales d’effets, harpe laser, pad tactile et platine vinyle DJ"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>

            {/* Download Panel (Non-clickable buttons for Windows, Linux, Android) */}
            <div className="rounded-2xl border-[2.5px] border-[#111111] bg-[#FAF9F5] p-5 shadow-[4px_4px_0_#111111] space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#111111]">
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
                  className="flex items-center justify-between sm:flex-col sm:items-start gap-2 rounded-xl border-2 border-[#111111]/45 bg-white/80 px-3.5 py-3 text-left text-[#52525B] cursor-not-allowed opacity-80"
                >
                  <span className="inline-flex items-center gap-2 font-extrabold text-sm text-[#111111]">
                    <span className="w-8 h-8 rounded-lg border-2 border-[#111111]/60 bg-[#D4F755]/75 inline-flex items-center justify-center shrink-0">
                      <Monitor className="w-4 h-4 text-[#111111]" aria-hidden="true" />
                    </span>
                    <span>Windows</span>
                  </span>
                  <span
                    className="text-[10.5px] font-bold text-[#52525B]"
                    style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                  >
                    Bientôt
                  </span>
                </button>

                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  className="flex items-center justify-between sm:flex-col sm:items-start gap-2 rounded-xl border-2 border-[#111111]/45 bg-white/80 px-3.5 py-3 text-left text-[#52525B] cursor-not-allowed opacity-80"
                >
                  <span className="inline-flex items-center gap-2 font-extrabold text-sm text-[#111111]">
                    <span className="w-8 h-8 rounded-lg border-2 border-[#111111]/60 bg-[#FFD43B]/80 inline-flex items-center justify-center shrink-0">
                      <Laptop className="w-4 h-4 text-[#111111]" aria-hidden="true" />
                    </span>
                    <span>Linux</span>
                  </span>
                  <span
                    className="text-[10.5px] font-bold text-[#52525B]"
                    style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                  >
                    Bientôt
                  </span>
                </button>

                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  className="flex items-center justify-between sm:flex-col sm:items-start gap-2 rounded-xl border-2 border-[#111111]/45 bg-white/80 px-3.5 py-3 text-left text-[#52525B] cursor-not-allowed opacity-80"
                >
                  <span className="inline-flex items-center gap-2 font-extrabold text-sm text-[#111111]">
                    <span className="w-8 h-8 rounded-lg border-2 border-[#111111]/60 bg-[#C4B5FD]/80 inline-flex items-center justify-center shrink-0">
                      <Smartphone className="w-4 h-4 text-[#111111]" aria-hidden="true" />
                    </span>
                    <span>Android</span>
                  </span>
                  <span
                    className="text-[10.5px] font-bold text-[#52525B]"
                    style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                  >
                    Bientôt
                  </span>
                </button>
              </div>

              <p className="text-xs text-[#3F3F46] leading-relaxed">
                K1 Studio est pensé pour ordinateur (Windows et Linux) ainsi que pour tablette
                Android en mode paysage. Les téléchargements seront activés dès la sortie officielle.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Ce que propose K1 Studio */}
      <section aria-labelledby="k1-features-title" className="space-y-4">
        <h2
          id="k1-features-title"
          className="text-2xl sm:text-3xl font-black text-[#111111]"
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
                className={`rounded-2xl border-[2.5px] border-[#111111] ${feature.bg} p-5 sm:p-6 shadow-[4px_4px_0_#111111] space-y-2`}
              >
                <Icon className={`w-6 h-6 ${feature.iconColor}`} aria-hidden="true" />
                <h3 className="text-base sm:text-lg font-extrabold text-[#111111]">
                  {feature.title}
                </h3>
                <p className="text-sm text-[#18181B] leading-relaxed">{feature.description}</p>
              </article>
            );
          })}
        </div>
      </section>

      {/* Dedicated Privacy & CGU Legal Strip (like Skouar) */}
      <section
        aria-labelledby="k1-legal-title"
        className="rounded-2xl border-[2.5px] border-[#111111] bg-[#FAF9F5] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[4px_4px_0_#111111]"
      >
        <div className="space-y-1">
          <h2 id="k1-legal-title" className="text-base font-extrabold text-[#111111]">
            Transparence &amp; politique de confidentialité de K1 Studio
          </h2>
          <p className="text-sm text-[#3F3F46]">
            Consultez la politique zéro collecte (micro, MIDI et projets traités 100 % en local sur
            votre appareil) ainsi que les conditions générales d’utilisation.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('confidentialite')}
            className="min-h-[44px] px-4 py-2 rounded-xl border-2 border-[#111111] bg-white text-xs font-extrabold text-[#111111] shadow-[3px_3px_0_#111111] hover:-translate-y-0.5 transition-transform cursor-pointer"
          >
            Politique de confidentialité
          </button>
          <button
            type="button"
            onClick={() => onNavigate('cgu')}
            className="min-h-[44px] px-4 py-2 rounded-xl border-2 border-[#111111] bg-white text-xs font-extrabold text-[#111111] shadow-[3px_3px_0_#111111] hover:-translate-y-0.5 transition-transform cursor-pointer"
          >
            CGU
          </button>
        </div>
      </section>

      {/* Support CTA */}
      <section className="rounded-2xl border-[2.5px] border-[#111111] bg-[#FFD43B] p-6 shadow-[4px_4px_0_#111111] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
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
    </div>
  );
}
