import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookMarked,
  CalendarDays,
  Compass,
  MapPin,
  Plus,
  Search,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react';
import { countWordsFromHtml, estimateReadingMinutes } from './analysis';
import { makePlumeId } from './storage';
import {
  CHAPTER_STATUS_META,
  LORE_CATEGORY_LABELS,
  LORE_FIELDS_BY_CATEGORY,
  type ChapterStatus,
  type PlumeChapter,
  type PlumeLoreCategory,
  type PlumeLoreSheet,
  type PlumeNovel,
} from './types';

interface NovelOutlinePanelProps {
  novels: PlumeNovel[];
  activeNovel: PlumeNovel;
  activeChapterId: string;
  onSelectNovel: (novelId: string) => void;
  onCreateNovel: () => void;
  onUpdateNovel: (patch: Partial<PlumeNovel>) => void;
  onSelectChapter: (chapterId: string) => void;
  onAddChapter: () => void;
  onMoveChapter: (index: number, delta: -1 | 1) => void;
  onDeleteChapter: (chapterId: string) => void;
}

export function NovelOutlinePanel({
  novels,
  activeNovel,
  activeChapterId,
  onSelectNovel,
  onCreateNovel,
  onUpdateNovel,
  onSelectChapter,
  onAddChapter,
  onMoveChapter,
  onDeleteChapter,
}: NovelOutlinePanelProps) {
  const [editingMeta, setEditingMeta] = useState(false);

  const totalBookWords = useMemo(
    () => activeNovel.chapters.reduce((acc, c) => acc + countWordsFromHtml(c.html), 0),
    [activeNovel.chapters],
  );

  const pct =
    activeNovel.targetWords > 0
      ? Math.min(100, Math.round((totalBookWords / activeNovel.targetWords) * 100))
      : 0;

  return (
    <aside className="w-68 shrink-0 border-r border-[var(--sk-border)] bg-[var(--sk-surface)]/80 flex flex-col overflow-hidden">
      {/* Book Switcher & Header */}
      <div className="p-3 border-b border-[var(--sk-border)] space-y-2">
        <div className="flex items-center gap-1.5">
          <select
            aria-label="Manuscrit actif"
            value={activeNovel.id}
            onChange={(e) => onSelectNovel(e.target.value)}
            className="flex-1 h-8 px-2 text-xs font-semibold rounded-md border border-[var(--sk-border)] bg-[var(--sk-bg)] truncate"
          >
            {novels.map((n) => (
              <option key={n.id} value={n.id}>
                {n.title}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={onCreateNovel}
            title="Nouveau manuscrit"
            aria-label="Nouveau manuscrit"
            className="w-8 h-8 rounded-md border border-[var(--sk-border)] flex items-center justify-center hover:bg-[var(--sk-surface-muted)] cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center justify-between text-[11px] text-[var(--sk-muted)]">
          <span className="font-mono-tabular">
            {totalBookWords.toLocaleString('fr-FR')} /{' '}
            {activeNovel.targetWords.toLocaleString('fr-FR')} mots ({pct}%)
          </span>
          <button
            type="button"
            onClick={() => setEditingMeta((v) => !v)}
            className="text-[var(--sk-accent)] hover:underline cursor-pointer"
          >
            {editingMeta ? 'Fermer' : 'Infos livre'}
          </button>
        </div>

        <div className="h-1.5 rounded-full bg-[var(--sk-surface-muted)] overflow-hidden">
          <div
            style={{ width: `${pct}%` }}
            className="h-full bg-[var(--sk-accent)] transition-all"
          />
        </div>

        {editingMeta && (
          <div className="pt-2 space-y-2 text-xs border-t border-[var(--sk-border)]">
            <input
              type="text"
              value={activeNovel.title}
              onChange={(e) => onUpdateNovel({ title: e.target.value })}
              placeholder="Titre du livre"
              className="w-full h-8 px-2 rounded-md border border-[var(--sk-border)] bg-[var(--sk-bg)] font-medium"
            />
            <input
              type="text"
              value={activeNovel.subtitle}
              onChange={(e) => onUpdateNovel({ subtitle: e.target.value })}
              placeholder="Sous-titre (optionnel)"
              className="w-full h-8 px-2 rounded-md border border-[var(--sk-border)] bg-[var(--sk-bg)]"
            />
            <input
              type="text"
              value={activeNovel.author}
              onChange={(e) => onUpdateNovel({ author: e.target.value })}
              placeholder="Auteur"
              className="w-full h-8 px-2 rounded-md border border-[var(--sk-border)] bg-[var(--sk-bg)]"
            />
            <label className="flex items-center justify-between gap-2 text-[11px]">
              <span className="text-[var(--sk-muted)]">Objectif mots :</span>
              <input
                type="number"
                min={1000}
                step={1000}
                value={activeNovel.targetWords}
                onChange={(e) =>
                  onUpdateNovel({ targetWords: Math.max(1000, Number(e.target.value) || 40000) })
                }
                className="w-24 h-7 px-2 font-mono-tabular rounded-md border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
            </label>
          </div>
        )}
      </div>

      {/* Chapters List */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
        <div className="px-1 flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--sk-muted)]">
            Plan ({activeNovel.chapters.length})
          </span>
          <button
            type="button"
            onClick={onAddChapter}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--sk-accent)] hover:underline cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>Chapitre</span>
          </button>
        </div>

        {activeNovel.chapters.map((ch, idx) => {
          const isActive = ch.id === activeChapterId;
          const statusMeta = CHAPTER_STATUS_META[ch.status];
          const wc = countWordsFromHtml(ch.html);
          return (
            <div
              key={ch.id}
              className={`rounded-lg border p-2 transition-colors ${
                isActive
                  ? 'border-[var(--sk-accent)] bg-[var(--sk-accent-soft)]/50'
                  : 'border-[var(--sk-border)] bg-[var(--sk-surface)] hover:border-[var(--sk-border-strong)]'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectChapter(ch.id)}
                className="w-full text-left cursor-pointer space-y-1"
              >
                {ch.partTitle && (
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--sk-muted)] truncate">
                    {ch.partTitle}
                  </p>
                )}
                <p className="text-xs font-semibold leading-snug line-clamp-2">{ch.title}</p>
                <div className="flex items-center justify-between text-[11px] text-[var(--sk-muted)]">
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      style={{ backgroundColor: statusMeta.dotColor }}
                      className="w-2 h-2 rounded-full shrink-0"
                    />
                    <span>{statusMeta.label}</span>
                  </span>
                  <span className="font-mono-tabular">{wc} m.</span>
                </div>
              </button>

              {isActive && (
                <div className="flex items-center justify-end gap-0.5 mt-1.5 pt-1.5 border-t border-[var(--sk-border)]/70">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => onMoveChapter(idx, -1)}
                    title="Monter"
                    aria-label="Monter le chapitre"
                    className="w-6 h-6 rounded flex items-center justify-center text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)] disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === activeNovel.chapters.length - 1}
                    onClick={() => onMoveChapter(idx, 1)}
                    title="Descendre"
                    aria-label="Descendre le chapitre"
                    className="w-6 h-6 rounded flex items-center justify-center text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)] disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    disabled={activeNovel.chapters.length <= 1}
                    onClick={() => onDeleteChapter(ch.id)}
                    title="Supprimer ce chapitre"
                    aria-label="Supprimer ce chapitre"
                    className="w-6 h-6 rounded flex items-center justify-center text-[var(--sk-muted)] hover:text-red-600 hover:bg-[var(--sk-surface-muted)] disabled:opacity-30 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
}

interface NovelLoreManagerProps {
  novel: PlumeNovel;
  onChangeLore: (nextLore: PlumeLoreSheet[]) => void;
}

export function NovelLoreManager({ novel, onChangeLore }: NovelLoreManagerProps) {
  const [category, setCategory] = useState<PlumeLoreCategory | 'all'>('all');
  const [query, setQuery] = useState('');
  const [activeId, setActiveId] = useState<string | null>(novel.lore[0]?.id ?? null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return novel.lore.filter((sheet) => {
      if (category !== 'all' && sheet.category !== category) return false;
      if (!q) return true;
      const fieldsText = Object.values(sheet.fields ?? {})
        .join(' ')
        .toLowerCase();
      return (
        sheet.name.toLowerCase().includes(q) ||
        sheet.role.toLowerCase().includes(q) ||
        sheet.summary.toLowerCase().includes(q) ||
        fieldsText.includes(q)
      );
    });
  }, [category, novel.lore, query]);

  const activeSheet = novel.lore.find((s) => s.id === activeId) ?? filtered[0] ?? null;

  const createSheet = (cat: PlumeLoreCategory) => {
    const fresh: PlumeLoreSheet = {
      id: makePlumeId('plor'),
      category: cat,
      name:
        cat === 'character'
          ? 'Nouveau personnage'
          : cat === 'place'
            ? 'Nouveau lieu'
            : cat === 'event'
              ? 'Nouvel événement'
              : 'Nouvel élément',
      role: '',
      summary: '',
      traits: '',
      notes: '',
      fields: {},
      updatedAt: Date.now(),
    };
    onChangeLore([fresh, ...novel.lore]);
    setActiveId(fresh.id);
  };

  const updateSheet = (id: string, patch: Partial<PlumeLoreSheet>) => {
    onChangeLore(
      novel.lore.map((s) => (s.id === id ? { ...s, ...patch, updatedAt: Date.now() } : s)),
    );
  };

  const updateField = (sheet: PlumeLoreSheet, key: string, value: string) => {
    updateSheet(sheet.id, {
      fields: {
        ...(sheet.fields ?? {}),
        [key]: value,
      },
    });
  };

  const deleteSheet = (id: string) => {
    const next = novel.lore.filter((s) => s.id !== id);
    onChangeLore(next);
    setActiveId(next[0]?.id ?? null);
  };

  const roleMetaByCategory: Record<PlumeLoreCategory, { label: string; placeholder: string }> = {
    character: {
      label: 'Rôle dans l’histoire',
      placeholder: 'Ex. Enquêteur, alliée, antagoniste, mentor…',
    },
    place: {
      label: 'Type de lieu',
      placeholder: 'Ex. Ville côtière, manoir isolé, port, forêt…',
    },
    event: {
      label: 'Nature de l’événement',
      placeholder: 'Ex. Disparition, bataille, révélation, cérémonie…',
    },
    element: {
      label: 'Catégorie d’élément',
      placeholder: 'Ex. Artefact, règle magique, organisation, document…',
    },
  };

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-display font-bold">
            Fiches &amp; Univers — {novel.title}
          </h2>
          <p className="text-xs text-[var(--sk-muted)]">
            Personnages, lieux, événements et éléments de référence consultables en écrivant vos
            chapitres.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => createSheet('character')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] cursor-pointer"
          >
            <User className="w-3.5 h-3.5" />
            <span>+ Personnage</span>
          </button>
          <button
            type="button"
            onClick={() => createSheet('place')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>+ Lieu</span>
          </button>
          <button
            type="button"
            onClick={() => createSheet('event')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
          >
            <CalendarDays className="w-3.5 h-3.5" />
            <span>+ Événement</span>
          </button>
          <button
            type="button"
            onClick={() => createSheet('element')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>+ Élément</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left List */}
        <div className="lg:col-span-4 space-y-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--sk-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher une fiche…"
              className="w-full h-9 pl-9 pr-3 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)]"
            />
          </div>

          <div className="flex flex-wrap gap-1">
            {(['all', 'character', 'place', 'event', 'element'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-2.5 py-1 text-xs rounded-md cursor-pointer ${
                  category === cat
                    ? 'bg-[var(--sk-surface-muted)] text-[var(--sk-ink)] font-semibold'
                    : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                }`}
              >
                {cat === 'all' ? 'Tout' : LORE_CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>

          <div className="space-y-1.5">
            {filtered.length === 0 ? (
              <div className="p-6 rounded-xl border border-dashed border-[var(--sk-border-strong)] text-center text-xs text-[var(--sk-muted)]">
                Aucune fiche dans cette catégorie.
              </div>
            ) : (
              filtered.map((sheet) => {
                const selected = activeSheet?.id === sheet.id;
                return (
                  <button
                    key={sheet.id}
                    type="button"
                    onClick={() => setActiveId(sheet.id)}
                    className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                      selected
                        ? 'border-[var(--sk-accent)] bg-[var(--sk-accent-soft)]/50'
                        : 'border-[var(--sk-border)] bg-[var(--sk-surface)] hover:border-[var(--sk-border-strong)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold truncate">{sheet.name}</p>
                      <span className="text-[11px] text-[var(--sk-muted)] shrink-0">
                        {LORE_CATEGORY_LABELS[sheet.category]}
                      </span>
                    </div>
                    {sheet.role && (
                      <p className="text-xs text-[var(--sk-accent)] truncate">{sheet.role}</p>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Detail Editor */}
        <div className="lg:col-span-8">
          {activeSheet ? (
            <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <select
                  value={activeSheet.category}
                  onChange={(e) =>
                    updateSheet(activeSheet.id, {
                      category: e.target.value as PlumeLoreCategory,
                    })
                  }
                  className="h-8 px-2.5 text-xs font-medium rounded-md border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                >
                  <option value="character">Personnage</option>
                  <option value="place">Lieu</option>
                  <option value="event">Événement</option>
                  <option value="element">Élément / Objet</option>
                </select>

                <button
                  type="button"
                  onClick={() => deleteSheet(activeSheet.id)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-[var(--sk-muted)] hover:text-red-600 rounded-md hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Supprimer la fiche</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1 text-xs">
                  <span className="font-semibold text-[var(--sk-muted)]">Nom / Titre</span>
                  <input
                    type="text"
                    value={activeSheet.name}
                    onChange={(e) => updateSheet(activeSheet.id, { name: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] font-semibold"
                  />
                </label>

                <label className="space-y-1 text-xs">
                  <span className="font-semibold text-[var(--sk-muted)]">
                    {roleMetaByCategory[activeSheet.category].label}
                  </span>
                  <input
                    type="text"
                    value={activeSheet.role}
                    onChange={(e) => updateSheet(activeSheet.id, { role: e.target.value })}
                    placeholder={roleMetaByCategory[activeSheet.category].placeholder}
                    className="w-full h-9 px-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                  />
                </label>
              </div>

              <label className="space-y-1 text-xs block">
                <span className="font-semibold text-[var(--sk-muted)]">Résumé</span>
                <textarea
                  rows={2}
                  value={activeSheet.summary}
                  onChange={(e) => updateSheet(activeSheet.id, { summary: e.target.value })}
                  placeholder="Présentation en quelques lignes…"
                  className="w-full p-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] resize-y"
                />
              </label>

              {/* Category-tailored structured fields */}
              <div className="pt-2 border-t border-[var(--sk-border)] space-y-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--sk-muted)]">
                  Champs dédiés · {LORE_CATEGORY_LABELS[activeSheet.category]}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(LORE_FIELDS_BY_CATEGORY[activeSheet.category] ?? []).map((field) => {
                    const value = activeSheet.fields?.[field.key] ?? '';
                    return (
                      <label
                        key={field.key}
                        className={`space-y-1 text-xs block ${field.multiline ? 'sm:col-span-2' : ''}`}
                      >
                        <span className="font-semibold text-[var(--sk-muted)]">{field.label}</span>
                        {field.multiline ? (
                          <textarea
                            rows={2}
                            value={value}
                            onChange={(e) => updateField(activeSheet, field.key, e.target.value)}
                            placeholder={field.placeholder}
                            className="w-full p-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] resize-y"
                          />
                        ) : (
                          <input
                            type="text"
                            value={value}
                            onChange={(e) => updateField(activeSheet, field.key, e.target.value)}
                            placeholder={field.placeholder}
                            className="w-full h-9 px-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                          />
                        )}
                      </label>
                    );
                  })}
                </div>
              </div>

              <label className="space-y-1 text-xs block">
                <span className="font-semibold text-[var(--sk-muted)]">
                  Mots-clés / Repères rapides
                </span>
                <input
                  type="text"
                  value={activeSheet.traits}
                  onChange={(e) => updateSheet(activeSheet.id, { traits: e.target.value })}
                  placeholder="Ex. Voix calme, cicatrice, odeur d’iode…"
                  className="w-full h-9 px-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                />
              </label>

              <label className="space-y-1 text-xs block">
                <span className="font-semibold text-[var(--sk-muted)]">Notes libres</span>
                <textarea
                  rows={4}
                  value={activeSheet.notes}
                  onChange={(e) => updateSheet(activeSheet.id, { notes: e.target.value })}
                  placeholder="Idées de scènes, dialogues, chronologie…"
                  className="w-full p-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] resize-y"
                />
              </label>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-[var(--sk-border-strong)] bg-[var(--sk-surface)] p-12 text-center text-xs text-[var(--sk-muted)]">
              Sélectionnez ou créez une fiche pour enrichir l’univers de votre manuscrit.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface NovelStatsViewProps {
  novel: PlumeNovel;
  sessionGoal: number;
  sessionWordsAdded: number;
  onChangeSessionGoal: (goal: number) => void;
  onJumpToChapter: (chapterId: string) => void;
}

export function NovelStatsView({
  novel,
  sessionGoal,
  sessionWordsAdded,
  onChangeSessionGoal,
  onJumpToChapter,
}: NovelStatsViewProps) {
  const chapterStats = useMemo(
    () =>
      novel.chapters.map((ch) => ({
        ch,
        words: countWordsFromHtml(ch.html),
      })),
    [novel.chapters],
  );

  const totalWords = chapterStats.reduce((acc, item) => acc + item.words, 0);
  const estimatedPages = Math.max(1, Math.round(totalWords / 280));
  const readingMinutes = estimateReadingMinutes(totalWords);
  const bookPct =
    novel.targetWords > 0 ? Math.min(100, Math.round((totalWords / novel.targetWords) * 100)) : 0;

  const statusCounts: Record<ChapterStatus, number> = {
    idea: 0,
    draft: 0,
    review: 0,
    done: 0,
  };
  novel.chapters.forEach((c) => {
    statusCounts[c.status] += 1;
  });

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div>
        <h2 className="text-lg font-display font-bold">
          Statistiques d’écriture — {novel.title}
        </h2>
        <p className="text-xs text-[var(--sk-muted)]">
          Vue d’ensemble de votre avancement et de votre objectif de séance.
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] space-y-1">
          <p className="text-xs text-[var(--sk-muted)]">Mots du manuscrit</p>
          <p className="text-2xl font-mono-tabular font-bold">
            {totalWords.toLocaleString('fr-FR')}
          </p>
          <p className="text-[11px] text-[var(--sk-accent)] font-mono-tabular">
            {bookPct} % de l’objectif ({novel.targetWords.toLocaleString('fr-FR')})
          </p>
        </div>

        <div className="p-4 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] space-y-1">
          <p className="text-xs text-[var(--sk-muted)]">Pages poche estimées</p>
          <p className="text-2xl font-mono-tabular font-bold">~{estimatedPages}</p>
          <p className="text-[11px] text-[var(--sk-muted)]">Base 280 mots / page</p>
        </div>

        <div className="p-4 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] space-y-1">
          <p className="text-xs text-[var(--sk-muted)]">Temps de lecture</p>
          <p className="text-2xl font-mono-tabular font-bold">
            {readingMinutes >= 60
              ? `${Math.floor(readingMinutes / 60)}h ${readingMinutes % 60}m`
              : `${readingMinutes} min`}
          </p>
          <p className="text-[11px] text-[var(--sk-muted)]">Rythme moyen (220 m/min)</p>
        </div>

        <div className="p-4 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] space-y-1">
          <p className="text-xs text-[var(--sk-muted)]">Chapitres &amp; Fiches</p>
          <p className="text-2xl font-mono-tabular font-bold">{novel.chapters.length}</p>
          <p className="text-[11px] text-[var(--sk-muted)]">
            {novel.lore.length} fiche{novel.lore.length > 1 ? 's' : ''} univers
          </p>
        </div>
      </div>

      {/* Session Goal Card */}
      <div className="p-5 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Compass className="w-4 h-4 text-[var(--sk-accent)]" />
            <span>Objectif de la séance</span>
          </h3>
          <p className="text-xs text-[var(--sk-muted)] font-mono-tabular">
            {Math.max(0, sessionWordsAdded)} mots ajoutés sur cette session · Objectif :{' '}
            {sessionGoal} mots
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          {[250, 500, 1000, 1500].map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => onChangeSessionGoal(g)}
              className={`px-3 py-1.5 rounded-lg border font-mono-tabular cursor-pointer ${
                sessionGoal === g
                  ? 'border-[var(--sk-accent)] bg-[var(--sk-accent-soft)] text-[var(--sk-accent)] font-semibold'
                  : 'border-[var(--sk-border)]'
              }`}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      {/* Chapter Breakdown Table */}
      <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[var(--sk-border)] flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <BookMarked className="w-4 h-4 text-[var(--sk-muted)]" />
            <span>Détail par chapitre</span>
          </h3>
          <div className="flex flex-wrap items-center gap-3 text-xs">
            {(Object.keys(CHAPTER_STATUS_META) as ChapterStatus[]).map((st) => (
              <span key={st} className="inline-flex items-center gap-1.5 text-[var(--sk-muted)]">
                <span
                  style={{ backgroundColor: CHAPTER_STATUS_META[st].dotColor }}
                  className="w-2 h-2 rounded-full"
                />
                <span>
                  {CHAPTER_STATUS_META[st].label} :{' '}
                  <strong className="font-mono-tabular text-[var(--sk-ink)]">
                    {statusCounts[st]}
                  </strong>
                </span>
              </span>
            ))}
          </div>
        </div>

        <div className="divide-y divide-[var(--sk-border)]">
          {chapterStats.map(({ ch, words }) => (
            <button
              key={ch.id}
              type="button"
              onClick={() => onJumpToChapter(ch.id)}
              className="w-full px-5 py-3 flex items-center justify-between gap-4 hover:bg-[var(--sk-surface-muted)]/60 text-left cursor-pointer"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium truncate">
                  {ch.partTitle ? `${ch.partTitle} — ` : ''}
                  {ch.title}
                </p>
                {ch.summary && (
                  <p className="text-xs text-[var(--sk-muted)] truncate">{ch.summary}</p>
                )}
              </div>
              <div className="flex items-center gap-4 shrink-0 text-xs">
                <span className="inline-flex items-center gap-1.5 text-[var(--sk-muted)]">
                  <span
                    style={{ backgroundColor: CHAPTER_STATUS_META[ch.status].dotColor }}
                    className="w-2 h-2 rounded-full"
                  />
                  <span>{CHAPTER_STATUS_META[ch.status].label}</span>
                </span>
                <span className="font-mono-tabular font-semibold w-20 text-right">
                  {words.toLocaleString('fr-FR')} m.
                </span>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

interface ChapterMetaStripProps {
  chapter: PlumeChapter;
  onChange: (patch: Partial<PlumeChapter>) => void;
}

export function ChapterMetaStrip({ chapter, onChange }: ChapterMetaStripProps) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <input
        type="text"
        value={chapter.partTitle}
        onChange={(e) => onChange({ partTitle: e.target.value })}
        placeholder="Partie (ex. Partie I)"
        className="h-7 px-2 rounded-md border border-[var(--sk-border)] bg-[var(--sk-bg)] w-32 text-[11px] font-medium"
      />
      <select
        aria-label="Statut du chapitre"
        value={chapter.status}
        onChange={(e) => onChange({ status: e.target.value as ChapterStatus })}
        className="h-7 px-2 rounded-md border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[11px] font-medium"
      >
        {(Object.keys(CHAPTER_STATUS_META) as ChapterStatus[]).map((st) => (
          <option key={st} value={st}>
            Statut : {CHAPTER_STATUS_META[st].label}
          </option>
        ))}
      </select>
      <input
        type="text"
        value={chapter.summary}
        onChange={(e) => onChange({ summary: e.target.value })}
        placeholder="Note / résumé de scène…"
        className="flex-1 min-w-[180px] h-7 px-2.5 rounded-md border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[11px] text-[var(--sk-muted)]"
      />
    </div>
  );
}
