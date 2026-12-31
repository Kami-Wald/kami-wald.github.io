import {
  ArrowLeft,
  Bell,
  CalendarHeart,
  Download,
  Heart,
  Laptop,
  Luggage,
  Monitor,
  PawPrint,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Stethoscope,
  WifiOff,
} from 'lucide-react';
import { RelatedProjects } from './RelatedProjects';
import type { SiteRoute } from './seo';

interface AgoutiProjectPageProps {
  onNavigate: (route: SiteRoute) => void;
  onJumpToSupport: () => void;
}

const AGOUTI_ARTWORK_SRC = `${import.meta.env.BASE_URL}assets/aistudio/agouti_app_84227822.webp`;

const AGOUTI_ALERT_MAILTO =
  'mailto:contact@kamiwald.fr?subject=' +
  encodeURIComponent('Me prévenir de la sortie d’Agouti') +
  '&body=' +
  encodeURIComponent(
    'Bonjour Kami Wald,\n\nJe souhaite recevoir un petit e-mail dès qu’Agouti sera téléchargeable.\n\nMerci !'
  );

const AGOUTI_FEATURES = [
  {
    icon: Stethoscope,
    surfaceClass: 'bg-[#D4F755] border-[#111111] text-[#111111]',
    bodyClass: 'text-[#18181B]',
    iconColor: 'text-[#111111]',
    title: 'Suivi santé, poids & mode Consultation',
    description:
      'Vaccins, vermifuges, rendez-vous, frise médicale complète, courbe de poids avec alertes ajustées selon l’espèce, suivi de symptômes, coffre-fort pour ordonnances et un Mode Consultation lisible d’un coup d’œil chez le vétérinaire.',
  },
  {
    icon: CalendarHeart,
    surfaceClass: 'bg-[var(--kw-surface)] border-[var(--kw-border)] text-[var(--kw-ink)]',
    bodyClass: 'text-[var(--kw-body)]',
    iconColor: 'text-[#FF6B35]',
    title: 'Quotidien, alimentation & 11 espèces',
    description:
      'Chiens, chats, lapins, cochons d’Inde, rats, hamsters, oiseaux, tortues, reptiles, chevaux… Avec unités et paramètres d’habitat adaptés, mémo des aliments toxiques, statut mémorial ou confié, et calendrier commun du foyer.',
  },
  {
    icon: Luggage,
    surfaceClass: 'bg-[#C4B5FD] border-[#111111] text-[#111111]',
    bodyClass: 'text-[#18181B]',
    iconColor: 'text-[#111111]',
    title: 'Fiches de garde, valise & budget mutuelle',
    description:
      'Créez en un clic une fiche de garde prête à imprimer ou partager, préparez la valise avec des checklists par espèce, et suivez vos dépenses, remboursements de mutuelle et reste à charge.',
  },
  {
    icon: ShieldAlert,
    surfaceClass: 'bg-[var(--kw-surface-alt)] border-[var(--kw-border)] text-[var(--kw-ink)]',
    bodyClass: 'text-[var(--kw-body)]',
    iconColor: 'text-[#FF6B35]',
    title: 'Urgence, secours & dossiers PDF prêts à imprimer',
    description:
      'Signes d’alerte et numéros des centres antipoison vétérinaires, trousse de premiers secours, affichette « Animaux seuls à l’intérieur », carte portefeuille d’urgence, avis « Animal perdu » avec QR code et dossier PDF individuel.',
  },
] as const;

export function AgoutiProjectPage({
  onNavigate,
  onJumpToSupport,
}: AgoutiProjectPageProps) {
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

      {/* Main Agouti Hero Card */}
      <section
        aria-labelledby="agouti-page-title"
        className="rounded-3xl border-[3px] border-[var(--kw-border)] bg-[var(--kw-surface)] p-6 sm:p-10 shadow-[6px_6px_0_var(--kw-shadow)] space-y-7"
      >
        <div className="flex flex-wrap items-center gap-3">
          <span
            className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#111111] bg-[#FFD43B] px-3 py-1 text-xs font-extrabold text-[#111111]"
            style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
          >
            <PawPrint className="w-3.5 h-3.5" aria-hidden="true" />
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
              id="agouti-page-title"
              className="text-3xl sm:text-5xl font-black tracking-tight text-[var(--kw-ink)] leading-[1.06]"
              style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
            >
              Agouti : <span className="text-[#FF6B35]">Carnet de mes compagnons</span>
            </h1>

            <p className="text-base sm:text-lg font-semibold text-[var(--kw-ink)] leading-relaxed">
              Une application 100 % gratuite et hors ligne pour le suivi quotidien, médical et
              d’urgence de tous vos animaux — chiens, chats et NAC (lapins, rongeurs, oiseaux,
              tortues, reptiles, chevaux…).
            </p>

            <ul className="space-y-2.5 text-sm sm:text-base text-[var(--kw-body)] leading-relaxed">
              <li className="flex items-start gap-2.5">
                <PawPrint className="w-4 h-4 text-[#FF6B35] shrink-0 mt-1" aria-hidden="true" />
                <span>
                  <strong className="text-[var(--kw-ink)]">Inclusif par nature :</strong> 11 espèces
                  prises en charge avec des unités, alertes de poids et paramètres vraiment adaptés
                  à chaque compagnon.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <WifiOff className="w-4 h-4 text-[var(--kw-ink)] shrink-0 mt-1" aria-hidden="true" />
                <span>
                  <strong className="text-[var(--kw-ink)]">100 % hors ligne &amp; privé :</strong>{' '}
                  aucune inscription ni serveur distant ; vos données, photos et ordonnances restent
                  chez vous, utilisables même sans réseau chez le vétérinaire.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <Sparkles className="w-4 h-4 text-[#FF6B35] shrink-0 mt-1" aria-hidden="true" />
                <span>
                  <strong className="text-[var(--kw-ink)]">
                    Apaisant et pensé pour la vraie vie :
                  </strong>{' '}
                  mode sombre, option texte agrandi, recherche rapide, sauvegardes faciles et fiches
                  PDF prêtes à imprimer.
                </span>
              </li>
            </ul>
          </div>

          {/* App Preview & Non-clickable Download Buttons (Windows, Linux, Android) */}
          <div className="lg:col-span-6 space-y-5">
            <div className="rounded-2xl border-[3px] border-[var(--kw-border)] overflow-hidden shadow-[5px_5px_0_var(--kw-shadow)] aspect-[16/9] bg-[#F7F3EA]">
              <img
                src={AGOUTI_ARTWORK_SRC}
                alt="Aperçu de l’application Agouti montrant les fiches de Mochi le lapin bélier, Luna le chat et Pistache la tortue d’Hermann, la courbe de poids et les rappels vétérinaires"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>

            {/* Download Panel (Non-clickable buttons for Windows, Linux, Android) */}
            <div className="rounded-2xl border-[2.5px] border-[var(--kw-border)] bg-[var(--kw-surface-alt)] p-5 shadow-[4px_4px_0_var(--kw-shadow)] space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[var(--kw-ink)]">
                  <Download className="w-4 h-4 text-[#FF6B35]" aria-hidden="true" />
                  <span>Télécharger Agouti</span>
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
                  Disponible gratuitement sur Windows, Linux et Android dès la sortie officielle.
                </p>
                <a
                  href={AGOUTI_ALERT_MAILTO}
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

      {/* Ce que propose Agouti */}
      <section aria-labelledby="agouti-features-title" className="space-y-4">
        <h2
          id="agouti-features-title"
          className="text-2xl sm:text-3xl font-black text-[var(--kw-ink)]"
          style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
        >
          Tout pour veiller sur vos compagnons
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {AGOUTI_FEATURES.map((feature) => {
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
        aria-labelledby="agouti-legal-title"
        className="rounded-2xl border-[2.5px] border-[var(--kw-border)] bg-[var(--kw-surface-alt)] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[4px_4px_0_var(--kw-shadow)]"
      >
        <div className="space-y-1">
          <h2 id="agouti-legal-title" className="text-base font-extrabold text-[var(--kw-ink)]">
            Transparence &amp; politique de confidentialité d’Agouti
          </h2>
          <p className="text-sm text-[var(--kw-body)]">
            Consultez la politique zéro collecte (toutes les fiches, photos et PDF restent 100 % sur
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
            Envie de soutenir la sortie d’Agouti ?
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
      <RelatedProjects currentRoute="agouti" onNavigate={onNavigate} />
    </div>
  );
}
