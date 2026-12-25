import { useEffect } from 'react';
import {
  Copy,
  FileCheck2,
  Info,
  Mail,
  Scale,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useSuite, type LegalTab } from './SuiteContext';

const TABS: Array<{ id: LegalTab; label: string }> = [
  { id: 'about', label: 'À propos & Engagements' },
  { id: 'privacy', label: 'Confidentialité' },
  { id: 'terms', label: 'CGU & Santé' },
  { id: 'legal', label: 'Mentions légales & Contact' },
];

const CONTACT_EMAIL = 'contact@kamiwald.fr';
const DEV_NAME = 'Kami Wald';
const CURRENT_YEAR = new Date().getFullYear();

export function LegalModal() {
  const { legalOpen, legalTab, openLegal, closeLegal, notify } = useSuite();

  useEffect(() => {
    if (!legalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeLegal();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [legalOpen, closeLegal]);

  if (!legalOpen) return null;

  const copyEmail = async () => {
    try {
      await navigator.clipboard.writeText(CONTACT_EMAIL);
      notify(`Adresse ${CONTACT_EMAIL} copiée.`, 'success');
    } catch {
      notify('Impossible de copier automatiquement l’adresse.', 'error');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Engagements, mentions légales, confidentialité et CGU de Skouar"
      onClick={closeLegal}
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-w-2xl w-full max-h-[86vh] flex flex-col rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] overflow-hidden shadow-2xl"
      >
        {/* Header */}
        <div className="px-5 h-14 border-b border-[var(--sk-border)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck className="w-4 h-4 text-[var(--sk-accent)] shrink-0" />
            <h2 className="text-sm font-semibold truncate">
              Skouar · Engagements, Confidentialité &amp; Mentions légales
            </h2>
          </div>
          <button
            type="button"
            onClick={closeLegal}
            aria-label="Fermer"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation tabs */}
        <div className="px-5 pt-3 border-b border-[var(--sk-border)] flex items-center gap-1 overflow-x-auto shrink-0">
          {TABS.map((t) => {
            const active = legalTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => openLegal(t.id)}
                className={`px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 border-b-2 -mb-px transition-colors cursor-pointer ${
                  active
                    ? 'border-[var(--sk-accent)] text-[var(--sk-ink)] font-semibold'
                    : 'border-transparent text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Scrollable Body */}
        <div className="p-5 md:p-6 overflow-y-auto space-y-5 text-xs leading-relaxed text-[var(--sk-muted)]">
          {legalTab === 'about' && (
            <>
              <section className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-bg)] p-4 space-y-2">
                <p className="text-sm font-semibold text-[var(--sk-ink)]">
                  Notre engagement pour Skouar
                </p>
                <p>
                  Skouar est une suite personnelle d’applications du quotidien conçue par{' '}
                  <strong className="text-[var(--sk-ink)]">{DEV_NAME}</strong>. L’ensemble de la
                  suite est :
                </p>
                <ul className="space-y-1.5 pt-1 text-[var(--sk-ink)]">
                  <li>
                    <strong className="text-[var(--sk-accent)]">· 100 % gratuit</strong> — sans
                    abonnement, sans version payante cachée ni achat intégré.
                  </li>
                  <li>
                    <strong className="text-[var(--sk-accent)]">· Sans publicité</strong> — aucun
                    bandeau, aucune fenêtre sponsorisée.
                  </li>
                  <li>
                    <strong className="text-[var(--sk-accent)]">· Sans création de compte</strong>{' '}
                    — vous ouvrez l’application et vous travaillez immédiatement.
                  </li>
                  <li>
                    <strong className="text-[var(--sk-accent)]">· Sans traceur</strong> — aucune
                    télémétrie, aucun outil d’analyse comportementale, aucun cookie publicitaire.
                  </li>
                  <li>
                    <strong className="text-[var(--sk-accent)]">
                      · Totalement utilisable hors ligne
                    </strong>{' '}
                    — tous les traitements (PDF, photo, audio, conversion, notes, santé) tournent
                    directement sur votre appareil.
                  </li>
                </ul>
              </section>

              <section className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-bg)] p-4 space-y-1.5">
                <p className="text-xs font-semibold text-[var(--sk-ink)]">
                  Sauvegardes portables &amp; autonomie
                </p>
                <p>
                  Parce que vos données ne passent par aucun serveur, vous pouvez à tout moment
                  exporter une archive ZIP complète (ou par application) depuis l’icône Sauvegardes
                  pour transférer votre espace sur un autre appareil.
                </p>
              </section>

              <section className="pt-3 border-t border-[var(--sk-border)] flex flex-wrap items-center justify-between gap-2">
                <span>
                  © {CURRENT_YEAR} {DEV_NAME} · Tous droits réservés.
                </span>
                <button
                  type="button"
                  onClick={() => openLegal('legal')}
                  className="text-[var(--sk-accent)] font-medium hover:underline cursor-pointer"
                >
                  Contacter l’éditeur
                </button>
              </section>
            </>
          )}

          {legalTab === 'privacy' && (
            <>
              <section className="space-y-2">
                <h3 className="text-sm font-semibold text-[var(--sk-ink)]">
                  Politique de confidentialité (Zéro collecte)
                </h3>
                <p>
                  La protection de votre vie privée est au cœur de l’architecture de Skouar. Cette
                  politique s’applique à l’ensemble des applications intégrées dans Skouar (version
                  web, future version Windows Desktop et future application Android Google Play).
                </p>
              </section>

              <section className="space-y-2">
                <h4 className="font-semibold text-[var(--sk-ink)]">
                  1. Aucune donnée personnelle collectée ni transmise
                </h4>
                <p>
                  Skouar ne requiert aucune inscription et ne dispose d’aucun serveur de collecte.
                  Aucune donnée personnelle, aucun fichier, aucun texte, aucune photo, aucun
                  enregistrement audio et aucune donnée de santé (Racine) ou vétérinaire (Suricate)
                  n’est envoyé, partagé, vendu ou analysé à distance.
                </p>
              </section>

              <section className="space-y-2">
                <h4 className="font-semibold text-[var(--sk-ink)]">
                  2. Stockage exclusivement local sur votre appareil
                </h4>
                <p>
                  Vos contenus et préférences sont enregistrés localement dans la base interne de
                  votre appareil (IndexedDB / stockage local). Vous en conservez la maîtrise totale
                  : vous pouvez les exporter à tout moment au format ZIP depuis l’outil «
                  Sauvegardes » ou les supprimer définitivement.
                </p>
              </section>

              <section className="space-y-2">
                <h4 className="font-semibold text-[var(--sk-ink)]">
                  3. Permissions locales (microphone &amp; fichiers)
                </h4>
                <p>
                  Certaines applications peuvent solliciter une autorisation système uniquement
                  lorsque vous déclenchez une action : le <strong className="text-[var(--sk-ink)]">microphone</strong>{' '}
                  pour enregistrer une piste locale dans <em>Onde</em> ou un mémo vocal dans{' '}
                  <em>Balise</em>, et l’accès aux <strong className="text-[var(--sk-ink)]">fichiers</strong>{' '}
                  lorsque vous importez ou téléchargez un document. Ces flux restent strictement
                  locaux.
                </p>
              </section>

              <section className="space-y-2">
                <h4 className="font-semibold text-[var(--sk-ink)]">
                  4. Absence de traceurs et de publicité
                </h4>
                <p>
                  Skouar n’intègre aucun traceur publicitaire, aucun SDK de suivi tiers et aucun
                  cookie de profilage.
                </p>
              </section>

              <section className="space-y-1.5 pt-2 border-t border-[var(--sk-border)]">
                <h4 className="font-semibold text-[var(--sk-ink)]">5. Contact vie privée</h4>
                <p>
                  Pour toute question relative à la confidentialité :{' '}
                  <a
                    href={`mailto:${CONTACT_EMAIL}`}
                    className="text-[var(--sk-accent)] font-medium hover:underline"
                  >
                    {CONTACT_EMAIL}
                  </a>
                  .
                </p>
              </section>
            </>
          )}

          {legalTab === 'terms' && (
            <>
              <section className="space-y-2">
                <h3 className="text-sm font-semibold text-[var(--sk-ink)] flex items-center gap-1.5">
                  <FileCheck2 className="w-4 h-4 text-[var(--sk-accent)]" />
                  <span>Conditions Générales d’Utilisation (CGU)</span>
                </h3>
                <p>
                  L’utilisation de la suite Skouar implique l’acceptation pleine et entière des
                  présentes conditions.
                </p>
              </section>

              <section className="space-y-2">
                <h4 className="font-semibold text-[var(--sk-ink)]">1. Accès gratuit et licence d’usage</h4>
                <p>
                  Skouar est mis à disposition gratuitement par {DEV_NAME} pour un usage personnel
                  ou professionnel courant. Le logiciel reste la propriété exclusive de son auteur (
                  <strong className="text-[var(--sk-ink)]">
                    © {CURRENT_YEAR} {DEV_NAME} — Tous droits réservés
                  </strong>
                  ). Toute reproduction, redistribution commerciale, copie du code source ou
                  republication sans autorisation écrite préalable est interdite.
                </p>
              </section>

              <section className="space-y-2">
                <h4 className="font-semibold text-[var(--sk-ink)]">
                  2. Données locales et sauvegardes
                </h4>
                <p>
                  Par choix de confidentialité, Skouar ne synchronise pas vos données dans le cloud.
                  Vous êtes seul responsable de la conservation et de la sauvegarde régulière de vos
                  données (à l’aide de l’export ZIP intégré), notamment avant un changement
                  d’appareil ou un nettoyage des données du navigateur.
                </p>
              </section>

              <section className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-4 space-y-1.5">
                <h4 className="font-semibold text-[var(--sk-ink)] flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>3. Avertissement important — Santé (Racine) &amp; Animaux (Suricate)</span>
                </h4>
                <p>
                  Les modules <strong>Racine</strong> et <strong>Suricate</strong> sont des carnets
                  personnels d’organisation, de prise de notes et de préparation de rendez-vous. Ils
                  ne constituent en aucun cas un dispositif médical, un outil de diagnostic, un
                  pilulier connecté ni un avis médical ou vétérinaire. Ils ne déclenchent aucune
                  alerte sonore et ne doivent jamais être utilisés pour gérer une urgence vitale ou
                  le suivi strict d’une posologie. En cas de doute ou d’urgence, consultez un
                  professionnel de santé, un vétérinaire ou contactez les secours (15 / 112).
                </p>
              </section>

              <section className="space-y-2">
                <h4 className="font-semibold text-[var(--sk-ink)]">4. Limitation de responsabilité</h4>
                <p>
                  Skouar est fourni « en l’état », avec le plus grand soin mais sans garantie
                  d’absence absolue d’erreur ou d’interruption. L’éditeur ne saurait être tenu
                  responsable d’une perte de données locale ou d’une mauvaise interprétation des
                  outils de calcul, conversion ou suivi.
                </p>
              </section>
            </>
          )}

          {legalTab === 'legal' && (
            <>
              <section className="space-y-2">
                <h3 className="text-sm font-semibold text-[var(--sk-ink)] flex items-center gap-1.5">
                  <Scale className="w-4 h-4 text-[var(--sk-accent)]" />
                  <span>Mentions légales</span>
                </h3>
                <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-bg)] divide-y divide-[var(--sk-border)]">
                  <div className="px-4 py-2.5 flex flex-wrap justify-between gap-2">
                    <span className="text-[var(--sk-muted)]">Nom de la suite</span>
                    <span className="font-medium text-[var(--sk-ink)]">Skouar</span>
                  </div>
                  <div className="px-4 py-2.5 flex flex-wrap justify-between gap-2">
                    <span className="text-[var(--sk-muted)]">Éditeur / Développeur</span>
                    <span className="font-medium text-[var(--sk-ink)]">{DEV_NAME}</span>
                  </div>
                  <div className="px-4 py-2.5 flex flex-wrap justify-between gap-2">
                    <span className="text-[var(--sk-muted)]">Droits d’auteur</span>
                    <span className="font-medium text-[var(--sk-ink)]">
                      © {CURRENT_YEAR} {DEV_NAME} — Tous droits réservés
                    </span>
                  </div>
                  <div className="px-4 py-2.5 flex flex-wrap justify-between gap-2">
                    <span className="text-[var(--sk-muted)]">Modèle</span>
                    <span className="font-medium text-[var(--sk-ink)]">
                      Gratuit · Sans publicité · Hors ligne
                    </span>
                  </div>
                  <div className="px-4 py-2.5 flex flex-wrap justify-between gap-2">
                    <span className="text-[var(--sk-muted)]">Distribution prévue</span>
                    <span className="font-medium text-[var(--sk-ink)]">
                      Windows (GitHub Releases) · Android (Google Play) — Bientôt
                    </span>
                  </div>
                </div>
              </section>

              <section className="space-y-2.5">
                <h4 className="font-semibold text-[var(--sk-ink)] flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-[var(--sk-accent)]" />
                  <span>Contact &amp; Signalement</span>
                </h4>
                <p>
                  Une question, une suggestion ou un bug à signaler ? Écrivez directement à
                  l’éditeur :
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={`mailto:${CONTACT_EMAIL}?subject=Skouar%20-%20Contact`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--sk-accent)] text-white font-medium hover:bg-[var(--sk-accent-hover)] transition-colors"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>{CONTACT_EMAIL}</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => void copyEmail()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--sk-border)] text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] transition-colors cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copier l’adresse</span>
                  </button>
                </div>
              </section>

              <section className="space-y-1.5 pt-2 border-t border-[var(--sk-border)]">
                <h4 className="font-semibold text-[var(--sk-ink)]">Propriété intellectuelle</h4>
                <p>
                  Le nom Skouar, les interfaces, le code source, les illustrations originales et
                  l’architecture de la suite sont protégés par le droit d’auteur (© {CURRENT_YEAR}{' '}
                  {DEV_NAME} — Tous droits réservés). Les noms de logiciels tiers éventuellement
                  cités à titre de repère comparatif appartiennent à leurs propriétaires respectifs.
                </p>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
