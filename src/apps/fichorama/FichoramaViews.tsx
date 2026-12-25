import { useMemo, useState } from 'react';
import {
  Award,
  Copy,
  Dices,
  ExternalLink,
  Folder,
  FolderPlus,
  Heart,
  Send,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { AppIcon } from '../../components/AppIcon';
import { CATEGORY_COLORS } from './defaults';
import { formatRatingFr, sanitizeSafeUrl } from './storage';
import {
  STATUS_LABELS,
  type FichoramaCategory,
  type FichoramaCollection,
  type FichoramaSheet,
} from './types';

interface CollectionsViewProps {
  collections: FichoramaCollection[];
  sheets: FichoramaSheet[];
  categoriesById: Map<string, FichoramaCategory>;
  onCreateCollection: (name: string, description: string, color: string) => void;
  onDeleteCollection: (id: string) => void;
  onOpenSheet: (sheet: FichoramaSheet) => void;
  onCopySelection: (title: string, items: FichoramaSheet[]) => void;
  onSendToPlume: (title: string, items: FichoramaSheet[]) => void;
}

export function CollectionsView({
  collections,
  sheets,
  categoriesById,
  onCreateCollection,
  onDeleteCollection,
  onOpenSheet,
  onCopySelection,
  onSendToPlume,
}: CollectionsViewProps) {
  const [selectedId, setSelectedId] = useState<string>(collections[0]?.id ?? '');
  const [showNewForm, setShowNewForm] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState(CATEGORY_COLORS[1]);

  const activeCol = collections.find((c) => c.id === selectedId) ?? collections[0] ?? null;

  const colSheets = useMemo(() => {
    if (!activeCol) return [];
    return sheets.filter((s) => s.collectionIds.includes(activeCol.id));
  }, [activeCol, sheets]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) return;
    onCreateCollection(clean, description.trim(), color);
    setName('');
    setDescription('');
    setShowNewForm(false);
  };

  return (
    <div className="max-w-6xl mx-auto p-4 md:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-display font-bold">Collections multi-catégories</h2>
          <p className="text-xs text-[var(--sk-muted)]">
            Regroupez des fiches de catégories différentes dans un même carnet (ex. un week-end, des
            idées cadeaux ou une soirée).
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowNewForm((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-lg bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] text-xs font-medium cursor-pointer"
        >
          <FolderPlus className="w-4 h-4" />
          <span>Nouvelle collection</span>
        </button>
      </div>

      {showNewForm && (
        <form
          onSubmit={handleCreate}
          className="rounded-xl border border-[var(--sk-accent)]/50 bg-[var(--sk-surface)] p-4 space-y-3 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="font-semibold text-[var(--sk-muted)]">Nom de la collection</span>
              <input
                type="text"
                autoFocus
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex. Week-end à Nantes, Idées cadeaux Noël…"
                className="w-full h-9 px-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] font-semibold"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-[var(--sk-muted)]">Description courte</span>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ex. Hôtel, bons restos et musées repérés"
                className="w-full h-9 px-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {CATEGORY_COLORS.slice(0, 8).map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setColor(hex)}
                  style={{ backgroundColor: hex }}
                  aria-label={`Couleur ${hex}`}
                  className={`w-5 h-5 rounded-full cursor-pointer ${
                    color === hex ? 'ring-2 ring-offset-2 ring-[var(--sk-ink)]' : ''
                  }`}
                />
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowNewForm(false)}
                className="px-3 h-8 rounded-lg border border-[var(--sk-border)] cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="px-4 h-8 rounded-lg bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] font-semibold cursor-pointer"
              >
                Créer
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left List of Collections */}
        <div className="lg:col-span-4 space-y-2">
          {collections.length === 0 ? (
            <div className="p-6 rounded-xl border border-dashed border-[var(--sk-border-strong)] bg-[var(--sk-surface)] text-center text-xs text-[var(--sk-muted)]">
              Aucune collection pour le moment.
            </div>
          ) : (
            collections.map((col) => {
              const count = sheets.filter((s) => s.collectionIds.includes(col.id)).length;
              const active = activeCol?.id === col.id;
              return (
                <button
                  key={col.id}
                  type="button"
                  onClick={() => setSelectedId(col.id)}
                  className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer space-y-1 ${
                    active
                      ? 'border-[var(--sk-accent)] bg-[var(--sk-accent-soft)]/45'
                      : 'border-[var(--sk-border)] bg-[var(--sk-surface)] hover:border-[var(--sk-border-strong)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 font-semibold text-sm truncate">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: col.color }}
                      />
                      <span className="truncate">{col.name}</span>
                    </span>
                    <span className="font-mono-tabular text-xs text-[var(--sk-muted)] shrink-0">
                      {count}
                    </span>
                  </div>
                  {col.description && (
                    <p className="text-xs text-[var(--sk-muted)] line-clamp-2">{col.description}</p>
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Right: Sheets inside active collection */}
        <div className="lg:col-span-8">
          {activeCol ? (
            <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[var(--sk-border)]">
                <div>
                  <div className="flex items-center gap-2">
                    <Folder className="w-4 h-4" style={{ color: activeCol.color }} />
                    <h3 className="text-base font-display font-bold">{activeCol.name}</h3>
                  </div>
                  {activeCol.description && (
                    <p className="text-xs text-[var(--sk-muted)] mt-0.5">{activeCol.description}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  {colSheets.length > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => onCopySelection(activeCol.name, colSheets)}
                        className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg border border-[var(--sk-border)] hover:border-[var(--sk-accent)] cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copier</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onSendToPlume(activeCol.name, colSheets)}
                        className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg border border-[var(--sk-border)] hover:border-[var(--sk-accent)] cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5 text-[var(--sk-accent)]" />
                        <span>Vers Plume</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => onDeleteCollection(activeCol.id)}
                    title="Supprimer cette collection"
                    aria-label="Supprimer cette collection"
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-red-600 hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {colSheets.length === 0 ? (
                <p className="text-xs text-[var(--sk-muted)] py-8 text-center">
                  Cette collection est vide. Ouvrez n’importe quelle fiche (livre, resto, hôtel,
                  jeu…) et cochez « {activeCol.name} » pour l’y ajouter.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {colSheets.map((s) => {
                    const cat = categoriesById.get(s.categoryId);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => onOpenSheet(s)}
                        className="p-3.5 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-bg)]/50 hover:border-[var(--sk-accent)] text-left space-y-1.5 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--sk-muted)]">
                            {cat && (
                              <span
                                className="w-2 h-2 rounded-full"
                                style={{ backgroundColor: cat.color }}
                              />
                            )}
                            <span>{cat?.name ?? 'Fiche'}</span>
                          </span>
                          <span className="font-mono-tabular text-xs font-bold text-[var(--sk-accent)]">
                            {formatRatingFr(s.rating)}
                          </span>
                        </div>
                        <p className="text-sm font-semibold truncate">{s.title}</p>
                        {s.review && (
                          <p className="text-xs text-[var(--sk-muted)] line-clamp-2">{s.review}</p>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

interface StatsViewProps {
  sheets: FichoramaSheet[];
  categories: FichoramaCategory[];
  onOpenSheet: (sheet: FichoramaSheet) => void;
}

export function StatsView({ sheets, categories, onOpenSheet }: StatsViewProps) {
  const ratedSheets = useMemo(() => sheets.filter((s) => s.rating !== null), [sheets]);
  const avgRating = useMemo(() => {
    if (ratedSheets.length === 0) return null;
    const sum = ratedSheets.reduce((acc, s) => acc + (s.rating ?? 0), 0);
    return sum / ratedSheets.length;
  }, [ratedSheets]);

  const wishlistCount = sheets.filter((s) => s.status === 'wishlist').length;
  const favoritesCount = sheets.filter((s) => s.favorite).length;

  const topGlobal = useMemo(
    () =>
      [...ratedSheets]
        .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || b.updatedAt - a.updatedAt)
        .slice(0, 6),
    [ratedSheets],
  );

  const byCategory = useMemo(
    () =>
      categories
        .map((cat) => {
          const items = sheets.filter((s) => s.categoryId === cat.id);
          const rated = items.filter((s) => s.rating !== null);
          const avg =
            rated.length > 0
              ? rated.reduce((acc, s) => acc + (s.rating ?? 0), 0) / rated.length
              : null;
          const best = [...rated].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))[0] ?? null;
          return { cat, total: items.length, avg, best };
        })
        .filter((row) => row.total > 0)
        .sort((a, b) => b.total - a.total),
    [categories, sheets],
  );

  return (
    <div className="max-w-5xl mx-auto p-4 md:p-6 space-y-6">
      <div>
        <h2 className="text-lg font-display font-bold">Bilan &amp; Coups de cœur</h2>
        <p className="text-xs text-[var(--sk-muted)]">
          Vue d’ensemble de vos découvertes, moyennes et meilleures notes.
        </p>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)]">
          <p className="text-xs text-[var(--sk-muted)]">Total fiches</p>
          <p className="font-mono-tabular text-2xl font-bold mt-1">{sheets.length}</p>
        </div>
        <div className="p-4 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)]">
          <p className="text-xs text-[var(--sk-muted)]">Note moyenne</p>
          <p className="font-mono-tabular text-2xl font-bold text-[var(--sk-accent)] mt-1">
            {avgRating !== null ? `${avgRating.toFixed(1).replace('.', ',')}/10` : '—'}
          </p>
        </div>
        <div className="p-4 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)]">
          <p className="text-xs text-[var(--sk-muted)]">Favoris</p>
          <p className="font-mono-tabular text-2xl font-bold mt-1">{favoritesCount}</p>
        </div>
        <div className="p-4 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)]">
          <p className="text-xs text-[var(--sk-muted)]">À découvrir</p>
          <p className="font-mono-tabular text-2xl font-bold mt-1">{wishlistCount}</p>
        </div>
      </div>

      {/* Global Top Rated */}
      <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Award className="w-4 h-4 text-[var(--sk-accent)]" />
          <h3 className="text-sm font-semibold">Vos meilleures notes (toutes catégories)</h3>
        </div>

        {topGlobal.length === 0 ? (
          <p className="text-xs text-[var(--sk-muted)] py-4">
            Attribuez des notes sur 10 à vos fiches pour voir apparaître votre podium ici.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {topGlobal.map((s) => {
              const cat = categories.find((c) => c.id === s.categoryId);
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onOpenSheet(s)}
                  className="p-3.5 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-bg)]/55 hover:border-[var(--sk-accent)] text-left space-y-1 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[var(--sk-muted)] truncate">
                      {cat?.name ?? 'Fiche'}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono-tabular text-xs font-bold text-[var(--sk-accent)]">
                      <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                      <span>{formatRatingFr(s.rating)}</span>
                    </span>
                  </div>
                  <p className="text-sm font-semibold truncate">{s.title}</p>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Breakdown by Category */}
      <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-3">
        <h3 className="text-sm font-semibold">Par catégorie</h3>
        {byCategory.length === 0 ? (
          <p className="text-xs text-[var(--sk-muted)]">Aucune fiche enregistrée.</p>
        ) : (
          <div className="space-y-2.5">
            {byCategory.map(({ cat, total, avg, best }) => (
              <div
                key={cat.id}
                className="p-3 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-bg)]/45 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <div
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0"
                    style={{ backgroundColor: cat.color }}
                  >
                    <AppIcon name={cat.icon} className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="font-semibold text-sm">{cat.name}</p>
                    <p className="text-[11px] text-[var(--sk-muted)] font-mono-tabular">
                      {total} fiche{total > 1 ? 's' : ''}
                      {avg !== null ? ` · Moyenne ${avg.toFixed(1).replace('.', ',')}/10` : ''}
                    </p>
                  </div>
                </div>

                {best && (
                  <button
                    type="button"
                    onClick={() => onOpenSheet(best)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:border-[var(--sk-accent)] cursor-pointer"
                  >
                    <span className="text-[var(--sk-muted)]">Top :</span>
                    <strong className="max-w-[160px] truncate">{best.title}</strong>
                    <span className="font-mono-tabular font-bold text-[var(--sk-accent)]">
                      {formatRatingFr(best.rating)}
                    </span>
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

interface RandomPickModalProps {
  sheet: FichoramaSheet;
  category?: FichoramaCategory;
  poolSize: number;
  onReroll: () => void;
  onOpen: (sheet: FichoramaSheet) => void;
  onClose: () => void;
}

export function RandomPickModal({
  sheet,
  category,
  poolSize,
  onReroll,
  onOpen,
  onClose,
}: RandomPickModalProps) {
  const safeUrl = sanitizeSafeUrl(sheet.url);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Tirage au sort Fichorama"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-w-md w-full rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] shadow-xl overflow-hidden"
      >
        <div className="px-5 h-13 border-b border-[var(--sk-border)] flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Dices className="w-4 h-4 text-[var(--sk-accent)]" />
            <span>Tiré au sort ({poolSize} choix)</span>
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

        <div className="p-5 space-y-4">
          {sheet.photoDataUrl && (
            <div className="rounded-xl overflow-hidden aspect-[16/9] border border-[var(--sk-border)]">
              <img
                src={sheet.photoDataUrl}
                alt={sheet.title}
                className="w-full h-full object-cover"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--sk-muted)]">
                {category && (
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: category.color }}
                  />
                )}
                <span>{category?.name ?? 'Fiche'}</span>
                <span>· {STATUS_LABELS[sheet.status]}</span>
              </span>
              {sheet.rating !== null && (
                <span className="font-mono-tabular font-bold text-[var(--sk-accent)]">
                  {formatRatingFr(sheet.rating)}
                </span>
              )}
            </div>

            <h3 className="text-xl font-display font-bold text-[var(--sk-ink)] flex items-center gap-2">
              <span>{sheet.title}</span>
              {sheet.favorite && <Heart className="w-4 h-4 text-rose-500 fill-current shrink-0" />}
            </h3>

            {sheet.review && (
              <p className="text-xs text-[var(--sk-muted)] leading-relaxed">{sheet.review}</p>
            )}

            {safeUrl && (
              <a
                href={safeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs text-[var(--sk-accent)] hover:underline pt-1"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Ouvrir le lien utile</span>
              </a>
            )}
          </div>
        </div>

        <div className="px-5 py-3 border-t border-[var(--sk-border)] bg-[var(--sk-bg)]/50 flex items-center justify-between gap-2 text-xs">
          <button
            type="button"
            disabled={poolSize <= 1}
            onClick={onReroll}
            className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:border-[var(--sk-accent)] disabled:opacity-40 cursor-pointer"
          >
            <Dices className="w-3.5 h-3.5" />
            <span>Relancer</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpen(sheet);
            }}
            className="px-4 h-9 rounded-lg bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] font-semibold cursor-pointer"
          >
            Ouvrir la fiche
          </button>
        </div>
      </div>
    </div>
  );
}
