import { useMemo, useState } from 'react';
import { LayoutTemplate, Plus, Search, Trash2, X } from 'lucide-react';
import { CoverBanner, PageIconDisplay } from './covers';
import { BUILTIN_TEMPLATES } from './templates';
import type { KarnetoPageTemplate } from './types';

interface TemplateGalleryModalProps {
  open: boolean;
  customTemplates: KarnetoPageTemplate[];
  onClose: () => void;
  onUseTemplate: (template: KarnetoPageTemplate) => void;
  onDeleteCustomTemplate: (templateId: string) => void;
}

const CATEGORIES = [
  'Tous',
  'Organisation',
  'Projets',
  'Réflexion',
  'Personnel',
  'Création',
  'Mes modèles',
] as const;

export function TemplateGalleryModal({
  open,
  customTemplates,
  onClose,
  onUseTemplate,
  onDeleteCustomTemplate,
}: TemplateGalleryModalProps) {
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('Tous');
  const [search, setSearch] = useState('');

  const allTemplates = useMemo(
    () => [...customTemplates, ...BUILTIN_TEMPLATES],
    [customTemplates],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allTemplates.filter((tpl) => {
      if (category !== 'Tous' && tpl.category !== category) return false;
      if (!q) return true;
      return (
        tpl.name.toLowerCase().includes(q) ||
        tpl.description.toLowerCase().includes(q) ||
        tpl.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [allTemplates, category, search]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Galerie de modèles Karneto"
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-3 md:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[88vh] rounded-3xl border border-[#E2DDD2] dark:border-[var(--sk-border-strong)] bg-[#F8F6F1] dark:bg-[var(--sk-bg)] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-[#E7E2D8] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#176B5E]/12 text-[#176B5E] flex items-center justify-center">
              <LayoutTemplate className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold font-serif text-[var(--sk-ink)]">
                Galerie de modèles ({allTemplates.length})
              </h2>
              <p className="text-xs text-[var(--sk-muted)]">
                Choisis un modèle prêt à l’emploi — tu peux aussi enregistrer n’importe quelle page
                comme modèle personnel.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la galerie de modèles"
            className="p-2 rounded-xl border border-[#E7E2D8] dark:border-[var(--sk-border)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-3 border-b border-[#E7E2D8] dark:border-[var(--sk-border)] bg-white/70 dark:bg-[var(--sk-surface)]/60">
          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORIES.map((cat) => {
              const count =
                cat === 'Tous'
                  ? allTemplates.length
                  : allTemplates.filter((t) => t.category === cat).length;
              if (cat === 'Mes modèles' && count === 0) return null;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-3 py-1.5 rounded-xl text-xs transition-colors cursor-pointer ${
                    category === cat
                      ? 'bg-[#176B5E] text-white font-medium'
                      : 'bg-white dark:bg-[var(--sk-surface)] border border-[#E7E2D8] dark:border-[var(--sk-border)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                  }`}
                >
                  {cat} ({count})
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-56">
            <Search className="w-3.5 h-3.5 text-[var(--sk-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher un modèle…"
              className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-[#E2DDD2] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)] text-xs text-[var(--sk-ink)] focus:outline-none focus:border-[#176B5E]"
            />
          </div>
        </div>

        {/* Cards grid */}
        <div className="flex-1 overflow-y-auto p-6">
          {filtered.length === 0 ? (
            <div className="py-16 text-center text-xs text-[var(--sk-muted)]">
              Aucun modèle ne correspond à ta recherche.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filtered.map((tpl) => (
                <div
                  key={tpl.id}
                  className="group rounded-2xl border border-[#E7E2D8] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)] shadow-[0_2px_10px_rgba(23,107,94,0.05)] hover:shadow-[0_6px_20px_rgba(23,107,94,0.12)] hover:border-[#176B5E]/45 transition-all overflow-hidden flex flex-col"
                >
                  <div className="relative h-24 w-full">
                    <CoverBanner cover={tpl.cover} className="w-full h-full" />
                    <div className="absolute -bottom-5 left-4 w-11 h-11 rounded-2xl bg-white dark:bg-[var(--sk-surface)] border border-[#E7E2D8] dark:border-[var(--sk-border)] shadow-sm flex items-center justify-center">
                      <PageIconDisplay icon={tpl.icon} size="md" />
                    </div>
                    {tpl.isCustom && (
                      <button
                        type="button"
                        onClick={() => onDeleteCustomTemplate(tpl.id)}
                        title="Supprimer ce modèle personnel"
                        className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/55 hover:bg-red-600 text-white opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="pt-7 px-4 pb-4 flex-1 flex flex-col">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-sm font-semibold text-[var(--sk-ink)] leading-snug">
                        {tpl.name}
                      </h3>
                      <span className="text-[10px] font-medium text-[#176B5E] shrink-0">
                        {tpl.category}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--sk-muted)] mt-1 leading-relaxed flex-1">
                      {tpl.description}
                    </p>
                    <div className="pt-3 mt-3 border-t border-[#F0ECE3] dark:border-[var(--sk-border)] flex items-center justify-between">
                      <span className="text-[11px] text-[var(--sk-muted)]">
                        {tpl.blocks.length} bloc{tpl.blocks.length > 1 ? 's' : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onUseTemplate(tpl);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#176B5E] hover:bg-[#13594e] text-white text-xs font-medium cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Utiliser</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
