import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckSquare,
  Copy,
  Download,
  FileText,
  Luggage,
  Plus,
  RotateCcw,
  Send,
  Square,
  Trash2,
} from 'lucide-react';
import { sendToAppInbox } from '../../core/bus';
import { buildSittingSheetPdfBlob } from './pdfEngine';
import { createDefaultChecklist, formatPetAge, makeSuricateId } from './storage';
import { getSpeciesLabel, type PetProfile } from './types';

interface SittingSheetViewProps {
  pet: PetProfile;
  onUpdatePet: (next: PetProfile) => void;
  onNotify: (msg: string) => void;
  onOpenExternalApp: (appId: 'marge' | 'plume') => void;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function buildSittingMarkdown(pet: PetProfile): string {
  const lines: string[] = [
    `# Fiche de garde — ${pet.name}`,
    '',
    `**Espèce :** ${getSpeciesLabel(pet.species)}${pet.breed ? ` (${pet.breed})` : ''}  `,
    `**Âge :** ${formatPetAge(pet.birthDate)}  `,
  ];
  if (pet.icadNumber) lines.push(`**N° I-CAD :** ${pet.icadNumber}  `);
  lines.push('');

  if (pet.guidelines.length > 0) {
    lines.push('## Consignes & réflexes importants');
    for (const g of pet.guidelines) lines.push(`- ${g}`);
    lines.push('');
  }

  if (pet.foodMemo.forbidden.length > 0) {
    lines.push('## Aliments interdits / allergies / toxiques');
    lines.push(pet.foodMemo.forbidden.join(', '));
    lines.push('');
  }

  lines.push('## Alimentation & eau');
  if (pet.feeding.brand) lines.push(`- **Nourriture :** ${pet.feeding.brand}`);
  if (pet.feeding.portions) lines.push(`- **Portions :** ${pet.feeding.portions}`);
  if (pet.feeding.schedule) lines.push(`- **Horaires :** ${pet.feeding.schedule}`);
  if (pet.feeding.waterNotes) lines.push(`- **Eau :** ${pet.feeding.waterNotes}`);
  if (pet.foodMemo.loves.length > 0) {
    lines.push(`- **Aliments appréciés :** ${pet.foodMemo.loves.join(', ')}`);
  }
  if (pet.foodMemo.treats.length > 0) {
    lines.push(`- **Friandises :** ${pet.foodMemo.treats.join(', ')}`);
  }
  lines.push('');

  lines.push('## Habitudes & routines');
  if (pet.temperament) lines.push(`- **Caractère :** ${pet.temperament}`);
  if (pet.sittingNotes.routine) lines.push(`- **Routine :** ${pet.sittingNotes.routine}`);
  if (pet.sittingNotes.litterOrWalks) {
    lines.push(`- **Litière / sorties :** ${pet.sittingNotes.litterOrWalks}`);
  }
  if (pet.sittingNotes.hidingSpots) {
    lines.push(`- **Cachettes préférées :** ${pet.sittingNotes.hidingSpots}`);
  }
  if (pet.sittingNotes.fears) lines.push(`- **Peurs / à éviter :** ${pet.sittingNotes.fears}`);
  if (pet.sittingNotes.extras) lines.push(`- **Autres infos :** ${pet.sittingNotes.extras}`);
  lines.push('');

  lines.push('## Contacts & Vétérinaire');
  lines.push(`- **Propriétaire :** ${pet.ownerPhone || 'Non renseigné'}`);
  lines.push(
    `- **Vétérinaire :** ${[pet.vetName, pet.vetPhone, pet.vetAddress].filter(Boolean).join(' · ') || 'Non renseigné'}`,
  );
  if (pet.emergencyVetPhone) {
    lines.push(`- **Urgences vétérinaires :** ${pet.emergencyVetPhone}`);
  }
  return lines.join('\n');
}

export function SittingSheetView({
  pet,
  onUpdatePet,
  onNotify,
  onOpenExternalApp,
}: SittingSheetViewProps) {
  const [newItemLabel, setNewItemLabel] = useState('');
  const [copied, setCopied] = useState(false);
  const [busyPdf, setBusyPdf] = useState(false);

  const patchPet = (partial: Partial<PetProfile>) => {
    onUpdatePet({ ...pet, ...partial, updatedAt: Date.now() });
  };

  const patchSitting = (key: keyof PetProfile['sittingNotes'], value: string) => {
    patchPet({ sittingNotes: { ...pet.sittingNotes, [key]: value } });
  };

  const toggleCheck = (id: string) => {
    patchPet({
      checklist: pet.checklist.map((item) =>
        item.id === id ? { ...item, checked: !item.checked } : item,
      ),
    });
  };

  const addCheckItem = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newItemLabel.trim();
    if (!label) return;
    patchPet({
      checklist: [
        ...pet.checklist,
        { id: makeSuricateId('chk'), label, checked: false },
      ],
    });
    setNewItemLabel('');
  };

  const deleteCheckItem = (id: string) => {
    patchPet({ checklist: pet.checklist.filter((item) => item.id !== id) });
  };

  const uncheckAll = () => {
    patchPet({ checklist: pet.checklist.map((item) => ({ ...item, checked: false })) });
  };

  const resetChecklistBySpecies = () => {
    patchPet({ checklist: createDefaultChecklist(pet.species) });
    onNotify('Checklist réinitialisée pour cette espèce.');
  };

  const handleDownloadPdf = async () => {
    setBusyPdf(true);
    try {
      const blob = await buildSittingSheetPdfBlob(pet);
      const slug = pet.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      downloadBlob(blob, `fiche-de-garde-${slug || 'animal'}.pdf`);
      onNotify('Fiche de garde PDF téléchargée.');
    } finally {
      setBusyPdf(false);
    }
  };

  const handleSendToMarge = async () => {
    setBusyPdf(true);
    try {
      const blob = await buildSittingSheetPdfBlob(pet);
      const slug = pet.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      await sendToAppInbox({
        sourceAppId: 'suricate',
        targetAppId: 'marge',
        file: blob,
        name: `fiche-de-garde-${slug || 'animal'}.pdf`,
        note: `Fiche de garde de ${pet.name}`,
      });
      onNotify('Fiche de garde envoyée dans Marge.');
      onOpenExternalApp('marge');
    } finally {
      setBusyPdf(false);
    }
  };

  const handleSendToPlume = async () => {
    const md = buildSittingMarkdown(pet);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const slug = pet.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    await sendToAppInbox({
      sourceAppId: 'suricate',
      targetAppId: 'plume',
      file: blob,
      name: `fiche-de-garde-${slug || 'animal'}.md`,
      note: `Fiche de garde de ${pet.name}`,
    });
    onNotify('Fiche de garde envoyée dans Plume.');
    onOpenExternalApp('plume');
  };

  const handleCopyText = async () => {
    const text = buildSittingMarkdown(pet).replace(/[#*]/g, '');
    await navigator.clipboard.writeText(text);
    setCopied(true);
    onNotify('Fiche de garde copiée dans le presse-papiers.');
    window.setTimeout(() => setCopied(false), 1800);
  };

  const checkedCount = pet.checklist.filter((i) => i.checked).length;
  const inputClass =
    'w-full px-3 py-2 text-sm rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)] focus:outline-none focus:border-[#6B5494]';

  return (
    <div className="space-y-6">
      {/* Top Export Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-4">
        <div>
          <h2 className="text-base font-semibold text-[var(--sk-ink)]">
            Fiche de garde · {pet.name}
          </h2>
          <p className="text-xs text-[var(--sk-muted)]">
            Partagez l’essentiel avec un proche ou un pet-sitter en un clic.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busyPdf}
            onClick={() => void handleDownloadPdf()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#6B5494] text-white hover:opacity-95 disabled:opacity-60 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            PDF imprimable
          </button>
          <button
            type="button"
            disabled={busyPdf}
            onClick={() => void handleSendToMarge()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[var(--sk-border)] text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            Marge
          </button>
          <button
            type="button"
            onClick={() => void handleSendToPlume()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[var(--sk-border)] text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            Plume
          </button>
          <button
            type="button"
            onClick={() => void handleCopyText()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[var(--sk-border)] text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copié' : 'Copier texte'}
          </button>
        </div>
      </div>

      {/* Main 2-column grid: Left = Editable sitting routines + Checklist | Right = Live Sitting Sheet Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 space-y-6">
          {/* Sitting Routines Editor */}
          <section className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-4">
            <h3 className="text-sm font-semibold text-[var(--sk-ink)]">
              Habitudes & conseils pour la garde
            </h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[var(--sk-muted)] mb-1">
                  Routine quotidienne (sorties, jeux, moments calmes)
                </label>
                <textarea
                  rows={2}
                  value={pet.sittingNotes.routine}
                  onChange={(e) => patchSitting('routine', e.target.value)}
                  placeholder="Ex. Balade de 30 min le matin, sortie libre dans le salon..."
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--sk-muted)] mb-1">
                  Litière / promenades / entretien
                </label>
                <textarea
                  rows={2}
                  value={pet.sittingNotes.litterOrWalks}
                  onChange={(e) => patchSitting('litterOrWalks', e.target.value)}
                  placeholder="Ex. Nettoyer la litière tous les soirs, sac dans le placard..."
                  className={inputClass}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--sk-muted)] mb-1">
                    Cachettes préférées
                  </label>
                  <input
                    type="text"
                    value={pet.sittingNotes.hidingSpots}
                    onChange={(e) => patchSitting('hidingSpots', e.target.value)}
                    placeholder="Sous le lit, derrière le canapé..."
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--sk-muted)] mb-1">
                    Peurs / choses à éviter
                  </label>
                  <input
                    type="text"
                    value={pet.sittingNotes.fears}
                    onChange={(e) => patchSitting('fears', e.target.value)}
                    placeholder="Aspirateur, orages, porte-fenêtre..."
                    className={inputClass}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--sk-muted)] mb-1">
                  Autres précisions utiles
                </label>
                <textarea
                  rows={2}
                  value={pet.sittingNotes.extras}
                  onChange={(e) => patchSitting('extras', e.target.value)}
                  placeholder="Clés, digicode, petites manies rassurantes..."
                  className={inputClass}
                />
              </div>
            </div>
          </section>

          {/* Reusable Travel / Sitting Checklist */}
          <section className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Luggage className="w-4 h-4 text-[#6B5494]" />
                <h3 className="text-sm font-semibold text-[var(--sk-ink)]">
                  Checklist Valise / Garde
                </h3>
                <span className="text-xs text-[var(--sk-muted)] tabular-nums">
                  ({checkedCount}/{pet.checklist.length})
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={uncheckAll}
                  className="text-xs text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
                >
                  Tout décocher
                </button>
                <span className="text-[var(--sk-border)]">·</span>
                <button
                  type="button"
                  onClick={resetChecklistBySpecies}
                  className="inline-flex items-center gap-1 text-xs text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Modèle espèce
                </button>
              </div>
            </div>

            {/* Progress bar */}
            {pet.checklist.length > 0 && (
              <div className="h-1.5 rounded-full bg-[var(--sk-surface-muted)] overflow-hidden">
                <div
                  className="h-full bg-[#6B5494] transition-all duration-200"
                  style={{ width: `${Math.round((checkedCount / pet.checklist.length) * 100)}%` }}
                />
              </div>
            )}

            <ul className="space-y-1.5">
              {pet.checklist.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-[var(--sk-surface-muted)] transition-colors group"
                >
                  <button
                    type="button"
                    onClick={() => toggleCheck(item.id)}
                    className="flex items-center gap-2.5 text-left flex-1 min-w-0 cursor-pointer"
                  >
                    {item.checked ? (
                      <CheckSquare className="w-4 h-4 text-[#6B5494] shrink-0" />
                    ) : (
                      <Square className="w-4 h-4 text-[var(--sk-muted)] shrink-0" />
                    )}
                    <span
                      className={`text-sm ${
                        item.checked
                          ? 'line-through text-[var(--sk-muted)]'
                          : 'text-[var(--sk-ink)]'
                      }`}
                    >
                      {item.label}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteCheckItem(item.id)}
                    className="opacity-0 group-hover:opacity-100 text-[var(--sk-muted)] hover:text-red-600 p-1 cursor-pointer"
                    aria-label="Retirer de la checklist"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>

            <form onSubmit={addCheckItem} className="flex gap-2 pt-1">
              <input
                type="text"
                value={newItemLabel}
                onChange={(e) => setNewItemLabel(e.target.value)}
                placeholder="Ajouter un élément à la valise..."
                className={inputClass}
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg bg-[#6B5494] text-white hover:opacity-95 shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Ajouter
              </button>
            </form>
          </section>
        </div>

        {/* Right: Live Printable Sitting Sheet Preview */}
        <aside className="lg:col-span-6 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] overflow-hidden shadow-sm">
          <div className="bg-[#6B5494] text-white px-5 py-4">
            <p className="text-[11px] uppercase tracking-wider opacity-85 font-medium">
              Aperçu Fiche de garde
            </p>
            <h3 className="text-lg font-bold mt-0.5">{pet.name}</h3>
            <p className="text-xs opacity-90 mt-0.5">
              {getSpeciesLabel(pet.species)}
              {pet.breed ? ` (${pet.breed})` : ''} · {formatPetAge(pet.birthDate)}
              {pet.icadNumber ? ` · I-CAD ${pet.icadNumber}` : ''}
            </p>
          </div>

          <div className="p-5 space-y-5 text-sm">
            {/* Guidelines Alert */}
            {pet.guidelines.length > 0 && (
              <div className="rounded-lg border border-amber-500/35 bg-amber-500/[0.06] p-3.5 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Consignes & réflexes importants
                </div>
                <ul className="list-disc pl-4 space-y-1 text-xs text-[var(--sk-ink)] leading-relaxed">
                  {pet.guidelines.map((g, i) => (
                    <li key={i}>{g}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Forbidden Food Alert */}
            {pet.foodMemo.forbidden.length > 0 && (
              <div className="rounded-lg border border-red-500/35 bg-red-500/[0.06] p-3.5 space-y-1">
                <p className="text-xs font-bold uppercase tracking-wider text-red-700 dark:text-red-400">
                  Aliments interdits / allergies / toxiques
                </p>
                <p className="text-xs text-[var(--sk-ink)] leading-relaxed">
                  {pet.foodMemo.forbidden.join(', ')}
                </p>
              </div>
            )}

            {/* Feeding */}
            <div className="space-y-1.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#6B5494] border-b border-[var(--sk-border)] pb-1">
                Alimentation & eau
              </h4>
              <dl className="space-y-1 text-xs">
                {pet.feeding.brand && (
                  <div>
                    <dt className="inline font-semibold text-[var(--sk-ink)]">Nourriture : </dt>
                    <dd className="inline text-[var(--sk-muted)]">{pet.feeding.brand}</dd>
                  </div>
                )}
                {pet.feeding.portions && (
                  <div>
                    <dt className="inline font-semibold text-[var(--sk-ink)]">Portions : </dt>
                    <dd className="inline text-[var(--sk-muted)]">{pet.feeding.portions}</dd>
                  </div>
                )}
                {pet.feeding.schedule && (
                  <div>
                    <dt className="inline font-semibold text-[var(--sk-ink)]">Horaires : </dt>
                    <dd className="inline text-[var(--sk-muted)]">{pet.feeding.schedule}</dd>
                  </div>
                )}
                {pet.feeding.waterNotes && (
                  <div>
                    <dt className="inline font-semibold text-[var(--sk-ink)]">Eau : </dt>
                    <dd className="inline text-[var(--sk-muted)]">{pet.feeding.waterNotes}</dd>
                  </div>
                )}
                {pet.foodMemo.treats.length > 0 && (
                  <div>
                    <dt className="inline font-semibold text-[var(--sk-ink)]">Friandises : </dt>
                    <dd className="inline text-[var(--sk-muted)]">
                      {pet.foodMemo.treats.join(', ')}
                    </dd>
                  </div>
                )}
              </dl>
            </div>

            {/* Routines */}
            <div className="space-y-1.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#6B5494] border-b border-[var(--sk-border)] pb-1">
                Habitudes & caractère
              </h4>
              <dl className="space-y-1 text-xs">
                {pet.temperament && (
                  <div>
                    <dt className="inline font-semibold text-[var(--sk-ink)]">Caractère : </dt>
                    <dd className="inline text-[var(--sk-muted)]">{pet.temperament}</dd>
                  </div>
                )}
                {pet.sittingNotes.routine && (
                  <div>
                    <dt className="inline font-semibold text-[var(--sk-ink)]">Routine : </dt>
                    <dd className="inline text-[var(--sk-muted)]">{pet.sittingNotes.routine}</dd>
                  </div>
                )}
                {pet.sittingNotes.litterOrWalks && (
                  <div>
                    <dt className="inline font-semibold text-[var(--sk-ink)]">
                      Litière / sorties :{' '}
                    </dt>
                    <dd className="inline text-[var(--sk-muted)]">
                      {pet.sittingNotes.litterOrWalks}
                    </dd>
                  </div>
                )}
                {pet.sittingNotes.hidingSpots && (
                  <div>
                    <dt className="inline font-semibold text-[var(--sk-ink)]">Cachettes : </dt>
                    <dd className="inline text-[var(--sk-muted)]">
                      {pet.sittingNotes.hidingSpots}
                    </dd>
                  </div>
                )}
                {pet.sittingNotes.fears && (
                  <div>
                    <dt className="inline font-semibold text-[var(--sk-ink)]">À éviter : </dt>
                    <dd className="inline text-[var(--sk-muted)]">{pet.sittingNotes.fears}</dd>
                  </div>
                )}
                {pet.sittingNotes.extras && (
                  <div>
                    <dt className="inline font-semibold text-[var(--sk-ink)]">Divers : </dt>
                    <dd className="inline text-[var(--sk-muted)]">{pet.sittingNotes.extras}</dd>
                  </div>
                )}
              </dl>
            </div>

            {/* Contacts */}
            <div className="space-y-1.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#6B5494] border-b border-[var(--sk-border)] pb-1">
                Contacts & vétérinaire
              </h4>
              <dl className="space-y-1 text-xs">
                <div>
                  <dt className="inline font-semibold text-[var(--sk-ink)]">Propriétaire : </dt>
                  <dd className="inline text-[var(--sk-muted)]">
                    {pet.ownerPhone || 'Non renseigné'}
                  </dd>
                </div>
                <div>
                  <dt className="inline font-semibold text-[var(--sk-ink)]">Vétérinaire : </dt>
                  <dd className="inline text-[var(--sk-muted)]">
                    {[pet.vetName, pet.vetPhone, pet.vetAddress].filter(Boolean).join(' · ') ||
                      'Non renseigné'}
                  </dd>
                </div>
                <div>
                  <dt className="inline font-semibold text-[var(--sk-ink)]">
                    Urgences vétérinaires :{' '}
                  </dt>
                  <dd className="inline text-[var(--sk-muted)]">
                    {pet.emergencyVetPhone || 'Non renseigné'}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
