import { useState } from 'react';
import {
  Copy,
  CreditCard,
  Eye,
  EyeOff,
  FileDown,
  ShieldAlert,
} from 'lucide-react';
import { triggerBlobDownload } from '../../core/backup';
import { generateIceA4Pdf, generateIceWalletCardPdf } from './pdfEngine';
import { formatShortFrDate, todayIso } from './storage';
import { BLOOD_GROUPS, type EmergencyInfo, type RacineProfile } from './types';

interface EmergencyIceViewProps {
  profile: RacineProfile;
  discreet: boolean;
  onUpdateProfile: (updater: (prev: RacineProfile) => RacineProfile) => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

export function EmergencyIceView({
  profile,
  discreet,
  onUpdateProfile,
  onNotify,
}: EmergencyIceViewProps) {
  const [revealAdminIds, setRevealAdminIds] = useState(false);
  const [includeAdminInPdf, setIncludeAdminInPdf] = useState(false);
  const [generating, setGenerating] = useState<'wallet' | 'a4' | null>(null);

  const blurClass = discreet ? 'blur-md select-none transition-[filter] duration-150' : '';
  const em = profile.emergency;

  const updateEmergency = (patch: Partial<EmergencyInfo>) => {
    onUpdateProfile((prev) => ({
      ...prev,
      emergency: { ...prev.emergency, ...patch },
    }));
  };

  const copyValue = async (label: string, val: string) => {
    if (!val.trim()) return;
    try {
      await navigator.clipboard.writeText(val.trim());
      onNotify(`${label} copié dans le presse-papiers.`, 'success');
    } catch {
      onNotify('Copie impossible sur ce navigateur.', 'error');
    }
  };

  const handleDownloadPdf = async (format: 'wallet' | 'a4') => {
    try {
      setGenerating(format);
      const bytes =
        format === 'wallet'
          ? await generateIceWalletCardPdf(profile, includeAdminInPdf)
          : await generateIceA4Pdf(profile, includeAdminInPdf);
      const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
      const fileName =
        format === 'wallet'
          ? `Racine-Carte-ICE-Portefeuille-${todayIso()}.pdf`
          : `Racine-Fiche-Urgence-A4-${todayIso()}.pdf`;
      triggerBlobDownload(blob, fileName);
      onNotify(
        format === 'wallet'
          ? 'Carte portefeuille ICE (PDF) téléchargée.'
          : 'Fiche d’urgence A4 (PDF) téléchargée.',
        'success',
      );
    } catch {
      onNotify('Erreur lors de la création du PDF.', 'error');
    } finally {
      setGenerating(null);
    }
  };

  const activeTreatments = profile.treatments.filter((t) => t.active);

  return (
    <div className="space-y-6">
      {/* Header + Export Studio */}
      <section className="rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] p-5 md:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-xl font-semibold tracking-tight inline-flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-red-600 dark:text-red-400" />
              <span>Profil médical &amp; Carte d’Urgence (ICE)</span>
            </h2>
            <p className="text-xs text-[var(--sk-muted)] max-w-2xl">
              Tes informations vitales stockées uniquement en local. Génère une carte format
              portefeuille à découper/plier ou une fiche A4 pour les voyages et dossiers.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={generating !== null}
              onClick={() => void handleDownloadPdf('wallet')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[var(--sk-accent)] text-white hover:bg-[var(--sk-accent-hover)] transition-colors cursor-pointer whitespace-nowrap"
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>
                {generating === 'wallet' ? 'Création…' : 'Carte portefeuille PDF'}
              </span>
            </button>
            <button
              type="button"
              disabled={generating !== null}
              onClick={() => void handleDownloadPdf('a4')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[var(--sk-border-strong)] hover:bg-[var(--sk-surface-muted)] transition-colors cursor-pointer whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>{generating === 'a4' ? 'Création…' : 'Fiche Urgence A4 (PDF)'}</span>
            </button>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-[var(--sk-muted)] cursor-pointer pt-2 border-t border-[var(--sk-border)]">
          <input
            type="checkbox"
            checked={includeAdminInPdf}
            onChange={(e) => setIncludeAdminInPdf(e.target.checked)}
            className="accent-[var(--sk-accent)]"
          />
          <span>
            Inclure le n° de Sécurité sociale et la mutuelle dans les PDF exportés (décoché par
            défaut)
          </span>
        </label>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Editable Medical Profile Form (7 cols) */}
        <section className={`xl:col-span-7 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 md:p-6 space-y-5 ${blurClass}`}>
          <h3 className="text-sm font-semibold">Informations vitales &amp; contacts</h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <label className="sm:col-span-2 space-y-1 text-xs">
              <span className="font-medium text-[var(--sk-ink)]">Nom complet</span>
              <input
                type="text"
                value={em.fullName}
                onChange={(e) => updateEmergency({ fullName: e.target.value })}
                placeholder="Prénom Nom"
                className="w-full h-9 px-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-[var(--sk-ink)]">Groupe sanguin</span>
              <select
                value={em.bloodGroup}
                onChange={(e) => updateEmergency({ bloodGroup: e.target.value })}
                className="w-full h-9 px-2.5 font-mono-tabular rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              >
                {BLOOD_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-[var(--sk-ink)]">Date de naissance</span>
              <input
                type="date"
                value={em.birthDate}
                onChange={(e) => updateEmergency({ birthDate: e.target.value })}
                className="w-full h-9 px-2.5 font-mono-tabular rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-[var(--sk-ink)]">Médecin traitant</span>
              <input
                type="text"
                value={em.primaryDoctor}
                onChange={(e) => updateEmergency({ primaryDoctor: e.target.value })}
                placeholder="Dr…"
                className="w-full h-9 px-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-[var(--sk-ink)]">Tél. médecin</span>
              <input
                type="tel"
                value={em.primaryDoctorPhone}
                onChange={(e) => updateEmergency({ primaryDoctorPhone: e.target.value })}
                placeholder="02…"
                className="w-full h-9 px-3 font-mono-tabular rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
            </label>
          </div>

          <div className="space-y-3 pt-3 border-t border-[var(--sk-border)]">
            <label className="space-y-1 text-xs block">
              <span className="font-medium text-red-700 dark:text-red-400">
                Allergies graves / médicamenteuses / alimentaires
              </span>
              <textarea
                rows={2}
                value={em.allergies}
                onChange={(e) => updateEmergency({ allergies: e.target.value })}
                placeholder="ex. Pénicilline, arachides, latex…"
                className="w-full px-3 py-2 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] resize-y"
              />
            </label>
            <label className="space-y-1 text-xs block">
              <span className="font-medium text-[var(--sk-ink)]">
                Antécédents, pathologies chroniques ou dispositifs
              </span>
              <textarea
                rows={2}
                value={em.conditions}
                onChange={(e) => updateEmergency({ conditions: e.target.value })}
                placeholder="ex. Asthme, diabète, port de lentilles, pacemaker…"
                className="w-full px-3 py-2 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] resize-y"
              />
            </label>
            <label className="space-y-1 text-xs block">
              <span className="font-medium text-[var(--sk-ink)]">
                Note traitements vitaux (complète automatiquement ton pilulier actif)
              </span>
              <input
                type="text"
                value={em.vitalTreatmentsNote}
                onChange={(e) => updateEmergency({ vitalTreatmentsNote: e.target.value })}
                placeholder="Laisse vide pour reprendre automatiquement la liste du pilulier"
                className="w-full h-9 px-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
            </label>
          </div>

          {/* ICE Contacts */}
          <div className="space-y-3 pt-3 border-t border-[var(--sk-border)]">
            <h4 className="text-xs font-semibold text-[var(--sk-ink)]">
              Personnes à prévenir en cas d’urgence (ICE)
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={em.icePrimary.name}
                onChange={(e) =>
                  updateEmergency({ icePrimary: { ...em.icePrimary, name: e.target.value } })
                }
                placeholder="Contact 1 — Nom"
                className="h-9 px-3 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
              <input
                type="text"
                value={em.icePrimary.relation}
                onChange={(e) =>
                  updateEmergency({ icePrimary: { ...em.icePrimary, relation: e.target.value } })
                }
                placeholder="Lien (Conjoint, Parent…)"
                className="h-9 px-3 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
              <input
                type="tel"
                value={em.icePrimary.phone}
                onChange={(e) =>
                  updateEmergency({ icePrimary: { ...em.icePrimary, phone: e.target.value } })
                }
                placeholder="Téléphone"
                className="h-9 px-3 text-xs font-mono-tabular rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={em.iceSecondary.name}
                onChange={(e) =>
                  updateEmergency({ iceSecondary: { ...em.iceSecondary, name: e.target.value } })
                }
                placeholder="Contact 2 (optionnel) — Nom"
                className="h-9 px-3 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
              <input
                type="text"
                value={em.iceSecondary.relation}
                onChange={(e) =>
                  updateEmergency({
                    iceSecondary: { ...em.iceSecondary, relation: e.target.value },
                  })
                }
                placeholder="Lien"
                className="h-9 px-3 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
              <input
                type="tel"
                value={em.iceSecondary.phone}
                onChange={(e) =>
                  updateEmergency({ iceSecondary: { ...em.iceSecondary, phone: e.target.value } })
                }
                placeholder="Téléphone"
                className="h-9 px-3 text-xs font-mono-tabular rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
            </div>
          </div>

          {/* Sensitive Admin IDs (Masked by default!) */}
          <div className="space-y-3 pt-3 border-t border-[var(--sk-border)]">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold text-[var(--sk-ink)]">
                Sécurité sociale &amp; Mutuelle (masqués par défaut)
              </h4>
              <button
                type="button"
                onClick={() => setRevealAdminIds((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--sk-accent)] hover:underline cursor-pointer"
              >
                {revealAdminIds ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{revealAdminIds ? 'Masquer' : 'Afficher / Modifier'}</span>
              </button>
            </div>

            {revealAdminIds ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="space-y-1 text-xs">
                  <span className="text-[var(--sk-muted)]">N° Sécurité sociale</span>
                  <div className="flex gap-1">
                    <input
                      type="text"
                      value={em.socialSecurityNumber}
                      onChange={(e) => updateEmergency({ socialSecurityNumber: e.target.value })}
                      placeholder="1 88 05…"
                      className="flex-1 min-w-0 h-9 px-2.5 font-mono-tabular rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                    />
                    <button
                      type="button"
                      onClick={() => void copyValue('N° Sécu', em.socialSecurityNumber)}
                      aria-label="Copier le numéro de Sécurité sociale"
                      className="w-9 h-9 rounded-lg border border-[var(--sk-border)] flex items-center justify-center hover:bg-[var(--sk-surface-muted)] cursor-pointer shrink-0"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <label className="space-y-1 text-xs">
                  <span className="text-[var(--sk-muted)]">Nom de la mutuelle</span>
                  <input
                    type="text"
                    value={em.mutuelleName}
                    onChange={(e) => updateEmergency({ mutuelleName: e.target.value })}
                    placeholder="ex. Harmonie, Alan…"
                    className="w-full h-9 px-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                  />
                </label>
                <div className="space-y-1 text-xs">
                  <span className="text-[var(--sk-muted)]">N° adhérent mutuelle</span>
                  <div className="flex gap-1">
                    <input
                      type="text"
                      value={em.mutuelleNumber}
                      onChange={(e) => updateEmergency({ mutuelleNumber: e.target.value })}
                      placeholder="N° contrat"
                      className="flex-1 min-w-0 h-9 px-2.5 font-mono-tabular rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                    />
                    <button
                      type="button"
                      onClick={() => void copyValue('N° Mutuelle', em.mutuelleNumber)}
                      aria-label="Copier le numéro de mutuelle"
                      className="w-9 h-9 rounded-lg border border-[var(--sk-border)] flex items-center justify-center hover:bg-[var(--sk-surface-muted)] cursor-pointer shrink-0"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-mono-tabular text-[var(--sk-muted)]">
                <span>
                  Sécu : {em.socialSecurityNumber ? '• • • • • • • • • •' : 'Non renseigné'} ·
                  Mutuelle : {em.mutuelleName ? `${em.mutuelleName} (masqué)` : 'Non renseignée'}
                </span>
                {em.socialSecurityNumber && (
                  <button
                    type="button"
                    onClick={() => void copyValue('N° Sécu', em.socialSecurityNumber)}
                    className="inline-flex items-center gap-1 text-[var(--sk-ink)] hover:text-[var(--sk-accent)] cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    <span>Copier n° Sécu</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Live Wallet Card Preview (5 cols) */}
        <aside className="xl:col-span-5 space-y-4">
          <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Aperçu Carte Portefeuille (ICE)</h3>
              <span className="text-xs text-[var(--sk-muted)] font-mono-tabular">85 × 54 mm</span>
            </div>

            <div className={`space-y-3 ${blurClass}`}>
              {/* Recto preview */}
              <div className="rounded-xl border border-red-300 dark:border-red-900/60 bg-[var(--sk-bg)] overflow-hidden">
                <div className="px-4 py-2.5 bg-red-700 text-white flex items-center justify-between text-xs font-semibold">
                  <span>URGENCE MÉDICALE · ICE</span>
                  <span className="font-mono-tabular">{em.bloodGroup || 'Inconnu'}</span>
                </div>
                <div className="p-4 space-y-2.5 text-xs">
                  <div>
                    <p className="text-sm font-semibold text-[var(--sk-ink)]">
                      {em.fullName || profile.name}
                    </p>
                    {em.birthDate && (
                      <p className="text-[var(--sk-muted)] font-mono-tabular">
                        Né(e) le {formatShortFrDate(em.birthDate)}
                      </p>
                    )}
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold text-red-700 dark:text-red-400">
                      Allergies
                    </p>
                    <p className="text-[var(--sk-ink)]">
                      {em.allergies || 'Aucune allergie signalée'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold text-[var(--sk-accent)]">
                      À prévenir en priorité
                    </p>
                    <p className="text-[var(--sk-ink)] font-medium">
                      {em.icePrimary.name || em.icePrimary.phone
                        ? `${em.icePrimary.name}${em.icePrimary.relation ? ` (${em.icePrimary.relation})` : ''} · ${em.icePrimary.phone}`
                        : 'À compléter à gauche'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Verso preview */}
              <div className="rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-bg)] overflow-hidden">
                <div className="px-4 py-2 bg-[var(--sk-accent)] text-white text-xs font-semibold">
                  TRAITEMENTS &amp; REPÈRES (VERSO)
                </div>
                <div className="p-4 space-y-2 text-xs">
                  <div>
                    <p className="text-[11px] font-semibold text-[var(--sk-muted)]">
                      Traitements en cours
                    </p>
                    <p className="text-[var(--sk-ink)]">
                      {em.vitalTreatmentsNote.trim() ||
                        (activeTreatments.length > 0
                          ? activeTreatments.map((t) => `${t.name} ${t.dosage}`).join(', ')
                          : 'Aucun traitement renseigné')}
                    </p>
                  </div>
                  {em.conditions.trim() && (
                    <div>
                      <p className="text-[11px] font-semibold text-[var(--sk-muted)]">
                        Antécédents
                      </p>
                      <p className="text-[var(--sk-ink)]">{em.conditions}</p>
                    </div>
                  )}
                  {em.primaryDoctor.trim() && (
                    <p className="text-[var(--sk-muted)] pt-1 border-t border-[var(--sk-border)]">
                      Médecin : <span className="text-[var(--sk-ink)]">{em.primaryDoctor}</span>
                      {em.primaryDoctorPhone ? ` · ${em.primaryDoctorPhone}` : ''}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
