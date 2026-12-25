import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Dices,
  ExternalLink,
  Heart,
  LayoutGrid,
  List,
  Plus,
  Search,
  Send,
  SlidersHorizontal,
  Sparkles,
  Star,
  ThumbsUp,
} from 'lucide-react';
import { AppIcon } from '../../components/AppIcon';
import { AppShell } from '../../components/AppShell';
import { useSuite } from '../../components/SuiteContext';
import { sendToAppInbox } from '../../core/bus';
import { getAppById } from '../../core/registry';
import { CategoryManagerModal } from './CategoryManagerModal';
import { CollectionsView, RandomPickModal, StatsView } from './FichoramaViews';
import { SheetModal } from './SheetModal';
import {
  deleteFichoramaCategory,
  deleteFichoramaCollection,
  deleteFichoramaSheet,
  formatRatingFr,
  formatSheetsAsMarkdown,
  loadFichoramaWorkspace,
  makeFichoramaId,
  matchesSmartSearch,
  sanitizeSafeUrl,
  saveFichoramaCategory,
  saveFichoramaCollection,
  saveFichoramaSheet,
} from './storage';
import {
  STATUS_LABELS,
  type FichoramaCategory,
  type FichoramaCollection,
  type FichoramaSectionId,
  type FichoramaSheet,
  type SheetStatus,
} from './types';

type SortKey = 'recent' | 'rating' | 'title';

export default function FichoramaApp() {
  const app = getAppById('fichorama');
  const { activeSectionId, openApp, recordRecent, notify } = useSuite();

  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState<FichoramaCategory[]>([]);
  const [collections, setCollections] = useState<FichoramaCollection[]>([]);
  const [sheets, setSheets] = useState<FichoramaSheet[]>([]);

  // Filtering & View controls
  const [selectedCatId, setSelectedCatId] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [minRating, setMinRating] = useState<number>(0);
  const [sortBy, setSortBy] = useState<SortKey>('recent');
  const [viewMode, setViewMode] = useState<'cards' | 'list'>('cards');
  const [copiedSelection, setCopiedSelection] = useState(false);

  // Modals
  const [editingSheet, setEditingSheet] = useState<{
    sheet: FichoramaSheet;
    isNew: boolean;
  } | null>(null);
  const [showCatManager, setShowCatManager] = useState(false);
  const [randomPick, setRandomPick] = useState<FichoramaSheet | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const data = await loadFichoramaWorkspace();
        if (!alive) return;
        setCategories(data.categories);
        setCollections(data.collections);
        setSheets(data.sheets);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const section: FichoramaSectionId =
    activeSectionId === 'wishlist' ||
    activeSectionId === 'collections' ||
    activeSectionId === 'favorites' ||
    activeSectionId === 'stats'
      ? activeSectionId
      : 'categories';

  const categoriesById = useMemo(() => {
    const map = new Map<string, FichoramaCategory>();
    categories.forEach((c) => map.set(c.id, c));
    return map;
  }, [categories]);

  const visibleCategories = useMemo(
    () => categories.filter((c) => !c.hidden),
    [categories],
  );

  const sheetCountByCat = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const s of sheets) {
      counts[s.categoryId] = (counts[s.categoryId] ?? 0) + 1;
    }
    return counts;
  }, [sheets]);

  const filteredSheets = useMemo(() => {
    const visibleCatIds = new Set(visibleCategories.map((c) => c.id));
    const list = sheets.filter((s) => {
      // Respect hidden categories on main browse unless explicitly searching
      if (!query.trim() && !visibleCatIds.has(s.categoryId)) return false;

      if (section === 'wishlist' && s.status !== 'wishlist') return false;
      if (section === 'favorites' && !s.favorite) return false;
      if (selectedCatId !== 'all' && s.categoryId !== selectedCatId) return false;
      if (minRating > 0 && (s.rating === null || s.rating < minRating)) return false;

      return matchesSmartSearch(s, query, categoriesById.get(s.categoryId));
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'rating') {
        const ra = a.rating ?? -1;
        const rb = b.rating ?? -1;
        if (rb !== ra) return rb - ra;
        return b.updatedAt - a.updatedAt;
      }
      if (sortBy === 'title') {
        return a.title.localeCompare(b.title, 'fr');
      }
      return b.updatedAt - a.updatedAt;
    });
  }, [
    categoriesById,
    minRating,
    query,
    section,
    selectedCatId,
    sheets,
    sortBy,
    visibleCategories,
  ]);

  const openNewSheet = useCallback(
    (defaultStatus?: SheetStatus) => {
      const defaultCatId =
        selectedCatId !== 'all' && categoriesById.has(selectedCatId)
          ? selectedCatId
          : visibleCategories[0]?.id ?? categories[0]?.id ?? 'cat-books';
      const now = Date.now();
      const status: SheetStatus =
        defaultStatus ?? (section === 'wishlist' ? 'wishlist' : 'done');
      setEditingSheet({
        isNew: true,
        sheet: {
          id: makeFichoramaId('fsh'),
          categoryId: defaultCatId,
          title: '',
          status,
          rating: status === 'wishlist' ? null : 8,
          favorite: section === 'favorites',
          recommend: '',
          url: '',
          recommendedBy: '',
          fields: {},
          tags: [],
          review: '',
          collectionIds: [],
          history: [],
          createdAt: now,
          updatedAt: now,
        },
      });
    },
    [categories, categoriesById, section, selectedCatId, visibleCategories],
  );

  const handleSaveSheet = async (next: FichoramaSheet) => {
    setSheets((prev) => {
      const exists = prev.some((s) => s.id === next.id);
      const updated = exists ? prev.map((s) => (s.id === next.id ? next : s)) : [next, ...prev];
      return updated;
    });
    await saveFichoramaSheet(next);
    const cat = categoriesById.get(next.categoryId);
    void recordRecent({
      id: next.id,
      appId: 'fichorama',
      title: next.title,
      subtitle: `${cat?.name ?? 'Fiche'}${next.rating !== null ? ` · ${formatRatingFr(next.rating)}` : ''}`,
      meta: { sectionId: section },
    });
    setEditingSheet(null);
    notify(`Fiche « ${next.title} » enregistrée.`, 'success');
  };

  const handleDeleteSheet = async (id: string) => {
    setSheets((prev) => prev.filter((s) => s.id !== id));
    await deleteFichoramaSheet(id);
    setEditingSheet(null);
    notify('Fiche supprimée.', 'info');
  };

  const handleToggleFavoriteQuick = async (sheet: FichoramaSheet) => {
    const updated = { ...sheet, favorite: !sheet.favorite, updatedAt: Date.now() };
    setSheets((prev) => prev.map((s) => (s.id === sheet.id ? updated : s)));
    await saveFichoramaSheet(updated);
  };

  const handleToggleCategoryHidden = async (catId: string) => {
    const visibleCount = categories.filter((c) => !c.hidden).length;
    const target = categories.find((c) => c.id === catId);
    if (!target) return;
    if (!target.hidden && visibleCount <= 1) {
      notify('Gardez au moins une catégorie visible.', 'info');
      return;
    }
    const updated = { ...target, hidden: !target.hidden };
    setCategories((prev) => prev.map((c) => (c.id === catId ? updated : c)));
    if (updated.hidden && selectedCatId === catId) {
      setSelectedCatId('all');
    }
    await saveFichoramaCategory(updated);
  };

  const handleSaveCategory = async (cat: FichoramaCategory) => {
    setCategories((prev) => {
      const exists = prev.some((c) => c.id === cat.id);
      return exists ? prev.map((c) => (c.id === cat.id ? cat : c)) : [...prev, cat];
    });
    await saveFichoramaCategory(cat);
    notify(`Catégorie « ${cat.name} » enregistrée.`, 'success');
  };

  const handleDeleteCategory = async (catId: string) => {
    setCategories((prev) => prev.filter((c) => c.id !== catId));
    await deleteFichoramaCategory(catId);
    if (selectedCatId === catId) setSelectedCatId('all');
    notify('Catégorie supprimée.', 'info');
  };

  const handleCreateCollection = async (name: string, description: string, color: string) => {
    const col: FichoramaCollection = {
      id: makeFichoramaId('col'),
      name,
      description,
      color,
      createdAt: Date.now(),
    };
    setCollections((prev) => [...prev, col]);
    await saveFichoramaCollection(col);
    notify(`Collection « ${name} » créée.`, 'success');
  };

  const handleDeleteCollection = async (colId: string) => {
    setCollections((prev) => prev.filter((c) => c.id !== colId));
    await deleteFichoramaCollection(colId);
    // Clean collection link from sheets
    const impacted = sheets.filter((s) => s.collectionIds.includes(colId));
    if (impacted.length > 0) {
      setSheets((prev) =>
        prev.map((s) =>
          s.collectionIds.includes(colId)
            ? { ...s, collectionIds: s.collectionIds.filter((id) => id !== colId) }
            : s,
        ),
      );
      for (const s of impacted) {
        await saveFichoramaSheet({
          ...s,
          collectionIds: s.collectionIds.filter((id) => id !== colId),
        });
      }
    }
    notify('Collection supprimée (les fiches restent intactes).', 'info');
  };

  const pickRandomFromFiltered = () => {
    if (filteredSheets.length === 0) {
      notify('Aucune fiche dans la sélection actuelle pour tirer au sort.', 'info');
      return;
    }
    const candidates =
      filteredSheets.length > 1 && randomPick
        ? filteredSheets.filter((s) => s.id !== randomPick.id)
        : filteredSheets;
    const chosen = candidates[Math.floor(Math.random() * candidates.length)];
    setRandomPick(chosen);
  };

  const handleCopySelection = async (title: string, items: FichoramaSheet[]) => {
    if (items.length === 0) return;
    const md = formatSheetsAsMarkdown(title, items, categoriesById);
    try {
      await navigator.clipboard.writeText(md);
      setCopiedSelection(true);
      window.setTimeout(() => setCopiedSelection(false), 1500);
      notify(`Sélection (${items.length} fiches) copiée.`, 'success');
    } catch {
      notify('Copie impossible dans ce navigateur.', 'error');
    }
  };

  const handleSendSelectionToPlume = (title: string, items: FichoramaSheet[]) => {
    if (items.length === 0) return;
    const md = formatSheetsAsMarkdown(title, items, categoriesById);
    const safeName =
      title
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9_-]+/g, '-')
        .slice(0, 48) || 'selection-fichorama';
    sendToAppInbox({
      sourceAppId: 'fichorama',
      targetAppId: 'plume',
      file: new Blob([md], { type: 'text/markdown;charset=utf-8' }),
      name: `${safeName}.md`,
      note: 'Sélection envoyée depuis Fichorama',
    });
    notify(`Sélection « ${title} » envoyée vers Plume.`, 'success');
    openApp('plume', 'documents');
  };

  const selectionTitle =
    section === 'wishlist'
      ? 'Mes envies à découvrir'
      : section === 'favorites'
        ? 'Mes favoris Fichorama'
        : selectedCatId !== 'all'
          ? categoriesById.get(selectedCatId)?.name ?? 'Ma sélection Fichorama'
          : 'Ma sélection Fichorama';

  const headerActions = (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => setShowCatManager(true)}
        title="Masquer, afficher ou créer des catégories"
        className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:border-[var(--sk-accent)] text-xs font-medium cursor-pointer"
      >
        <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--sk-muted)]" />
        <span className="hidden md:inline">Catégories</span>
      </button>
      <button
        type="button"
        onClick={() => openNewSheet()}
        className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] hover:bg-[var(--sk-accent-hover)] text-xs font-medium cursor-pointer"
      >
        <Plus className="w-3.5 h-3.5" />
        <span>Nouvelle fiche</span>
      </button>
    </div>
  );

  const summarizeSheetFields = (sheet: FichoramaSheet): string[] => {
    const cat = categoriesById.get(sheet.categoryId);
    if (!cat) return [];
    const badges: string[] = [];
    for (const f of cat.fields) {
      const val = sheet.fields[f.key];
      if (Array.isArray(val)) {
        badges.push(...val.slice(0, 2));
      } else if (typeof val === 'string' && val.trim()) {
        badges.push(val.trim());
      }
      if (badges.length >= 4) break;
    }
    return badges.slice(0, 4);
  };

  return (
    <AppShell app={app} headerActions={headerActions}>
      {loading ? (
        <div className="p-10 text-center text-xs text-[var(--sk-muted)]">
          Chargement de votre carnet Fichorama…
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto">
          {section === 'collections' ? (
            <CollectionsView
              collections={collections}
              sheets={sheets}
              categoriesById={categoriesById}
              onCreateCollection={(n, d, c) => void handleCreateCollection(n, d, c)}
              onDeleteCollection={(id) => void handleDeleteCollection(id)}
              onOpenSheet={(s) => setEditingSheet({ sheet: s, isNew: false })}
              onCopySelection={(title, items) => void handleCopySelection(title, items)}
              onSendToPlume={handleSendSelectionToPlume}
            />
          ) : section === 'stats' ? (
            <StatsView
              sheets={sheets}
              categories={categories}
              onOpenSheet={(s) => setEditingSheet({ sheet: s, isNew: false })}
            />
          ) : (
            <div className="max-w-6xl mx-auto p-4 md:p-6 space-y-4">
              {/* Visible Categories Bar */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setSelectedCatId('all')}
                  className={`px-3 h-8 rounded-lg border text-xs font-medium shrink-0 cursor-pointer transition-colors ${
                    selectedCatId === 'all'
                      ? 'border-[var(--sk-accent)] bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] font-semibold'
                      : 'border-[var(--sk-border)] bg-[var(--sk-surface)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                  }`}
                >
                  Toutes ({visibleCategories.length})
                </button>
                {visibleCategories.map((cat) => {
                  const active = selectedCatId === cat.id;
                  const count = sheetCountByCat[cat.id] ?? 0;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCatId(cat.id)}
                      className={`inline-flex items-center gap-1.5 px-3 h-8 rounded-lg border text-xs font-medium shrink-0 cursor-pointer transition-colors ${
                        active
                          ? 'border-[var(--sk-accent)] bg-[var(--sk-accent-soft)] text-[var(--sk-ink)] font-semibold'
                          : 'border-[var(--sk-border)] bg-[var(--sk-surface)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: cat.color }}
                      />
                      <span>{cat.name}</span>
                      {count > 0 && (
                        <span className="font-mono-tabular text-[10px] opacity-75">{count}</span>
                      )}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setShowCatManager(true)}
                  className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg border border-dashed border-[var(--sk-border-strong)] text-xs text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:border-[var(--sk-accent)] shrink-0 cursor-pointer"
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  <span>Masquer / +</span>
                </button>
              </div>

              {/* Smart Search + Filters + Random + Share Toolbar */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <div className="relative flex-1 min-w-[210px]">
                  <Search className="w-3.5 h-3.5 text-[var(--sk-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Recherche intelligente : titre, ville, « 2 joueurs », « Switch », auteur…"
                    className="w-full h-9 pl-9 pr-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] focus:outline-none focus:border-[var(--sk-accent)]"
                  />
                </div>

                {section !== 'wishlist' && (
                  <select
                    aria-label="Note minimum"
                    value={minRating}
                    onChange={(e) => setMinRating(Number(e.target.value))}
                    className="h-9 px-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)]"
                  >
                    <option value={0}>Toutes notes</option>
                    <option value={7}>7/10 et +</option>
                    <option value={8}>8/10 et +</option>
                    <option value={9}>9/10 et +</option>
                  </select>
                )}

                <select
                  aria-label="Trier les fiches"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortKey)}
                  className="h-9 px-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)]"
                >
                  <option value="recent">Plus récentes</option>
                  <option value="rating">Meilleure note</option>
                  <option value="title">Ordre alphabétique</option>
                </select>

                <button
                  type="button"
                  onClick={pickRandomFromFiltered}
                  title="Tirer une fiche au hasard parmi cette sélection"
                  className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:border-[var(--sk-accent)] font-medium cursor-pointer"
                >
                  <Dices className="w-3.5 h-3.5 text-[var(--sk-accent)]" />
                  <span>Au hasard</span>
                </button>

                {filteredSheets.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleCopySelection(selectionTitle, filteredSheets)}
                      title="Copier cette sélection en texte"
                      className="inline-flex items-center gap-1 px-2.5 h-9 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:border-[var(--sk-accent)] cursor-pointer"
                    >
                      {copiedSelection ? (
                        <Check className="w-3.5 h-3.5 text-[var(--sk-accent)]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-[var(--sk-muted)]" />
                      )}
                      <span className="hidden lg:inline">Copier</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSendSelectionToPlume(selectionTitle, filteredSheets)}
                      title="Envoyer cette sélection vers Plume"
                      className="inline-flex items-center gap-1 px-2.5 h-9 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:border-[var(--sk-accent)] cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5 text-[var(--sk-accent)]" />
                      <span className="hidden xl:inline">Plume</span>
                    </button>
                  </>
                )}

                {/* Cards / List toggle */}
                <div className="inline-flex p-0.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)]">
                  <button
                    type="button"
                    onClick={() => setViewMode('cards')}
                    aria-label="Vue cartes"
                    className={`w-8 h-8 rounded-md flex items-center justify-center cursor-pointer ${
                      viewMode === 'cards'
                        ? 'bg-[var(--sk-surface-muted)] text-[var(--sk-ink)]'
                        : 'text-[var(--sk-muted)]'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    aria-label="Vue liste"
                    className={`w-8 h-8 rounded-md flex items-center justify-center cursor-pointer ${
                      viewMode === 'list'
                        ? 'bg-[var(--sk-surface-muted)] text-[var(--sk-ink)]'
                        : 'text-[var(--sk-muted)]'
                    }`}
                  >
                    <List className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Empty state */}
              {filteredSheets.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--sk-border-strong)] bg-[var(--sk-surface)] p-12 text-center space-y-3">
                  <Sparkles className="w-6 h-6 text-[var(--sk-accent)] mx-auto" />
                  <div className="space-y-1">
                    <p className="text-sm font-semibold">Aucune fiche ne correspond</p>
                    <p className="text-xs text-[var(--sk-muted)]">
                      {section === 'wishlist'
                        ? 'Notez ici les films, livres, restos ou jeux qu’on vous conseille pour ne plus les oublier.'
                        : 'Ajoutez une première fiche ou élargissez vos filtres de recherche.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openNewSheet()}
                    className="inline-flex items-center gap-1.5 px-4 h-9 rounded-lg bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] text-xs font-medium cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Créer une fiche</span>
                  </button>
                </div>
              ) : viewMode === 'cards' ? (
                /* Visual Cards Grid */
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredSheets.map((sheet) => {
                    const cat = categoriesById.get(sheet.categoryId);
                    const chips = summarizeSheetFields(sheet);
                    const safeUrl = sanitizeSafeUrl(sheet.url);
                    return (
                      <article
                        key={sheet.id}
                        onClick={() => setEditingSheet({ sheet, isNew: false })}
                        className="group rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:border-[var(--sk-accent)] overflow-hidden flex flex-col transition-colors cursor-pointer"
                      >
                        {sheet.photoDataUrl ? (
                          <div className="relative h-36 bg-[var(--sk-bg)] overflow-hidden">
                            <img
                              src={sheet.photoDataUrl}
                              alt={sheet.title}
                              className="w-full h-full object-cover"
                            />
                            {sheet.rating !== null && (
                              <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-black/75 text-white font-mono-tabular text-xs font-bold inline-flex items-center gap-1">
                                <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                                {formatRatingFr(sheet.rating)}
                              </span>
                            )}
                          </div>
                        ) : null}

                        <div className="p-4 flex-1 flex flex-col gap-2.5">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--sk-muted)] truncate">
                              {cat && (
                                <span
                                  className="w-5 h-5 rounded flex items-center justify-center text-white shrink-0"
                                  style={{ backgroundColor: cat.color }}
                                >
                                  <AppIcon name={cat.icon} className="w-3 h-3" />
                                </span>
                              )}
                              <span className="truncate">{cat?.name ?? 'Fiche'}</span>
                            </span>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {!sheet.photoDataUrl && sheet.rating !== null && (
                                <span className="inline-flex items-center gap-1 font-mono-tabular text-xs font-bold text-[var(--sk-accent)]">
                                  <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                                  {formatRatingFr(sheet.rating)}
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleToggleFavoriteQuick(sheet);
                                }}
                                aria-label="Basculer favori"
                                className={`w-6 h-6 rounded flex items-center justify-center cursor-pointer ${
                                  sheet.favorite
                                    ? 'text-rose-500'
                                    : 'text-[var(--sk-muted)]/50 hover:text-rose-500'
                                }`}
                              >
                                <Heart
                                  className={`w-3.5 h-3.5 ${sheet.favorite ? 'fill-current' : ''}`}
                                />
                              </button>
                            </div>
                          </div>

                          <div>
                            <h3 className="text-sm font-semibold text-[var(--sk-ink)] group-hover:text-[var(--sk-accent)] transition-colors line-clamp-1">
                              {sheet.title}
                            </h3>
                            {sheet.status === 'wishlist' && sheet.recommendedBy && (
                              <p className="text-[11px] text-[var(--sk-accent)] mt-0.5">
                                Conseillé par : {sheet.recommendedBy}
                              </p>
                            )}
                          </div>

                          {chips.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {chips.map((c, i) => (
                                <span
                                  key={`${c}-${i}`}
                                  className="px-2 py-0.5 rounded bg-[var(--sk-bg)] border border-[var(--sk-border)] text-[11px] text-[var(--sk-muted)]"
                                >
                                  {c}
                                </span>
                              ))}
                            </div>
                          )}

                          {sheet.review && (
                            <p className="text-xs text-[var(--sk-muted)] line-clamp-2 leading-relaxed">
                              {sheet.review}
                            </p>
                          )}

                          <div className="mt-auto pt-2 border-t border-[var(--sk-border)]/70 flex items-center justify-between gap-2 text-[11px] text-[var(--sk-muted)]">
                            <span className="inline-flex items-center gap-1.5">
                              <span>{STATUS_LABELS[sheet.status]}</span>
                              {sheet.recommend === 'yes' && (
                                <ThumbsUp className="w-3 h-3 text-[var(--sk-accent)]" />
                              )}
                            </span>
                            {safeUrl && (
                              <a
                                href={safeUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-1 text-[var(--sk-accent)] hover:underline"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>Lien</span>
                              </a>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                /* Compact List View */
                <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] divide-y divide-[var(--sk-border)] overflow-hidden">
                  {filteredSheets.map((sheet) => {
                    const cat = categoriesById.get(sheet.categoryId);
                    const chips = summarizeSheetFields(sheet);
                    return (
                      <div
                        key={sheet.id}
                        onClick={() => setEditingSheet({ sheet, isNew: false })}
                        className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--sk-bg)]/60 cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {cat && (
                            <div
                              className="w-7 h-7 rounded-md flex items-center justify-center text-white shrink-0"
                              style={{ backgroundColor: cat.color }}
                            >
                              <AppIcon name={cat.icon} className="w-3.5 h-3.5" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-sm font-semibold truncate">{sheet.title}</p>
                            <p className="text-xs text-[var(--sk-muted)] truncate">
                              {cat?.name}
                              {chips.length > 0 ? ` · ${chips.join(' · ')}` : ''}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0 text-xs">
                          <span className="hidden sm:inline text-[11px] text-[var(--sk-muted)]">
                            {STATUS_LABELS[sheet.status]}
                          </span>
                          <span className="font-mono-tabular font-bold text-[var(--sk-accent)] w-14 text-right">
                            {formatRatingFr(sheet.rating)}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleToggleFavoriteQuick(sheet);
                            }}
                            aria-label="Basculer favori"
                            className={`cursor-pointer ${
                              sheet.favorite ? 'text-rose-500' : 'text-[var(--sk-muted)]/40'
                            }`}
                          >
                            <Heart
                              className={`w-4 h-4 ${sheet.favorite ? 'fill-current' : ''}`}
                            />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Sheet Create / Edit Modal */}
      {editingSheet && (
        <SheetModal
          sheet={editingSheet.sheet}
          isNew={editingSheet.isNew}
          categories={categories}
          collections={collections}
          onSave={(next) => void handleSaveSheet(next)}
          onDelete={editingSheet.isNew ? undefined : (id) => void handleDeleteSheet(id)}
          onClose={() => setEditingSheet(null)}
          onNotify={notify}
        />
      )}

      {/* Category Manager Modal */}
      {showCatManager && (
        <CategoryManagerModal
          categories={categories}
          sheetCountByCat={sheetCountByCat}
          onToggleHidden={(id) => void handleToggleCategoryHidden(id)}
          onSaveCategory={(cat) => void handleSaveCategory(cat)}
          onDeleteCategory={(id) => void handleDeleteCategory(id)}
          onClose={() => setShowCatManager(false)}
          onNotify={notify}
        />
      )}

      {/* Anti-Indecision Random Picker Modal */}
      {randomPick && (
        <RandomPickModal
          sheet={randomPick}
          category={categoriesById.get(randomPick.categoryId)}
          poolSize={filteredSheets.length}
          onReroll={pickRandomFromFiltered}
          onOpen={(s) => setEditingSheet({ sheet: s, isNew: false })}
          onClose={() => setRandomPick(null)}
        />
      )}
    </AppShell>
  );
}
