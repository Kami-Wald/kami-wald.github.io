import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Home,
  Minus,
  PawPrint,
  Phone,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldPlus,
  Stethoscope,
  Trash2,
} from 'lucide-react';
import { sendToAppInbox } from '../../core/bus';
import {
  buildEmergencyKitPdfBlob,
  buildLostPetPosterPdfBlob,
  buildVetSummaryPdfBlob,
} from './pdfEngine';
import {
  computeSpeciesCountsFromPets,
  formatPetAge,
  formatPetWeight,
  formatSpeciesCountsSentence,
} from './storage';
import {
  CARE_EVENT_LABELS,
  getSpeciesLabel,
  OBSERVATION_CATEGORY_LABELS,
  PET_SPECIES_LIST,
  type EmergencyKitConfig,
  type EmergencyKitFont,
  type EmergencyKitLayout,
  type EmergencyKitPicto,
  type EmergencyKitPreset,
  type PetProfile,
  type PetSpecies,
} from './types';

interface EmergencyAndVetViewProps {
  pets: PetProfile[];
  activePet: PetProfile | null;
  emergencyKit: EmergencyKitConfig;
  onUpdateEmergencyKit: (next: EmergencyKitConfig) => void;
  onNotify: (msg: string) => void;
  onOpenExternalApp: (appId: 'marge' | 'plume') => void;
}

const PRESETS: Record<
  EmergencyKitPreset,
  {
    label: string;
    subtitle: string;
    accentColor: string;
    fontFamily: EmergencyKitFont;
    layout: EmergencyKitLayout;
    picto: EmergencyKitPicto;
  }
> = {
  classic: {
    label: 'Secours Classique',
    subtitle: 'Contraste fort, lecture immédiate',
    accentColor: '#C62828',
    fontFamily: 'sans',
    layout: 'banner',
    picto: 'alert',
  },
  atelier: {
    label: 'Atelier Doux',
    subtitle: 'S’intègre harmonieusement à la déco',
    accentColor: '#C2593F',
    fontFamily: 'serif',
    layout: 'framed',
    picto: 'paw',
  },
  modern: {
    label: 'Épuré Moderne',
    subtitle: 'Colonne graphique & repère net',
    accentColor: '#1E3A5F',
    fontFamily: 'sans',
    layout: 'sidebar',
    picto: 'home',
  },
};

const COLOR_SWATCHES = [
  { hex: '#C62828', name: 'Rouge secours' },
  { hex: '#C2593F', name: 'Terracotta' },
  { hex: '#2D6A4F', name: 'Vert sauge' },
  { hex: '#1E3A5F', name: 'Bleu ardoise' },
  { hex: '#6B5494', name: 'Prune' },
  { hex: '#1F2429', name: 'Encre noire' },
];

const PICTO_OPTIONS: Array<{ id: EmergencyKitPicto; label: string }> = [
  { id: 'paw', label: 'Patte' },
  { id: 'shield', label: 'Croix secours' },
  { id: 'alert', label: 'Alerte' },
  { id: 'home', label: 'Maison' },
  { id: 'none', label: 'Aucun' },
];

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

function PreviewPicto({
  picto,
  className,
}: {
  picto: EmergencyKitPicto;
  className?: string;
}) {
  if (picto === 'none') return null;
  if (picto === 'paw') return <PawPrint className={className} />;
  if (picto === 'shield') return <ShieldPlus className={className} />;
  if (picto === 'alert') return <AlertTriangle className={className} />;
  return <Home className={className} />;
}

function getFontFamilyClass(font: EmergencyKitFont): string {
  if (font === 'serif') return 'font-serif';
  if (font === 'mono') return 'font-mono';
  return 'font-sans';
}

export function EmergencyAndVetView({
  pets,
  activePet,
  emergencyKit,
  onUpdateEmergencyKit,
  onNotify,
  onOpenExternalApp,
}: EmergencyAndVetViewProps) {
  const [subTab, setSubTab] = useState<'kit' | 'vet' | 'lost'>('kit');
  const [busy, setBusy] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const patchKit = (partial: Partial<EmergencyKitConfig>) => {
    onUpdateEmergencyKit({ ...emergencyKit, ...partial });
  };

  const applyPreset = (preset: EmergencyKitPreset) => {
    const p = PRESETS[preset];
    patchKit({
      preset,
      accentColor: p.accentColor,
      fontFamily: p.fontFamily,
      layout: p.layout,
      picto: p.picto,
    });
  };

  const updateSpeciesRow = (index: number, species: PetSpecies, count: number) => {
    const next = emergencyKit.speciesCounts.map((row, i) =>
      i === index ? { species, count: Math.max(1, Math.min(99, count)) } : row,
    );
    patchKit({ speciesCounts: next });
  };

  const addSpeciesRow = () => {
    const used = new Set(emergencyKit.speciesCounts.map((s) => s.species));
    const available =
      PET_SPECIES_LIST.find((sp) => !used.has(sp.id))?.id ?? 'chat';
    patchKit({
      speciesCounts: [...emergencyKit.speciesCounts, { species: available, count: 1 }],
    });
  };

  const removeSpeciesRow = (index: number) => {
    const next = emergencyKit.speciesCounts.filter((_, i) => i !== index);
    patchKit({ speciesCounts: next });
  };

  const syncSpeciesFromPets = () => {
    patchKit({ speciesCounts: computeSpeciesCountsFromPets(pets) });
    onNotify('Nombre d’animaux synchronisé depuis vos profils Suricate.');
  };

  const handleDownloadKitPdf = async () => {
    setBusy(true);
    try {
      const blob = await buildEmergencyKitPdfBlob(emergencyKit);
      downloadBlob(blob, 'kit-urgence-animaux-logement-portefeuille.pdf');
      onNotify('Kit Secours PDF (pancarte + 2 cartes portefeuille) téléchargé.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendKitToMarge = async () => {
    setBusy(true);
    try {
      const blob = await buildEmergencyKitPdfBlob(emergencyKit);
      await sendToAppInbox({
        sourceAppId: 'suricate',
        targetAppId: 'marge',
        file: blob,
        name: 'kit-urgence-animaux.pdf',
        note: 'Pancarte logement + 2 cartes portefeuille (85 × 54 mm)',
      });
      onNotify('Kit Secours envoyé dans Marge.');
      onOpenExternalApp('marge');
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadVetPdf = async () => {
    if (!activePet) return;
    setBusy(true);
    try {
      const blob = await buildVetSummaryPdfBlob(activePet);
      const slug = activePet.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      downloadBlob(blob, `synthese-veterinaire-${slug || 'animal'}.pdf`);
      onNotify('Synthèse vétérinaire PDF téléchargée.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendVetToMarge = async () => {
    if (!activePet) return;
    setBusy(true);
    try {
      const blob = await buildVetSummaryPdfBlob(activePet);
      const slug = activePet.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      await sendToAppInbox({
        sourceAppId: 'suricate',
        targetAppId: 'marge',
        file: blob,
        name: `synthese-veterinaire-${slug || 'animal'}.pdf`,
        note: `Synthèse vétérinaire de ${activePet.name}`,
      });
      onNotify('Synthèse vétérinaire envoyée dans Marge.');
      onOpenExternalApp('marge');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyVetText = async () => {
    if (!activePet) return;
    const weights = [...activePet.weights]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 5)
      .map((w) => `- ${w.date} : ${formatPetWeight(w.value, activePet.weightUnit)}${w.note ? ` (${w.note})` : ''}`);
    const care = [...activePet.careEvents]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 8)
      .map((c) => `- ${c.date} · [${CARE_EVENT_LABELS[c.type]}] ${c.title}${c.nextDueDate ? ` (rappel ${c.nextDueDate})` : ''}`);
    const obs = [...activePet.observations]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 8)
      .map((o) => `- ${o.date} · [${OBSERVATION_CATEGORY_LABELS[o.category]}] ${o.title}${o.details ? ` : ${o.details}` : ''}`);

    const text = [
      `SYNTHÈSE VÉTÉRINAIRE — ${activePet.name}`,
      `${getSpeciesLabel(activePet.species)}${activePet.breed ? ` (${activePet.breed})` : ''} · ${formatPetAge(activePet.birthDate)} · ${activePet.neutered ? 'Stérilisé(e)' : 'Non stérilisé(e)'}`,
      activePet.icadNumber ? `I-CAD : ${activePet.icadNumber}` : '',
      '',
      'POIDS RÉCENTS :',
      ...(weights.length ? weights : ['Aucune pesée']),
      '',
      'SOINS & VACCINS :',
      ...(care.length ? care : ['Aucun soin enregistré']),
      '',
      'OBSERVATIONS :',
      ...(obs.length ? obs : ['Aucune observation']),
      activePet.foodMemo.forbidden.length
        ? `\nALLERGIES / INTERDITS : ${activePet.foodMemo.forbidden.join(', ')}`
        : '',
    ]
      .filter((l) => l !== '')
      .join('\n');

    await navigator.clipboard.writeText(text);
    setCopiedId('vet');
    onNotify('Synthèse vétérinaire copiée.');
    window.setTimeout(() => setCopiedId(null), 1800);
  };

  const handleDownloadLostPoster = async () => {
    if (!activePet) return;
    setBusy(true);
    try {
      const blob = await buildLostPetPosterPdfBlob(activePet);
      const slug = activePet.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      downloadBlob(blob, `affiche-animal-perdu-${slug || 'animal'}.pdf`);
      onNotify('Affiche Animal Perdu (A4 PDF) téléchargée.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendLostToMarge = async () => {
    if (!activePet) return;
    setBusy(true);
    try {
      const blob = await buildLostPetPosterPdfBlob(activePet);
      const slug = activePet.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      await sendToAppInbox({
        sourceAppId: 'suricate',
        targetAppId: 'marge',
        file: blob,
        name: `affiche-animal-perdu-${slug || 'animal'}.pdf`,
        note: `Affiche d'urgence pour ${activePet.name}`,
      });
      onNotify('Affiche envoyée dans Marge.');
      onOpenExternalApp('marge');
    } finally {
      setBusy(false);
    }
  };

  const copyString = async (id: string, val: string) => {
    await navigator.clipboard.writeText(val);
    setCopiedId(id);
    onNotify('Copié dans le presse-papiers.');
    window.setTimeout(() => setCopiedId(null), 1600);
  };

  const animalSentence = formatSpeciesCountsSentence(emergencyKit.speciesCounts);
  const fontClass = getFontFamilyClass(emergencyKit.fontFamily);
  const paperBg =
    emergencyKit.preset === 'atelier' ? 'bg-[#FBF9F5] text-[#1C2126]' : 'bg-white text-[#1C2126]';
  const inputClass =
    'w-full px-3 py-2 text-sm rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)] focus:outline-none focus:border-[#6B5494]';

  return (
    <div className="space-y-6">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--sk-border)] pb-3">
        <div className="inline-flex flex-wrap rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] p-1 gap-1">
          <button
            type="button"
            onClick={() => setSubTab('kit')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-sm font-medium rounded-md transition-colors cursor-pointer ${
              subTab === 'kit'
                ? 'bg-[#6B5494] text-white'
                : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
            }`}
          >
            <Home className="w-4 h-4" />
            Kit Secours (Logement & Portefeuille)
          </button>
          <button
            type="button"
            onClick={() => setSubTab('vet')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-sm font-medium rounded-md transition-colors cursor-pointer ${
              subTab === 'vet'
                ? 'bg-[#6B5494] text-white'
                : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
            }`}
          >
            <Stethoscope className="w-4 h-4" />
            Synthèse Vétérinaire
          </button>
          <button
            type="button"
            onClick={() => setSubTab('lost')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-sm font-medium rounded-md transition-colors cursor-pointer ${
              subTab === 'lost'
                ? 'bg-red-700 text-white'
                : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
            }`}
          >
            <ShieldAlert className="w-4 h-4" />
            Urgence / Animal perdu
          </button>
        </div>
      </div>

      {/* ================================================================= */}
      {/* TAB 1: CUSTOMIZABLE EMERGENCY KIT PDF STUDIO                      */}
      {/* ================================================================= */}
      {subTab === 'kit' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left column: Controls */}
          <div className="xl:col-span-6 space-y-5">
            {/* 1. 3 Presets */}
            <section className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-4 sm:p-5 space-y-3">
              <h3 className="text-sm font-semibold text-[var(--sk-ink)]">
                1. Choisir un modèle de base (personnalisable)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {(Object.keys(PRESETS) as EmergencyKitPreset[]).map((key) => {
                  const p = PRESETS[key];
                  const active = emergencyKit.preset === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => applyPreset(key)}
                      className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'border-[#6B5494] bg-[#6B5494]/8'
                          : 'border-[var(--sk-border)] hover:border-[var(--sk-muted)]'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: p.accentColor }}
                        />
                        <span className="text-xs font-semibold text-[var(--sk-ink)]">
                          {p.label}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--sk-muted)] mt-1 leading-snug">
                        {p.subtitle}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 2. Fine Visual Customization */}
            <section className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-4 sm:p-5 space-y-4">
              <h3 className="text-sm font-semibold text-[var(--sk-ink)]">
                2. Personnaliser l’apparence (pour votre intérieur)
              </h3>

              {/* Accent color */}
              <div className="space-y-2">
                <label className="block text-xs font-medium text-[var(--sk-muted)]">
                  Couleur d’accent
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {COLOR_SWATCHES.map((sw) => (
                    <button
                      key={sw.hex}
                      type="button"
                      title={sw.name}
                      onClick={() => patchKit({ accentColor: sw.hex })}
                      className={`w-7 h-7 rounded-full border-2 transition-transform cursor-pointer ${
                        emergencyKit.accentColor.toLowerCase() === sw.hex.toLowerCase()
                          ? 'border-[var(--sk-ink)] scale-110'
                          : 'border-transparent'
                      }`}
                      style={{ backgroundColor: sw.hex }}
                      aria-label={sw.name}
                    />
                  ))}
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)] cursor-pointer">
                    <span>Autre</span>
                    <input
                      type="color"
                      value={emergencyKit.accentColor}
                      onChange={(e) => patchKit({ accentColor: e.target.value })}
                      className="w-4 h-4 border-0 p-0 bg-transparent cursor-pointer"
                    />
                  </label>
                </div>
              </div>

              {/* Font family & Layout */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[var(--sk-muted)] mb-1.5">
                    Typographie
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'sans', label: 'Sans' },
                        { id: 'serif', label: 'Sérif' },
                        { id: 'mono', label: 'Mono' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => patchKit({ fontFamily: f.id })}
                        className={`py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                          emergencyKit.fontFamily === f.id
                            ? 'border-[#6B5494] bg-[#6B5494]/10 text-[#6B5494]'
                            : 'border-[var(--sk-border)] text-[var(--sk-muted)]'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--sk-muted)] mb-1.5">
                    Disposition des blocs
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'banner', label: 'Bandeau' },
                        { id: 'sidebar', label: 'Latéral' },
                        { id: 'framed', label: 'Encadré' },
                      ] as const
                    ).map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => patchKit({ layout: l.id })}
                        className={`py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                          emergencyKit.layout === l.id
                            ? 'border-[#6B5494] bg-[#6B5494]/10 text-[#6B5494]'
                            : 'border-[var(--sk-border)] text-[var(--sk-muted)]'
                        }`}
                      >
                        {l.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Vector Attention Pictogram */}
              <div>
                <label className="block text-xs font-medium text-[var(--sk-muted)] mb-1.5">
                  Pictogramme d’alerte
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {PICTO_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => patchKit({ picto: opt.id })}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                        emergencyKit.picto === opt.id
                          ? 'border-[#6B5494] bg-[#6B5494]/10 text-[#6B5494]'
                          : 'border-[var(--sk-border)] text-[var(--sk-muted)]'
                      }`}
                    >
                      <PreviewPicto picto={opt.id} className="w-3.5 h-3.5" />
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* 3. Species & Counts */}
            <section className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[var(--sk-ink)]">
                  3. Vos animaux à secourir
                </h3>
                <button
                  type="button"
                  onClick={syncSpeciesFromPets}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#6B5494] hover:underline cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Remplir depuis mes profils
                </button>
              </div>

              <div className="space-y-2">
                {emergencyKit.speciesCounts.map((row, idx) => (
                  <div key={`${row.species}-${idx}`} className="flex items-center gap-2">
                    <div className="inline-flex items-center rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]">
                      <button
                        type="button"
                        onClick={() => updateSpeciesRow(idx, row.species, row.count - 1)}
                        className="p-2 text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
                        aria-label="Diminuer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-8 text-center text-sm font-semibold tabular-nums">
                        {row.count}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateSpeciesRow(idx, row.species, row.count + 1)}
                        className="p-2 text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
                        aria-label="Augmenter"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <select
                      value={row.species}
                      onChange={(e) =>
                        updateSpeciesRow(idx, e.target.value as PetSpecies, row.count)
                      }
                      className={`${inputClass} flex-1`}
                    >
                      {PET_SPECIES_LIST.map((sp) => (
                        <option key={sp.id} value={sp.id}>
                          {row.count > 1 ? sp.plural : sp.singular}
                        </option>
                      ))}
                    </select>

                    {emergencyKit.speciesCounts.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeSpeciesRow(idx)}
                        className="p-2 text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
                        aria-label="Retirer cette espèce"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={addSpeciesRow}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--sk-ink)] hover:text-[#6B5494] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Ajouter une autre espèce
                </button>
                <span className="text-xs text-[var(--sk-muted)]">
                  Texte : <strong className="text-[var(--sk-ink)]">{animalSentence}</strong>
                </span>
              </div>
            </section>

            {/* 4. Texts & Trusted Contacts */}
            <section className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-4 sm:p-5 space-y-3.5">
              <h3 className="text-sm font-semibold text-[var(--sk-ink)]">
                4. Messages & contacts de confiance
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[var(--sk-muted)] mb-1">
                    Titre pancarte logement
                  </label>
                  <input
                    type="text"
                    value={emergencyKit.homeTitle}
                    onChange={(e) => patchKit({ homeTitle: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[var(--sk-muted)] mb-1">
                    Message pancarte logement
                  </label>
                  <input
                    type="text"
                    value={emergencyKit.homeSubtitle}
                    onChange={(e) => patchKit({ homeSubtitle: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[var(--sk-muted)] mb-1">
                    Indication de localisation (optionnel)
                  </label>
                  <input
                    type="text"
                    value={emergencyKit.homeLocationNote}
                    onChange={(e) => patchKit({ homeLocationNote: e.target.value })}
                    placeholder="Ex. Enclos dans le salon, chat souvent sous le lit..."
                    className={inputClass}
                  />
                </div>

                <div className="sm:col-span-2 pt-2 border-t border-[var(--sk-border)]">
                  <label className="block text-xs font-medium text-[var(--sk-muted)] mb-1">
                    Titre carte portefeuille
                  </label>
                  <input
                    type="text"
                    value={emergencyKit.walletTitle}
                    onChange={(e) => patchKit({ walletTitle: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[var(--sk-muted)] mb-1">
                    Adresse du logement (optionnel, sur la carte portefeuille)
                  </label>
                  <input
                    type="text"
                    value={emergencyKit.walletAddress}
                    onChange={(e) => patchKit({ walletAddress: e.target.value })}
                    placeholder="Rue, bâtiment, étage..."
                    className={inputClass}
                  />
                </div>

                {/* Contact 1 */}
                <div>
                  <label className="block text-xs font-medium text-[var(--sk-muted)] mb-1">
                    Contact de confiance 1 (nom)
                  </label>
                  <input
                    type="text"
                    value={emergencyKit.contact1Name}
                    onChange={(e) => patchKit({ contact1Name: e.target.value })}
                    placeholder="Ex. Camille (sœur / voisin)"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--sk-muted)] mb-1">
                    Téléphone contact 1
                  </label>
                  <input
                    type="tel"
                    value={emergencyKit.contact1Phone}
                    onChange={(e) => patchKit({ contact1Phone: e.target.value })}
                    placeholder="06 ..."
                    className={inputClass}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="inline-flex items-center gap-2 text-xs text-[var(--sk-ink)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={emergencyKit.contact1HasKeys}
                      onChange={(e) => patchKit({ contact1HasKeys: e.target.checked })}
                      className="accent-[#6B5494]"
                    />
                    Ce contact dispose d’un double des clés
                  </label>
                </div>

                {/* Contact 2 */}
                <div>
                  <label className="block text-xs font-medium text-[var(--sk-muted)] mb-1">
                    Contact de confiance 2 (optionnel)
                  </label>
                  <input
                    type="text"
                    value={emergencyKit.contact2Name}
                    onChange={(e) => patchKit({ contact2Name: e.target.value })}
                    placeholder="Nom du 2e proche"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--sk-muted)] mb-1">
                    Téléphone contact 2
                  </label>
                  <input
                    type="tel"
                    value={emergencyKit.contact2Phone}
                    onChange={(e) => patchKit({ contact2Phone: e.target.value })}
                    placeholder="06 ..."
                    className={inputClass}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="inline-flex items-center gap-2 text-xs text-[var(--sk-ink)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={emergencyKit.contact2HasKeys}
                      onChange={(e) => patchKit({ contact2HasKeys: e.target.checked })}
                      className="accent-[#6B5494]"
                    />
                    Ce 2e contact dispose d’un double des clés
                  </label>
                </div>
              </div>
            </section>
          </div>

          {/* Right column: Live WYSIWYG Preview + Export */}
          <div className="xl:col-span-6 space-y-5 xl:sticky xl:top-6">
            <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-4 sm:p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-[var(--sk-ink)]">
                    Aperçu en direct du kit PDF (page A4)
                  </h3>
                  <p className="text-xs text-[var(--sk-muted)]">
                    1 pancarte porte/fenêtre + 2 cartes portefeuille (85 × 54 mm) avec pointillés.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDownloadKitPdf()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#6B5494] text-white hover:opacity-95 disabled:opacity-60 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Télécharger PDF
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSendKitToMarge()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[var(--sk-border)] text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Marge
                  </button>
                </div>
              </div>

              {/* Apartment Door/Window Sign Live Preview */}
              <div className="space-y-2">
                <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--sk-muted)]">
                  Pancarte logement (porte d’entrée / fenêtre)
                </p>

                <div
                  className={`rounded-lg border border-dashed border-neutral-300 overflow-hidden shadow-sm ${paperBg} ${fontClass}`}
                >
                  {emergencyKit.layout === 'banner' && (
                    <div>
                      <div
                        className="px-5 py-4 text-white flex items-center gap-3.5"
                        style={{ backgroundColor: emergencyKit.accentColor }}
                      >
                        <PreviewPicto
                          picto={emergencyKit.picto}
                          className="w-9 h-9 shrink-0"
                        />
                        <h4 className="text-lg font-bold tracking-tight leading-tight">
                          {emergencyKit.homeTitle || 'ANIMAUX DANS CE LOGEMENT'}
                        </h4>
                      </div>
                      <div className="p-5 text-center space-y-3.5">
                        <p className="text-xs text-neutral-600">
                          {emergencyKit.homeSubtitle}
                        </p>
                        <div
                          className="py-3 px-4 rounded bg-neutral-100 border-2 text-sm font-bold uppercase tracking-wide"
                          style={{ borderColor: emergencyKit.accentColor }}
                        >
                          {animalSentence}
                        </div>
                        {emergencyKit.homeLocationNote && (
                          <p className="text-xs text-neutral-700 leading-relaxed">
                            {emergencyKit.homeLocationNote}
                          </p>
                        )}
                        {(emergencyKit.contact1Name || emergencyKit.contact1Phone) && (
                          <p className="text-[11px] font-semibold text-neutral-500 pt-2 border-t border-neutral-200">
                            Contact de confiance : {emergencyKit.contact1Name || 'Proche'} —{' '}
                            {emergencyKit.contact1Phone}
                            {emergencyKit.contact1HasKeys ? ' (dispose des clés)' : ''}
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  {emergencyKit.layout === 'sidebar' && (
                    <div className="flex min-h-[220px]">
                      <div
                        className="w-28 sm:w-32 shrink-0 text-white flex flex-col items-center justify-center gap-2.5 p-4"
                        style={{ backgroundColor: emergencyKit.accentColor }}
                      >
                        <PreviewPicto
                          picto={emergencyKit.picto}
                          className="w-10 h-10"
                        />
                        <span className="text-[11px] font-bold tracking-widest uppercase">
                          URGENCE
                        </span>
                      </div>
                      <div className="flex-1 p-5 flex flex-col justify-between gap-3">
                        <div className="space-y-2">
                          <h4 className="text-lg font-bold leading-tight">
                            {emergencyKit.homeTitle || 'ANIMAUX DANS CE LOGEMENT'}
                          </h4>
                          <p className="text-xs text-neutral-600">
                            {emergencyKit.homeSubtitle}
                          </p>
                          <div
                            className="w-10 h-0.5 my-2"
                            style={{ backgroundColor: emergencyKit.accentColor }}
                          />
                          <p
                            className="text-sm font-bold uppercase tracking-wide"
                            style={{ color: emergencyKit.accentColor }}
                          >
                            {animalSentence}
                          </p>
                          {emergencyKit.homeLocationNote && (
                            <p className="text-xs text-neutral-700 leading-relaxed">
                              {emergencyKit.homeLocationNote}
                            </p>
                          )}
                        </div>
                        {(emergencyKit.contact1Name || emergencyKit.contact1Phone) && (
                          <p className="text-[11px] font-semibold text-neutral-500 pt-2 border-t border-neutral-200">
                            Contact : {emergencyKit.contact1Name || 'Proche'} —{' '}
                            {emergencyKit.contact1Phone}
                            {emergencyKit.contact1HasKeys ? ' (clés)' : ''}
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  {emergencyKit.layout === 'framed' && (
                    <div className="p-4">
                      <div
                        className="border-2 p-5 text-center space-y-3"
                        style={{ borderColor: emergencyKit.accentColor }}
                      >
                        {emergencyKit.picto !== 'none' && (
                          <div
                            className="flex justify-center"
                            style={{ color: emergencyKit.accentColor }}
                          >
                            <PreviewPicto
                              picto={emergencyKit.picto}
                              className="w-8 h-8"
                            />
                          </div>
                        )}
                        <h4 className="text-lg font-bold tracking-tight leading-tight">
                          {emergencyKit.homeTitle || 'ANIMAUX DANS CE LOGEMENT'}
                        </h4>
                        <p className="text-xs text-neutral-600 max-w-md mx-auto">
                          {emergencyKit.homeSubtitle}
                        </p>
                        <div
                          className="w-16 h-0.5 mx-auto"
                          style={{ backgroundColor: emergencyKit.accentColor }}
                        />
                        <p
                          className="text-sm font-bold uppercase tracking-wide"
                          style={{ color: emergencyKit.accentColor }}
                        >
                          {animalSentence}
                        </p>
                        {emergencyKit.homeLocationNote && (
                          <p className="text-xs text-neutral-700 max-w-md mx-auto leading-relaxed">
                            {emergencyKit.homeLocationNote}
                          </p>
                        )}
                        {(emergencyKit.contact1Name || emergencyKit.contact1Phone) && (
                          <p className="text-[11px] font-semibold text-neutral-500 pt-2">
                            Contact de confiance : {emergencyKit.contact1Name || 'Proche'} —{' '}
                            {emergencyKit.contact1Phone}
                            {emergencyKit.contact1HasKeys ? ' (dispose des clés)' : ''}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Wallet Card Live Preview (exact ISO credit-card ratio 85.6 x 54 mm) */}
              <div className="space-y-2">
                <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--sk-muted)]">
                  Carte portefeuille (format carte bancaire 85 × 54 mm · ×2 sur le PDF)
                </p>

                <div
                  className={`max-w-[360px] aspect-[85.6/54] rounded-md border border-dashed border-neutral-300 overflow-hidden shadow-sm flex flex-col ${paperBg} ${fontClass}`}
                >
                  <div
                    className="px-3.5 py-2 text-white flex items-center gap-2 shrink-0"
                    style={{ backgroundColor: emergencyKit.accentColor }}
                  >
                    <PreviewPicto
                      picto={emergencyKit.picto}
                      className="w-4 h-4 shrink-0"
                    />
                    <span className="text-[11px] font-bold uppercase leading-tight">
                      {emergencyKit.walletTitle || 'J’AI DES ANIMAUX SEULS CHEZ MOI'}
                    </span>
                  </div>
                  <div className="p-3.5 flex-1 flex flex-col justify-between text-left">
                    <div className="space-y-1">
                      <p
                        className="text-xs font-bold uppercase"
                        style={{ color: emergencyKit.accentColor }}
                      >
                        {animalSentence}
                      </p>
                      <p className="text-[10px] text-neutral-600 leading-snug">
                        {emergencyKit.walletSubtitle}
                      </p>
                    </div>
                    <div className="space-y-0.5 text-[11px]">
                      {(emergencyKit.contact1Name || emergencyKit.contact1Phone) ? (
                        <p className="font-bold text-neutral-900 truncate">
                          1. {emergencyKit.contact1Name || 'Contact'} :{' '}
                          {emergencyKit.contact1Phone || '—'}
                          {emergencyKit.contact1HasKeys ? ' (clés)' : ''}
                        </p>
                      ) : (
                        <p className="text-[10px] italic text-neutral-400">
                          Renseignez votre contact de confiance à gauche
                        </p>
                      )}
                      {(emergencyKit.contact2Name || emergencyKit.contact2Phone) && (
                        <p className="text-neutral-800 truncate">
                          2. {emergencyKit.contact2Name || 'Contact 2'} :{' '}
                          {emergencyKit.contact2Phone || '—'}
                          {emergencyKit.contact2HasKeys ? ' (clés)' : ''}
                        </p>
                      )}
                      {emergencyKit.walletAddress && (
                        <p className="text-[10px] text-neutral-500 truncate pt-0.5">
                          Adresse : {emergencyKit.walletAddress}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: VET CONSULTATION SUMMARY                                   */}
      {/* ================================================================= */}
      {subTab === 'vet' && (
        !activePet ? (
          <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-8 text-center text-sm text-[var(--sk-muted)]">
            Sélectionnez ou créez d’abord un animal pour générer sa synthèse vétérinaire.
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-4">
              <div>
                <h2 className="text-base font-semibold text-[var(--sk-ink)]">
                  Synthèse vétérinaire · {activePet.name}
                </h2>
                <p className="text-xs text-[var(--sk-muted)]">
                  Tout l’historique récent réuni sur une page avant une consultation.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleDownloadVetPdf()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#176B5E] text-white hover:opacity-95 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Télécharger PDF
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSendVetToMarge()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[var(--sk-border)] text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  Marge
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyVetText()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[var(--sk-border)] text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                >
                  {copiedId === 'vet' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedId === 'vet' ? 'Copié' : 'Copier'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Identity & Weight */}
              <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-4">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#176B5E]">
                    Identité & suivi du poids
                  </h3>
                  <p className="text-sm text-[var(--sk-ink)] mt-1">
                    <strong>{activePet.name}</strong> · {getSpeciesLabel(activePet.species)}
                    {activePet.breed ? ` (${activePet.breed})` : ''} ·{' '}
                    {formatPetAge(activePet.birthDate)} ·{' '}
                    {activePet.neutered ? 'Stérilisé(e)' : 'Non stérilisé(e)'}
                  </p>
                  {activePet.icadNumber && (
                    <p className="text-xs text-[var(--sk-muted)] mt-1">
                      N° I-CAD : <span className="font-mono text-[var(--sk-ink)]">{activePet.icadNumber}</span>
                    </p>
                  )}
                </div>

                <div className="border-t border-[var(--sk-border)] pt-3 space-y-1.5">
                  <p className="text-xs font-semibold text-[var(--sk-ink)]">6 dernières pesées</p>
                  {activePet.weights.length > 0 ? (
                    <ul className="space-y-1 text-xs">
                      {[...activePet.weights]
                        .sort((a, b) => b.date.localeCompare(a.date))
                        .slice(0, 6)
                        .map((w) => (
                          <li key={w.id} className="flex items-center justify-between">
                            <span className="text-[var(--sk-muted)] tabular-nums">{w.date}</span>
                            <span className="font-semibold text-[var(--sk-ink)] tabular-nums">
                              {formatPetWeight(w.value, activePet.weightUnit)}
                            </span>
                          </li>
                        ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-[var(--sk-muted)]">Aucune pesée enregistrée.</p>
                  )}
                </div>

                {(activePet.foodMemo.forbidden.length > 0 || activePet.guidelines.length > 0) && (
                  <div className="border-t border-[var(--sk-border)] pt-3 space-y-1.5">
                    <p className="text-xs font-semibold text-[var(--sk-ink)]">
                      Allergies, interdits & particularités
                    </p>
                    {activePet.foodMemo.forbidden.length > 0 && (
                      <p className="text-xs text-red-700 dark:text-red-400">
                        Interdits : {activePet.foodMemo.forbidden.join(', ')}
                      </p>
                    )}
                    {activePet.guidelines.map((g, i) => (
                      <p key={i} className="text-xs text-[var(--sk-muted)]">
                        • {g}
                      </p>
                    ))}
                  </div>
                )}
              </div>

              {/* Care & Observations */}
              <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-4">
                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#176B5E]">
                    Derniers soins & vaccins
                  </h3>
                  {activePet.careEvents.length > 0 ? (
                    <ul className="space-y-2 text-xs">
                      {[...activePet.careEvents]
                        .sort((a, b) => b.date.localeCompare(a.date))
                        .slice(0, 8)
                        .map((c) => (
                          <li key={c.id} className="text-[var(--sk-ink)]">
                            <span className="text-[var(--sk-muted)] tabular-nums">{c.date}</span> ·{' '}
                            <strong>{CARE_EVENT_LABELS[c.type]}</strong> — {c.title}
                            {c.nextDueDate ? (
                              <span className="text-[var(--sk-muted)]">
                                {' '}
                                (rappel : {c.nextDueDate})
                              </span>
                            ) : null}
                          </li>
                        ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-[var(--sk-muted)]">Aucun soin enregistré.</p>
                  )}
                </div>

                <div className="border-t border-[var(--sk-border)] pt-3 space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#176B5E]">
                    Observations récentes
                  </h3>
                  {activePet.observations.length > 0 ? (
                    <ul className="space-y-2 text-xs">
                      {[...activePet.observations]
                        .sort((a, b) => b.date.localeCompare(a.date))
                        .slice(0, 8)
                        .map((o) => (
                          <li key={o.id} className="text-[var(--sk-ink)]">
                            <span className="text-[var(--sk-muted)] tabular-nums">{o.date}</span> ·{' '}
                            <strong>[{OBSERVATION_CATEGORY_LABELS[o.category]}]</strong> {o.title}
                            {o.details ? (
                              <span className="text-[var(--sk-muted)]"> — {o.details}</span>
                            ) : null}
                          </li>
                        ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-[var(--sk-muted)]">
                      Aucune observation notée pour l’instant.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )
      )}

      {/* ================================================================= */}
      {/* TAB 3: LOST PET / HIGH-CONTRAST EMERGENCY CARD & A4 POSTER        */}
      {/* ================================================================= */}
      {subTab === 'lost' && (
        !activePet ? (
          <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-8 text-center text-sm text-[var(--sk-muted)]">
            Sélectionnez ou créez d’abord un animal pour accéder au mode urgence.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* High-Contrast Emergency Card */}
            <div className="lg:col-span-7 rounded-xl border-2 border-red-600/70 bg-[var(--sk-surface)] overflow-hidden shadow-sm">
              <div className="bg-red-700 text-white px-5 py-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] uppercase tracking-widest font-bold opacity-90">
                    Mode urgence · Animal perdu
                  </p>
                  <h2 className="text-2xl font-bold mt-0.5">{activePet.name}</h2>
                  <p className="text-xs opacity-90">
                    {getSpeciesLabel(activePet.species)}
                    {activePet.breed ? ` · ${activePet.breed}` : ''} ·{' '}
                    {formatPetAge(activePet.birthDate)}
                  </p>
                </div>
                <ShieldAlert className="w-9 h-9 shrink-0 opacity-90" />
              </div>

              <div className="p-5 space-y-4">
                <div className="flex flex-col sm:flex-row gap-4">
                  {activePet.photoDataUrl ? (
                    <img
                      src={activePet.photoDataUrl}
                      alt={activePet.name}
                      className="w-36 h-36 rounded-xl object-cover border border-[var(--sk-border)] shrink-0"
                    />
                  ) : (
                    <div className="w-36 h-36 rounded-xl border border-dashed border-[var(--sk-border)] bg-[var(--sk-surface-muted)] flex items-center justify-center text-xs text-[var(--sk-muted)] text-center p-3 shrink-0">
                      Ajoutez une photo dans le profil pour l’affiche
                    </div>
                  )}

                  <div className="flex-1 space-y-2.5 text-sm">
                    <div className="p-3 rounded-lg bg-[var(--sk-bg)] border border-[var(--sk-border)] flex items-center justify-between gap-2">
                      <div>
                        <p className="text-[11px] uppercase tracking-wider text-[var(--sk-muted)] font-medium">
                          N° d’identification I-CAD
                        </p>
                        <p className="font-mono font-bold text-[var(--sk-ink)]">
                          {activePet.icadNumber || 'Non renseigné'}
                        </p>
                      </div>
                      {activePet.icadNumber && (
                        <button
                          type="button"
                          onClick={() => void copyString('icad', activePet.icadNumber)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                        >
                          {copiedId === 'icad' ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          Copier
                        </button>
                      )}
                    </div>

                    {activePet.distinctiveMarks && (
                      <div>
                        <p className="text-xs font-semibold text-[var(--sk-ink)]">
                          Signes distinctifs
                        </p>
                        <p className="text-xs text-[var(--sk-muted)] leading-relaxed">
                          {activePet.distinctiveMarks}
                        </p>
                      </div>
                    )}
                    {activePet.temperament && (
                      <div>
                        <p className="text-xs font-semibold text-[var(--sk-ink)]">Caractère</p>
                        <p className="text-xs text-[var(--sk-muted)] leading-relaxed">
                          {activePet.temperament}
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[var(--sk-border)]">
                  <div className="p-3 rounded-lg bg-red-600/8 border border-red-600/25">
                    <p className="text-[11px] font-semibold uppercase text-red-700 dark:text-red-400">
                      Téléphone propriétaire
                    </p>
                    <p className="text-base font-bold text-[var(--sk-ink)] mt-0.5 flex items-center gap-1.5">
                      <Phone className="w-4 h-4 text-red-700" />
                      {activePet.ownerPhone || 'À renseigner dans le profil'}
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-[var(--sk-bg)] border border-[var(--sk-border)]">
                    <p className="text-[11px] font-semibold uppercase text-[var(--sk-muted)]">
                      Vétérinaire / Urgences
                    </p>
                    <p className="text-xs font-semibold text-[var(--sk-ink)] mt-0.5">
                      {activePet.vetName || 'Clinique habituelle'} : {activePet.vetPhone || '—'}
                    </p>
                    {activePet.emergencyVetPhone && (
                      <p className="text-xs text-[var(--sk-muted)]">
                        Urgences : {activePet.emergencyVetPhone}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Poster Actions + Quick Reflexes */}
            <div className="lg:col-span-5 space-y-4">
              <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-3">
                <h3 className="text-sm font-semibold text-[var(--sk-ink)]">
                  Affiche A4 prête à imprimer
                </h3>
                <p className="text-xs text-[var(--sk-muted)] leading-relaxed">
                  Génère instantanément une affiche A4 haute lisibilité avec la photo de{' '}
                  <strong>{activePet.name}</strong>, ses signes distinctifs, son numéro I-CAD et
                  votre téléphone en très grand format.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDownloadLostPoster()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-red-700 text-white hover:bg-red-800 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Télécharger l’affiche PDF
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSendLostToMarge()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[var(--sk-border)] text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Ouvrir dans Marge
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-2.5">
                <h3 className="text-sm font-semibold text-[var(--sk-ink)]">
                  Réflexes immédiats
                </h3>
                <ol className="list-decimal pl-4 space-y-1.5 text-xs text-[var(--sk-muted)] leading-relaxed">
                  <li>Déclarer l’animal perdu sur le fichier national I-CAD avec son numéro de puce.</li>
                  <li>Prévenir votre vétérinaire, la mairie, la fourrière et les refuges voisins.</li>
                  <li>Inspecter les abris proches (caves, garages, buissons) au calme en fin de journée.</li>
                  <li>Déposer un linge ou sa litière à l’extérieur pour l’aider à retrouver son odeur.</li>
                </ol>
              </div>
            </div>
          </div>
        )
      )}
    </div>
  );
}
