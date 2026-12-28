import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Coffee,
  Disc3,
  ExternalLink,
  Gamepad2,
  Globe,
  Heart,
  Mail,
  Menu,
  PawPrint,
  ShieldCheck,
  Sparkles,
  WifiOff,
  X,
} from 'lucide-react';
import { AgoutiProjectPage } from './AgoutiProjectPage';
import { ArvorProjectPage } from './ArvorProjectPage';
import { K1StudioProjectPage } from './K1StudioProjectPage';
import {
  HeroMascotIllustration,
  KamiWaldLogo,
} from './KamiWaldBranding';
import { LegalPages } from './LegalPages';
import { LugdunumProjectPage } from './LugdunumProjectPage';
import { applySiteSeo, type SiteRoute } from './seo';
import { SKOUAR_TOOLS_CATALOG } from './skouarCatalog';
import { SkouarProjectPage } from './SkouarProjectPage';
import {
  WaldyFoxBadge,
  WaldyFoxIllustration,
  WaldyProjectPage,
} from './WaldyProjectPage';

const DONATION_TIERS = [
  { id: 'cafe', label: 'Un café', amount: '3 €' },
  { id: 'carnet', label: 'Un carnet', amount: '5 €' },
  { id: 'boost', label: 'Gros coup de pouce', amount: '10 €' },
  { id: 'libre', label: 'Montant libre', amount: 'Libre' },
] as const;

function parseRouteFromHash(): SiteRoute {
  const hash = window.location.hash.replace(/^#\/?/, '').toLowerCase();
  if (hash === 'waldy' || hash === 'waldybox') return 'waldy';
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
    const nextHash =
      nextRoute === 'home' ? '' : nextRoute === 'waldy' ? '#waldybox' : `#${nextRoute}`;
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
          <nav aria-label="Navigation principale" className="hidden md:flex items-center gap-1">
            {(
              [
                { id: 'home', label: 'Accueil' },
                { id: 'waldy', label: 'WaldyBox' },
                { id: 'agouti', label: 'Agouti' },
                { id: 'k1-studio', label: 'K1 Studio' },
                { id: 'lugdunum', label: 'Lugdunum' },
                { id: 'arvor', label: 'Arvor' },
                { id: 'skouar', label: 'Skouar' },
              ] as const
            ).map((item) => {
              const active = route === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => navigate(item.id)}
                  className={`min-h-[42px] px-3 py-2 rounded-xl text-sm font-extrabold transition-all cursor-pointer border-2 whitespace-nowrap ${
                    active
                      ? 'border-[#111111] bg-[#D4F755] text-[#111111] shadow-[2px_2px_0_#111111]'
                      : 'border-transparent text-[#27272A] hover:border-[#111111] hover:bg-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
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
                { id: 'waldy', label: 'WaldyBox — waldybox.fr (En ligne)' },
                { id: 'agouti', label: 'Agouti — Carnet de mes compagnons' },
                { id: 'k1-studio', label: 'K1 Studio : Le looper créatif' },
                { id: 'lugdunum', label: 'Lugdunum — Les échos de Lyon' },
                { id: 'arvor', label: 'Arvor : L’Archipel des Granits' },
                { id: 'skouar', label: 'Skouar (En développement)' },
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
              <span>Faire un don libre à la créatrice</span>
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
                    onClick={() => navigate('waldy')}
                    className="inline-flex items-center gap-2 min-h-[50px] px-6 py-3 rounded-xl border-[2.5px] border-[#111111] bg-[#FF6B35] text-sm sm:text-base font-extrabold text-[#111111] shadow-[4px_4px_0_#111111] hover:-translate-y-0.5 active:translate-y-0 transition-transform cursor-pointer"
                  >
                    <span>Découvrir WaldyBox</span>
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

              {/* Bento Grid: 01 Waldy (Live & 100% finished) -> 02 Skouar -> 03 Lugdunum -> 04 Upcoming */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
                {/* TILE 1: WALDYBOX (waldybox.fr — Featured wide card, 100% finished & live!) */}
                <article className="lg:col-span-12 rounded-3xl border-[3px] border-[#111111] bg-white p-6 sm:p-8 shadow-[6px_6px_0_#111111] grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
                  {/* Visual WaldyBox Preview Block with the Official Little Fox Mascot */}
                  <div
                    className="lg:col-span-5 rounded-2xl border-2 border-[#111111] p-5 space-y-4"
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
                      <WaldyFoxIllustration className="w-28 sm:w-32 h-auto shrink-0" />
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
                  </div>

                  {/* WaldyBox Copy & CTAs */}
                  <div className="lg:col-span-7 space-y-4">
                    <span
                      className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#FF6B35]"
                      style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                    >
                      <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>01 · Répertoire indépendant en ligne</span>
                    </span>

                    <h3
                      className="text-3xl sm:text-4xl font-black text-[#111111]"
                      style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
                    >
                      WaldyBox<span className="text-[#FF6B35]">.</span>{' '}
                      <span className="text-lg sm:text-xl font-bold text-[#52525B]">
                        (waldybox.fr)
                      </span>
                    </h3>

                    <p className="text-sm sm:text-base text-[#27272A] leading-relaxed">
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
                        className="inline-flex items-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl border-2 border-[#111111] bg-[#FAF9F5] text-sm font-extrabold text-[#111111] shadow-[3px_3px_0_#111111] hover:bg-[#D4F755] hover:-translate-y-0.5 active:translate-y-0 transition-all cursor-pointer"
                      >
                        <span>Voir la fiche WaldyBox</span>
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </article>

                {/* TILE 2: AGOUTI — CARNET DE MES COMPAGNONS (Right after WaldyBox!) */}
                <article className="lg:col-span-12 rounded-3xl border-[3px] border-[#111111] bg-white p-6 sm:p-8 shadow-[6px_6px_0_#111111] grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
                  {/* Agouti Photo */}
                  <div className="lg:col-span-5 rounded-2xl border-2 border-[#111111] overflow-hidden aspect-[16/9] bg-[#F7F3EA] shadow-[3px_3px_0_#111111]">
                    <img
                      src={`${import.meta.env.BASE_URL}assets/aistudio/agouti_app_84227822.jpg`}
                      alt="Aperçu de l’application Agouti montrant le suivi de Mochi le lapin bélier, Luna le chat et Pistache la tortue d’Hermann"
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>

                  {/* Agouti Copy & Page CTA */}
                  <div className="lg:col-span-7 space-y-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#111111] bg-[#FFD43B] px-2.5 py-1 text-[11px] font-extrabold text-[#111111]"
                        style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                      >
                        <PawPrint className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>02 · EN FINALISATION · CARNET ANIMAUX</span>
                      </span>
                      <span
                        className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#111111] bg-[#D4F755] px-2.5 py-1 text-[11px] font-extrabold text-[#111111]"
                        style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                      >
                        <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>100 % HORS LIGNE</span>
                      </span>
                    </div>

                    <h3
                      className="text-3xl sm:text-4xl font-black text-[#111111] leading-tight"
                      style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
                    >
                      Agouti : <span className="text-[#FF6B35]">Carnet de mes compagnons</span>
                    </h3>

                    <p className="text-sm sm:text-base text-[#27272A] leading-relaxed">
                      Le suivi quotidien, médical et d’urgence pour chiens, chats et NAC (lapins,
                      rongeurs, oiseaux, tortues, reptiles, chevaux…) : courbes de poids, mode
                      Consultation vétérinaire, fiches de garde, budget et PDF prêts à imprimer —
                      100 % hors ligne et gratuit.
                    </p>

                    <p className="text-xs font-bold text-[#52525B]">
                      Windows, Linux &amp; Android · Bientôt téléchargeable
                    </p>

                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => navigate('agouti')}
                        className="inline-flex items-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl border-2 border-[#111111] bg-[#FAF9F5] text-sm font-extrabold text-[#111111] shadow-[3px_3px_0_#111111] hover:bg-[#D4F755] hover:-translate-y-0.5 active:translate-y-0 transition-all cursor-pointer"
                      >
                        <span>Voir la page Agouti</span>
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </article>

                {/* TILE 3: K1 STUDIO : LE LOOPER CRÉATIF */}
                <article className="lg:col-span-12 rounded-3xl border-[3px] border-[#111111] bg-white p-6 sm:p-8 shadow-[6px_6px_0_#111111] grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
                  {/* K1 Studio Photo */}
                  <div className="lg:col-span-5 rounded-2xl border-2 border-[#111111] overflow-hidden aspect-[16/9] bg-[#111317] shadow-[3px_3px_0_#111111]">
                    <img
                      src={`${import.meta.env.BASE_URL}assets/aistudio/k1_7a637828.jpg`}
                      alt="Aperçu de K1 Studio : looper 5 pistes lumineux, boîte à rythmes, console de mixage, harpe laser et platine vinyle"
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>

                  {/* K1 Studio Copy & Page CTA */}
                  <div className="lg:col-span-7 space-y-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#111111] bg-[#FFD43B] px-2.5 py-1 text-[11px] font-extrabold text-[#111111]"
                        style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                      >
                        <Disc3 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>03 · EN FINALISATION · STUDIO MUSICAL</span>
                      </span>
                      <span
                        className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#111111] bg-[#D4F755] px-2.5 py-1 text-[11px] font-extrabold text-[#111111]"
                        style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                      >
                        <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>100 % HORS LIGNE</span>
                      </span>
                    </div>

                    <h3
                      className="text-3xl sm:text-4xl font-black text-[#111111] leading-tight"
                      style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
                    >
                      K1 Studio : <span className="text-[#FF6B35]">Le looper créatif</span>
                    </h3>

                    <p className="text-sm sm:text-base text-[#27272A] leading-relaxed">
                      Un studio musical tout-en-un, accessible dès le début grâce au mode sans fausse
                      note et complet pour les musiciens confirmés : looper 5 pistes, instruments
                      variés, console d’effets, platine DJ et export WAV / MP3 — 100 % hors ligne et
                      gratuit.
                    </p>

                    <p className="text-xs font-bold text-[#52525B]">
                      Windows, Linux &amp; Android · Bientôt téléchargeable
                    </p>

                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => navigate('k1-studio')}
                        className="inline-flex items-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl border-2 border-[#111111] bg-[#FAF9F5] text-sm font-extrabold text-[#111111] shadow-[3px_3px_0_#111111] hover:bg-[#D4F755] hover:-translate-y-0.5 active:translate-y-0 transition-all cursor-pointer"
                      >
                        <span>Voir la page K1 Studio</span>
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </article>

                {/* TILE 4: LUGDUNUM — LES ÉCHOS DE LYON */}
                <article className="lg:col-span-6 rounded-3xl border-[3px] border-[#111111] bg-white p-6 sm:p-7 shadow-[6px_6px_0_#111111] flex flex-col justify-between gap-5">
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#111111] bg-[#FFD43B] px-2.5 py-1 text-[11px] font-extrabold text-[#111111]"
                        style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                      >
                        <Gamepad2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>04 · EN COURS · JEU PIXEL-ART</span>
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

                {/* TILE 5: ARVOR : L'ARCHIPEL DES GRANITS */}
                <article className="lg:col-span-6 rounded-3xl border-[3px] border-[#111111] bg-white p-6 sm:p-7 shadow-[6px_6px_0_#111111] flex flex-col justify-between gap-5">
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#111111] bg-[#FFD43B] px-2.5 py-1 text-[11px] font-extrabold text-[#111111]"
                        style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                      >
                        <Gamepad2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>05 · EN COURS · EXPLORATION 3D</span>
                      </span>
                    </div>

                    <div className="rounded-2xl border-2 border-[#111111] overflow-hidden aspect-[16/9] bg-[#DCEAF0]">
                      <img
                        src={`${import.meta.env.BASE_URL}assets/aistudio/02_arvor_cote_hameau_kermor_53747cdd.jpg`}
                        alt="Hameau côtier de Ker-Mor dans Arvor : L’Archipel des Granits, avec un petit voilier aux voiles ocre et des maisons bretonnes en granit"
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>

                    <h3
                      className="text-2xl sm:text-3xl font-black text-[#111111] leading-tight"
                      style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
                    >
                      Arvor : <span className="text-[#FF6B35]">L’Archipel des Granits</span>
                    </h3>

                    <p className="text-sm sm:text-base text-[#27272A] leading-relaxed">
                      Un jeu d’exploration 3D sans combat dans une Bretagne insulaire douce et
                      lumineuse des années 80–90 : parcourez librement un archipel façonné par les
                      marées, entre falaises, criques et rencontres chaleureuses.
                    </p>
                  </div>

                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => navigate('arvor')}
                      className="inline-flex items-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl border-2 border-[#111111] bg-[#FAF9F5] text-sm font-extrabold text-[#111111] shadow-[3px_3px_0_#111111] hover:bg-[#D4F755] hover:-translate-y-0.5 active:translate-y-0 transition-all cursor-pointer"
                    >
                      <span>Découvrir le projet</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </article>

                {/* TILE 6: SKOUAR (Compact, understated secondary card — no longer spotlighted) */}
                <article className="lg:col-span-12 rounded-2xl border-[2.5px] border-[#111111] bg-[#FAF9F5] p-5 sm:p-6 shadow-[4px_4px_0_#111111] flex flex-col md:flex-row md:items-center justify-between gap-5">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0">
                    <div className="grid grid-cols-4 gap-1.5 shrink-0 w-fit" aria-hidden="true">
                      {previewSkouarApps.slice(0, 4).map((app) => {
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
                        className="inline-flex items-center gap-1.5 rounded-md border-[1.5px] border-[#111111] bg-white px-2 py-0.5 text-[10.5px] font-extrabold text-[#3F3F46]"
                        style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                      >
                        <WifiOff className="w-3 h-3" aria-hidden="true" />
                        <span>06 · EN DÉVELOPPEMENT · PROJET AU LONG COURS</span>
                      </span>

                      <h3
                        className="text-xl sm:text-2xl font-black text-[#111111] leading-tight"
                        style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
                      >
                        Skouar<span className="text-[#FF6B35]">.</span>{' '}
                        <span className="text-sm sm:text-base font-bold text-[#52525B]">
                          — Suite d’outils personnels hors ligne
                        </span>
                      </h3>

                      <p className="text-xs sm:text-sm text-[#3F3F46] leading-relaxed max-w-2xl">
                        Écriture, organisation, budget, cuisine et utilitaires réunis dans un seul
                        logiciel local, toujours en cours de construction en arrière-plan.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate('skouar')}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border-2 border-[#111111] bg-white text-xs sm:text-sm font-extrabold text-[#111111] shadow-[3px_3px_0_#111111] hover:bg-[#D4F755] hover:-translate-y-0.5 active:translate-y-0 transition-all cursor-pointer shrink-0"
                  >
                    <span>Voir la fiche Skouar</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </article>

                {/* TILE 7: UPCOMING APPS (Full-width balanced lilac banner!) */}
                <article className="lg:col-span-12 rounded-3xl border-[3px] border-[#111111] bg-[#C4B5FD] p-6 sm:p-7 shadow-[6px_6px_0_#111111] grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                  <div className="lg:col-span-8 flex flex-col sm:flex-row sm:items-start gap-5">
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
                        07 · DANS LES CARTONS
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

                  <div className="lg:col-span-4 rounded-2xl border-2 border-[#111111] bg-white/95 p-4 space-y-1 shadow-[3px_3px_0_#111111]">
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

            {/* VOLUNTARY DONATION SECTION (Soutenir la créatrice) */}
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
                    service, un don libre m’aide à consacrer du temps aux mises à jour et aux
                    nouvelles idées.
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
                    L’IA au service de l’accessibilité
                  </h3>
                  <p className="text-sm text-[#27272A] leading-relaxed">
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
          <WaldyProjectPage
            onNavigate={navigate}
            onJumpToSupport={jumpToSupport}
          />
        )}

        {route === 'agouti' && (
          <AgoutiProjectPage
            onNavigate={navigate}
            onJumpToSupport={jumpToSupport}
          />
        )}

        {route === 'k1-studio' && (
          <K1StudioProjectPage
            onNavigate={navigate}
            onJumpToSupport={jumpToSupport}
          />
        )}

        {route === 'skouar' && (
          <SkouarProjectPage
            onNavigate={navigate}
            onJumpToSupport={jumpToSupport}
          />
        )}

        {route === 'lugdunum' && (
          <LugdunumProjectPage
            onNavigate={navigate}
            onJumpToSupport={jumpToSupport}
          />
        )}

        {route === 'arvor' && (
          <ArvorProjectPage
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
              <p className="text-xs font-medium text-[#3F3F46] max-w-md leading-relaxed">
                Des créations réalisées avec les technologies modernes d’IA pour offrir
                gratuitement, sans pub et sans traceur, des logiciels habituellement payants et les
                rendre accessibles au plus grand nombre.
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

          <div className="pt-4 border-t border-[#E4E4E7] flex flex-col sm:flex-row items-start sm:items-start justify-between gap-3 text-xs text-[#52525B]">
            <p className="font-bold text-[#111111] whitespace-nowrap shrink-0">
              © {new Date().getFullYear()} Kami Wald — Tous droits réservés.
            </p>
            <div className="space-y-1 sm:text-right">
              <p>
                WaldyBox (waldybox.fr) · Agouti · K1 Studio · Lugdunum — Les échos de Lyon · Arvor :
                L’Archipel des Granits · Skouar
              </p>
              <p className="font-medium text-[#3F3F46]">Site garanti sans cookie publicitaire.</p>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
