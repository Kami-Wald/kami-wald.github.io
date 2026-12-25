import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Coffee,
  Gamepad2,
  Heart,
  Mail,
  Menu,
  ShieldCheck,
  Sparkles,
  WifiOff,
  X,
} from 'lucide-react';
import {
  HeroMascotIllustration,
  KamiWaldLogo,
} from './KamiWaldBranding';
import { LegalPages } from './LegalPages';
import { LugdunumProjectPage } from './LugdunumProjectPage';
import { applySiteSeo, type SiteRoute } from './seo';
import { SKOUAR_TOOLS_CATALOG } from './skouarCatalog';
import { SkouarProjectPage } from './SkouarProjectPage';

const DONATION_TIERS = [
  { id: 'cafe', label: 'Un café', amount: '3 €' },
  { id: 'carnet', label: 'Un carnet', amount: '5 €' },
  { id: 'boost', label: 'Gros coup de pouce', amount: '10 €' },
  { id: 'libre', label: 'Montant libre', amount: 'Libre' },
] as const;

function parseRouteFromHash(): SiteRoute {
  const hash = window.location.hash.replace(/^#\/?/, '').toLowerCase();
  if (hash === 'skouar') return 'skouar';
  if (hash === 'lugdunum') return 'lugdunum';
  if (hash === 'confidentialite' || hash === 'skouar/confidentialite') return 'confidentialite';
  if (hash === 'cgu') return 'cgu';
  if (hash === 'mentions' || hash === 'contact') return 'mentions';
  return 'home';
}

export function KamiWaldSite() {
  const [route, setRoute] = useState<SiteRoute>(() => parseRouteFromHash());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedTier, setSelectedTier] = useState<string>('cafe');
  const [donationNotice, setDonationNotice] = useState(false);

  const supportSectionRef = useRef<HTMLElement | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);

  const previewSkouarApps = useMemo(() => SKOUAR_TOOLS_CATALOG.slice(0, 8), []);

  useEffect(() => {
    applySiteSeo(route);
  }, [route]);

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseRouteFromHash());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const navigate = (nextRoute: SiteRoute) => {
    setRoute(nextRoute);
    setMobileMenuOpen(false);
    const nextHash = nextRoute === 'home' ? '' : `#${nextRoute}`;
    if (window.location.hash !== nextHash) {
      window.history.pushState(null, '', nextHash || window.location.pathname);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const jumpToSupport = () => {
    setMobileMenuOpen(false);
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

  const selectedTierObj =
    DONATION_TIERS.find((t) => t.id === selectedTier) ?? DONATION_TIERS[0];

  return (
    <div
      className="min-h-screen flex flex-col text-[#111111]"
      style={{
        backgroundColor: '#FAF9F5',
        backgroundImage: 'radial-gradient(#D9D4C5 1.25px, transparent 1.25px)',
        backgroundSize: '22px 22px',
      }}
    >
      {/* Accessible Keyboard Skip Link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:border-2 focus:border-[#111111] focus:bg-[#D4F755] focus:px-4 focus:py-2.5 focus:text-sm focus:font-extrabold focus:text-[#111111] focus:shadow-[3px_3px_0_#111111]"
      >
        Aller au contenu principal
      </a>

      {/* Sticky Pop Tactile Header */}
      <header className="sticky top-0 z-30 border-b-[2.5px] border-[#111111] bg-[#FAF9F5]/95 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => navigate('home')}
            aria-label="Kami Wald — Retour à l’accueil"
            className="text-left rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FF6B35] cursor-pointer"
          >
            <KamiWaldLogo />
          </button>

          {/* Desktop Navigation */}
          <nav aria-label="Navigation principale" className="hidden md:flex items-center gap-1.5">
            {(
              [
                { id: 'home', label: 'Accueil' },
                { id: 'skouar', label: 'Skouar' },
                { id: 'lugdunum', label: 'Lugdunum' },
              ] as const
            ).map((item) => {
              const active = route === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => navigate(item.id)}
                  className={`min-h-[42px] px-3.5 py-2 rounded-xl text-sm font-extrabold transition-all cursor-pointer border-2 ${
                    active
                      ? 'border-[#111111] bg-[#D4F755] text-[#111111] shadow-[2px_2px_0_#111111]'
                      : 'border-transparent text-[#27272A] hover:border-[#111111] hover:bg-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}

            <button
              type="button"
              onClick={jumpToSupport}
              className="ml-1 inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl border-2 border-[#111111] bg-[#FFD43B] text-sm font-extrabold text-[#111111] shadow-[3px_3px_0_#111111] hover:-translate-y-0.5 active:translate-y-0 transition-transform cursor-pointer"
            >
              <Heart className="w-4 h-4 text-[#FF6B35] fill-[#FF6B35]" aria-hidden="true" />
              <span>Don libre</span>
            </button>
          </nav>

          {/* Mobile Hamburger Button */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-nav-panel"
            aria-label={mobileMenuOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-xl border-2 border-[#111111] bg-white text-[#111111] shadow-[3px_3px_0_#111111] cursor-pointer"
          >
            {mobileMenuOpen ? (
              <X className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Menu className="w-5 h-5" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <nav
            id="mobile-nav-panel"
            aria-label="Navigation mobile"
            className="md:hidden border-t-2 border-[#111111] bg-[#FAF9F5] px-4 py-4 space-y-2"
          >
            {(
              [
                { id: 'home', label: 'Accueil' },
                { id: 'skouar', label: 'Skouar (Suite hors ligne)' },
                { id: 'lugdunum', label: 'Lugdunum — Les échos de Lyon' },
                { id: 'confidentialite', label: 'Politique de confidentialité' },
                { id: 'mentions', label: 'Mentions légales & Contact' },
              ] as const
            ).map((item) => {
              const active = route === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => navigate(item.id)}
                  className={`w-full text-left min-h-[44px] px-4 py-2.5 rounded-xl border-2 border-[#111111] text-sm font-extrabold cursor-pointer ${
                    active ? 'bg-[#D4F755] shadow-[2px_2px_0_#111111]' : 'bg-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}

            <button
              type="button"
              onClick={jumpToSupport}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] px-4 py-2.5 rounded-xl border-2 border-[#111111] bg-[#FFD43B] text-sm font-extrabold text-[#111111] shadow-[3px_3px_0_#111111] cursor-pointer"
            >
              <Heart className="w-4 h-4 text-[#FF6B35] fill-[#FF6B35]" aria-hidden="true" />
              <span>Faire un don libre à la développeuse</span>
            </button>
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
                  className="inline-flex flex-wrap items-center gap-2 rounded-xl border-2 border-[#111111] bg-[#FFD43B] px-3.5 py-1.5 text-xs font-extrabold text-[#111111] shadow-[3px_3px_0_#111111] -rotate-1"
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
                  className="text-4xl sm:text-5xl lg:text-[56px] font-black tracking-tight text-[#111111] leading-[1.06]"
                  style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
                >
                  Des applis sympas, gratuites et{' '}
                  <span className="inline-block rounded-xl bg-[#D4F755] px-2.5 py-0.5 border-2 border-[#111111] -rotate-1">
                    sans prise de tête.
                  </span>
                </h1>

                <p className="text-base sm:text-lg text-[#27272A] leading-relaxed max-w-2xl">
                  Bienvenue dans l’atelier indépendant de <strong>Kami Wald</strong> : des logiciels
                  locaux, des jeux et des applications web pensés pour être utiles, chaleureux et
                  respectueux de votre tranquillité.
                </p>

                <div className="flex flex-wrap items-center gap-3.5 pt-1">
                  <button
                    type="button"
                    onClick={() => navigate('skouar')}
                    className="inline-flex items-center gap-2 min-h-[50px] px-6 py-3 rounded-xl border-[2.5px] border-[#111111] bg-[#FF6B35] text-sm sm:text-base font-extrabold text-[#111111] shadow-[4px_4px_0_#111111] hover:-translate-y-0.5 active:translate-y-0 transition-transform cursor-pointer"
                  >
                    <span>Découvrir Skouar</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={jumpToSupport}
                    className="inline-flex items-center gap-2 min-h-[50px] px-5 py-3 rounded-xl border-[2.5px] border-[#111111] bg-white text-sm sm:text-base font-extrabold text-[#111111] shadow-[4px_4px_0_#111111] hover:-translate-y-0.5 active:translate-y-0 transition-transform cursor-pointer"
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

            {/* PROJECTS BENTO SHOWCASE */}
            <section aria-labelledby="projects-title" className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="space-y-1">
                  <p
                    className="text-xs font-extrabold uppercase tracking-wider text-[#FF6B35]"
                    style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                  >
                    Projets &amp; créations
                  </p>
                  <h2
                    id="projects-title"
                    className="text-3xl sm:text-4xl font-black text-[#111111]"
                    style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
                  >
                    Ce qui sort de l’atelier
                  </h2>
                </div>
              </div>

              {/* Bento Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
                {/* TILE 1: SKOUAR (Featured wide card) */}
                <article className="lg:col-span-12 rounded-3xl border-[3px] border-[#111111] bg-white p-6 sm:p-8 shadow-[6px_6px_0_#111111] grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
                  {/* Visual Skouar Mosaic */}
                  <div className="lg:col-span-5 rounded-2xl border-2 border-[#111111] bg-[#FAF9F5] p-4 sm:p-5 space-y-4">
                    <div className="grid grid-cols-4 gap-2.5 sm:gap-3">
                      {previewSkouarApps.map((app) => {
                        const Icon = app.icon;
                        return (
                          <div
                            key={app.id}
                            title={app.name}
                            className="aspect-square rounded-xl border-2 border-[#111111] flex items-center justify-center text-white shadow-[2px_2px_0_#111111]"
                            style={{ backgroundColor: app.accent }}
                            aria-hidden="true"
                          >
                            <Icon className="w-5 h-5 sm:w-6 sm:h-6" />
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span
                        className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#111111] bg-[#D4F755] px-2.5 py-1 text-[11px] font-extrabold text-[#111111]"
                        style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                      >
                        <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>100 % HORS LIGNE</span>
                      </span>
                      <span className="text-xs font-bold text-[#52525B]">
                        Windows &amp; Android
                      </span>
                    </div>
                  </div>

                  {/* Skouar Copy & CTA */}
                  <div className="lg:col-span-7 space-y-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="text-xs font-extrabold uppercase tracking-wider text-[#FF6B35]"
                        style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                      >
                        01 · Suite d’outils du quotidien
                      </span>
                    </div>

                    <h3
                      className="text-3xl sm:text-4xl font-black text-[#111111]"
                      style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
                    >
                      Skouar<span className="text-[#FF6B35]">.</span>
                    </h3>

                    <p className="text-sm sm:text-base text-[#27272A] leading-relaxed">
                      Une suite personnelle complète qui réunit écriture, organisation, création,
                      budget, cuisine, santé et utilitaires pratiques dans un seul logiciel fluide —
                      totalement utilisable hors ligne et sans jamais envoyer vos données dans le
                      cloud.
                    </p>

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => navigate('skouar')}
                        className="inline-flex items-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl border-2 border-[#111111] bg-[#111111] text-sm font-extrabold text-[#FAF9F5] shadow-[3px_3px_0_#FF6B35] hover:-translate-y-0.5 active:translate-y-0 transition-transform cursor-pointer"
                      >
                        <span>Voir la page Skouar</span>
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </article>

                {/* TILE 2: LUGDUNUM — LES ÉCHOS DE LYON */}
                <article className="lg:col-span-7 rounded-3xl border-[3px] border-[#111111] bg-white p-6 sm:p-7 shadow-[6px_6px_0_#111111] flex flex-col justify-between gap-5">
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#111111] bg-[#FFD43B] px-2.5 py-1 text-[11px] font-extrabold text-[#111111]"
                        style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                      >
                        <Gamepad2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>02 · EN COURS · JEU PIXEL-ART</span>
                      </span>
                    </div>

                    <div className="rounded-2xl border-2 border-[#111111] overflow-hidden aspect-[16/9] bg-[#2A2344]">
                      <img
                        src={`${import.meta.env.BASE_URL}assets/aistudio/choix_heros_118259db.jpg`}
                        alt="Les personnages jouables de Lugdunum — Les échos de Lyon dans une cour pavée lyonnaise en pixel-art"
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>

                    <h3
                      className="text-2xl sm:text-3xl font-black text-[#111111] leading-tight"
                      style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
                    >
                      Lugdunum — <span className="text-[#FF6B35]">Les échos de Lyon</span>
                    </h3>

                    <p className="text-sm sm:text-base text-[#27272A] leading-relaxed">
                      Un jeu d’aventure et d’enquête en pixel-art où les rues de Lyon s’ouvrent sur
                      leur passé : explorez la ville avec votre compagnon animal et réveillez les
                      souvenirs oubliés cachés dans ses murs.
                    </p>
                  </div>

                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => navigate('lugdunum')}
                      className="inline-flex items-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl border-2 border-[#111111] bg-[#FAF9F5] text-sm font-extrabold text-[#111111] shadow-[3px_3px_0_#111111] hover:bg-[#D4F755] hover:-translate-y-0.5 active:translate-y-0 transition-all cursor-pointer"
                    >
                      <span>Découvrir le projet</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </article>

                {/* TILE 3: UPCOMING APPS (Non-redundant phrasing!) */}
                <article className="lg:col-span-5 rounded-3xl border-[3px] border-[#111111] bg-[#C4B5FD] p-6 sm:p-7 shadow-[6px_6px_0_#111111] flex flex-col justify-between gap-6">
                  <div className="space-y-4">
                    <span
                      className="inline-block rounded-lg border-2 border-[#111111] bg-white px-2.5 py-1 text-[11px] font-extrabold text-[#111111]"
                      style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                    >
                      03 · DANS LES CARTONS
                    </span>

                    <div
                      className="w-16 h-16 rounded-2xl border-[3px] border-[#111111] bg-[#D4F755] shadow-[4px_4px_0_#111111] flex items-center justify-center text-4xl font-black text-[#111111] -rotate-3"
                      style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
                      aria-hidden="true"
                    >
                      ?
                    </div>

                    <h3
                      className="text-2xl sm:text-3xl font-black text-[#111111] leading-tight"
                      style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
                    >
                      D’autres applications arrivent bientôt !
                    </h3>

                    <p className="text-sm sm:text-base text-[#18181B] leading-relaxed">
                      Logiciels à installer ou petits outils directement dans le navigateur : de
                      nouvelles créations sont déjà en préparation, toujours gratuites, sans pub et
                      sans traceur.
                    </p>
                  </div>

                  <div className="rounded-2xl border-2 border-[#111111] bg-white/90 p-4 space-y-1">
                    <p className="text-xs font-extrabold text-[#111111] flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-[#FF6B35]" aria-hidden="true" />
                      <span>Une idée d’outil utile ?</span>
                    </p>
                    <p className="text-xs text-[#27272A]">
                      Écrivez-moi à{' '}
                      <a
                        href="mailto:contact@kamiwald.fr"
                        className="font-extrabold text-[#111111] underline decoration-[#FF6B35] decoration-2 underline-offset-2"
                      >
                        contact@kamiwald.fr
                      </a>
                    </p>
                  </div>
                </article>
              </div>
            </section>

            {/* VOLUNTARY DONATION SECTION (Soutenir la développeuse) */}
            <section
              id="soutenir"
              ref={supportSectionRef}
              aria-labelledby="support-title"
              className="rounded-3xl border-[3px] border-[#111111] bg-[#FFD43B] p-6 sm:p-10 shadow-[6px_6px_0_#111111] scroll-mt-24"
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-center">
                <div className="lg:col-span-7 space-y-3.5">
                  <p
                    className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#111111] bg-white px-3 py-1 text-xs font-extrabold text-[#111111]"
                    style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                  >
                    <Heart className="w-3.5 h-3.5 text-[#FF6B35] fill-[#FF6B35]" aria-hidden="true" />
                    <span>SOUTENIR LA DÉVELOPPEUSE</span>
                  </p>

                  <h2
                    id="support-title"
                    className="text-3xl sm:text-4xl font-black text-[#111111] leading-tight"
                    style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
                  >
                    Envie d’offrir un coup de pouce par un don libre ?
                  </h2>

                  <p className="text-sm sm:text-base text-[#18181B] leading-relaxed">
                    Toutes mes créations sont développées de façon indépendante, gratuitement et
                    sans publicité. Si Skouar ou mes prochains projets vous rendent service, un don
                    libre m’aide à consacrer du temps aux mises à jour et aux nouvelles idées.
                  </p>
                </div>

                <div className="lg:col-span-5 rounded-2xl border-[2.5px] border-[#111111] bg-white p-5 shadow-[4px_4px_0_#111111] space-y-4">
                  <fieldset className="space-y-2.5">
                    <legend className="text-xs font-extrabold uppercase tracking-wider text-[#27272A]">
                      Choisir un geste symbolique
                    </legend>
                    <div className="grid grid-cols-2 gap-2">
                      {DONATION_TIERS.map((tier) => {
                        const active = selectedTier === tier.id;
                        return (
                          <button
                            key={tier.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => {
                              setSelectedTier(tier.id);
                              setDonationNotice(false);
                            }}
                            className={`min-h-[48px] px-3 py-2 rounded-xl border-2 border-[#111111] text-left transition-all cursor-pointer ${
                              active
                                ? 'bg-[#D4F755] shadow-[2px_2px_0_#111111]'
                                : 'bg-[#FAF9F5] hover:bg-white'
                            }`}
                          >
                            <span className="block text-xs font-extrabold text-[#111111]">
                              {tier.label}
                            </span>
                            <span
                              className="block text-xs font-bold text-[#3F3F46]"
                              style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                            >
                              {tier.amount}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>

                  <button
                    type="button"
                    onClick={() => setDonationNotice(true)}
                    className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-3 rounded-xl border-2 border-[#111111] bg-[#111111] text-sm font-extrabold text-[#FAF9F5] hover:bg-[#27272A] transition-colors cursor-pointer"
                  >
                    <Coffee className="w-4 h-4 text-[#FFD43B]" aria-hidden="true" />
                    <span>
                      Soutenir Kami Wald ({selectedTierObj.amount})
                    </span>
                  </button>

                  {donationNotice && (
                    <div
                      role="status"
                      aria-live="polite"
                      className="rounded-xl border-2 border-[#111111] bg-[#D4F755] p-3 text-xs text-[#111111] flex items-start gap-2"
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>
                        Merci pour votre intention ! La page de don libre (Ko-fi / Liberapay) sera
                        reliée ici dès la mise en ligne officielle du site.
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* LE PACTE KAMI WALD */}
            <section aria-labelledby="pact-title" className="space-y-5">
              <h2
                id="pact-title"
                className="text-2xl sm:text-3xl font-black text-[#111111]"
                style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
              >
                Le pacte Kami Wald
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <article className="rounded-2xl border-[2.5px] border-[#111111] bg-[#D4F755] p-5 shadow-[4px_4px_0_#111111] space-y-1.5">
                  <ShieldCheck className="w-6 h-6 text-[#111111]" aria-hidden="true" />
                  <h3 className="text-base font-extrabold text-[#111111]">
                    100 % gratuit, sans piège
                  </h3>
                  <p className="text-sm text-[#18181B] leading-relaxed">
                    Pas d’abonnement surprise ni de fonctionnalités essentielles bloquées derrière
                    un mur payant.
                  </p>
                </article>

                <article className="rounded-2xl border-[2.5px] border-[#111111] bg-white p-5 shadow-[4px_4px_0_#111111] space-y-1.5">
                  <Sparkles className="w-6 h-6 text-[#FF6B35]" aria-hidden="true" />
                  <h3 className="text-base font-extrabold text-[#111111]">
                    Zéro pub, zéro traceur
                  </h3>
                  <p className="text-sm text-[#27272A] leading-relaxed">
                    Aucun bandeau publicitaire, aucune revente de données, aucun profilage caché
                    derrière votre écran.
                  </p>
                </article>

                <article className="rounded-2xl border-[2.5px] border-[#111111] bg-white p-5 shadow-[4px_4px_0_#111111] space-y-1.5">
                  <Heart className="w-6 h-6 text-[#FF6B35]" aria-hidden="true" />
                  <h3 className="text-base font-extrabold text-[#111111]">
                    Créé en solo avec soin
                  </h3>
                  <p className="text-sm text-[#27272A] leading-relaxed">
                    Des logiciels hors ligne comme Skouar et des projets web ou ludiques conçus
                    pour rester clairs et humains.
                  </p>
                </article>
              </div>
            </section>
          </div>
        )}

        {route === 'skouar' && <SkouarProjectPage onNavigate={navigate} />}

        {route === 'lugdunum' && (
          <LugdunumProjectPage
            onNavigate={navigate}
            onJumpToSupport={jumpToSupport}
          />
        )}

        {(route === 'confidentialite' || route === 'cgu' || route === 'mentions') && (
          <LegalPages activePage={route} onNavigate={navigate} />
        )}
      </main>

      {/* POP TACTILE FOOTER WITH FULL LEGAL & CONTACT LINKS */}
      <footer className="mt-14 border-t-[3px] border-[#111111] bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2">
              <KamiWaldLogo compact />
              <p className="text-xs font-medium text-[#3F3F46] max-w-md">
                Applications indépendantes gratuites, sans publicité, sans création de compte et
                sans traceur.
              </p>
            </div>

            <nav
              aria-label="Liens légaux et contact"
              className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-extrabold text-[#111111]"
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
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg border-2 border-[#111111] bg-[#FAF9F5] hover:bg-[#D4F755] transition-colors"
              >
                <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                <span>contact@kamiwald.fr</span>
              </a>
            </nav>
          </div>

          <div className="pt-4 border-t border-[#E4E4E7] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-[#52525B]">
            <p className="font-bold text-[#111111]">
              © {new Date().getFullYear()} Kami Wald — Tous droits réservés.
            </p>
            <p>
              Skouar (100 % hors ligne) · Lugdunum — Les échos de Lyon · Site garanti sans cookie
              publicitaire.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
