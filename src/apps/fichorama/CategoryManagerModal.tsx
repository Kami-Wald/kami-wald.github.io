import { useState } from 'react';
import { Eye, EyeOff, Plus, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { AppIcon } from '../../components/AppIcon';
import { CATEGORY_COLORS, CATEGORY_ICON_CHOICES } from './defaults';
import { makeFichoramaId } from './storage';
import type { FichoramaCategory, FichoramaFieldDef, FichoramaFieldType } from './types';

interface CategoryManagerModalProps {
  categories: FichoramaCategory[];
  sheetCountByCat: Record<string, number>;
  onToggleHidden: (catId: string) => void;
  onSaveCategory: (cat: FichoramaCategory) => void;
  onDeleteCategory: (catId: string) => void;
  onClose: () => void;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

interface EditableFieldRow {
  key: string;
  label: string;
  type: FichoramaFieldType;
  optionsText: string;
}

export function CategoryManagerModal({
  categories,
  sheetCountByCat,
  onToggleHidden,
  onSaveCategory,
  onDeleteCategory,
  onClose,
  onNotify,
}: CategoryManagerModalProps) {
  const [editingCat, setEditingCat] = useState<FichoramaCategory | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const [name, setName] = useState('');
  const [icon, setIcon] = useState('Star');
  const [color, setColor] = useState(CATEGORY_COLORS[0]);
  const [fieldRows, setFieldRows] = useState<EditableFieldRow[]>([]);

  const startCreate = () => {
    setEditingCat(null);
    setIsCreating(true);
    setName('');
    setIcon('Sparkles');
    setColor(CATEGORY_COLORS[categories.length % CATEGORY_COLORS.length]);
    setFieldRows([
      {
        key: 'f1',
        label: 'Type',
        type: 'multiselect',
        optionsText: 'Option 1, Option 2, Option 3',
      },
      {
        key: 'f2',
        label: 'Budget / Niveau',
        type: 'select',
        optionsText: 'Accessible, Moyen, Élevé',
      },
    ]);
  };

  const startEdit = (cat: FichoramaCategory) => {
    setIsCreating(false);
    setEditingCat(cat);
    setName(cat.name);
    setIcon(cat.icon);
    setColor(cat.color);
    setFieldRows(
      cat.fields.map((f) => ({
        key: f.key,
        label: f.label,
        type: f.type,
        optionsText: (f.options ?? []).join(', '),
      })),
    );
  };

  const cancelForm = () => {
    setIsCreating(false);
    setEditingCat(null);
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      onNotify('Donnez un nom à la catégorie.', 'error');
      return;
    }

    const builtFields: FichoramaFieldDef[] = fieldRows
      .filter((row) => row.label.trim().length > 0)
      .map((row, idx) => {
        const cleanKey =
          row.key ||
          row.label
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '_') ||
          `field_${idx + 1}`;
        const opts = row.optionsText
          .split(',')
          .map((o) => o.trim())
          .filter((o, i, arr) => o.length > 0 && arr.indexOf(o) === i);
        return {
          key: cleanKey,
          label: row.label.trim(),
          type: row.type === 'text' || opts.length === 0 ? 'text' : row.type,
          options: row.type !== 'text' && opts.length > 0 ? opts : undefined,
        };
      });

    const saved: FichoramaCategory = editingCat
      ? {
          ...editingCat,
          name: cleanName,
          icon,
          color,
          fields: builtFields,
        }
      : {
          id: makeFichoramaId('cat'),
          name: cleanName,
          icon,
          color,
          hidden: false,
          isBuiltin: false,
          fields: builtFields,
          order: categories.length + 1,
        };

    onSaveCategory(saved);
    cancelForm();
  };

  const visibleCount = categories.filter((c) => !c.hidden).length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Gérer les catégories Fichorama"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-w-2xl w-full max-h-[88vh] flex flex-col rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] shadow-xl overflow-hidden"
      >
        <div className="px-5 h-14 border-b border-[var(--sk-border)] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[var(--sk-accent)]" />
            <h2 className="text-sm font-semibold">
              Gérer les catégories ({visibleCount}/{categories.length} affichées)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 text-xs space-y-4">
          {isCreating || editingCat ? (
            <form onSubmit={handleSaveForm} className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">
                  {editingCat ? `Personnaliser « ${editingCat.name} »` : 'Nouvelle catégorie personnalisée'}
                </h3>
                <button
                  type="button"
                  onClick={cancelForm}
                  className="text-xs text-[var(--sk-muted)] hover:text-[var(--sk-ink)] underline cursor-pointer"
                >
                  Retour à la liste
                </button>
              </div>

              <label className="space-y-1 block">
                <span className="font-semibold text-[var(--sk-muted)]">Nom de la catégorie</span>
                <input
                  type="text"
                  autoFocus
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex. Vins & Thés, Concerts, Expositions, Excursions…"
                  className="w-full h-9 px-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] font-semibold"
                />
              </label>

              {/* Color & Icon */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <span className="font-semibold text-[var(--sk-muted)] block">Couleur</span>
                  <div className="flex flex-wrap gap-1.5">
                    {CATEGORY_COLORS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setColor(hex)}
                        style={{ backgroundColor: hex }}
                        aria-label={`Couleur ${hex}`}
                        className={`w-6 h-6 rounded-full cursor-pointer ${
                          color === hex ? 'ring-2 ring-offset-2 ring-[var(--sk-ink)]' : ''
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="font-semibold text-[var(--sk-muted)] block">Icône</span>
                  <div className="flex flex-wrap gap-1">
                    {CATEGORY_ICON_CHOICES.map((ic) => (
                      <button
                        key={ic.id}
                        type="button"
                        title={ic.label}
                        onClick={() => setIcon(ic.id)}
                        className={`w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer ${
                          icon === ic.id
                            ? 'border-[var(--sk-accent)] bg-[var(--sk-accent-soft)] text-[var(--sk-accent)]'
                            : 'border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-muted)]'
                        }`}
                      >
                        <AppIcon name={ic.id} className="w-4 h-4" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Custom Fields Builder */}
              <div className="space-y-2.5 pt-2 border-t border-[var(--sk-border)]">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-semibold text-[var(--sk-ink)] block">
                      Champs dédiés de cette catégorie
                    </span>
                    <span className="text-[11px] text-[var(--sk-muted)]">
                      Privilégiez « Choix multiples » ou « Choix unique » (options séparées par des
                      virgules).
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setFieldRows((prev) => [
                        ...prev,
                        {
                          key: `custom_${Date.now().toString(36)}`,
                          label: '',
                          type: 'multiselect',
                          optionsText: '',
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] hover:border-[var(--sk-accent)] cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Champ</span>
                  </button>
                </div>

                {fieldRows.map((row, idx) => (
                  <div
                    key={row.key}
                    className="p-3 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-bg)]/55 space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={row.label}
                        onChange={(e) =>
                          setFieldRows((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, label: e.target.value } : r)),
                          )
                        }
                        placeholder="Nom du champ (ex. Région, Ambiance…)"
                        className="flex-1 h-8 px-2.5 rounded-md border border-[var(--sk-border)] bg-[var(--sk-surface)] font-medium"
                      />
                      <select
                        value={row.type}
                        onChange={(e) =>
                          setFieldRows((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, type: e.target.value as FichoramaFieldType } : r,
                            ),
                          )
                        }
                        className="h-8 px-2 rounded-md border border-[var(--sk-border)] bg-[var(--sk-surface)]"
                      >
                        <option value="multiselect">Choix multiples</option>
                        <option value="select">Choix unique</option>
                        <option value="text">Texte libre</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => setFieldRows((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label="Supprimer ce champ"
                        className="w-8 h-8 rounded-md flex items-center justify-center text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {row.type !== 'text' && (
                      <input
                        type="text"
                        value={row.optionsText}
                        onChange={(e) =>
                          setFieldRows((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, optionsText: e.target.value } : r,
                            ),
                          )
                        }
                        placeholder="Options séparées par des virgules (ex. Sec, Fruité, Boisé, Bio)"
                        className="w-full h-8 px-2.5 rounded-md border border-[var(--sk-border)] bg-[var(--sk-surface)]"
                      />
                    )}
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={cancelForm}
                  className="px-3 h-9 rounded-lg border border-[var(--sk-border)] cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-4 h-9 rounded-lg bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] font-semibold cursor-pointer"
                >
                  Enregistrer la catégorie
                </button>
              </div>
            </form>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[var(--sk-muted)]">
                  Masquez les catégories qui ne vous servent pas (vos fiches restent conservées en
                  sécurité) ou créez vos propres catégories sur-mesure.
                </p>
                <button
                  type="button"
                  onClick={startCreate}
                  className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] font-medium cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Nouvelle catégorie</span>
                </button>
              </div>

              <div className="space-y-2">
                {categories.map((cat) => {
                  const count = sheetCountByCat[cat.id] ?? 0;
                  return (
                    <div
                      key={cat.id}
                      className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                        cat.hidden
                          ? 'border-[var(--sk-border)] bg-[var(--sk-bg)]/35 opacity-60'
                          : 'border-[var(--sk-border)] bg-[var(--sk-bg)]/65'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0"
                          style={{ backgroundColor: cat.color }}
                        >
                          <AppIcon name={cat.icon} className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-sm truncate">
                            {cat.name}{' '}
                            {cat.hidden && (
                              <span className="text-[11px] font-normal text-[var(--sk-muted)]">
                                (masquée)
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-[var(--sk-muted)] truncate">
                            {count} fiche{count > 1 ? 's' : ''} · {cat.fields.length} champs (
                            {cat.fields.map((f) => f.label).join(', ')})
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEdit(cat)}
                          className="px-2.5 h-8 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:border-[var(--sk-accent)] text-[11px] font-medium cursor-pointer"
                        >
                          Modifier
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleHidden(cat.id)}
                          title={cat.hidden ? 'Afficher cette catégorie' : 'Masquer cette catégorie'}
                          className={`inline-flex items-center gap-1 px-2.5 h-8 rounded-lg border text-[11px] font-medium cursor-pointer ${
                            cat.hidden
                              ? 'border-[var(--sk-accent)] bg-[var(--sk-accent-soft)] text-[var(--sk-accent)]'
                              : 'border-[var(--sk-border)] bg-[var(--sk-surface)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                          }`}
                        >
                          {cat.hidden ? (
                            <>
                              <Eye className="w-3.5 h-3.5" />
                              <span>Afficher</span>
                            </>
                          ) : (
                            <>
                              <EyeOff className="w-3.5 h-3.5" />
                              <span>Masquer</span>
                            </>
                          )}
                        </button>
                        {!cat.isBuiltin && count === 0 && (
                          <button
                            type="button"
                            onClick={() => onDeleteCategory(cat.id)}
                            aria-label={`Supprimer la catégorie ${cat.name}`}
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
