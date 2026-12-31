import {
  ArrowLeft,
  Download,
  HardDrive,
  Heart,
  Monitor,
  ShieldCheck,
  Smartphone,
  WifiOff,
} from 'lucide-react';
import { RelatedProjects } from './RelatedProjects';
import type { SiteRoute } from './seo';
import {
  SKOUAR_DOMAIN_LABELS,
  SKOUAR_TOOLS_CATALOG,
  type SkouarDomain,
} from './skouarCatalog';

interface SkouarProjectPageProps {
  onNavigate: (route: SiteRoute) => void;
  onJumpToSupport: () => void;
}

const DOMAIN_ORDER: SkouarDomain[] = ['ecrire', 'organiser', 'utilitaires', 'creer', 'quotidien'];

export function SkouarProjectPage({
  onNavigate,
  onJumpToSupport,
}: SkouarProjectPageProps) {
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

      {/* Hero Skouar */}
      <section
        aria-labelledby="skouar-page-title"
        className="rounded-3xl border-[3px] border-[var(--kw-border)] bg-[var(--kw-surface)] p-6 sm:p-10 shadow-[6px_6px_0_var(--kw-shadow)] space-y-6"
      >
        <div className="flex flex-wrap items-center gap-3">
          <span
            className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#111111] bg-[#FFD43B] px-3 py-1 text-xs font-extrabold text-[#111111]"
            style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
          >
            <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
            <span>EN DÉVELOPPEMENT</span>
          </span>
          <p className="text-xs sm:text-sm font-bold text-[var(--kw-muted)]">
            100 % hors ligne · Gratuit, sans pub, sans compte, sans traceur
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <h1
              id="skouar-page-title"
              className="text-4xl sm:text-5xl font-black tracking-tight text-[var(--kw-ink)] leading-[1.06]"
              style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
            >
              Skouar<span className="text-[#FF6B35]">.</span>
            </h1>
            <p className="text-base sm:text-lg font-medium text-[var(--kw-ink)] leading-relaxed">
              Une suite personnelle complète qui réunit vos outils essentiels d’écriture,
              d’organisation, de création, de suivi quotidien et d’utilitaires pratiques dans un
              seul logiciel léger.
            </p>
            <p className="text-sm sm:text-base text-[var(--kw-body)] leading-relaxed">
              Tout fonctionne directement sur votre appareil, même sans aucune connexion internet.
              Aucune inscription, aucun cloud imposé, aucune publicité : vos données restent chez
              vous, avec des sauvegardes exportables en un clic.
            </p>
          </div>

          {/* Download Cards */}
          <div className="lg:col-span-5 space-y-3.5">
            <div className="rounded-2xl border-[2.5px] border-[var(--kw-border)] bg-[var(--kw-surface-alt)] p-5 space-y-4">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[var(--kw-ink)]">
                <Download className="w-4 h-4 text-[#FF6B35]" aria-hidden="true" />
                <span>Télécharger Skouar</span>
              </div>

              <div className="space-y-3">
                {/* Windows */}
                <div className="rounded-xl border-2 border-[var(--kw-border)] bg-[var(--kw-surface)] p-4 flex items-center justify-between gap-3 shadow-[3px_3px_0_var(--kw-shadow)]">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-lg border-2 border-[#111111] bg-[#D4F755] flex items-center justify-center shrink-0">
                      <Monitor className="w-5 h-5 text-[#111111]" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-[var(--kw-ink)]">Windows (PC)</p>
                      <p className="text-xs text-[var(--kw-muted)]">
                        Installeur desktop · Bientôt disponible
                      </p>
                    </div>
                  </div>
                  <span
                    className="shrink-0 rounded-md border-[1.5px] border-[#111111] bg-[#FFD43B] px-2.5 py-1 text-[11px] font-extrabold text-[#111111]"
                    style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                  >
                    Bientôt
                  </span>
                </div>

                {/* Android Google Play */}
                <div className="rounded-xl border-2 border-[var(--kw-border)] bg-[var(--kw-surface)] p-4 flex items-center justify-between gap-3 shadow-[3px_3px_0_var(--kw-shadow)]">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-lg border-2 border-[#111111] bg-[#C4B5FD] flex items-center justify-center shrink-0">
                      <Smartphone className="w-5 h-5 text-[#111111]" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-[var(--kw-ink)]">
                        Android (Google Play)
                      </p>
                      <p className="text-xs text-[var(--kw-muted)]">
                        Application mobile · Bientôt disponible
                      </p>
                    </div>
                  </div>
                  <span
                    className="shrink-0 rounded-md border-[1.5px] border-[#111111] bg-[#FFD43B] px-2.5 py-1 text-[11px] font-extrabold text-[#111111]"
                    style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                  >
                    Bientôt
                  </span>
                </div>
              </div>

              <p className="text-xs text-[var(--kw-body)] leading-relaxed">
                Les liens de téléchargement officiels (Windows et Google Play) seront activés ici
                dès la publication de la première version.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Why Skouar */}
      <section aria-labelledby="skouar-pillars-title" className="space-y-4">
        <h2
          id="skouar-pillars-title"
          className="text-2xl sm:text-3xl font-black text-[var(--kw-ink)]"
          style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
        >
          Pensé pour votre tranquillité
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <article className="rounded-2xl border-[2.5px] border-[#111111] bg-[#D4F755] p-5 shadow-[4px_4px_0_var(--kw-shadow)] space-y-2">
            <WifiOff className="w-6 h-6 text-[#111111]" aria-hidden="true" />
            <h3 className="text-base font-extrabold text-[#111111]">100 % hors ligne</h3>
            <p className="text-sm text-[#18181B] leading-relaxed">
              Aucun serveur requis : dans le train, en vacances ou chez vous sans Wi-Fi, tous vos
              outils restent instantanément accessibles.
            </p>
          </article>

          <article className="rounded-2xl border-[2.5px] border-[var(--kw-border)] bg-[var(--kw-surface)] p-5 shadow-[4px_4px_0_var(--kw-shadow)] space-y-2">
            <HardDrive className="w-6 h-6 text-[#FF6B35]" aria-hidden="true" />
            <h3 className="text-base font-extrabold text-[var(--kw-ink)]">
              Vos données vous appartiennent
            </h3>
            <p className="text-sm text-[var(--kw-body)] leading-relaxed">
              Tout est enregistré localement sur votre machine. Vous pouvez exporter ou restaurer
              une sauvegarde complète quand vous voulez.
            </p>
          </article>

          <article className="rounded-2xl border-[2.5px] border-[#111111] bg-[#C4B5FD] p-5 shadow-[4px_4px_0_var(--kw-shadow)] space-y-2">
            <ShieldCheck className="w-6 h-6 text-[#111111]" aria-hidden="true" />
            <h3 className="text-base font-extrabold text-[#111111]">Zéro pub, zéro compte</h3>
            <p className="text-sm text-[#18181B] leading-relaxed">
              Pas de mot de passe à créer, pas de bannière publicitaire, pas de suivi analytique.
              Vous ouvrez le logiciel et vous travaillez sereinement.
            </p>
          </article>
        </div>
      </section>

      {/* Complete Showcase of Tools by Domain */}
      <section aria-labelledby="skouar-tools-title" className="space-y-6">
        <div className="space-y-1.5">
          <h2
            id="skouar-tools-title"
            className="text-2xl sm:text-3xl font-black text-[var(--kw-ink)]"
            style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
          >
            Les outils réunis dans Skouar
          </h2>
          <p className="text-sm sm:text-base text-[var(--kw-body)]">
            Une suite évolutive qui rassemble des alternatives légères aux logiciels lourds du
            quotidien, sans superflu.
          </p>
        </div>

        <div className="space-y-6">
          {DOMAIN_ORDER.map((domain) => {
            const apps = SKOUAR_TOOLS_CATALOG.filter((a) => a.domain === domain);
            if (apps.length === 0) return null;

            return (
              <div key={domain} className="space-y-3">
                <h3
                  className="inline-block rounded-lg border-2 border-[#111111] bg-[#FFD43B] px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-[#111111]"
                  style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                >
                  {SKOUAR_DOMAIN_LABELS[domain]}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {apps.map((app) => {
                    const Icon = app.icon;
                    return (
                      <article
                        key={app.id}
                        className="rounded-2xl border-2 border-[var(--kw-border)] bg-[var(--kw-surface)] p-4 shadow-[3px_3px_0_var(--kw-shadow)] flex items-start gap-3.5"
                      >
                        <div
                          className="w-10 h-10 rounded-xl border-2 border-[#111111] flex items-center justify-center text-white shrink-0"
                          style={{ backgroundColor: app.accent }}
                          aria-hidden="true"
                        >
                          <Icon className="w-5 h-5" />
                        </div>
                        <div className="min-w-0 space-y-1">
                          <h4 className="text-sm font-extrabold text-[var(--kw-ink)]">
                            {app.name}
                          </h4>
                          <p className="text-xs text-[var(--kw-body)] leading-relaxed">
                            {app.tagline}
                          </p>
                          <p className="text-[11px] font-medium text-[var(--kw-muted)] pt-1">
                            Alternative légère à : {app.lightweightAlternativeTo}
                          </p>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Dedicated Privacy & Google Play Legal Strip */}
      <section
        aria-labelledby="skouar-legal-title"
        className="rounded-2xl border-[2.5px] border-[var(--kw-border)] bg-[var(--kw-surface-alt)] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[4px_4px_0_var(--kw-shadow)]"
      >
        <div className="space-y-1">
          <h2 id="skouar-legal-title" className="text-base font-extrabold text-[var(--kw-ink)]">
            Transparence &amp; politique de confidentialité de Skouar
          </h2>
          <p className="text-sm text-[var(--kw-body)]">
            Consultez la politique zéro collecte (prête pour la fiche Google Play) et les conditions
            d’utilisation, y compris les précautions liées aux modules Santé et Coffre-fort.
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
            CGU &amp; précautions
          </button>
        </div>
      </section>

      {/* Cross-navigation to other projects */}
      <RelatedProjects currentRoute="skouar" onNavigate={onNavigate} />
    </div>
  );
}
