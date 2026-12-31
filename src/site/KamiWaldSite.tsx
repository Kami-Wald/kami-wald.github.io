import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  CheckCircle2,
  ChevronDown,
  Coffee,
  Disc3,
  ExternalLink,
  Gamepad2,
  Globe,
  Heart,
  Mail,
  Menu,
  Moon,
  PawPrint,
  Play,
  Rocket,
  ShieldCheck,
  Sparkles,
  Sun,
  WifiOff,
  X,
} from 'lucide-react';
import { AgoutiProjectPage } from './AgoutiProjectPage';
import { ArvorProjectPage } from './ArvorProjectPage';
import { K1StudioProjectPage } from './K1StudioProjectPage';
import { HeroMascotIllustration, KamiWaldLogo } from './KamiWaldBranding';
import { LegalPages } from './LegalPages';
import { LugdunumProjectPage } from './LugdunumProjectPage';
import { applySiteSeo, type SiteRoute } from './seo';
import { SKOUAR_TOOLS_CATALOG } from './skouarCatalog';
import { SkouarProjectPage } from './SkouarProjectPage';
import { VolVersPlutonProjectPage } from './VolVersPlutonProjectPage';
import {
  WaldyFoxBadge,
  WaldyFoxIllustration,
  WaldyProjectPage,
} from './WaldyProjectPage';

type ProjectCategoryFilter = 'all' | 'online' | 'apps' | 'games';

const KOFI_URL = 'https://ko-fi.com/kamiwald';

const PROJECT_ROUTES: SiteRoute[] = [
  'waldy',
  'vol-vers-pluton',
  'agouti',
  'k1-studio',
  'lugdunum',
  'arvor',
  'skouar',
];

const CREATIONS_MENU_GROUPS = [
  {
    label: 'En ligne',
    items: [
      {
        id: 'waldy' as const,
        name: 'WaldyBox',
        meta: 'waldybox.fr · 100 % terminé',
        badgeBg: 'bg-[#D4F755]',
      },
      {
        id: 'vol-vers-pluton' as const,
        name: 'Le Vol vers Pluton',
        meta: 'Jeu pixel-art · Jouable ici',
        badgeBg: 'bg-[#D4F755]',
      },
    ],
  },
  {
    label: 'Applications',
    items: [
      {
        id: 'agouti' as const,
        name: 'Agouti',
        meta: 'Carnet animaux · En finalisation',
        badgeBg: 'bg-[#FFD43B]',
      },
      {
        id: 'k1-studio' as const,
        name: 'K1 Studio',
        meta: 'Looper musical · En finalisation',
        badgeBg: 'bg-[#FFD43B]',
      },
      {
        id: 'skouar' as const,
        name: 'Skouar',
        meta: 'Suite d’outils · En développement',
        badgeBg: 'bg-[#FAF9F5]',
      },
    ],
  },
  {
    label: 'Jeux en cours',
    items: [
      {
        id: 'lugdunum' as const,
        name: 'Lugdunum',
        meta: 'Aventure pixel-art · En cours',
        badgeBg: 'bg-[#C4B5FD]',
      },
      {
        id: 'arvor' as const,
        name: 'Arvor',
        meta: 'Exploration 3D · En cours',
        badgeBg: 'bg-[#C4B5FD]',
      },
    ],
  },
] as const;

const FILTER_OPTIONS: { id: ProjectCategoryFilter; label: string; count: number }[] = [
  { id: 'all', label: 'Tout voir', count: 7 },
  { id: 'online', label: 'En ligne', count: 2 },
  { id: 'apps', label: 'Applications', count: 3 },
  { id: 'games', label: 'Jeux', count: 3 },
];

const RELEASE_ALERT_MAILTO =
  'mailto:contact@kamiwald.fr?subject=' +
  encodeURIComponent('Me prévenir des prochaines sorties Kami Wald') +
  '&body=' +
  encodeURIComponent(
    'Bonjour Kami Wald,\n\nJe souhaite recevoir un petit e-mail lorsque vos prochaines applications ou jeux sortiront.\n\nMerci !'
  );

function parseRouteFromHash(): SiteRoute {
  const hash = window.location.hash.replace(/^#\/?/, '').toLowerCase();
  if (hash === 'waldy' || hash === 'waldybox') return 'waldy';
  if (hash === 'vol-vers-pluton' || hash === 'pluton' || hash === 'levolverspluton') {
    return 'vol-vers-pluton';
  }
  if (hash === 'agouti') return 'agouti';
  if (hash === 'k1-studio' || hash === 'k1studio' || hash === 'k1') return 'k1-studio';
  if (hash === 'skouar') return 'skouar';
  if (hash === 'lugdunum') return 'lugdunum';
  if (hash === 'arvor') return 'arvor';
  if (hash === 'confidentialite' || hash === 'skouar/confidentialite') return 'confidentialite';
  if (hash === 'cgu') return 'cgu';
  if (hash === 'mentions' || hash === 'contact') return 'mentions';
  return 'home';
}

function getInitialDarkMode(): boolean {
  if (typeof document === 'undefined') return false;
  return document.documentElement.classList.contains('dark');
}

export function KamiWaldSite() {
  const [route, setRoute] = useState<SiteRoute>(() => parseRouteFromHash());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [creationsMenuOpen, setCreationsMenuOpen] = useState(false);
  const [activeFilter, setActiveFilter] = useState<ProjectCategoryFilter>('all');
  const [isDark, setIsDark] = useState<boolean>(() => getInitialDarkMode());

  const supportSectionRef = useRef<HTMLElement | null>(null);
  const pactSectionRef = useRef<HTMLElement | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  const previewSkouarApps = useMemo(() => SKOUAR_TOOLS_CATALOG.slice(0, 4), []);
  const isProjectRoute = PROJECT_ROUTES.includes(route);

  useEffect(() => {
    applySiteSeo(route);
  }, [route]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem('kamiwald-theme', isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage errors in private contexts
    }
    const themeColorMeta = document.querySelector('meta[name="theme-color"]');
    if (themeColorMeta) {
      themeColorMeta.setAttribute('content', isDark ? '#131318' : '#FAF9F5');
    }
  }, [isDark]);

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseRouteFromHash());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen && !creationsMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        setCreationsMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen, creationsMenuOpen]);

  useEffect(() => {
    if (!creationsMenuOpen) return;
    const onClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setCreationsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [creationsMenuOpen]);

  const navigate = (nextRoute: SiteRoute) => {
    setRoute(nextRoute);
    setMobileMenuOpen(false);
    setCreationsMenuOpen(false);
    const nextHash =
      nextRoute === 'home' ? '' : nextRoute === 'waldy' ? '#waldybox' : `#${nextRoute}`;
    if (window.location.hash !== nextHash) {
      window.history.pushState(null, '', nextHash || window.location.pathname);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
    window.requestAnimationFrame(() => {
      mainRef.current?.focus({ preventScroll: true });
    });
  };

  const jumpToSupport = () => {
    setMobileMenuOpen(false);
    setCreationsMenuOpen(false);
    if (route !== 'home') {
      setRoute('home');
      window.history.pushState(null, '', '#soutenir');
      window.setTimeout(() => {
        supportSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } else {
      supportSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const jumpToPact = () => {
    setMobileMenuOpen(false);
    setCreationsMenuOpen(false);
    if (route !== 'home') {
      setRoute('home');
      window.history.pushState(null, '', '#pacte');
      window.setTimeout(() => {
        pactSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } else {
      pactSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const showWaldy = activeFilter === 'all' || activeFilter === 'online';
  const showPluton =
    activeFilter === 'all' || activeFilter === 'online' || activeFilter === 'games';
  const showApps = activeFilter === 'all' || activeFilter === 'apps';
  const showGames = activeFilter === 'all' || activeFilter === 'games';
  const showUpcoming = activeFilter === 'all';

  return (
    <div className="min-h-screen flex flex-col kw-canvas-bg text-[var(--kw-ink)]">
      {/* Accessible Keyboard Skip Link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:border-2 focus:border-[#111111] focus:bg-[#D4F755] focus:px-4 focus:py-2.5 focus:text-sm focus:font-extrabold focus:text-[#111111] focus:shadow-[3px_3px_0_#111111]"
      >
        Aller au contenu principal
      </a>

      {/* Sticky Pop Tactile Header (Scalable 4-entry Nav + Dark Mode Toggle) */}
      <header
        className="sticky top-0 z-30 border-b-[2.5px] border-[var(--kw-border)] backdrop-blur-sm"
        style={{ backgroundColor: 'var(--kw-header-bg)' }}
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => navigate('home')}
            aria-label="Kami Wald — Retour à l’accueil"
            className="text-left rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FF6B35] cursor-pointer"
          >
            <KamiWaldLogo />
          </button>

          {/* Desktop Navigation + Dark Mode Toggle */}
          <div className="hidden md:flex items-center gap-2">
            <nav aria-label="Navigation principale" className="flex items-center gap-1.5">
              <button
                type="button"
                aria-current={route === 'home' ? 'page' : undefined}
                onClick={() => navigate('home')}
                className={`min-h-[42px] px-3.5 py-2 rounded-xl text-sm font-extrabold transition-all cursor-pointer border-2 whitespace-nowrap ${
                  route === 'home'
                    ? 'border-[#111111] bg-[#D4F755] text-[#111111] shadow-[2px_2px_0_var(--kw-shadow)]'
                    : 'border-transparent text-[var(--kw-body)] hover:border-[var(--kw-border)] hover:bg-[var(--kw-surface)]'
                }`}
              >
                Accueil
              </button>

              {/* Scalable Creations Dropdown */}
              <div className="relative" ref={dropdownRef}>
                <button
                  type="button"
                  onClick={() => setCreationsMenuOpen((prev) => !prev)}
                  aria-expanded={creationsMenuOpen}
                  aria-haspopup="menu"
                  aria-controls="creations-dropdown-menu"
                  className={`inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 rounded-xl text-sm font-extrabold transition-all cursor-pointer border-2 whitespace-nowrap ${
                    isProjectRoute || creationsMenuOpen
                      ? 'border-[#111111] bg-[#D4F755] text-[#111111] shadow-[2px_2px_0_var(--kw-shadow)]'
                      : 'border-transparent text-[var(--kw-body)] hover:border-[var(--kw-border)] hover:bg-[var(--kw-surface)]'
                  }`}
                >
                  <span>Créations</span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform ${creationsMenuOpen ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </button>

                {creationsMenuOpen && (
                  <div
                    id="creations-dropdown-menu"
                    role="menu"
                    aria-label="Liste des créations Kami Wald"
                    className="absolute right-0 mt-2 w-80 rounded-2xl border-[2.5px] border-[var(--kw-border)] bg-[var(--kw-surface)] p-3 shadow-[6px_6px_0_var(--kw-shadow)] space-y-3"
                  >
                    {CREATIONS_MENU_GROUPS.map((group) => (
                      <div key={group.label} className="space-y-1">
                        <p
                          className="px-2.5 pt-1 text-[10.5px] font-extrabold uppercase tracking-wider text-[var(--kw-muted)]"
                          style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                        >
                          {group.label}
                        </p>
                        {group.items.map((item) => {
                          const active = route === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              role="menuitem"
                              onClick={() => navigate(item.id)}
                              className={`w-full text-left px-3 py-2 rounded-xl border-2 transition-all cursor-pointer flex items-center justify-between gap-2 ${
                                active
                                  ? 'border-[#111111] bg-[#D4F755] text-[#111111] shadow-[2px_2px_0_#111111]'
                                  : 'border-transparent hover:border-[var(--kw-border)] hover:bg-[var(--kw-surface-alt)] text-[var(--kw-ink)]'
                              }`}
                            >
                              <span className="min-w-0">
                                <span className="block text-sm font-extrabold leading-tight">
                                  {item.name}
                                </span>
                                <span
                                  className={`block text-[11px] font-medium truncate ${
                                    active ? 'text-[#18181B]' : 'text-[var(--kw-muted)]'
                                  }`}
                                >
                                  {item.meta}
                                </span>
                              </span>
                              <span
                                className={`w-2.5 h-2.5 rounded-full border border-[#111111] shrink-0 ${item.badgeBg}`}
                                aria-hidden="true"
                              />
                            </button>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={jumpToPact}
                className="min-h-[42px] px-3.5 py-2 rounded-xl text-sm font-extrabold transition-all cursor-pointer border-2 border-transparent text-[var(--kw-body)] hover:border-[var(--kw-border)] hover:bg-[var(--kw-surface)] whitespace-nowrap"
              >
                Le pacte
              </button>

              <button
                type="button"
                aria-current={route === 'mentions' ? 'page' : undefined}
                onClick={() => navigate('mentions')}
                className={`min-h-[42px] px-3.5 py-2 rounded-xl text-sm font-extrabold transition-all cursor-pointer border-2 whitespace-nowrap ${
                  route === 'mentions'
                    ? 'border-[#111111] bg-[#D4F755] text-[#111111] shadow-[2px_2px_0_var(--kw-shadow)]'
                    : 'border-transparent text-[var(--kw-body)] hover:border-[var(--kw-border)] hover:bg-[var(--kw-surface)]'
                }`}
              >
                Contact
              </button>
            </nav>

            {/* Dark Mode Toggle (Desktop) */}
            <button
              type="button"
              onClick={() => setIsDark((prev) => !prev)}
              aria-pressed={isDark}
              aria-label={isDark ? 'Passer en mode clair' : 'Passer en mode nuit'}
              title={isDark ? 'Mode clair' : 'Mode nuit'}
              className="inline-flex items-center justify-center w-10 h-10 rounded-xl border-2 border-[var(--kw-border)] bg-[var(--kw-surface)] text-[var(--kw-ink)] shadow-[2px_2px_0_var(--kw-shadow)] hover:bg-[#FFD43B] hover:text-[#111111] hover:border-[#111111] transition-colors cursor-pointer"
            >
              {isDark ? (
                <Sun className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>

          {/* Mobile Controls: Dark Mode + Hamburger */}
          <div className="md:hidden flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsDark((prev) => !prev)}
              aria-pressed={isDark}
              aria-label={isDark ? 'Passer en mode clair' : 'Passer en mode nuit'}
              className="inline-flex items-center justify-center w-11 h-11 rounded-xl border-2 border-[var(--kw-border)] bg-[var(--kw-surface)] text-[var(--kw-ink)] shadow-[3px_3px_0_var(--kw-shadow)] cursor-pointer"
            >
              {isDark ? (
                <Sun className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Moon className="w-5 h-5" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-panel"
              aria-label={mobileMenuOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
              className="inline-flex items-center justify-center w-11 h-11 rounded-xl border-2 border-[var(--kw-border)] bg-[var(--kw-surface)] text-[var(--kw-ink)] shadow-[3px_3px_0_var(--kw-shadow)] cursor-pointer"
            >
              {mobileMenuOpen ? (
                <X className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Menu className="w-5 h-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Grouped Mobile Drawer */}
        {mobileMenuOpen && (
          <nav
            id="mobile-nav-panel"
            aria-label="Navigation mobile"
            className="md:hidden border-t-2 border-[var(--kw-border)] bg-[var(--kw-bg)] px-4 py-4 space-y-4 max-h-[82vh] overflow-y-auto"
          >
            <button
              type="button"
              aria-current={route === 'home' ? 'page' : undefined}
              onClick={() => navigate('home')}
              className={`w-full text-left min-h-[44px] px-4 py-2.5 rounded-xl border-2 text-sm font-extrabold cursor-pointer ${
                route === 'home'
                  ? 'border-[#111111] bg-[#D4F755] text-[#111111] shadow-[2px_2px_0_#111111]'
                  : 'border-[var(--kw-border)] bg-[var(--kw-surface)] text-[var(--kw-ink)]'
              }`}
            >
              Accueil
            </button>

            {CREATIONS_MENU_GROUPS.map((group) => (
              <div key={group.label} className="space-y-1.5">
                <p
                  className="px-1 text-[11px] font-extrabold uppercase tracking-wider text-[var(--kw-muted)]"
                  style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                >
                  {group.label}
                </p>
                {group.items.map((item) => {
                  const active = route === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-current={active ? 'page' : undefined}
                      onClick={() => navigate(item.id)}
                      className={`w-full text-left min-h-[44px] px-4 py-2.5 rounded-xl border-2 text-sm font-extrabold cursor-pointer flex items-center justify-between gap-2 ${
                        active
                          ? 'border-[#111111] bg-[#D4F755] text-[#111111] shadow-[2px_2px_0_#111111]'
                          : 'border-[var(--kw-border)] bg-[var(--kw-surface)] text-[var(--kw-ink)]'
                      }`}
                    >
                      <span>{item.name}</span>
                      <span
                        className={`text-[11px] font-semibold ${
                          active ? 'text-[#18181B]' : 'text-[var(--kw-muted)]'
                        }`}
                      >
                        {item.meta.split(' · ')[1] ?? item.meta}
                      </span>
                    </button>
                  );
                })}
              </div>
            ))}

            <div className="space-y-1.5 pt-1 border-t border-[var(--kw-divider)]">
              <button
                type="button"
                onClick={jumpToPact}
                className="w-full text-left min-h-[44px] px-4 py-2.5 rounded-xl border-2 border-[var(--kw-border)] bg-[var(--kw-surface)] text-sm font-extrabold text-[var(--kw-ink)] cursor-pointer"
              >
                Le pacte Kami Wald
              </button>
              <button
                type="button"
                onClick={() => navigate('mentions')}
                className="w-full text-left min-h-[44px] px-4 py-2.5 rounded-xl border-2 border-[var(--kw-border)] bg-[var(--kw-surface)] text-sm font-extrabold text-[var(--kw-ink)] cursor-pointer"
              >
                Mentions légales &amp; Contact
              </button>
              <button
                type="button"
                onClick={jumpToSupport}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] px-4 py-2.5 rounded-xl border-2 border-[#111111] bg-[#FFD43B] text-sm font-extrabold text-[#111111] shadow-[3px_3px_0_var(--kw-shadow)] cursor-pointer"
              >
                <Heart className="w-4 h-4 text-[#FF6B35] fill-[#FF6B35]" aria-hidden="true" />
                <span>Faire un don libre à la créatrice</span>
              </button>
            </div>
          </nav>
        )}
      </header>

      {/* Main Content */}
      <main
        id="main-content"
        ref={mainRef}
        tabIndex={-1}
        className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 lg:py-14 focus:outline-none"
      >
        {route === 'home' && (
          <div className="space-y-14 sm:space-y-18">
            {/* HERO SECTION */}
            <section
              aria-labelledby="hero-title"
              className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center"
            >
              <div className="lg:col-span-7 space-y-6">
                {/* Tactile Commitment Tag */}
                <p
                  className="inline-flex flex-wrap items-center gap-2 rounded-xl border-2 border-[#111111] bg-[#FFD43B] px-3.5 py-1.5 text-xs font-extrabold text-[#111111] shadow-[3px_3px_0_var(--kw-shadow)] -rotate-1"
                  style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                >
                  <span>100 % GRATUIT</span>
                  <span aria-hidden="true">·</span>
                  <span>SANS PUB</span>
                  <span aria-hidden="true">·</span>
                  <span>SANS COMPTE</span>
                  <span aria-hidden="true">·</span>
                  <span>SANS TRACEUR</span>
                </p>

                <h1
                  id="hero-title"
                  className="text-4xl sm:text-5xl lg:text-[56px] font-black tracking-tight text-[var(--kw-ink)] leading-[1.06]"
                  style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
                >
                  Des applis sympas, gratuites et{' '}
                  <span className="inline-block rounded-xl bg-[#D4F755] text-[#111111] px-2.5 py-0.5 border-2 border-[#111111] -rotate-1">
                    sans prise de tête.
                  </span>
                </h1>

                <p className="text-base sm:text-lg text-[var(--kw-body)] leading-relaxed max-w-2xl">
                  Bienvenue dans l’atelier indépendant de <strong>Kami Wald</strong> : des logiciels
                  locaux, des jeux et des applications web pensés pour être utiles, chaleureux et
                  respectueux de votre tranquillité.
                </p>

                <div className="flex flex-wrap items-center gap-3.5 pt-1">
                  <button
                    type="button"
                    onClick={() => navigate('waldy')}
                    className="inline-flex items-center gap-2 min-h-[50px] px-6 py-3 rounded-xl border-[2.5px] border-[#111111] bg-[#FF6B35] text-sm sm:text-base font-extrabold text-[#111111] shadow-[4px_4px_0_var(--kw-shadow)] hover:-translate-y-0.5 active:translate-y-0 transition-transform cursor-pointer"
                  >
                    <span>Découvrir WaldyBox</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={jumpToSupport}
                    className="inline-flex items-center gap-2 min-h-[50px] px-5 py-3 rounded-xl border-[2.5px] border-[var(--kw-border)] bg-[var(--kw-surface)] text-sm sm:text-base font-extrabold text-[var(--kw-ink)] shadow-[4px_4px_0_var(--kw-shadow)] hover:-translate-y-0.5 active:translate-y-0 transition-transform cursor-pointer"
                  >
                    <Heart className="w-4 h-4 text-[#FF6B35] fill-[#FF6B35]" aria-hidden="true" />
                    <span>Faire un don libre</span>
                  </button>
                </div>
              </div>

              <div className="lg:col-span-5">
                <HeroMascotIllustration />
              </div>
            </section>

            {/* PROJECTS BENTO SHOWCASE WITH INTERACTIVE FILTERS */}
            <section aria-labelledby="projects-title" className="space-y-6">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div className="space-y-1">
                  <p
                    className="text-xs font-extrabold uppercase tracking-wider text-[var(--kw-accent-text)]"
                    style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                  >
                    Projets &amp; créations
                  </p>
                  <h2
                    id="projects-title"
                    className="text-3xl sm:text-4xl font-black text-[var(--kw-ink)]"
                    style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
                  >
                    Ce qui sort de l’atelier
                  </h2>
                </div>

                {/* Category Filter Bar */}
                <div
                  role="group"
                  aria-label="Filtrer les créations par catégorie"
                  className="flex flex-wrap items-center gap-2"
                >
                  {FILTER_OPTIONS.map((opt) => {
                    const active = activeFilter === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setActiveFilter(opt.id)}
                        className={`inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-xl border-2 text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
                          active
                            ? 'border-[#111111] bg-[#D4F755] text-[#111111] shadow-[3px_3px_0_var(--kw-shadow)]'
                            : 'border-[var(--kw-border)] bg-[var(--kw-surface)] text-[var(--kw-body)] hover:bg-[var(--kw-surface-alt)]'
                        }`}
                      >
                        <span>{opt.label}</span>
                        <span
                          className={`text-[11px] font-bold px-1.5 py-0.5 rounded-md ${
                            active
                              ? 'bg-[#111111] text-[#D4F755]'
                              : 'bg-[var(--kw-surface-alt)] text-[var(--kw-muted)]'
                          }`}
                          style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                        >
                          {opt.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Balanced Bento Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
                {/* TILE 1: WALDYBOX (Flagship wide card, 100% finished & live!) */}
                {showWaldy && (
                  <article className="lg:col-span-12 rounded-3xl border-[3px] border-[var(--kw-border)] bg-[var(--kw-surface)] p-6 sm:p-8 shadow-[6px_6px_0_var(--kw-shadow)] grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
                    {/* Clickable Visual WaldyBox Preview Block with Official Fox Mascot */}
                    <button
                      type="button"
                      onClick={() => navigate('waldy')}
                      aria-label="Ouvrir la fiche WaldyBox"
                      className="group lg:col-span-5 text-left rounded-2xl border-2 border-[#111111] p-5 space-y-4 hover:-translate-y-0.5 transition-transform cursor-pointer"
                      style={{
                        background: 'linear-gradient(125deg, #EEF2DF 0%, #E1EEE6 100%)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2 text-lg font-black tracking-tight text-[#153F35]">
                          <WaldyFoxBadge className="w-8 h-8" />
                          <span>WaldyBox</span>
                        </span>
                        <span
                          className="rounded-md border-[1.5px] border-[#153F35] bg-white/95 px-2.5 py-0.5 text-[11px] font-bold text-[#153F35]"
                          style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                        >
                          waldybox.fr
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <p className="text-sm sm:text-base font-extrabold text-[#153F35] leading-snug">
                          Dis WaldyBox…{' '}
                          <span className="text-[#AF421E]">des pépites gratuites en français !</span>
                        </p>
                        <WaldyFoxIllustration className="w-28 sm:w-32 h-auto shrink-0 transition-transform group-hover:scale-105" />
                      </div>

                      <div className="grid grid-cols-3 gap-2" aria-hidden="true">
                        <div className="rounded-lg border-[1.5px] border-[#153F35]/35 bg-white px-2.5 py-2 text-[11px] font-extrabold text-[#153F35] text-center">
                          Outils gratuits
                        </div>
                        <div className="rounded-lg border-[1.5px] border-[#153F35]/35 bg-white px-2.5 py-2 text-[11px] font-extrabold text-[#AF421E] text-center">
                          Trouvailles
                        </div>
                        <div className="rounded-lg border-[1.5px] border-[#153F35]/35 bg-white px-2.5 py-2 text-[11px] font-extrabold text-[#153F35] text-center">
                          Jeux web
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span
                          className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#111111] bg-[#D4F755] px-2.5 py-1 text-[11px] font-extrabold text-[#111111]"
                          style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>EN LIGNE · 100 % TERMINÉ</span>
                        </span>
                        <span className="text-xs font-bold text-[#153F35]">Site web</span>
                      </div>
                    </button>

                    {/* WaldyBox Copy & CTAs */}
                    <div className="lg:col-span-7 space-y-4">
                      <span
                        className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--kw-accent-text)]"
                        style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                      >
                        <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>01 · Répertoire indépendant en ligne</span>
                      </span>

                      <h3
                        className="text-3xl sm:text-4xl font-black text-[var(--kw-ink)]"
                        style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
                      >
                        <button
                          type="button"
                          onClick={() => navigate('waldy')}
                          className="text-left hover:text-[var(--kw-accent-text)] transition-colors cursor-pointer"
                        >
                          WaldyBox<span className="text-[#FF6B35]">.</span>{' '}
                          <span className="text-lg sm:text-xl font-bold text-[var(--kw-muted)]">
                            (waldybox.fr)
                          </span>
                        </button>
                      </h3>

                      <p className="text-sm sm:text-base text-[var(--kw-body)] leading-relaxed">
                        Des outils gratuits, des trouvailles originales et des jeux ! Une sélection
                        indépendante en français imaginée par Kami Wald — rapide, sans pub ni traceur,
                        avec recherche instantanée, filtre hors connexion et bouton « Surprends-moi ».
                      </p>

                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        <a
                          href="https://waldybox.fr"
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="Visiter WaldyBox sur waldybox.fr (s’ouvre dans un nouvel onglet)"
                          className="inline-flex items-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl border-2 border-[#111111] bg-[#111111] text-sm font-extrabold text-[#FAF9F5] shadow-[3px_3px_0_#D4F755] hover:-translate-y-0.5 active:translate-y-0 transition-transform"
                        >
                          <span>Visiter waldybox.fr</span>
                          <ExternalLink className="w-4 h-4 text-[#D4F755]" aria-hidden="true" />
                        </a>

                        <button
                          type="button"
                          onClick={() => navigate('waldy')}
                          className="inline-flex items-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl border-2 border-[var(--kw-border)] bg-[var(--kw-surface-alt)] text-sm font-extrabold text-[var(--kw-ink)] shadow-[3px_3px_0_var(--kw-shadow)] hover:bg-[#D4F755] hover:text-[#111111] hover:border-[#111111] hover:-translate-y-0.5 active:translate-y-0 transition-all cursor-pointer"
                        >
                          <span>Voir la fiche WaldyBox</span>
                          <ArrowRight className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </article>
                )}

                {/* TILE 2: LE VOL VERS PLUTON (Finalisé & jouable directement sur sa page!) */}
                {showPluton && (
                  <article className="lg:col-span-12 rounded-3xl border-[3px] border-[var(--kw-border)] bg-[var(--kw-surface)] p-6 sm:p-8 shadow-[6px_6px_0_var(--kw-shadow)] grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
                    {/* Clickable Pixel-Art Artwork */}
                    <button
                      type="button"
                      onClick={() => navigate('vol-vers-pluton')}
                      aria-label="Jouer au Vol vers Pluton"
                      className="group lg:col-span-5 block w-full rounded-2xl border-2 border-[#111111] overflow-hidden aspect-[16/9] bg-[#0E0B24] shadow-[4px_4px_0_var(--kw-shadow)] cursor-pointer relative"
                    >
                      <img
                        src={`${import.meta.env.BASE_URL}assets/aistudio/pluton_4765ca0b.webp`}
                        alt="Illustration pixel-art du jeu Le Vol vers Pluton : un astronaute, un dinosaure à jetpack et une licorne volant vers Pluton"
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                      <span
                        className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-lg border-2 border-[#111111] bg-[#D4F755] px-2.5 py-1 text-[11px] font-extrabold text-[#111111] shadow-[2px_2px_0_#111111]"
                        style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>FINALISÉ · JOUABLE ICI</span>
                      </span>
                    </button>

                    {/* Le Vol vers Pluton Copy & Play CTA */}
                    <div className="lg:col-span-7 space-y-4">
                      <span
                        className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--kw-accent-text)]"
                        style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                      >
                        <Rocket className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>02 · Jeu d’arcade poétique 16-bit</span>
                      </span>

                      <h3
                        className="text-3xl sm:text-4xl font-black text-[var(--kw-ink)] leading-tight"
                        style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
                      >
                        <button
                          type="button"
                          onClick={() => navigate('vol-vers-pluton')}
                          className="text-left hover:text-[var(--kw-accent-text)] transition-colors cursor-pointer"
                        >
                          Le Vol vers <span className="text-[#FF6B35]">Pluton</span>
                        </button>
                      </h3>

                      <p className="text-sm sm:text-base text-[var(--kw-body)] leading-relaxed">
                        Un jeu d’esquive et de collecte en pixel-art, bienveillant et accessible,
                        autour des symboles geek et de la neuroatypie : choisissez l’Astronaute, le
                        Dinosaure ou la Licorne et traversez 6 chapitres musicaux jusqu’à Pluton —
                        directement dans votre navigateur !
                      </p>

                      <p className="text-xs font-bold text-[var(--kw-muted)]">
                        Ordinateur, tablette &amp; mobile · Mode plein écran · 100 % gratuit &amp;
                        sans pub
                      </p>

                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        <button
                          type="button"
                          onClick={() => navigate('vol-vers-pluton')}
                          className="inline-flex items-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl border-2 border-[#111111] bg-[#FF6B35] text-sm font-extrabold text-[#111111] shadow-[3px_3px_0_var(--kw-shadow)] hover:-translate-y-0.5 active:translate-y-0 transition-transform cursor-pointer"
                        >
                          <Play className="w-4 h-4 fill-[#111111]" aria-hidden="true" />
                          <span>Jouer au Vol vers Pluton</span>
                        </button>
                      </div>
                    </div>
                  </article>
                )}

                {/* TILE 3: AGOUTI (2-col balanced with K1 Studio) */}
                {showApps && (
                  <article className="lg:col-span-6 rounded-3xl border-[3px] border-[var(--kw-border)] bg-[var(--kw-surface)] p-6 sm:p-7 shadow-[6px_6px_0_var(--kw-shadow)] flex flex-col justify-between gap-5">
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#111111] bg-[#FFD43B] px-2.5 py-1 text-[11px] font-extrabold text-[#111111]"
                          style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                        >
                          <PawPrint className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>03 · EN FINALISATION</span>
                        </span>
                        <span className="text-xs font-bold text-[var(--kw-muted)]">
                          Carnet animaux · 100 % hors ligne
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => navigate('agouti')}
                        aria-label="Découvrir Agouti — Carnet de mes compagnons"
                        className="group block w-full rounded-2xl border-2 border-[var(--kw-border)] overflow-hidden aspect-[16/9] bg-[#F7F3EA] cursor-pointer"
                      >
                        <img
                          src={`${import.meta.env.BASE_URL}assets/aistudio/agouti_app_84227822.webp`}
                          alt="Aperçu de l’application Agouti montrant le suivi de Mochi le lapin bélier, Luna le chat et Pistache la tortue d’Hermann"
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      </button>

                      <h3
                        className="text-2xl sm:text-3xl font-black text-[var(--kw-ink)] leading-tight"
                        style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
                      >
                        <button
                          type="button"
                          onClick={() => navigate('agouti')}
                          className="text-left hover:text-[var(--kw-accent-text)] transition-colors cursor-pointer"
                        >
                          Agouti : <span className="text-[#FF6B35]">Carnet de mes compagnons</span>
                        </button>
                      </h3>

                      <p className="text-sm sm:text-base text-[var(--kw-body)] leading-relaxed">
                        Le suivi quotidien, médical et d’urgence pour chiens, chats et NAC (11
                        espèces) : courbes de poids, mode Consultation vétérinaire, fiches de garde,
                        budget et PDF prêts à imprimer.
                      </p>
                    </div>

                    <div className="space-y-3 pt-1">
                      <p className="text-xs font-bold text-[var(--kw-muted)]">
                        Windows, Linux &amp; Android · Bientôt téléchargeable
                      </p>
                      <button
                        type="button"
                        onClick={() => navigate('agouti')}
                        className="inline-flex items-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl border-2 border-[var(--kw-border)] bg-[var(--kw-surface-alt)] text-sm font-extrabold text-[var(--kw-ink)] shadow-[3px_3px_0_var(--kw-shadow)] hover:bg-[#D4F755] hover:text-[#111111] hover:border-[#111111] hover:-translate-y-0.5 active:translate-y-0 transition-all cursor-pointer"
                      >
                        <span>Voir la page Agouti</span>
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </article>
                )}

                {/* TILE 3: K1 STUDIO (2-col balanced with Agouti!) */}
                {showApps && (
                  <article className="lg:col-span-6 rounded-3xl border-[3px] border-[var(--kw-border)] bg-[var(--kw-surface)] p-6 sm:p-7 shadow-[6px_6px_0_var(--kw-shadow)] flex flex-col justify-between gap-5">
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#111111] bg-[#FFD43B] px-2.5 py-1 text-[11px] font-extrabold text-[#111111]"
                          style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                        >
                          <Disc3 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>04 · EN FINALISATION</span>
                        </span>
                        <span className="text-xs font-bold text-[var(--kw-muted)]">
                          Studio musical · 100 % hors ligne
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => navigate('k1-studio')}
                        aria-label="Découvrir K1 Studio : Le looper créatif"
                        className="group block w-full rounded-2xl border-2 border-[var(--kw-border)] overflow-hidden aspect-[16/9] bg-[#111317] cursor-pointer"
                      >
                        <img
                          src={`${import.meta.env.BASE_URL}assets/aistudio/k1_7a637828.webp`}
                          alt="Aperçu de K1 Studio : looper 5 pistes lumineux, boîte à rythmes, console de mixage, harpe laser et platine vinyle"
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      </button>

                      <h3
                        className="text-2xl sm:text-3xl font-black text-[var(--kw-ink)] leading-tight"
                        style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
                      >
                        <button
                          type="button"
                          onClick={() => navigate('k1-studio')}
                          className="text-left hover:text-[var(--kw-accent-text)] transition-colors cursor-pointer"
                        >
                          K1 Studio : <span className="text-[#FF6B35]">Le looper créatif</span>
                        </button>
                      </h3>

                      <p className="text-sm sm:text-base text-[var(--kw-body)] leading-relaxed">
                        Un studio musical tout-en-un, accessible dès le début grâce au mode sans
                        fausse note et complet pour les musiciens confirmés : looper 5 pistes,
                        instruments, effets, platine DJ et export WAV / MP3.
                      </p>
                    </div>

                    <div className="space-y-3 pt-1">
                      <p className="text-xs font-bold text-[var(--kw-muted)]">
                        Windows, Linux &amp; Android · Bientôt téléchargeable
                      </p>
                      <button
                        type="button"
                        onClick={() => navigate('k1-studio')}
                        className="inline-flex items-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl border-2 border-[var(--kw-border)] bg-[var(--kw-surface-alt)] text-sm font-extrabold text-[var(--kw-ink)] shadow-[3px_3px_0_var(--kw-shadow)] hover:bg-[#D4F755] hover:text-[#111111] hover:border-[#111111] hover:-translate-y-0.5 active:translate-y-0 transition-all cursor-pointer"
                      >
                        <span>Voir la page K1 Studio</span>
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </article>
                )}

                {/* TILE 4: LUGDUNUM — LES ÉCHOS DE LYON */}
                {showGames && (
                  <article className="lg:col-span-6 rounded-3xl border-[3px] border-[var(--kw-border)] bg-[var(--kw-surface)] p-6 sm:p-7 shadow-[6px_6px_0_var(--kw-shadow)] flex flex-col justify-between gap-5">
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#111111] bg-[#C4B5FD] px-2.5 py-1 text-[11px] font-extrabold text-[#111111]"
                          style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                        >
                          <Gamepad2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>05 · EN COURS</span>
                        </span>
                        <span className="text-xs font-bold text-[var(--kw-muted)]">
                          Jeu d’aventure pixel-art
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => navigate('lugdunum')}
                        aria-label="Découvrir Lugdunum — Les échos de Lyon"
                        className="group block w-full rounded-2xl border-2 border-[var(--kw-border)] overflow-hidden aspect-[16/9] bg-[#2A2344] cursor-pointer"
                      >
                        <img
                          src={`${import.meta.env.BASE_URL}assets/aistudio/choix_heros_118259db.webp`}
                          alt="Les personnages jouables de Lugdunum — Les échos de Lyon dans une cour pavée lyonnaise en pixel-art"
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      </button>

                      <h3
                        className="text-2xl sm:text-3xl font-black text-[var(--kw-ink)] leading-tight"
                        style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
                      >
                        <button
                          type="button"
                          onClick={() => navigate('lugdunum')}
                          className="text-left hover:text-[var(--kw-accent-text)] transition-colors cursor-pointer"
                        >
                          Lugdunum — <span className="text-[#FF6B35]">Les échos de Lyon</span>
                        </button>
                      </h3>

                      <p className="text-sm sm:text-base text-[var(--kw-body)] leading-relaxed">
                        Un jeu d’aventure et d’enquête en pixel-art où les rues de Lyon s’ouvrent sur
                        leur passé : explorez la ville avec votre compagnon animal et réveillez les
                        souvenirs oubliés cachés dans ses murs.
                      </p>
                    </div>

                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => navigate('lugdunum')}
                        className="inline-flex items-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl border-2 border-[var(--kw-border)] bg-[var(--kw-surface-alt)] text-sm font-extrabold text-[var(--kw-ink)] shadow-[3px_3px_0_var(--kw-shadow)] hover:bg-[#D4F755] hover:text-[#111111] hover:border-[#111111] hover:-translate-y-0.5 active:translate-y-0 transition-all cursor-pointer"
                      >
                        <span>Découvrir le projet</span>
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </article>
                )}

                {/* TILE 5: ARVOR : L'ARCHIPEL DES GRANITS */}
                {showGames && (
                  <article className="lg:col-span-6 rounded-3xl border-[3px] border-[var(--kw-border)] bg-[var(--kw-surface)] p-6 sm:p-7 shadow-[6px_6px_0_var(--kw-shadow)] flex flex-col justify-between gap-5">
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#111111] bg-[#C4B5FD] px-2.5 py-1 text-[11px] font-extrabold text-[#111111]"
                          style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                        >
                          <Gamepad2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>06 · EN COURS</span>
                        </span>
                        <span className="text-xs font-bold text-[var(--kw-muted)]">
                          Exploration 3D · Sans combat
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => navigate('arvor')}
                        aria-label="Découvrir Arvor : L’Archipel des Granits"
                        className="group block w-full rounded-2xl border-2 border-[var(--kw-border)] overflow-hidden aspect-[16/9] bg-[#DCEAF0] cursor-pointer"
                      >
                        <img
                          src={`${import.meta.env.BASE_URL}assets/aistudio/02_arvor_cote_hameau_kermor_53747cdd.webp`}
                          alt="Hameau côtier de Ker-Mor dans Arvor : L’Archipel des Granits, avec un petit voilier aux voiles ocre et des maisons bretonnes en granit"
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      </button>

                      <h3
                        className="text-2xl sm:text-3xl font-black text-[var(--kw-ink)] leading-tight"
                        style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
                      >
                        <button
                          type="button"
                          onClick={() => navigate('arvor')}
                          className="text-left hover:text-[var(--kw-accent-text)] transition-colors cursor-pointer"
                        >
                          Arvor : <span className="text-[#FF6B35]">L’Archipel des Granits</span>
                        </button>
                      </h3>

                      <p className="text-sm sm:text-base text-[var(--kw-body)] leading-relaxed">
                        Un jeu d’exploration 3D sans combat dans une Bretagne insulaire douce et
                        lumineuse des années 80–90 : parcourez librement un archipel façonné par les
                        marées, entre falaises, criques et rencontres chaleureuses.
                      </p>
                    </div>

                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => navigate('arvor')}
                        className="inline-flex items-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl border-2 border-[var(--kw-border)] bg-[var(--kw-surface-alt)] text-sm font-extrabold text-[var(--kw-ink)] shadow-[3px_3px_0_var(--kw-shadow)] hover:bg-[#D4F755] hover:text-[#111111] hover:border-[#111111] hover:-translate-y-0.5 active:translate-y-0 transition-all cursor-pointer"
                      >
                        <span>Découvrir le projet</span>
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </article>
                )}

                {/* TILE 6: SKOUAR (Compact, understated secondary card — no longer spotlighted) */}
                {showApps && (
                  <article className="lg:col-span-12 rounded-2xl border-[2.5px] border-[var(--kw-border)] bg-[var(--kw-surface-alt)] p-5 sm:p-6 shadow-[4px_4px_0_var(--kw-shadow)] flex flex-col md:flex-row md:items-center justify-between gap-5">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0">
                      <div className="grid grid-cols-4 gap-1.5 shrink-0 w-fit" aria-hidden="true">
                        {previewSkouarApps.map((app) => {
                          const Icon = app.icon;
                          return (
                            <div
                              key={app.id}
                              className="w-9 h-9 rounded-lg border-2 border-[#111111] flex items-center justify-center text-white"
                              style={{ backgroundColor: app.accent }}
                            >
                              <Icon className="w-4 h-4" />
                            </div>
                          );
                        })}
                      </div>

                      <div className="space-y-1 min-w-0">
                        <span
                          className="inline-flex items-center gap-1.5 rounded-md border-[1.5px] border-[var(--kw-border)] bg-[var(--kw-surface)] px-2 py-0.5 text-[10.5px] font-extrabold text-[var(--kw-muted)]"
                          style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                        >
                          <WifiOff className="w-3 h-3" aria-hidden="true" />
                          <span>07 · EN DÉVELOPPEMENT · PROJET AU LONG COURS</span>
                        </span>

                        <h3
                          className="text-xl sm:text-2xl font-black text-[var(--kw-ink)] leading-tight"
                          style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
                        >
                          <button
                            type="button"
                            onClick={() => navigate('skouar')}
                            className="text-left hover:text-[var(--kw-accent-text)] transition-colors cursor-pointer"
                          >
                            Skouar<span className="text-[#FF6B35]">.</span>{' '}
                            <span className="text-sm sm:text-base font-bold text-[var(--kw-muted)]">
                              — Suite d’outils personnels hors ligne
                            </span>
                          </button>
                        </h3>

                        <p className="text-xs sm:text-sm text-[var(--kw-body)] leading-relaxed max-w-2xl">
                          Écriture, organisation, budget, cuisine et utilitaires réunis dans un seul
                          logiciel local, toujours en cours de construction en arrière-plan.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => navigate('skouar')}
                      className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border-2 border-[var(--kw-border)] bg-[var(--kw-surface)] text-xs sm:text-sm font-extrabold text-[var(--kw-ink)] shadow-[3px_3px_0_var(--kw-shadow)] hover:bg-[#D4F755] hover:text-[#111111] hover:border-[#111111] hover:-translate-y-0.5 active:translate-y-0 transition-all cursor-pointer shrink-0"
                    >
                      <span>Voir la fiche Skouar</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </article>
                )}

                {/* TILE 7: UPCOMING APPS (Full-width balanced lilac banner + Zero-tracker release alert!) */}
                {showUpcoming && (
                  <article className="lg:col-span-12 rounded-3xl border-[3px] border-[#111111] bg-[#C4B5FD] p-6 sm:p-7 shadow-[6px_6px_0_var(--kw-shadow)] grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                    <div className="lg:col-span-7 flex flex-col sm:flex-row sm:items-start gap-5">
                      <div
                        className="w-16 h-16 rounded-2xl border-[3px] border-[#111111] bg-[#D4F755] shadow-[4px_4px_0_#111111] flex items-center justify-center text-4xl font-black text-[#111111] -rotate-3 shrink-0"
                        style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
                        aria-hidden="true"
                      >
                        ?
                      </div>

                      <div className="space-y-2.5">
                        <span
                          className="inline-block rounded-lg border-2 border-[#111111] bg-white px-2.5 py-1 text-[11px] font-extrabold text-[#111111]"
                          style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                        >
                          08 · DANS LES CARTONS
                        </span>

                        <h3
                          className="text-2xl sm:text-3xl font-black text-[#111111] leading-tight"
                          style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
                        >
                          D’autres applications arrivent bientôt !
                        </h3>

                        <p className="text-sm sm:text-base text-[#18181B] leading-relaxed max-w-2xl">
                          Logiciels à installer ou petits outils directement dans le navigateur : de
                          nouvelles créations sont déjà en préparation, toujours gratuites, sans pub
                          et sans traceur.
                        </p>
                      </div>
                    </div>

                    <div className="lg:col-span-5 rounded-2xl border-2 border-[#111111] bg-white/95 p-4 sm:p-5 space-y-3 shadow-[3px_3px_0_#111111]">
                      <div className="space-y-1">
                        <p className="text-xs font-extrabold text-[#111111] flex items-center gap-1.5">
                          <Bell className="w-4 h-4 text-[#FF6B35]" aria-hidden="true" />
                          <span>Ne rien rater des prochaines sorties</span>
                        </p>
                        <p className="text-xs text-[#27272A] leading-relaxed">
                          Pas de formulaire ni de traceur : envoyez-moi un simple message pour être
                          prévenu par e-mail dès qu’une nouvelle création est en ligne.
                        </p>
                      </div>

                      <a
                        href={RELEASE_ALERT_MAILTO}
                        className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl border-2 border-[#111111] bg-[#D4F755] text-xs sm:text-sm font-extrabold text-[#111111] shadow-[3px_3px_0_#111111] hover:-translate-y-0.5 active:translate-y-0 transition-transform"
                      >
                        <Mail className="w-4 h-4" aria-hidden="true" />
                        <span>Être prévenu des sorties</span>
                      </a>
                    </div>
                  </article>
                )}
              </div>
            </section>

            {/* VOLUNTARY DONATION SECTION (Soutenir la créatrice via Ko-fi) */}
            <section
              id="soutenir"
              ref={supportSectionRef}
              aria-labelledby="support-title"
              className="rounded-3xl border-[3px] border-[#111111] bg-[#FFD43B] p-6 sm:p-10 shadow-[6px_6px_0_var(--kw-shadow)] scroll-mt-24"
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-center">
                <div className="lg:col-span-7 space-y-3.5">
                  <p
                    className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#111111] bg-white px-3 py-1 text-xs font-extrabold text-[#111111]"
                    style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                  >
                    <Heart className="w-3.5 h-3.5 text-[#FF6B35] fill-[#FF6B35]" aria-hidden="true" />
                    <span>SOUTENIR LA CRÉATRICE</span>
                  </p>

                  <h2
                    id="support-title"
                    className="text-3xl sm:text-4xl font-black text-[#111111] leading-tight"
                    style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
                  >
                    Envie d’offrir un coup de pouce par un don libre ?
                  </h2>

                  <p className="text-sm sm:text-base text-[#18181B] leading-relaxed">
                    Toutes mes créations sont conçues de façon indépendante, gratuitement et sans
                    publicité. Si WaldyBox, Agouti, K1 Studio ou mes prochains projets vous rendent
                    service, un don libre sur Ko-fi m’aide à consacrer du temps aux mises à jour et
                    aux nouvelles idées.
                  </p>
                </div>

                <div className="lg:col-span-5 rounded-2xl border-[2.5px] border-[#111111] bg-white p-6 shadow-[4px_4px_0_#111111] flex flex-col items-center text-center gap-4">
                  {/* Large Ko-fi Pictogram */}
                  <div className="flex flex-col items-center gap-2">
                    <div className="w-24 h-24 rounded-2xl border-[2.5px] border-[#111111] bg-[#29ABE0] shadow-[4px_4px_0_#111111] flex items-center justify-center -rotate-2">
                      <svg
                        viewBox="0 0 80 80"
                        className="w-16 h-16"
                        role="img"
                        aria-label="Logo Ko-fi : tasse de café avec un cœur rouge"
                      >
                        {/* Steam wisps */}
                        <path
                          d="M27 16 Q25 11 28 7 M37 15 Q35 10 38 6 M47 16 Q45 11 48 7"
                          fill="none"
                          stroke="#111111"
                          strokeWidth="3.2"
                          strokeLinecap="round"
                        />
                        {/* Mug handle */}
                        <path
                          d="M54 31 H61 C66 31 69 35 69 40.5 C69 46 66 50 61 50 H53"
                          fill="none"
                          stroke="#FFFFFF"
                          strokeWidth="7.5"
                          strokeLinecap="round"
                        />
                        <path
                          d="M54 31 H61 C66 31 69 35 69 40.5 C69 46 66 50 61 50 H53"
                          fill="none"
                          stroke="#111111"
                          strokeWidth="3"
                          strokeLinecap="round"
                        />
                        {/* Mug body */}
                        <path
                          d="M15 26 H55 V48 C55 58 47 64 35 64 C23 64 15 58 15 48 Z"
                          fill="#FFFFFF"
                          stroke="#111111"
                          strokeWidth="3.4"
                          strokeLinejoin="round"
                        />
                        {/* Iconic Ko-fi red heart */}
                        <path
                          d="M35 54 C35 54 24 46.8 24 39.8 C24 36.2 26.8 33.8 30 33.8 C32.3 33.8 34.1 35 35 36.8 C35.9 35 37.7 33.8 40 33.8 C43.2 33.8 46 36.2 46 39.8 C46 46.8 35 54 35 54 Z"
                          fill="#FF5E5B"
                          stroke="#111111"
                          strokeWidth="2.4"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </div>
                    <span
                      className="text-lg font-black tracking-tight text-[#111111]"
                      style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
                    >
                      Ko-fi
                    </span>
                  </div>

                  <a
                    href={KOFI_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Offrir un café à Kami Wald sur Ko-fi (s’ouvre dans un nouvel onglet)"
                    className="w-full inline-flex items-center justify-center gap-2 min-h-[50px] px-5 py-3 rounded-xl border-2 border-[#111111] bg-[#111111] text-sm sm:text-base font-extrabold text-[#FAF9F5] shadow-[3px_3px_0_#D4F755] hover:bg-[#27272A] hover:-translate-y-0.5 active:translate-y-0 transition-all"
                  >
                    <Coffee className="w-4 h-4 text-[#FFD43B]" aria-hidden="true" />
                    <span>Offrir un café sur Ko-fi</span>
                    <ExternalLink className="w-4 h-4 text-[#D4F755]" aria-hidden="true" />
                  </a>

                  <p className="text-[11.5px] font-medium text-[#52525B]">
                    Don libre &amp; facultatif · Sans compte · Lien externe vers{' '}
                    <span className="font-bold text-[#111111]">ko-fi.com/kamiwald</span>
                  </p>
                </div>
              </div>
            </section>

            {/* LE PACTE KAMI WALD */}
            <section
              id="pacte"
              ref={pactSectionRef}
              aria-labelledby="pact-title"
              className="space-y-5 scroll-mt-24"
            >
              <h2
                id="pact-title"
                className="text-2xl sm:text-3xl font-black text-[var(--kw-ink)]"
                style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
              >
                Le pacte Kami Wald
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <article className="rounded-2xl border-[2.5px] border-[#111111] bg-[#D4F755] p-5 shadow-[4px_4px_0_var(--kw-shadow)] space-y-1.5">
                  <ShieldCheck className="w-6 h-6 text-[#111111]" aria-hidden="true" />
                  <h3 className="text-base font-extrabold text-[#111111]">
                    100 % gratuit, sans piège
                  </h3>
                  <p className="text-sm text-[#18181B] leading-relaxed">
                    Pas d’abonnement surprise ni de fonctionnalités essentielles bloquées derrière
                    un mur payant.
                  </p>
                </article>

                <article className="rounded-2xl border-[2.5px] border-[var(--kw-border)] bg-[var(--kw-surface)] p-5 shadow-[4px_4px_0_var(--kw-shadow)] space-y-1.5">
                  <Sparkles className="w-6 h-6 text-[#FF6B35]" aria-hidden="true" />
                  <h3 className="text-base font-extrabold text-[var(--kw-ink)]">
                    Zéro pub, zéro traceur
                  </h3>
                  <p className="text-sm text-[var(--kw-body)] leading-relaxed">
                    Aucun bandeau publicitaire, aucune revente de données, aucun profilage caché
                    derrière votre écran.
                  </p>
                </article>

                <article className="rounded-2xl border-[2.5px] border-[var(--kw-border)] bg-[var(--kw-surface)] p-5 shadow-[4px_4px_0_var(--kw-shadow)] space-y-1.5">
                  <Heart className="w-6 h-6 text-[#FF6B35]" aria-hidden="true" />
                  <h3 className="text-base font-extrabold text-[var(--kw-ink)]">
                    L’IA au service de l’accessibilité
                  </h3>
                  <p className="text-sm text-[var(--kw-body)] leading-relaxed">
                    J’utilise les technologies modernes d’IA pour concevoir des logiciels
                    habituellement payants ou bourrés de pubs, et les rendre accessibles
                    gratuitement au plus grand nombre.
                  </p>
                </article>
              </div>
            </section>
          </div>
        )}

        {route === 'waldy' && (
          <WaldyProjectPage onNavigate={navigate} onJumpToSupport={jumpToSupport} />
        )}

        {route === 'vol-vers-pluton' && (
          <VolVersPlutonProjectPage onNavigate={navigate} onJumpToSupport={jumpToSupport} />
        )}

        {route === 'agouti' && (
          <AgoutiProjectPage onNavigate={navigate} onJumpToSupport={jumpToSupport} />
        )}

        {route === 'k1-studio' && (
          <K1StudioProjectPage onNavigate={navigate} onJumpToSupport={jumpToSupport} />
        )}

        {route === 'skouar' && (
          <SkouarProjectPage onNavigate={navigate} onJumpToSupport={jumpToSupport} />
        )}

        {route === 'lugdunum' && (
          <LugdunumProjectPage onNavigate={navigate} onJumpToSupport={jumpToSupport} />
        )}

        {route === 'arvor' && (
          <ArvorProjectPage onNavigate={navigate} onJumpToSupport={jumpToSupport} />
        )}

        {(route === 'confidentialite' || route === 'cgu' || route === 'mentions') && (
          <LegalPages activePage={route} onNavigate={navigate} />
        )}
      </main>

      {/* POP TACTILE FOOTER WITH FULL LEGAL & CONTACT LINKS */}
      <footer className="mt-14 border-t-[3px] border-[var(--kw-border)] bg-[var(--kw-surface)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2">
              <KamiWaldLogo compact />
              <p className="text-xs font-medium text-[var(--kw-body)] max-w-md leading-relaxed">
                Des créations réalisées avec les technologies modernes d’IA pour offrir
                gratuitement, sans pub et sans traceur, des logiciels habituellement payants et les
                rendre accessibles au plus grand nombre.
              </p>
            </div>

            <nav
              aria-label="Liens légaux et contact"
              className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-extrabold text-[var(--kw-ink)]"
            >
              <button
                type="button"
                onClick={() => navigate('confidentialite')}
                className="min-h-[40px] px-2 hover:underline decoration-[#FF6B35] decoration-2 underline-offset-4 cursor-pointer"
              >
                Politique de confidentialité
              </button>
              <button
                type="button"
                onClick={() => navigate('cgu')}
                className="min-h-[40px] px-2 hover:underline decoration-[#FF6B35] decoration-2 underline-offset-4 cursor-pointer"
              >
                CGU
              </button>
              <button
                type="button"
                onClick={() => navigate('mentions')}
                className="min-h-[40px] px-2 hover:underline decoration-[#FF6B35] decoration-2 underline-offset-4 cursor-pointer"
              >
                Mentions légales
              </button>
              <a
                href="mailto:contact@kamiwald.fr"
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg border-2 border-[var(--kw-border)] bg-[var(--kw-surface-alt)] text-[var(--kw-ink)] hover:bg-[#D4F755] hover:text-[#111111] hover:border-[#111111] transition-colors"
              >
                <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                <span>contact@kamiwald.fr</span>
              </a>
            </nav>
          </div>

          <div className="pt-4 border-t border-[var(--kw-divider)] flex flex-col sm:flex-row items-start sm:items-start justify-between gap-3 text-xs text-[var(--kw-muted)]">
            <p className="font-bold text-[var(--kw-ink)] whitespace-nowrap shrink-0">
              © {new Date().getFullYear()} Kami Wald — Tous droits réservés.
            </p>
            <div className="space-y-1 sm:text-right">
              <p>
                WaldyBox (waldybox.fr) · Le Vol vers Pluton · Agouti · K1 Studio · Lugdunum — Les
                échos de Lyon · Arvor : L’Archipel des Granits · Skouar
              </p>
              <p className="font-medium text-[var(--kw-body)]">
                Site garanti sans cookie publicitaire.
              </p>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
