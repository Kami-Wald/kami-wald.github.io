import { ArrowRight, RotateCcw } from 'lucide-react';
import {
  computeOutputFilename,
  DEFAULT_RENAME_CONFIG,
  type BatchRenameConfig,
  type QueueItem,
} from './types';

interface BatchRenameBarProps {
  config: BatchRenameConfig;
  onChange: (next: BatchRenameConfig) => void;
  sampleItems: QueueItem[];
}

export function BatchRenameBar({ config, onChange, sampleItems }: BatchRenameBarProps) {
  const patch = (partial: Partial<BatchRenameConfig>) =>
    onChange({ ...config, ...partial, enabled: true });

  return (
    <div className="border-t border-[var(--sk-border)] pt-4 mt-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--sk-ink)] cursor-pointer">
            <input
              type="checkbox"
              checked={config.enabled}
              onChange={(e) => onChange({ ...config, enabled: e.target.checked })}
              className="accent-[#2B7A57] w-3.5 h-3.5 rounded cursor-pointer"
            />
            Activer le renommage en série à l’export
          </label>
        </div>

        {config.enabled && (
          <button
            type="button"
            onClick={() => onChange({ ...DEFAULT_RENAME_CONFIG })}
            className="inline-flex items-center gap-1 text-xs text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Réinitialiser
          </button>
        )}
      </div>

      {config.enabled && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <label className="space-y-1">
              <span className="block text-[11px] font-medium text-[var(--sk-muted)]">Préfixe</span>
              <input
                type="text"
                value={config.prefix}
                onChange={(e) => patch({ prefix: e.target.value })}
                placeholder="ex. dossier-2026-"
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)] focus:outline-none focus:border-[#2B7A57]"
              />
            </label>

            <label className="space-y-1">
              <span className="block text-[11px] font-medium text-[var(--sk-muted)]">Suffixe</span>
              <input
                type="text"
                value={config.suffix}
                onChange={(e) => patch({ suffix: e.target.value })}
                placeholder="ex. -web"
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)] focus:outline-none focus:border-[#2B7A57]"
              />
            </label>

            <label className="space-y-1">
              <span className="block text-[11px] font-medium text-[var(--sk-muted)]">Rechercher</span>
              <input
                type="text"
                value={config.findText}
                onChange={(e) => patch({ findText: e.target.value })}
                placeholder="Texte à remplacer"
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)] focus:outline-none focus:border-[#2B7A57]"
              />
            </label>

            <label className="space-y-1">
              <span className="block text-[11px] font-medium text-[var(--sk-muted)]">Remplacer par</span>
              <input
                type="text"
                value={config.replaceText}
                onChange={(e) => patch({ replaceText: e.target.value })}
                placeholder="Nouveau texte"
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)] focus:outline-none focus:border-[#2B7A57]"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
            <label className="inline-flex items-center gap-2 text-[var(--sk-ink)] cursor-pointer">
              <input
                type="checkbox"
                checked={config.numbering}
                onChange={(e) => patch({ numbering: e.target.checked })}
                className="accent-[#2B7A57] w-3.5 h-3.5 cursor-pointer"
              />
              Numéroter (-01, -02…)
            </label>

            {config.numbering && (
              <label className="inline-flex items-center gap-1.5 text-[var(--sk-muted)]">
                <span>Départ</span>
                <input
                  type="number"
                  min={0}
                  max={999}
                  value={config.startNumber}
                  onChange={(e) => patch({ startNumber: Math.max(0, Number(e.target.value) || 0) })}
                  className="w-16 px-2 py-1 text-xs font-mono-tabular rounded border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)]"
                />
              </label>
            )}

            <label className="inline-flex items-center gap-2 text-[var(--sk-ink)] cursor-pointer">
              <input
                type="checkbox"
                checked={config.slugify}
                onChange={(e) => patch({ slugify: e.target.checked })}
                className="accent-[#2B7A57] w-3.5 h-3.5 cursor-pointer"
              />
              Format Web propre (minuscules, sans accents ni espaces)
            </label>
          </div>

          {sampleItems.length > 0 && (
            <div className="pt-2 border-t border-[var(--sk-border)] space-y-1">
              <p className="text-[11px] font-medium text-[var(--sk-muted)]">
                Aperçu en direct
              </p>
              <div className="space-y-1">
                {sampleItems.slice(0, 3).map((item, idx) => (
                  <div
                    key={item.id}
                    className="flex items-center gap-2 text-xs font-mono-tabular text-[var(--sk-muted)]"
                  >
                    <span className="truncate max-w-[42%]">{item.originalName}</span>
                    <ArrowRight className="w-3 h-3 shrink-0 text-[#2B7A57]" />
                    <span className="truncate font-medium text-[var(--sk-ink)]">
                      {computeOutputFilename(item.originalName, item.targetFormat, config, idx)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
