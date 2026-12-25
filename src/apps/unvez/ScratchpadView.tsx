import { useMemo, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  Copy,
  FilePlus2,
  NotebookPen,
  Send,
  Trash2,
} from 'lucide-react';
import { evaluateScratchpad, formatFrenchNumber } from './mathEngine';
import type { AngleUnit, UnvezScratchpadDoc } from './types';

interface ScratchpadViewProps {
  docs: UnvezScratchpadDoc[];
  activeId: string;
  angleUnit: AngleUnit;
  onSelectDoc: (id: string) => void;
  onCreateDoc: (preset?: { title: string; content: string }) => void;
  onUpdateDoc: (id: string, patch: Partial<UnvezScratchpadDoc>) => void;
  onDeleteDoc: (id: string) => void;
  onSaveAsMemo: (doc: UnvezScratchpadDoc, summary: string, totalText: string) => void;
  onSendToPlume: (title: string, textBody: string) => void;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

const QUICK_PRESETS: Array<{ label: string; title: string; content: string }> = [
  {
    label: 'Budget mensuel',
    title: 'Budget mensuel',
    content: `# Revenus
Salaire = 2200

# Charges fixes
Loyer = 790
Energie = 75
Internet = 32
Assurances = 55
Total_charges = Loyer + Energie + Internet + Assurances

# Disponible
Disponible = Salaire - Total_charges
Epargne_20 = Disponible * 20%`,
  },
  {
    label: 'Devis freelance',
    title: 'Estimation devis',
    content: `# Prestation
Jours = 4
Tarif_jour = 420
Sous_total_HT = Jours * Tarif_jour

# Frais & TVA
Frais_deplacement = 65
Total_HT = Sous_total_HT + Frais_deplacement
TVA_20 = Total_HT * 20%
Total_TTC = Total_HT + TVA_20`,
  },
  {
    label: 'Week-end à plusieurs',
    title: 'Partage week-end',
    content: `# Dépenses du groupe
Gite = 480
Courses = 165.40
Essence_peage = 92
Total_groupe = Gite + Courses + Essence_peage

# Part par personne
Personnes = 5
Par_personne = Total_groupe / Personnes`,
  },
];

export function ScratchpadView({
  docs,
  activeId,
  angleUnit,
  onSelectDoc,
  onCreateDoc,
  onUpdateDoc,
  onDeleteDoc,
  onSaveAsMemo,
  onSendToPlume,
  onNotify,
}: ScratchpadViewProps) {
  const [copiedLine, setCopiedLine] = useState<number | null>(null);

  const activeDoc = docs.find((d) => d.id === activeId) ?? docs[0] ?? null;

  const evaluation = useMemo(() => {
    if (!activeDoc) return null;
    return evaluateScratchpad(activeDoc.content, angleUnit);
  }, [activeDoc, angleUnit]);

  const copyText = async (text: string, lineNum: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedLine(lineNum);
      window.setTimeout(() => setCopiedLine(null), 1300);
      onNotify(`Copié : ${text}`, 'success');
    } catch {
      onNotify('Copie impossible dans ce navigateur.', 'error');
    }
  };

  const buildPlainSummary = (): string => {
    if (!activeDoc || !evaluation) return '';
    return evaluation.lines
      .map((line) => {
        if (line.isBlank) return '';
        if (line.isComment) return line.raw;
        if (line.value !== null) return `${line.raw}  =>  ${line.formatted}`;
        return line.raw;
      })
      .join('\n');
  };

  if (!activeDoc || !evaluation) {
    return (
      <div className="p-8 text-center text-xs text-[var(--sk-muted)]">
        <button
          type="button"
          onClick={() => onCreateDoc()}
          className="px-4 py-2 rounded-lg bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] font-medium cursor-pointer"
        >
          Créer un brouillon de calcul
        </button>
      </div>
    );
  }

  const lastNumericLine = [...evaluation.lines].reverse().find((l) => l.value !== null);

  return (
    <div className="max-w-6xl mx-auto p-4 md:p-6 space-y-4">
      {/* Top Bar: Document tabs + presets */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {docs.map((doc) => {
            const active = doc.id === activeDoc.id;
            return (
              <button
                key={doc.id}
                type="button"
                onClick={() => onSelectDoc(doc.id)}
                className={`inline-flex items-center gap-1.5 px-3 h-8 rounded-lg border text-xs transition-colors shrink-0 cursor-pointer ${
                  active
                    ? 'border-[var(--sk-accent)] bg-[var(--sk-accent-soft)]/60 text-[var(--sk-ink)] font-semibold'
                    : 'border-[var(--sk-border)] bg-[var(--sk-surface)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                }`}
              >
                <NotebookPen className="w-3.5 h-3.5" />
                <span className="max-w-[160px] truncate">{doc.title || 'Sans titre'}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => onCreateDoc({ title: 'Nouveau brouillon', content: '# Notes & calculs\n' })}
            className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg border border-dashed border-[var(--sk-border-strong)] text-xs text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:border-[var(--sk-accent)] cursor-pointer shrink-0"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            <span>Nouveau</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => {
              const summary = buildPlainSummary();
              const totalText = lastNumericLine
                ? lastNumericLine.formatted
                : formatFrenchNumber(evaluation.grandTotal);
              onSaveAsMemo(activeDoc, summary, totalText);
            }}
            className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:border-[var(--sk-accent)] cursor-pointer"
          >
            <BookmarkPlus className="w-3.5 h-3.5 text-[var(--sk-accent)]" />
            <span>Garder en mémo</span>
          </button>
          <button
            type="button"
            onClick={() => onSendToPlume(activeDoc.title || 'Brouillon Unvez', buildPlainSummary())}
            className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] hover:bg-[var(--sk-accent-hover)] font-medium cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Envoyer vers Plume</span>
          </button>
        </div>
      </div>

      {/* Main Split Calculation Sheet */}
      <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] overflow-hidden">
        {/* Sheet Header */}
        <div className="px-4 py-3 border-b border-[var(--sk-border)] flex flex-wrap items-center justify-between gap-2">
          <input
            type="text"
            value={activeDoc.title}
            onChange={(e) => onUpdateDoc(activeDoc.id, { title: e.target.value })}
            placeholder="Titre du brouillon…"
            aria-label="Titre du brouillon"
            className="text-base font-display font-bold bg-transparent text-[var(--sk-ink)] focus:outline-none flex-1 min-w-[200px]"
          />

          <div className="flex items-center gap-1.5 text-[11px]">
            <span className="text-[var(--sk-muted)] hidden sm:inline">Exemples :</span>
            {QUICK_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => onCreateDoc({ title: preset.title, content: preset.content })}
                className="px-2 py-1 rounded-md border border-[var(--sk-border)] bg-[var(--sk-bg)] hover:border-[var(--sk-accent)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
              >
                + {preset.label}
              </button>
            ))}
            {docs.length > 1 && (
              <button
                type="button"
                onClick={() => onDeleteDoc(activeDoc.id)}
                title="Supprimer ce brouillon"
                aria-label="Supprimer ce brouillon"
                className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--sk-muted)] hover:text-red-600 hover:bg-[var(--sk-surface-muted)] cursor-pointer ml-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Synchronized Left Editor + Right Live Results */}
        <div className="grid grid-cols-1 md:grid-cols-12 min-h-[380px]">
          {/* Editable Text Area */}
          <div className="md:col-span-8 border-b md:border-b-0 md:border-r border-[var(--sk-border)] p-4">
            <textarea
              value={activeDoc.content}
              onChange={(e) => onUpdateDoc(activeDoc.id, { content: e.target.value })}
              spellCheck={false}
              rows={Math.max(14, evaluation.lines.length + 2)}
              aria-label="Zone de brouillon de calcul"
              placeholder={'# Exemple\nLoyer = 780\nCourses = 340\nTotal = Loyer + Courses + 10%'}
              className="w-full h-full bg-transparent resize-none font-mono-tabular text-sm leading-7 text-[var(--sk-ink)] placeholder:text-[var(--sk-muted)]/50 focus:outline-none"
            />
          </div>

          {/* Real-time Aligned Result Column */}
          <div className="md:col-span-4 bg-[var(--sk-bg)]/55 p-4 space-y-0">
            <div className="md:hidden text-[11px] font-semibold text-[var(--sk-muted)] mb-2">
              Résultats ligne par ligne
            </div>
            {evaluation.lines.map((line) => (
              <div
                key={line.lineNumber}
                className="h-7 flex items-center justify-between gap-2 text-sm font-mono-tabular"
              >
                <span className="text-[10px] text-[var(--sk-muted)]/60 w-5 shrink-0 select-none">
                  {line.lineNumber}
                </span>

                {line.value !== null ? (
                  <button
                    type="button"
                    onClick={() => void copyText(line.formatted, line.lineNumber)}
                    title="Cliquer pour copier ce résultat"
                    className="flex-1 flex items-center justify-end gap-1.5 text-right font-semibold text-[var(--sk-accent)] hover:underline cursor-pointer truncate"
                  >
                    <span className="truncate">{line.formatted}</span>
                    {copiedLine === line.lineNumber ? (
                      <Check className="w-3 h-3 shrink-0" />
                    ) : (
                      <Copy className="w-3 h-3 opacity-35 shrink-0" />
                    )}
                  </button>
                ) : line.error ? (
                  <span
                    title={line.error}
                    className="flex-1 text-right text-[11px] text-amber-700 dark:text-amber-400 truncate"
                  >
                    {line.error}
                  </span>
                ) : (
                  <span className="flex-1 text-right text-[11px] text-[var(--sk-muted)]/40 select-none">
                    {line.isComment ? '—' : ''}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Footer Hints & Running Summary */}
        <div className="px-4 py-3 border-t border-[var(--sk-border)] bg-[var(--sk-bg)]/70 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="text-[11px] text-[var(--sk-muted)] flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>
              <strong className="text-[var(--sk-ink)]">Variables :</strong>{' '}
              <code>Loyer = 780</code> puis <code>Loyer * 12</code>
            </span>
            <span>
              <strong className="text-[var(--sk-ink)]">Mots-clés :</strong> <code>somme</code>,{' '}
              <code>prev</code>, <code>+ 20%</code>, <code># titre</code>
            </span>
          </div>

          <div className="flex items-center gap-4 font-mono-tabular">
            {lastNumericLine && (
              <span>
                <span className="text-[var(--sk-muted)]">Dernier résultat : </span>
                <strong className="text-[var(--sk-ink)]">{lastNumericLine.formatted}</strong>
              </span>
            )}
            <span>
              <span className="text-[var(--sk-muted)]">Somme des lignes : </span>
              <strong className="text-[var(--sk-accent)]">
                {formatFrenchNumber(evaluation.grandTotal)}
              </strong>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
