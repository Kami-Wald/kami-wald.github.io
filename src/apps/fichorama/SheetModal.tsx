import { useRef, useState } from 'react';
import {
  Check,
  ExternalLink,
  Folder,
  Heart,
  History,
  ImagePlus,
  Link2,
  Plus,
  Sparkles,
  Star,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import { AppIcon } from '../../components/AppIcon';
import {
  compressImageFileToDataUrl,
  formatRatingFr,
  makeFichoramaId,
  sanitizeSafeUrl,
} from './storage';
import {
  RECOMMEND_LABELS,
  STATUS_LABELS,
  type FichoramaCategory,
  type FichoramaCollection,
  type FichoramaSheet,
  type FichoramaVisitEntry,
  type RecommendVerdict,
  type SheetStatus,
} from './types';

interface SheetModalProps {
  sheet: FichoramaSheet;
  isNew: boolean;
  categories: FichoramaCategory[];
  collections: FichoramaCollection[];
  onSave: (next: FichoramaSheet) => void;
  onDelete?: (id: string) => void;
  onClose: () => void;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

export function SheetModal({
  sheet,
  isNew,
  categories,
  collections,
  onSave,
  onDelete,
  onClose,
  onNotify,
}: SheetModalProps) {
  const [draft, setDraft] = useState<FichoramaSheet>(() => ({
    ...sheet,
    fields: { ...(sheet.fields ?? {}) },
    tags: [...(sheet.tags ?? [])],
    collectionIds: [...(sheet.collectionIds ?? [])],
    history: [...(sheet.history ?? [])],
  }));
  const [tagsInput, setTagsInput] = useState((sheet.tags ?? []).join(', '));
  const [addingVisit, setAddingVisit] = useState(false);
  const [visitDate, setVisitDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [visitRating, setVisitRating] = useState<string>(
    sheet.rating !== null ? String(sheet.rating) : '8',
  );
  const [visitNote, setVisitNote] = useState('');
  const [updateMainFromVisit, setUpdateMainFromVisit] = useState(true);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const visibleOrCurrentCats = categories.filter(
    (c) => !c.hidden || c.id === draft.categoryId,
  );
  const activeCategory =
    categories.find((c) => c.id === draft.categoryId) ?? categories[0];

  const handlePhotoUpload = async (file: File | undefined) => {
    if (!file) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      setDraft((prev) => ({ ...prev, photoDataUrl: dataUrl }));
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Impossible d’importer cette image.',
        'error',
      );
    }
  };

  const toggleMultiOption = (fieldKey: string, option: string) => {
    setDraft((prev) => {
      const current = prev.fields[fieldKey];
      const list = Array.isArray(current) ? current : [];
      const next = list.includes(option)
        ? list.filter((x) => x !== option)
        : [...list, option];
      return {
        ...prev,
        fields: { ...prev.fields, [fieldKey]: next },
      };
    });
  };

  const setSingleField = (fieldKey: string, value: string) => {
    setDraft((prev) => ({
      ...prev,
      fields: { ...prev.fields, [fieldKey]: value },
    }));
  };

  const toggleCollection = (colId: string) => {
    setDraft((prev) => ({
      ...prev,
      collectionIds: prev.collectionIds.includes(colId)
        ? prev.collectionIds.filter((x) => x !== colId)
        : [...prev.collectionIds, colId],
    }));
  };

  const handleAddVisit = () => {
    const parsedNum = Number(visitRating.replace(',', '.'));
    const validRating =
      visitRating.trim() !== '' && Number.isFinite(parsedNum)
        ? Math.max(0, Math.min(10, Math.round(parsedNum * 2) / 2))
        : null;
    const entry: FichoramaVisitEntry = {
      id: makeFichoramaId('vis'),
      date: visitDate || new Date().toISOString().slice(0, 10),
      rating: validRating,
      note: visitNote.trim(),
    };
    setDraft((prev) => ({
      ...prev,
      status: prev.status === 'wishlist' ? 'done' : prev.status,
      rating: updateMainFromVisit && validRating !== null ? validRating : prev.rating,
      history: [entry, ...prev.history],
    }));
    setVisitNote('');
    setAddingVisit(false);
    onNotify('Entrée ajoutée à l’historique de la fiche.', 'success');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = draft.title.trim();
    if (!cleanTitle) {
      onNotify('Indiquez au moins un titre pour enregistrer la fiche.', 'error');
      return;
    }
    const cleanTags = tagsInput
      .split(',')
      .map((t) => t.trim())
      .filter((t, idx, arr) => t.length > 0 && arr.indexOf(t) === idx);

    onSave({
      ...draft,
      title: cleanTitle,
      tags: cleanTags,
      updatedAt: Date.now(),
    });
  };

  const safeHref = sanitizeSafeUrl(draft.url);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isNew ? 'Nouvelle fiche Fichorama' : `Modifier ${draft.title}`}
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        className="max-w-2xl w-full max-h-[90vh] flex flex-col rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] shadow-xl overflow-hidden"
      >
        <input
          ref={photoInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            void handlePhotoUpload(e.target.files?.[0]);
            e.target.value = '';
          }}
        />

        {/* Header */}
        <div className="px-5 h-14 border-b border-[var(--sk-border)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {activeCategory && (
              <div
                className="w-7 h-7 rounded-md flex items-center justify-center text-white shrink-0"
                style={{ backgroundColor: activeCategory.color }}
              >
                <AppIcon name={activeCategory.icon} className="w-3.5 h-3.5" />
              </div>
            )}
            <h2 className="text-sm font-semibold truncate">
              {isNew ? 'Nouvelle fiche' : draft.title || 'Modifier la fiche'}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setDraft((p) => ({ ...p, favorite: !p.favorite }))}
              aria-pressed={draft.favorite}
              title={draft.favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
              className={`w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer ${
                draft.favorite
                  ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                  : 'text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)]'
              }`}
            >
              <Heart className={`w-4 h-4 ${draft.favorite ? 'fill-current' : ''}`} />
            </button>
            {!isNew && onDelete && (
              <button
                type="button"
                onClick={() => onDelete(draft.id)}
                title="Supprimer cette fiche"
                aria-label="Supprimer cette fiche"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-red-600 hover:bg-[var(--sk-surface-muted)] cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {/* Quick promote banner if wishlist */}
          {draft.status === 'wishlist' && !isNew && (
            <div className="p-3 rounded-xl border border-[var(--sk-accent)]/40 bg-[var(--sk-accent-soft)]/35 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--sk-ink)]">
                <Sparkles className="w-3.5 h-3.5 text-[var(--sk-accent)]" />
                <span>Cette fiche est dans ta liste « À découvrir ».</span>
              </span>
              <button
                type="button"
                onClick={() =>
                  setDraft((p) => ({
                    ...p,
                    status: 'done',
                    rating: p.rating ?? 8,
                  }))
                }
                className="inline-flex items-center gap-1.5 px-3 h-7 rounded-md bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] font-semibold cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>J’ai testé ! Passer en noté</span>
              </button>
            </div>
          )}

          {/* Top Row: Photo + Title + Category + Status */}
          <div className="flex flex-col sm:flex-row gap-4">
            {/* Local Photo Box */}
            <div className="sm:w-36 shrink-0">
              {draft.photoDataUrl ? (
                <div className="relative group rounded-xl overflow-hidden border border-[var(--sk-border)] aspect-[4/3] sm:aspect-square bg-[var(--sk-bg)]">
                  <img
                    src={draft.photoDataUrl}
                    alt={draft.title}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      className="px-2 py-1 rounded-md bg-white text-slate-900 text-[11px] font-medium cursor-pointer"
                    >
                      Changer
                    </button>
                    <button
                      type="button"
                      onClick={() => setDraft((p) => ({ ...p, photoDataUrl: undefined }))}
                      aria-label="Retirer la photo"
                      className="w-7 h-7 rounded-md bg-red-600 text-white flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="w-full aspect-[4/2] sm:aspect-square rounded-xl border border-dashed border-[var(--sk-border-strong)] bg-[var(--sk-bg)]/60 hover:border-[var(--sk-accent)] flex flex-col items-center justify-center gap-1.5 text-[var(--sk-muted)] hover:text-[var(--sk-accent)] transition-colors cursor-pointer"
                >
                  <ImagePlus className="w-5 h-5" />
                  <span className="text-[11px] font-medium">Photo locale</span>
                </button>
              )}
            </div>

            {/* Core Identity */}
            <div className="flex-1 space-y-3">
              <label className="space-y-1 block">
                <span className="font-semibold text-[var(--sk-muted)]">
                  Titre * <span className="font-normal">(seul champ obligatoire)</span>
                </span>
                <input
                  type="text"
                  required
                  autoFocus={isNew}
                  value={draft.title}
                  onChange={(e) => setDraft((p) => ({ ...p, title: e.target.value }))}
                  placeholder="Nom du livre, resto, film, jeu, lieu…"
                  className="w-full h-10 px-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-sm font-semibold text-[var(--sk-ink)] focus:outline-none focus:border-[var(--sk-accent)]"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1 block">
                  <span className="font-semibold text-[var(--sk-muted)]">
                    Catégorie unique
                  </span>
                  <select
                    value={draft.categoryId}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        categoryId: e.target.value,
                        fields: {},
                      }))
                    }
                    className="w-full h-9 px-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] font-medium"
                  >
                    {visibleOrCurrentCats.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="space-y-1">
                  <span className="font-semibold text-[var(--sk-muted)] block">Statut</span>
                  <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]">
                    {(['done', 'in_progress', 'wishlist'] as SheetStatus[]).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() =>
                          setDraft((p) => ({
                            ...p,
                            status: st,
                            rating: st === 'done' ? p.rating : null,
                            recommend: st === 'done' ? p.recommend : '',
                          }))
                        }
                        className={`py-1.5 rounded-md text-[11px] font-medium cursor-pointer ${
                          draft.status === st
                            ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] font-semibold shadow-2xs'
                            : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                        }`}
                      >
                        {st === 'done' ? 'Testé' : st === 'in_progress' ? 'En cours' : 'Envie'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Rating /10 + Recommend Verdict — ONLY when status is 'done' (Testé / Vu) */}
          {draft.status === 'done' && (
            <div className="p-4 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-bg)]/55 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--sk-ink)]">
                <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                <span>Note sur 10</span>
              </span>
              <div className="flex items-center gap-2">
                <span className="font-mono-tabular text-base font-bold text-[var(--sk-accent)]">
                  {formatRatingFr(draft.rating)}
                </span>
                {draft.rating !== null ? (
                  <button
                    type="button"
                    onClick={() => setDraft((p) => ({ ...p, rating: null }))}
                    className="text-[11px] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] underline cursor-pointer"
                  >
                    Retirer la note
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setDraft((p) => ({ ...p, rating: 8 }))}
                    className="text-[11px] text-[var(--sk-accent)] font-medium underline cursor-pointer"
                  >
                    Attribuer une note
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center gap-3">
              <input
                type="range"
                min={0}
                max={10}
                step={0.5}
                value={draft.rating ?? 0}
                onChange={(e) => setDraft((p) => ({ ...p, rating: Number(e.target.value) }))}
                className="flex-1 accent-[var(--sk-accent)] cursor-pointer"
              />
              <div className="hidden sm:flex items-center gap-1 font-mono-tabular text-[11px]">
                {[6, 7, 8, 9, 10].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setDraft((p) => ({ ...p, rating: val }))}
                    className={`w-7 h-7 rounded-md border cursor-pointer ${
                      draft.rating === val
                        ? 'border-[var(--sk-accent)] bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] font-bold'
                        : 'border-[var(--sk-border)] bg-[var(--sk-surface)] text-[var(--sk-muted)]'
                    }`}
                  >
                    {val}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-2 border-t border-[var(--sk-border)]/80 flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-[var(--sk-muted)]">Verdict rapide</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {(['yes', 'maybe', 'no'] as Exclude<RecommendVerdict, ''>[]).map((v) => {
                  const active = draft.recommend === v;
                  return (
                    <button
                      key={v}
                      type="button"
                      onClick={() =>
                        setDraft((p) => ({ ...p, recommend: active ? '' : v }))
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer ${
                        active
                          ? 'border-[var(--sk-accent)] bg-[var(--sk-accent-soft)] text-[var(--sk-accent)] font-semibold'
                          : 'border-[var(--sk-border)] bg-[var(--sk-surface)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                      }`}
                    >
                      {v === 'yes' && <ThumbsUp className="w-3 h-3" />}
                      {v === 'no' && <ThumbsDown className="w-3 h-3" />}
                      <span>{RECOMMEND_LABELS[v]}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
          )}

          {/* Dedicated Category Fields (Multi-select / Select prioritized!) */}
          {activeCategory && activeCategory.fields.length > 0 && (
            <div className="space-y-3.5 pt-1">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--sk-muted)]">
                Critères · {activeCategory.name}
              </p>

              <div className="space-y-3.5">
                {activeCategory.fields.map((field) => {
                  const rawVal = draft.fields[field.key];

                  if (field.type === 'multiselect' && field.options && field.options.length > 0) {
                    const selected = Array.isArray(rawVal) ? rawVal : [];
                    return (
                      <div key={field.key} className="space-y-1.5">
                        <span className="font-semibold text-[var(--sk-muted)] block">
                          {field.label}{' '}
                          <span className="font-normal opacity-75">(choix multiples)</span>
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {field.options.map((opt) => {
                            const active = selected.includes(opt);
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => toggleMultiOption(field.key, opt)}
                                className={`px-2.5 py-1 rounded-md border text-xs transition-colors cursor-pointer ${
                                  active
                                    ? 'border-[var(--sk-accent)] bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] font-medium'
                                    : 'border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)] hover:border-[var(--sk-border-strong)]'
                                }`}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  }

                  if (field.type === 'select' && field.options && field.options.length > 0) {
                    const current = typeof rawVal === 'string' ? rawVal : '';
                    return (
                      <div key={field.key} className="space-y-1.5">
                        <span className="font-semibold text-[var(--sk-muted)] block">
                          {field.label}
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {field.options.map((opt) => {
                            const active = current === opt;
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => setSingleField(field.key, active ? '' : opt)}
                                className={`px-2.5 py-1 rounded-md border text-xs transition-colors cursor-pointer ${
                                  active
                                    ? 'border-[var(--sk-accent)] bg-[var(--sk-accent-soft)] text-[var(--sk-accent)] font-semibold'
                                    : 'border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)] hover:border-[var(--sk-border-strong)]'
                                }`}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  }

                  return (
                    <label key={field.key} className="space-y-1 block">
                      <span className="font-semibold text-[var(--sk-muted)]">{field.label}</span>
                      <input
                        type="text"
                        value={typeof rawVal === 'string' ? rawVal : ''}
                        onChange={(e) => setSingleField(field.key, e.target.value)}
                        placeholder={field.placeholder ?? ''}
                        className="w-full h-9 px-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                      />
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* Useful Link & Recommended By */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[var(--sk-border)]">
            <label className="space-y-1 block">
              <span className="font-semibold text-[var(--sk-muted)] inline-flex items-center gap-1">
                <Link2 className="w-3 h-3" />
                <span>Lien utile (site, carte, recette…)</span>
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={draft.url}
                  onChange={(e) => setDraft((p) => ({ ...p, url: e.target.value }))}
                  placeholder="https://…"
                  className="flex-1 h-9 px-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                />
                {safeHref && (
                  <a
                    href={safeHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Ouvrir ce lien"
                    className="w-9 h-9 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:border-[var(--sk-accent)] flex items-center justify-center text-[var(--sk-accent)] shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </label>

            <label className="space-y-1 block">
              <span className="font-semibold text-[var(--sk-muted)]">
                Conseillé par / Source
              </span>
              <input
                type="text"
                value={draft.recommendedBy}
                onChange={(e) => setDraft((p) => ({ ...p, recommendedBy: e.target.value }))}
                placeholder="Ex. Marie, libraire, podcast…"
                className="w-full h-9 px-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
            </label>
          </div>

          {/* Multi-category Collections */}
          {collections.length > 0 && (
            <div className="space-y-1.5">
              <span className="font-semibold text-[var(--sk-muted)] inline-flex items-center gap-1.5">
                <Folder className="w-3.5 h-3.5" />
                <span>Collections (optionnel · multi-catégories)</span>
              </span>
              <div className="flex flex-wrap gap-1.5">
                {collections.map((col) => {
                  const active = draft.collectionIds.includes(col.id);
                  return (
                    <button
                      key={col.id}
                      type="button"
                      onClick={() => toggleCollection(col.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs cursor-pointer ${
                        active
                          ? 'border-[var(--sk-accent)] bg-[var(--sk-accent-soft)] text-[var(--sk-accent)] font-semibold'
                          : 'border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: col.color }}
                      />
                      <span>{col.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Review & Free Tags */}
          <label className="space-y-1 block">
            <span className="font-semibold text-[var(--sk-muted)]">Mon avis &amp; souvenirs</span>
            <textarea
              rows={3}
              value={draft.review}
              onChange={(e) => setDraft((p) => ({ ...p, review: e.target.value }))}
              placeholder="Ce que j’ai aimé, un plat à reprendre, une citation, un conseil pour la prochaine fois…"
              className="w-full p-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] resize-y"
            />
          </label>

          <label className="space-y-1 block">
            <span className="font-semibold text-[var(--sk-muted)]">
              Mots-clés libres (séparés par des virgules)
            </span>
            <input
              type="text"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              placeholder="Ex. coup-de-coeur, hiver, cadeau, calme"
              className="w-full h-9 px-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
            />
          </label>

          {/* Visit & Rating History Log */}
          <div className="pt-3 border-t border-[var(--sk-border)] space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--sk-ink)]">
                <History className="w-3.5 h-3.5 text-[var(--sk-accent)]" />
                <span>Historique des visites / relectures ({draft.history.length})</span>
              </span>
              <button
                type="button"
                onClick={() => setAddingVisit((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 h-7 rounded-md border border-[var(--sk-border)] bg-[var(--sk-bg)] hover:border-[var(--sk-accent)] text-[11px] font-medium cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Ajouter une visite</span>
              </button>
            </div>

            {addingVisit && (
              <div className="p-3.5 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-bg)]/60 space-y-2.5">
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="space-y-1">
                    <span className="text-[11px] text-[var(--sk-muted)]">Date</span>
                    <input
                      type="date"
                      value={visitDate}
                      onChange={(e) => setVisitDate(e.target.value)}
                      className="w-full h-8 px-2 rounded-md border border-[var(--sk-border)] bg-[var(--sk-surface)] font-mono-tabular"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-[var(--sk-muted)]">Note (/10)</span>
                    <input
                      type="number"
                      min={0}
                      max={10}
                      step={0.5}
                      value={visitRating}
                      onChange={(e) => setVisitRating(e.target.value)}
                      className="w-full h-8 px-2 rounded-md border border-[var(--sk-border)] bg-[var(--sk-surface)] font-mono-tabular"
                    />
                  </label>
                </div>
                <input
                  type="text"
                  value={visitNote}
                  onChange={(e) => setVisitNote(e.target.value)}
                  placeholder="Ex. 2e visite en été, terrasse toujours top…"
                  className="w-full h-8 px-2.5 rounded-md border border-[var(--sk-border)] bg-[var(--sk-surface)]"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-1.5 text-[11px] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={updateMainFromVisit}
                      onChange={(e) => setUpdateMainFromVisit(e.target.checked)}
                      className="accent-[var(--sk-accent)]"
                    />
                    <span>Mettre à jour la note principale</span>
                  </label>
                  <button
                    type="button"
                    onClick={handleAddVisit}
                    className="px-3 h-7 rounded-md bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] font-medium cursor-pointer"
                  >
                    Valider l’entrée
                  </button>
                </div>
              </div>
            )}

            {draft.history.length > 0 && (
              <div className="space-y-1.5">
                {draft.history.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-start justify-between gap-2 p-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]/45"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 font-mono-tabular">
                        <span className="text-[11px] text-[var(--sk-muted)]">{entry.date}</span>
                        {entry.rating !== null && (
                          <span className="font-bold text-[var(--sk-accent)]">
                            {formatRatingFr(entry.rating)}
                          </span>
                        )}
                      </div>
                      {entry.note && <p className="text-[var(--sk-ink)]">{entry.note}</p>}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          history: p.history.filter((x) => x.id !== entry.id),
                        }))
                      }
                      aria-label="Supprimer cette entrée d’historique"
                      className="text-[var(--sk-muted)] hover:text-red-600 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[var(--sk-border)] bg-[var(--sk-bg)]/50 flex items-center justify-between gap-2 text-xs shrink-0">
          <span className="text-[11px] text-[var(--sk-muted)]">
            Statut : <strong>{STATUS_LABELS[draft.status]}</strong>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 h-9 rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="px-4 h-9 rounded-lg bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] hover:bg-[var(--sk-accent-hover)] font-semibold cursor-pointer"
            >
              {isNew ? 'Créer la fiche' : 'Enregistrer'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
