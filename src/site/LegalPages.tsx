import { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  FileText,
  Mail,
  Scale,
  ShieldCheck,
} from 'lucide-react';
import type { SiteRoute } from './seo';

interface LegalPagesProps {
  activePage: 'confidentialite' | 'cgu' | 'mentions';
  onNavigate: (route: SiteRoute) => void;
}

const CONTACT_EMAIL = 'contact@kamiwald.fr';

export function LegalPages({ activePage, onNavigate }: LegalPagesProps) {
  const [copied, setCopied] = useState(false);

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(CONTACT_EMAIL);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border-[2.5px] border-[var(--kw-border)] bg-[var(--kw-surface)] text-sm font-bold text-[var(--kw-ink)] shadow-[3px_3px_0_var(--kw-shadow)] hover:-translate-y-0.5 transition-transform cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Retour à l’accueil</span>
        </button>

        {/* Sub-navigation between the 3 legal pages */}
        <nav
          aria-label="Pages légales et informations"
          className="flex flex-wrap items-center gap-2"
        >
          {(
            [
              { id: 'confidentialite', label: 'Confidentialité', icon: ShieldCheck },
              { id: 'cgu', label: 'CGU', icon: FileText },
              { id: 'mentions', label: 'Mentions légales & Contact', icon: Scale },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = activePage === id;
            return (
              <button
                key={id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onNavigate(id)}
                className={`inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl border-2 text-xs font-extrabold transition-colors cursor-pointer ${
                  active
                    ? 'border-[#111111] bg-[#D4F755] text-[#111111] shadow-[3px_3px_0_var(--kw-shadow)]'
                    : 'border-[var(--kw-border)] bg-[var(--kw-surface)] text-[var(--kw-body)] hover:bg-[var(--kw-surface-alt)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* POLITIQUE DE CONFIDENTIALITÉ */}
      {activePage === 'confidentialite' && (
        <article
          aria-labelledby="legal-privacy-title"
          className="rounded-3xl border-[3px] border-[var(--kw-border)] bg-[var(--kw-surface)] p-6 sm:p-10 shadow-[6px_6px_0_var(--kw-shadow)] space-y-6"
        >
          <header className="space-y-2 border-b-2 border-[var(--kw-border)] pb-5">
            <p
              className="text-xs font-extrabold uppercase tracking-wider text-[var(--kw-accent-text)]"
              style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
            >
              Zéro collecte · Site Kami Wald, Agouti, K1 Studio &amp; Skouar
            </p>
            <h1
              id="legal-privacy-title"
              className="text-3xl sm:text-4xl font-black text-[var(--kw-ink)]"
              style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
            >
              Politique de confidentialité
            </h1>
            <p className="text-sm text-[var(--kw-muted)]">
              Dernière mise à jour : {new Date().getFullYear()} — Éditée par Kami Wald.
            </p>
          </header>

          <div className="space-y-6 text-sm sm:text-base text-[var(--kw-body)] leading-relaxed">
            <section className="rounded-2xl border-2 border-[#111111] bg-[#D4F755] p-5 space-y-1.5">
              <h2 className="text-base font-extrabold text-[#111111]">En résumé</h2>
              <p className="text-sm text-[#18181B]">
                Ni le site vitrine <strong>Kami Wald</strong>, ni <strong>Agouti</strong>, ni{' '}
                <strong>K1 Studio</strong>, ni la suite <strong>Skouar</strong> ne collectent, ne
                transmettent ou ne revendent vos données personnelles. Aucun compte utilisateur,
                aucune publicité, aucun cookie publicitaire et aucun traceur analytique.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-extrabold text-[var(--kw-ink)]">
                1. Site vitrine Kami Wald
              </h2>
              <p>
                Ce site est purement informatif. Il ne dépose aucun cookie publicitaire, n’utilise
                aucun outil de mesure d’audience tiers et ne demande aucune création de compte.
                Seules votre préférence de thème (clair ou nuit) et votre progression dans le jeu{' '}
                <strong>Le Vol vers Pluton</strong> (chapitres atteints, constellations et options
                de confort) sont enregistrées localement dans votre navigateur. Si vous écrivez à{' '}
                <strong>{CONTACT_EMAIL}</strong>, votre adresse e-mail sert uniquement à vous
                répondre et n’est jamais partagée ni utilisée à des fins commerciales.
              </p>
            </section>

            <section className="space-y-2" id="agouti-confidentialite">
              <h2 className="text-lg font-extrabold text-[var(--kw-ink)]">
                2. Application Agouti — Carnet de mes compagnons (Windows, Linux &amp; Android)
              </h2>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong className="text-[var(--kw-ink)]">Stockage 100 % local :</strong> les
                  fiches de vos animaux, pesées, suivis vétérinaires, photos, ordonnances et
                  dépenses restent strictement enregistrés sur votre appareil.
                </li>
                <li>
                  <strong className="text-[var(--kw-ink)]">
                    PDF &amp; QR codes générés sur l’appareil :
                  </strong>{' '}
                  vos dossiers vétérinaires, fiches de garde, kits d’urgence et avis de recherche
                  sont créés directement sur votre appareil, sans jamais transiter par un serveur
                  externe.
                </li>
                <li>
                  <strong className="text-[var(--kw-ink)]">Contrôle total :</strong> vous pouvez
                  exporter une sauvegarde manuelle, partager un dossier individuel ou supprimer vos
                  données librement à tout moment.
                </li>
              </ul>
            </section>

            <section className="space-y-2" id="k1-confidentialite">
              <h2 className="text-lg font-extrabold text-[var(--kw-ink)]">
                3. Application K1 Studio : Le looper créatif (Windows, Linux &amp; Android)
              </h2>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong className="text-[var(--kw-ink)]">Stockage 100 % local :</strong> tous vos
                  projets musicaux, boucles audio, réglages de mixage et fichiers <code>.kami</code>{' '}
                  restent enregistrés uniquement sur votre appareil.
                </li>
                <li>
                  <strong className="text-[var(--kw-ink)]">
                    Micro &amp; contrôleurs MIDI en local :
                  </strong>{' '}
                  l’accès au microphone (si vous choisissez d’enregistrer votre voix ou un son) et
                  aux claviers/pads MIDI USB est traité exclusivement en temps réel sur votre
                  appareil, sans jamais envoyer le moindre flux audio vers un serveur externe.
                </li>
                <li>
                  <strong className="text-[var(--kw-ink)]">
                    Zéro collecte &amp; contrôle total :
                  </strong>{' '}
                  aucune télémétrie, aucun compte requis. Vous exportez ou supprimez vos projets
                  librement à tout moment.
                </li>
              </ul>
            </section>

            <section className="space-y-2" id="skouar-confidentialite">
              <h2 className="text-lg font-extrabold text-[var(--kw-ink)]">
                4. Application Skouar (Windows &amp; Android / Google Play)
              </h2>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong className="text-[var(--kw-ink)]">Stockage 100 % local :</strong> toutes
                  vos notes, documents, suivis personnels, budgets, recettes ou données de santé
                  saisis dans Skouar restent strictement enregistrés sur votre appareil (stockage
                  local de l’appareil).
                </li>
                <li>
                  <strong className="text-[var(--kw-ink)]">Aucune transmission serveur :</strong>{' '}
                  Skouar fonctionne totalement hors ligne et n’envoie aucune donnée personnelle ni
                  télémétrie vers des serveurs externes.
                </li>
                <li>
                  <strong className="text-[var(--kw-ink)]">Sauvegardes et suppression :</strong>{' '}
                  vous gardez le contrôle absolu de vos fichiers grâce à l’export/import manuel de
                  sauvegarde et à la suppression directe depuis l’application ou les paramètres de
                  votre appareil.
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-extrabold text-[var(--kw-ink)]">
                5. Dons libres &amp; liens externes
              </h2>
              <p>
                Si vous choisissez librement de soutenir la créatrice via{' '}
                <a
                  href="https://ko-fi.com/kamiwald"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold text-[var(--kw-ink)] underline decoration-[#FF6B35] decoration-2 underline-offset-2"
                >
                  Ko-fi (ko-fi.com/kamiwald)
                </a>
                , le traitement du paiement relève exclusivement de la politique de confidentialité
                de Ko-fi et de son prestataire bancaire.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-extrabold text-[var(--kw-ink)]">
                6. Vos droits &amp; contact
              </h2>
              <p>
                Pour toute question relative à la confidentialité (RGPD) ou aux applications Agouti,
                K1 Studio et Skouar, contactez Kami Wald à l’adresse{' '}
                <a
                  href={`mailto:${CONTACT_EMAIL}`}
                  className="font-bold text-[var(--kw-ink)] underline decoration-[#FF6B35] decoration-2 underline-offset-2"
                >
                  {CONTACT_EMAIL}
                </a>
                .
              </p>
            </section>
          </div>
        </article>
      )}

      {/* CONDITIONS GÉNÉRALES D'UTILISATION */}
      {activePage === 'cgu' && (
        <article
          aria-labelledby="legal-cgu-title"
          className="rounded-3xl border-[3px] border-[var(--kw-border)] bg-[var(--kw-surface)] p-6 sm:p-10 shadow-[6px_6px_0_var(--kw-shadow)] space-y-6"
        >
          <header className="space-y-2 border-b-2 border-[var(--kw-border)] pb-5">
            <p
              className="text-xs font-extrabold uppercase tracking-wider text-[var(--kw-accent-text)]"
              style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
            >
              Conditions d’usage · Logiciels &amp; créations Kami Wald
            </p>
            <h1
              id="legal-cgu-title"
              className="text-3xl sm:text-4xl font-black text-[var(--kw-ink)]"
              style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
            >
              Conditions générales d’utilisation (CGU)
            </h1>
          </header>

          <div className="space-y-6 text-sm sm:text-base text-[var(--kw-body)] leading-relaxed">
            <section className="space-y-2">
              <h2 className="text-lg font-extrabold text-[var(--kw-ink)]">1. Accès gratuit</h2>
              <p>
                Le site vitrine Kami Wald et les applications présentées (dont Agouti, K1 Studio et
                la suite Skouar) sont mis à disposition gratuitement, sans publicité et sans création
                de compte. Les dons éventuels sont strictement volontaires et n’ouvrent droit à
                aucune obligation commerciale ou prestation sur mesure.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-extrabold text-[var(--kw-ink)]">
                2. Responsabilité &amp; sauvegardes locales
              </h2>
              <p>
                Les logiciels sont fournis « en l’état », avec le plus grand soin mais sans garantie
                absolue d’absence d’anomalie. Pour les outils fonctionnant en local comme Agouti, K1
                Studio (projets et fichiers <code>.kami</code>) ou Skouar, l’utilisateur reste seul
                responsable de la sauvegarde régulière de ses données (export manuel avant
                réinstallation, changement d’appareil ou nettoyage du système).
              </p>
            </section>

            <section className="rounded-2xl border-2 border-[#111111] bg-[#FFD43B] p-5 space-y-2">
              <h2 className="text-base font-extrabold text-[#111111]">
                3. Précautions d’usage (Santé animale, Santé personnelle &amp; Coffre-fort)
              </h2>
              <ul className="list-disc pl-5 space-y-1.5 text-sm text-[#18181B]">
                <li>
                  <strong>Agouti (suivi animalier) :</strong> carnet personnel d’organisation et de
                  suivi. Il ne remplace jamais l’avis ni l’examen d’un vétérinaire. En cas d’urgence
                  vétérinaire ou de suspicion d’intoxication, contactez immédiatement votre clinique
                  vétérinaire ou un centre antipoison vétérinaire.
                </li>
                <li>
                  <strong>Skouar — Module Santé (Racine) :</strong> outil strictement personnel de
                  prise de notes et de mémo. Il ne constitue ni un dispositif médical, ni un avis
                  médical, ni un système d’alarme de prise de médicaments. En cas d’urgence,
                  contactez immédiatement le 15, le 112 ou un professionnel de santé.
                </li>
                <li>
                  <strong>Skouar — Coffre-fort (Suricate) :</strong> conservez toujours une copie de
                  secours en lieu sûr de vos identifiants critiques et de votre mot de passe maître,
                  car aucun serveur distant ne peut les récupérer à votre place.
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-extrabold text-[var(--kw-ink)]">
                4. Propriété intellectuelle &amp; créations personnelles
              </h2>
              <p>
                L’ensemble des créations, interfaces, textes, logos, illustrations, noms de projets
                (Kami Wald, WaldyBox, Le Vol vers Pluton, Agouti, K1 Studio, Skouar, Lugdunum — Les
                échos de Lyon, Arvor : L’Archipel des Granits) et codes sources sont protégés par le
                droit d’auteur.{' '}
                <strong className="text-[var(--kw-ink)]">
                  © Kami Wald — Tous droits réservés.
                </strong>{' '}
                Toute reproduction, redistribution commerciale ou réutilisation sans autorisation
                écrite préalable est interdite. En revanche, les documents, fiches PDF et morceaux
                que vous créez dans Agouti ou K1 Studio vous appartiennent entièrement.
              </p>
            </section>
          </div>
        </article>
      )}

      {/* MENTIONS LÉGALES & CONTACT */}
      {activePage === 'mentions' && (
        <article
          aria-labelledby="legal-mentions-title"
          className="rounded-3xl border-[3px] border-[var(--kw-border)] bg-[var(--kw-surface)] p-6 sm:p-10 shadow-[6px_6px_0_var(--kw-shadow)] space-y-6"
        >
          <header className="space-y-2 border-b-2 border-[var(--kw-border)] pb-5">
            <p
              className="text-xs font-extrabold uppercase tracking-wider text-[var(--kw-accent-text)]"
              style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
            >
              Informations légales &amp; Contact
            </p>
            <h1
              id="legal-mentions-title"
              className="text-3xl sm:text-4xl font-black text-[var(--kw-ink)]"
              style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
            >
              Mentions légales &amp; Contact
            </h1>
          </header>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-2xl border-2 border-[var(--kw-border)] bg-[var(--kw-surface-alt)] p-5 space-y-2">
              <h2 className="text-base font-extrabold text-[var(--kw-ink)]">Éditrice du site</h2>
              <p className="text-sm text-[var(--kw-body)] leading-relaxed">
                <strong className="text-[var(--kw-ink)]">Kami Wald</strong> — Créatrice indépendante
                (conception de logiciels, d’applications et de jeux indépendants).
              </p>
              <p className="text-xs font-bold text-[var(--kw-muted)]">
                © {new Date().getFullYear()} Kami Wald — Tous droits réservés.
              </p>
            </div>

            <div className="rounded-2xl border-2 border-[#111111] bg-[#D4F755] p-5 space-y-3">
              <h2 className="text-base font-extrabold text-[#111111]">Contacter Kami Wald</h2>
              <p className="text-sm text-[#18181B]">
                Une question, un bug à signaler ou un petit mot sympa ?
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={`mailto:${CONTACT_EMAIL}`}
                  className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border-2 border-[#111111] bg-[#111111] text-xs font-extrabold text-[#FAF9F5] hover:bg-[#27272A] transition-colors"
                >
                  <Mail className="w-4 h-4" aria-hidden="true" />
                  <span>{CONTACT_EMAIL}</span>
                </a>
                <button
                  type="button"
                  onClick={() => void handleCopyEmail()}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl border-2 border-[#111111] bg-white text-xs font-extrabold text-[#111111] hover:bg-[#FAF9F5] transition-colors cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                      <span>Copié !</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copier l’adresse</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          <section className="space-y-2 text-sm sm:text-base text-[var(--kw-body)] leading-relaxed">
            <h2 className="text-lg font-extrabold text-[var(--kw-ink)]">Hébergement</h2>
            <p>
              Ce site vitrine est hébergé sur{' '}
              <strong className="text-[var(--kw-ink)]">GitHub Pages</strong> (GitHub, Inc., 88
              Colin P Kelly Jr St, San Francisco, CA 94107, États-Unis).
            </p>
          </section>

          <section className="space-y-2 text-sm sm:text-base text-[var(--kw-body)] leading-relaxed">
            <h2 className="text-lg font-extrabold text-[var(--kw-ink)]">
              Propriété intellectuelle
            </h2>
            <p>
              Tous les contenus présents sur ce site (textes, charte graphique, logos, illustrations
              et logiciels associés) sont la propriété exclusive de{' '}
              <strong className="text-[var(--kw-ink)]">Kami Wald</strong>, sauf mention contraire
              explicite. Tous droits réservés.
            </p>
          </section>
        </article>
      )}
    </div>
  );
}
