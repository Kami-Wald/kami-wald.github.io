import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Heart,
  Moon,
  Search,
  Shuffle,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import { RelatedProjects } from './RelatedProjects';
import type { SiteRoute } from './seo';

interface WaldyProjectPageProps {
  onNavigate: (route: SiteRoute) => void;
  onJumpToSupport: () => void;
}

const SAMPLE_GEMS = [
  { name: 'Kiwix', tag: 'Hors connexion' },
  { name: 'Pl@ntNet', tag: 'Nature' },
  { name: 'Bitwarden', tag: 'Vie privée' },
  { name: 'Merlin Bird ID', tag: 'Faune' },
  { name: 'PDF24', tag: 'Outils PDF' },
  { name: 'Framadate', tag: 'Libre' },
];

/** Official WaldyBox little fox head icon (vector artwork from waldybox.fr) */
export function WaldyFoxBadge({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <span
      className={`inline-flex items-center justify-center rounded-xl border-2 border-[#111111] bg-[#EDF5E1] p-1 shadow-[2px_2px_0_#111111] shrink-0 ${className}`}
      aria-hidden="true"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 -62 260 296"
        className="w-full h-full"
      >
        <g
          stroke="#173f34"
          strokeWidth="9"
          strokeLinejoin="round"
          strokeLinecap="round"
          fill="#173f34"
        >
          <path
            fill="#ea652c"
            d="M37 118L16 14Q67 31 90 61Q130 48 170 61Q206 22 244 14L223 119L245 148L159 212H101L15 148Z"
          />
          <path d="M41 43L63 92L78 77ZM219 43L197 92L182 77Z" />
          <path
            fill="#fffcdf"
            d="M23 145Q100 124 130 185Q160 124 237 145L162 208H98Z"
          />
          <ellipse cx="80" cy="126" rx="17" ry="18" fill="#fffcdf" />
          <ellipse cx="85" cy="126" rx="9" ry="14" />
          <circle cx="88" cy="121" r="3" stroke="none" fill="#fffcdf" />
          <ellipse cx="180" cy="126" rx="17" ry="18" fill="#fffcdf" />
          <ellipse cx="185" cy="126" rx="9" ry="14" />
          <circle cx="188" cy="121" r="3" stroke="none" fill="#fffcdf" />
          <path d="M115 164Q130 155 145 164L130 177Z" fill="#173f34" />
        </g>
      </svg>
    </span>
  );
}

/** Official WaldyBox little fox mascot holding his toolbox (vector artwork from waldybox.fr) */
export function WaldyFoxIllustration({ className = 'w-full h-auto' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 450 320"
      role="img"
      aria-label="Le petit renard mascotte de WaldyBox tenant sa boîte à outils dorée devant un soleil et des feuilles"
      className={className}
    >
      {/* Sunny foliage backdrop */}
      <g>
        <circle cx="230" cy="163" r="145" fill="#ffdf97" />
        <path
          d="M124 275Q68 254 57 143Q124 146 117 232Q78 209 28 218Q52 274 124 275M337 276Q418 258 424 175Q368 185 356 238Q384 160 353 119Q314 194 337 276"
          fill="#518369"
        />
        <g fill="#ffbe53" stroke="#173f34" strokeWidth="2.5">
          <path d="M65 46q4 27 26 29-22 4-26 30-4-26-26-30 22-2 26-29M394 77q4 23 23 25-19 4-23 23-5-19-23-23 18-2 23-25" />
        </g>
      </g>

      {/* Little fox mascot with his yellow toolbox */}
      <g transform="translate(108 8) scale(.9) rotate(-4 130 140)">
        <g stroke="#173f34" strokeWidth="5" strokeLinejoin="round" strokeLinecap="round">
          <path fill="#ea652c" d="M89 191Q32 218 35 289Q130 331 225 289Q228 218 171 191Z" />
          <path fill="#fffcdf" stroke="none" d="M76 200L130 269L184 200Z" />
        </g>
        <g
          stroke="#173f34"
          strokeWidth="5"
          strokeLinejoin="round"
          strokeLinecap="round"
          fill="#173f34"
        >
          <path
            fill="#ea652c"
            d="M37 118L16 14Q67 31 90 61Q130 48 170 61Q206 22 244 14L223 119L245 148L159 212H101L15 148Z"
          />
          <path d="M41 43L63 92L78 77ZM219 43L197 92L182 77Z" />
          <path
            fill="#fffcdf"
            d="M23 145Q100 124 130 185Q160 124 237 145L162 208H98Z"
          />
          <ellipse cx="80" cy="126" rx="17" ry="18" fill="#fffcdf" />
          <ellipse cx="85" cy="126" rx="9" ry="14" />
          <circle cx="88" cy="121" r="3" stroke="none" fill="#fffcdf" />
          <ellipse cx="180" cy="126" rx="17" ry="18" fill="#fffcdf" />
          <ellipse cx="185" cy="126" rx="9" ry="14" />
          <circle cx="188" cy="121" r="3" stroke="none" fill="#fffcdf" />
          <path d="M115 164Q130 155 145 164L130 177Z" fill="#173f34" />
        </g>
        <path
          d="M130 178v8m-14-2q14 14 28 0"
          fill="none"
          stroke="#173f34"
          strokeWidth="4"
          strokeLinecap="round"
        />
        {/* Golden toolbox prop */}
        <g
          transform="translate(15 66) scale(.885)"
          fill="none"
          stroke="#173f34"
          strokeWidth="5"
          strokeLinejoin="round"
          strokeLinecap="round"
        >
          <g stroke="#173f34" strokeWidth="5" strokeLinejoin="round" fill="#ffbe53">
            <rect x="9" y="198" width="242" height="75" rx="12" />
            <path d="M9 224H251" />
            <rect x="105" y="213" width="50" height="22" rx="4" fill="#fffcdf" />
            <path fill="none" strokeWidth="12" d="M99 199v-8q0-7 9-7h44q9 0 9 7v8" />
            <g fill="#ea652c">
              <rect x="34" y="181" width="39" height="37" rx="17" />
              <rect x="187" y="181" width="39" height="37" rx="17" />
            </g>
            <path d="M48 204v11m11-11v11m142-11v11m11-11v11" strokeWidth="3" />
            <path d="M36 250h30m-30 9h30m129-8h32" strokeLinecap="round" />
          </g>
        </g>
      </g>
    </svg>
  );
}

export function WaldyProjectPage({
  onNavigate,
  onJumpToSupport,
}: WaldyProjectPageProps) {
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

      {/* Main WaldyBox Hero Card */}
      <section
        aria-labelledby="waldy-page-title"
        className="rounded-3xl border-[3px] border-[var(--kw-border)] bg-[var(--kw-surface)] p-6 sm:p-10 shadow-[6px_6px_0_var(--kw-shadow)] space-y-7"
      >
        <div className="flex flex-wrap items-center gap-3">
          <span
            className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#111111] bg-[#D4F755] px-3 py-1 text-xs font-extrabold text-[#111111]"
            style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
          >
            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>EN LIGNE · 100 % TERMINÉ</span>
          </span>
          <p className="text-xs sm:text-sm font-bold text-[var(--kw-muted)]">
            Site web · Gratuit, sans pub, sans compte, sans traceur
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-4">
            <div className="flex items-center gap-3.5">
              <WaldyFoxBadge className="w-14 h-14 p-1.5" />
              <div>
                <h1
                  id="waldy-page-title"
                  className="text-4xl sm:text-5xl font-black tracking-tight text-[var(--kw-ink)] leading-[1.04]"
                  style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
                >
                  WaldyBox<span className="text-[#FF6B35]">.</span>
                </h1>
                <p
                  className="text-sm sm:text-base font-bold text-[var(--kw-muted)]"
                  style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                >
                  waldybox.fr
                </p>
              </div>
            </div>

            <p className="text-base sm:text-lg font-semibold text-[var(--kw-ink)] leading-relaxed">
              Des outils gratuits, des trouvailles originales et des jeux ! Une sélection
              indépendante en français imaginée et rassemblée par Kami Wald.
            </p>

            <p className="text-sm sm:text-base text-[var(--kw-body)] leading-relaxed">
              WaldyBox est un répertoire clair et sans bruit pour découvrir des logiciels,
              applications et pépites du web vraiment utiles — sans liens sponsorisés, sans
              publicité, avec une recherche instantanée, un filtre « Hors connexion » et un bouton
              « Surprends-moi » pour flâner au hasard.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <a
                href="https://waldybox.fr"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Ouvrir WaldyBox sur waldybox.fr (s’ouvre dans un nouvel onglet)"
                className="inline-flex items-center gap-2 min-h-[50px] px-6 py-3 rounded-xl border-[2.5px] border-[#111111] bg-[#FF6B35] text-sm sm:text-base font-extrabold text-[#111111] shadow-[4px_4px_0_var(--kw-shadow)] hover:-translate-y-0.5 active:translate-y-0 transition-transform"
              >
                <span>Visiter waldybox.fr</span>
                <ExternalLink className="w-4 h-4" aria-hidden="true" />
              </a>
            </div>
          </div>

          {/* Authentic Stylized WaldyBox Preview Window with the Real Fox Mascot */}
          <div className="lg:col-span-6">
            <div
              className="rounded-2xl border-[3px] border-[#111111] p-5 sm:p-6 shadow-[5px_5px_0_var(--kw-shadow)] space-y-4"
              style={{
                background: 'linear-gradient(125deg, #EEF2DF 0%, #E1EEE6 100%)',
              }}
            >
              {/* Mock Header */}
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#153F35]/20">
                <span className="inline-flex items-center gap-2 text-lg font-black tracking-tight text-[#153F35]">
                  <WaldyFoxBadge className="w-8 h-8" />
                  <span>WaldyBox</span>
                </span>
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  <span className="inline-flex items-center gap-1 rounded-lg border border-[#153F35]/30 bg-white px-2.5 py-1 text-[11px] font-bold text-[#153F35]">
                    <Shuffle className="w-3 h-3 text-[#AF421E]" />
                    <span>Surprends-moi</span>
                  </span>
                  <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-[#153F35]/30 bg-white text-[#153F35]">
                    <Moon className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>

              {/* Little Fox Mascot + Hero Greeting */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                <div className="sm:col-span-7 space-y-2.5">
                  <p className="text-xl font-extrabold tracking-tight text-[#153F35] leading-tight">
                    Dis WaldyBox, <span className="text-[#AF421E]">on trouve quoi ?</span>
                  </p>
                  <div
                    className="rounded-xl border-2 border-[#153F35]/35 bg-white px-3 py-2 flex items-center justify-between gap-2 text-[11.5px] text-[#4C645F]"
                    aria-hidden="true"
                  >
                    <span className="truncate">Un outil gratuit, un jeu…</span>
                    <span className="w-6 h-6 rounded-lg bg-[#174E40] text-white inline-flex items-center justify-center shrink-0">
                      <Search className="w-3 h-3" />
                    </span>
                  </div>
                </div>
                <div className="sm:col-span-5 flex justify-center">
                  <WaldyFoxIllustration className="w-40 sm:w-full max-w-[190px] h-auto drop-shadow-[0_4px_0_rgba(23,63,52,0.12)]" />
                </div>
              </div>

              {/* Sample Curated Gems */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1" aria-hidden="true">
                {SAMPLE_GEMS.map((gem) => (
                  <div
                    key={gem.name}
                    className="rounded-xl border border-[#153F35]/25 bg-white/95 px-3 py-2"
                  >
                    <p className="text-xs font-extrabold text-[#153F35] truncate">{gem.name}</p>
                    <p className="text-[10.5px] font-semibold text-[#AF421E] truncate">{gem.tag}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3 Pillars of WaldyBox */}
      <section aria-labelledby="waldy-pillars-title" className="space-y-4">
        <h2
          id="waldy-pillars-title"
          className="text-2xl sm:text-3xl font-black text-[var(--kw-ink)]"
          style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
        >
          Pourquoi visiter WaldyBox ?
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <article className="rounded-2xl border-[2.5px] border-[#111111] bg-[#D4F755] p-5 shadow-[4px_4px_0_var(--kw-shadow)] space-y-2">
            <Sparkles className="w-6 h-6 text-[#111111]" aria-hidden="true" />
            <h3 className="text-base font-extrabold text-[#111111]">
              Sélection indépendante en français
            </h3>
            <p className="text-sm text-[#18181B] leading-relaxed">
              Chaque outil, application, trouvaille originale ou jeu est présenté simplement en
              français, sans contenu sponsorisé ni classement biaisé.
            </p>
          </article>

          <article className="rounded-2xl border-[2.5px] border-[var(--kw-border)] bg-[var(--kw-surface)] p-5 shadow-[4px_4px_0_var(--kw-shadow)] space-y-2">
            <Shuffle className="w-6 h-6 text-[#FF6B35]" aria-hidden="true" />
            <h3 className="text-base font-extrabold text-[var(--kw-ink)]">
              Recherche rapide &amp; mode « Surprends-moi »
            </h3>
            <p className="text-sm text-[var(--kw-body)] leading-relaxed">
              Filtrez en un clic selon vos besoins (y compris les outils utilisables hors
              connexion) ou laissez le hasard vous faire découvrir une pépite.
            </p>
          </article>

          <article className="rounded-2xl border-[2.5px] border-[#111111] bg-[#C4B5FD] p-5 shadow-[4px_4px_0_var(--kw-shadow)] space-y-2">
            <WifiOff className="w-6 h-6 text-[#111111]" aria-hidden="true" />
            <h3 className="text-base font-extrabold text-[#111111]">
              Ultra-léger, mode nuit &amp; zéro traceur
            </h3>
            <p className="text-sm text-[#18181B] leading-relaxed">
              Conçu pour charger instantanément, lisible de jour comme de nuit, sans publicité, sans
              cookie publicitaire et sans compte à créer.
            </p>
          </article>
        </div>
      </section>

      {/* Support CTA */}
      <section className="rounded-2xl border-[2.5px] border-[#111111] bg-[#FFD43B] p-6 shadow-[4px_4px_0_var(--kw-shadow)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg font-extrabold text-[#111111]">
            WaldyBox vous a fait découvrir une pépite ?
          </h2>
          <p className="text-sm text-[#18181B]">
            Le site est 100 % gratuit et sans pub. Un petit don libre aide directement à continuer
            d’enrichir le répertoire et les prochains projets !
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
      <RelatedProjects currentRoute="waldy" onNavigate={onNavigate} />
    </div>
  );
}
