import { useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  ExternalLink,
  Feather,
  FileDown,
  Plus,
  Trash2,
} from 'lucide-react';
import { triggerBlobDownload } from '../../core/backup';
import { sendToAppInbox } from '../../core/bus';
import { useSuite } from '../../components/SuiteContext';
import {
  buildAppointmentMarkdown,
  generateAppointmentReportPdf,
} from './pdfEngine';
import { formatShortFrDate, offsetDateIso, todayIso } from './storage';
import type { AppointmentEntry, RacineProfile } from './types';

interface AppointmentsViewProps {
  profile: RacineProfile;
  discreet: boolean;
  onUpdateProfile: (updater: (prev: RacineProfile) => RacineProfile) => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

export function AppointmentsView({
  profile,
  discreet,
  onUpdateProfile,
  onNotify,
}: AppointmentsViewProps) {
  const { openApp } = useSuite();
  const [formOpen, setFormOpen] = useState(false);

  // New appointment form
  const [date, setDate] = useState(offsetDateIso(7));
  const [time, setTime] = useState('10:00');
  const [practitioner, setPractitioner] = useState('');
  const [specialty, setSpecialty] = useState('Médecin généraliste');
  const [location, setLocation] = useState('');
  const [phone, setPhone] = useState('');
  const [reason, setReason] = useState('');

  // Selected appointment for prep & PDF
  const sortedAppointments = useMemo(
    () => [...profile.appointments].sort((a, b) => b.date.localeCompare(a.date)),
    [profile.appointments],
  );
  const [selectedRdvId, setSelectedRdvId] = useState<string>(
    sortedAppointments.find((a) => !a.completed)?.id ?? sortedAppointments[0]?.id ?? '',
  );
  const [newQuestion, setNewQuestion] = useState('');

  // PDF Export options
  const [daysWindow, setDaysWindow] = useState<number>(30);
  const [reportMode, setReportMode] = useState<'complete' | 'light'>('complete');
  const [generating, setGenerating] = useState(false);

  const blurClass = discreet ? 'blur-md select-none transition-[filter] duration-150' : '';
  const selectedRdv =
    profile.appointments.find((a) => a.id === selectedRdvId) ?? sortedAppointments[0] ?? null;

  const handleAddAppointment = () => {
    if (!practitioner.trim()) {
      onNotify('Indique le nom du praticien.', 'error');
      return;
    }
    const item: AppointmentEntry = {
      id: `rdv-${Date.now()}`,
      date: date || todayIso(),
      time: time || undefined,
      practitioner: practitioner.trim(),
      specialty: specialty.trim() || 'Consultation',
      location: location.trim() || undefined,
      phone: phone.trim() || undefined,
      reason: reason.trim() || 'Consultation de suivi',
      questions: [],
      completed: false,
    };
    onUpdateProfile((prev) => ({ ...prev, appointments: [item, ...prev.appointments] }));
    setSelectedRdvId(item.id);
    setPractitioner('');
    setLocation('');
    setPhone('');
    setReason('');
    setFormOpen(false);
    onNotify('Rendez-vous ajouté.', 'success');
  };

  const updateAppointment = (id: string, patch: Partial<AppointmentEntry>) => {
    onUpdateProfile((prev) => ({
      ...prev,
      appointments: prev.appointments.map((a) => (a.id === id ? { ...a, ...patch } : a)),
    }));
  };

  const addQuestion = () => {
    const clean = newQuestion.trim();
    if (!clean || !selectedRdv) return;
    updateAppointment(selectedRdv.id, {
      questions: [...selectedRdv.questions, { id: `q-${Date.now()}`, text: clean, asked: false }],
    });
    setNewQuestion('');
  };

  const toggleQuestion = (qId: string) => {
    if (!selectedRdv) return;
    updateAppointment(selectedRdv.id, {
      questions: selectedRdv.questions.map((q) => (q.id === qId ? { ...q, asked: !q.asked } : q)),
    });
  };

  const removeQuestion = (qId: string) => {
    if (!selectedRdv) return;
    updateAppointment(selectedRdv.id, {
      questions: selectedRdv.questions.filter((q) => q.id !== qId),
    });
  };

  const deleteAppointment = (id: string) => {
    onUpdateProfile((prev) => ({
      ...prev,
      appointments: prev.appointments.filter((a) => a.id !== id),
    }));
    if (selectedRdvId === id) setSelectedRdvId('');
  };

  const handleExportPdf = async (destination: 'download' | 'marge') => {
    try {
      setGenerating(true);
      const bytes = await generateAppointmentReportPdf(profile, {
        daysWindow,
        mode: reportMode,
        appointment: selectedRdv,
      });
      const safeBytes = new Uint8Array(bytes);
      const blob = new Blob([safeBytes], { type: 'application/pdf' });
      const fileName = `Racine-Synthese-${profile.name.replace(/\s+/g, '-')}-${todayIso()}.pdf`;

      if (destination === 'download') {
        triggerBlobDownload(blob, fileName);
        onNotify('Synthèse PDF téléchargée.', 'success');
      } else {
        sendToAppInbox({
          sourceAppId: 'racine',
          targetAppId: 'marge',
          file: blob,
          name: fileName,
          note: 'Synthèse médicale Racine',
        });
        openApp('marge', 'library');
        onNotify('Synthèse envoyée dans Marge pour lecture ou annotation.', 'success');
      }
    } catch {
      onNotify('Impossible de générer le PDF.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleSendToPlume = () => {
    const md = buildAppointmentMarkdown(profile, {
      daysWindow,
      mode: reportMode,
      appointment: selectedRdv,
    });
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const fileName = `Synthese-RDV-${todayIso()}.md`;
    sendToAppInbox({
      sourceAppId: 'racine',
      targetAppId: 'plume',
      file: blob,
      name: fileName,
      note: 'Synthèse consultation Racine',
    });
    openApp('plume', 'documents');
    onNotify('Synthèse envoyée vers Plume.', 'success');
  };

  return (
    <div className="space-y-6">
      {/* Top Studio: Préparer mon rendez-vous (PDF complet ou allégé) */}
      <section className="rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] p-5 md:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs text-[var(--sk-muted)]">
              Assistant consultation · 100 % hors ligne
            </p>
            <h2 className="font-display text-xl font-semibold tracking-tight">
              Préparer mon rendez-vous médical
            </h2>
            <p className="text-xs text-[var(--sk-muted)] mt-1 max-w-2xl">
              Génère une fiche PDF claire et imprimable rassemblant tes symptômes, traitements en
              cours, constantes, repères et questions à ne pas oublier.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-[var(--sk-border)]">
          {/* Period choice */}
          <div className="space-y-2">
            <span className="text-xs font-medium text-[var(--sk-ink)] block">
              Période à résumer
            </span>
            <div className="flex flex-wrap gap-1.5">
              {[
                { val: 14, label: '14 j' },
                { val: 30, label: '30 j' },
                { val: 90, label: '3 mois' },
                { val: 180, label: '6 mois' },
              ].map((opt) => (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() => setDaysWindow(opt.val)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                    daysWindow === opt.val
                      ? 'bg-[var(--sk-accent)] text-white border-[var(--sk-accent)]'
                      : 'border-[var(--sk-border)] bg-[var(--sk-bg)] hover:border-[var(--sk-accent)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Mode choice: Complet vs Allégé */}
          <div className="space-y-2">
            <span className="text-xs font-medium text-[var(--sk-ink)] block">Format du rapport</span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setReportMode('complete')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                  reportMode === 'complete'
                    ? 'bg-[var(--sk-accent)] text-white border-[var(--sk-accent)]'
                    : 'border-[var(--sk-border)] bg-[var(--sk-bg)] hover:border-[var(--sk-accent)]'
                }`}
              >
                Complet (constantes, bilans, corrélations)
              </button>
              <button
                type="button"
                onClick={() => setReportMode('light')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                  reportMode === 'light'
                    ? 'bg-[var(--sk-accent)] text-white border-[var(--sk-accent)]'
                    : 'border-[var(--sk-border)] bg-[var(--sk-bg)] hover:border-[var(--sk-accent)]'
                }`}
              >
                Allégé (essentiel rapide)
              </button>
            </div>
          </div>

          {/* Actions */}
          <div className="space-y-2">
            <span className="text-xs font-medium text-[var(--sk-ink)] block">Exporter la fiche</span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={generating}
                onClick={() => void handleExportPdf('download')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[var(--sk-accent)] text-white hover:bg-[var(--sk-accent-hover)] transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>{generating ? 'Création…' : 'Télécharger PDF'}</span>
              </button>
              <button
                type="button"
                disabled={generating}
                onClick={() => void handleExportPdf('marge')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[var(--sk-border-strong)] hover:bg-[var(--sk-surface-muted)] cursor-pointer whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Ouvrir dans Marge</span>
              </button>
              <button
                type="button"
                onClick={handleSendToPlume}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] cursor-pointer whitespace-nowrap"
              >
                <Feather className="w-3.5 h-3.5" />
                <span>Plume</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Appointments List + Selected RDV Details */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left List (5 cols) */}
        <section className="lg:col-span-5 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[var(--sk-border)] flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Mes rendez-vous ({profile.appointments.length})</h3>
            <button
              type="button"
              onClick={() => setFormOpen((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[var(--sk-accent)] text-white hover:bg-[var(--sk-accent-hover)] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nouveau</span>
            </button>
          </div>

          {formOpen && (
            <div className="p-4 border-b border-[var(--sk-border)] bg-[var(--sk-bg)] space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="h-8 px-2.5 text-xs font-mono-tabular rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)]"
                />
                <input
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="h-8 px-2.5 text-xs font-mono-tabular rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)]"
                />
              </div>
              <input
                type="text"
                value={practitioner}
                onChange={(e) => setPractitioner(e.target.value)}
                placeholder="Praticien (ex. Dr Martin) *"
                className="w-full h-8 px-2.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)]"
              />
              <input
                type="text"
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                placeholder="Spécialité (Généraliste, Kiné, Cardio…)"
                className="w-full h-8 px-2.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)]"
              />
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Motif de la visite"
                className="w-full h-8 px-2.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)]"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Adresse / Cabinet"
                  className="h-8 px-2.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)]"
                />
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Téléphone"
                  className="h-8 px-2.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="px-3 py-1.5 text-xs rounded-lg border border-[var(--sk-border)] cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={handleAddAppointment}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[var(--sk-accent)] text-white cursor-pointer"
                >
                  Enregistrer
                </button>
              </div>
            </div>
          )}

          <div className={`divide-y divide-[var(--sk-border)] ${blurClass}`}>
            {sortedAppointments.length === 0 ? (
              <div className="p-6 text-center text-xs text-[var(--sk-muted)]">
                Aucun rendez-vous enregistré.
              </div>
            ) : (
              sortedAppointments.map((rdv) => {
                const active = selectedRdv?.id === rdv.id;
                return (
                  <button
                    key={rdv.id}
                    type="button"
                    onClick={() => setSelectedRdvId(rdv.id)}
                    className={`w-full px-5 py-3.5 text-left transition-colors cursor-pointer ${
                      active ? 'bg-[var(--sk-surface-muted)]' : 'hover:bg-[var(--sk-bg)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[var(--sk-ink)] truncate">
                        {rdv.practitioner}
                      </span>
                      <span className="text-xs font-mono-tabular text-[var(--sk-muted)] shrink-0">
                        {formatShortFrDate(rdv.date)}
                        {rdv.time ? ` · ${rdv.time}` : ''}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--sk-muted)] mt-0.5 truncate">
                      {rdv.specialty} · {rdv.reason}
                      {rdv.completed ? ' · Passé' : ''}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Right Selected RDV Prep & Summary After (7 cols) */}
        <section className="lg:col-span-7 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 md:p-6 space-y-5">
          {!selectedRdv ? (
            <div className="py-10 text-center space-y-2">
              <Calendar className="w-7 h-7 text-[var(--sk-muted)] mx-auto" />
              <p className="text-sm font-medium">Sélectionne ou crée un rendez-vous</p>
              <p className="text-xs text-[var(--sk-muted)]">
                Tu pourras y lister tes questions avant la visite et noter le compte-rendu après.
              </p>
            </div>
          ) : (
            <div className={`space-y-5 ${blurClass}`}>
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[var(--sk-border)]">
                <div>
                  <p className="text-xs text-[var(--sk-muted)] font-mono-tabular">
                    {formatShortFrDate(selectedRdv.date)}
                    {selectedRdv.time ? ` à ${selectedRdv.time}` : ''} · {selectedRdv.specialty}
                  </p>
                  <h3 className="font-display text-lg font-semibold mt-0.5">
                    {selectedRdv.practitioner}
                  </h3>
                  <p className="text-xs text-[var(--sk-muted)] mt-0.5">
                    {selectedRdv.reason}
                    {selectedRdv.location ? ` · ${selectedRdv.location}` : ''}
                    {selectedRdv.phone ? ` · ${selectedRdv.phone}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      updateAppointment(selectedRdv.id, { completed: !selectedRdv.completed })
                    }
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                      selectedRdv.completed
                        ? 'bg-[var(--sk-accent)] text-white border-[var(--sk-accent)]'
                        : 'border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)]'
                    }`}
                  >
                    {selectedRdv.completed ? 'Consultation passée' : 'Marquer passé'}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteAppointment(selectedRdv.id)}
                    aria-label="Supprimer le rendez-vous"
                    className="w-8 h-8 rounded-lg border border-[var(--sk-border)] flex items-center justify-center text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Questions Checklist */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-[var(--sk-ink)]">
                    Questions à ne pas oublier (incluses dans le PDF)
                  </h4>
                  <span className="text-xs text-[var(--sk-muted)] font-mono-tabular">
                    {selectedRdv.questions.filter((q) => q.asked).length}/
                    {selectedRdv.questions.length} abordée(s)
                  </span>
                </div>

                <div className="space-y-1.5">
                  {selectedRdv.questions.map((q) => (
                    <div
                      key={q.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => toggleQuestion(q.id)}
                        className="flex items-center gap-2.5 text-left flex-1 min-w-0 cursor-pointer"
                      >
                        <span
                          className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                            q.asked
                              ? 'bg-[var(--sk-accent)] border-[var(--sk-accent)] text-white'
                              : 'border-[var(--sk-border-strong)]'
                          }`}
                        >
                          {q.asked && <Check className="w-2.5 h-2.5" strokeWidth={2.5} />}
                        </span>
                        <span className={q.asked ? 'line-through text-[var(--sk-muted)]' : ''}>
                          {q.text}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => removeQuestion(q.id)}
                        aria-label="Retirer la question"
                        className="text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newQuestion}
                    onChange={(e) => setNewQuestion(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') addQuestion();
                    }}
                    placeholder="Ajouter une question pour ce praticien…"
                    className="flex-1 h-9 px-3 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                  />
                  <button
                    type="button"
                    onClick={addQuestion}
                    className="h-9 px-3.5 text-xs font-medium rounded-lg bg-[var(--sk-accent)] text-white hover:bg-[var(--sk-accent-hover)] cursor-pointer whitespace-nowrap"
                  >
                    + Ajouter
                  </button>
                </div>
              </div>

              {/* Compte-rendu après consultation */}
              <div className="space-y-2 pt-3 border-t border-[var(--sk-border)]">
                <label
                  htmlFor="racine-rdv-summary"
                  className="text-xs font-semibold text-[var(--sk-ink)] block"
                >
                  Compte-rendu &amp; suites après consultation
                </label>
                <textarea
                  id="racine-rdv-summary"
                  rows={4}
                  value={selectedRdv.summaryAfter ?? ''}
                  onChange={(e) =>
                    updateAppointment(selectedRdv.id, { summaryAfter: e.target.value })
                  }
                  placeholder="Conclusions du médecin, ajustement de posologie, examens prescrits, prochain contrôle…"
                  className="w-full px-3 py-2.5 text-sm rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] focus:outline-none focus:border-[var(--sk-accent)] resize-y"
                />
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
