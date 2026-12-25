import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Clock,
  FilePlus2,
  FileText,
  LayoutTemplate,
  Plus,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import { CoverBanner, PageIconDisplay, resolvePageCover } from './covers';
import { formatFrenchDate, MiniCalendar } from './SkouarDatePicker';
import { countPageWords } from './storage';
import type { KarnetoDatabase, KarnetoPage } from './types';

interface DashboardViewProps {
  pages: KarnetoPage[];
  databases: KarnetoDatabase[];
  scratchpad: string;
  onChangeScratchpad: (value: string) => void;
  onConvertScratchpadToPage: () => void;
  onOpenPage: (pageId: string) => void;
  onOpenDatabase: (dbId: string) => void;
  onCreateBlankPage: () => void;
  onOpenTemplates: () => void;
}

interface DeadlineItem {
  id: string;
  dbId: string;
  dbName: string;
  rowTitle: string;
  dateIso: string;
  progress: number | null;
  linkedPageId?: string;
}

function formatShortRelative(ts: number): string {
  const diffMin = Math.max(0, Math.round((Date.now() - ts) / 60000));
  if (diffMin < 1) return 'À l’instant';
  if (diffMin < 60) return `Il y a ${diffMin} min`;
  const diffH = Math.round(diffMin / 60);
  if (diffH < 24) return `Il y a ${diffH} h`;
  const diffD = Math.round(diffH / 24);
  if (diffD < 7) return `Il y a ${diffD} j`;
  try {
    return new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short' }).format(
      new Date(ts),
    );
  } catch {
    return '';
  }
}

export function DashboardView({
  pages,
  databases,
  scratchpad,
  onChangeScratchpad,
  onConvertScratchpadToPage,
  onOpenPage,
  onOpenDatabase,
  onCreateBlankPage,
  onOpenTemplates,
}: DashboardViewProps) {
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  const todayLabel = useMemo(() => {
    try {
      const formatted = new Intl.DateTimeFormat('fr-FR', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      }).format(new Date());
      return formatted.charAt(0).toUpperCase() + formatted.slice(1);
    } catch {
      return '';
    }
  }, []);

  const favoritePages = useMemo(
    () => pages.filter((p) => p.favorite).slice(0, 6),
    [pages],
  );

  const recentPages = useMemo(
    () => [...pages].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 6),
    [pages],
  );

  // Extract upcoming deadlines across all active databases
  const { deadlines, markedDates } = useMemo(() => {
    const items: DeadlineItem[] = [];
    const marks = new Set<string>();

    for (const db of databases) {
      // Pick the last date column (often "Échéance"), or the first date column
      const dateCols = db.columns.filter((c) => c.type === 'date');
      const deadlineCol =
        dateCols.find((c) => /échéance|echeance|fin|date/i.test(c.name)) ??
        dateCols[dateCols.length - 1];
      if (!deadlineCol) continue;

      const progressCol = db.columns.find((c) => c.type === 'progress');

      for (const row of db.rows) {
        const rawDate = row.values[deadlineCol.id];
        if (typeof rawDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
          marks.add(rawDate);
          const prog =
            progressCol && typeof row.values[progressCol.id] === 'number'
              ? Number(row.values[progressCol.id])
              : null;
          items.push({
            id: `${db.id}-${row.id}`,
            dbId: db.id,
            dbName: db.name,
            rowTitle: row.title || 'Sans titre',
            dateIso: rawDate,
            progress: prog,
            linkedPageId: row.linkedPageId,
          });
        }
      }
    }

    items.sort((a, b) => a.dateIso.localeCompare(b.dateIso));
    return { deadlines: items, markedDates: marks };
  }, [databases]);

  const visibleDeadlines = useMemo(() => {
    if (selectedDay) {
      return deadlines.filter((d) => d.dateIso === selectedDay);
    }
    return deadlines.slice(0, 5);
  }, [deadlines, selectedDay]);

  return (
    <div className="max-w-5xl mx-auto py-2 space-y-6">
      {/* Craft Warm Greeting Header */}
      <section className="flex flex-wrap items-end justify-between gap-4 pb-1">
        <div>
          <p className="text-xs font-medium text-[#176B5E] dark:text-[#6fd4c3]">
            {todayLabel}
          </p>
          <h1 className="text-2xl sm:text-3xl font-serif font-semibold text-[var(--sk-ink)] tracking-tight mt-0.5">
            Bonjour — Tableau de bord
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onCreateBlankPage}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#176B5E] hover:bg-[#13594e] text-white text-xs font-medium shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nouvelle page</span>
          </button>
          <button
            type="button"
            onClick={onOpenTemplates}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2DDD2] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)] hover:border-[#176B5E] text-xs font-medium text-[var(--sk-ink)] shadow-xs transition-colors cursor-pointer"
          >
            <LayoutTemplate className="w-3.5 h-3.5 text-[#176B5E]" />
            <span>Modèles de pages</span>
          </button>
        </div>
      </section>

      {/* 1. Favorite Pages — Tactile Craft Cards */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--sk-ink)] flex items-center gap-1.5">
            <Star className="w-4 h-4 text-[#C88A2E] fill-[#C88A2E]" />
            <span>Pages favorites</span>
          </h2>
          <span className="text-xs text-[var(--sk-muted)]">
            {favoritePages.length} épinglée{favoritePages.length > 1 ? 's' : ''}
          </span>
        </div>

        {favoritePages.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#DCD6C9] dark:border-[var(--sk-border)] bg-white/70 dark:bg-[var(--sk-surface)]/50 px-5 py-8 text-center">
            <p className="text-xs text-[var(--sk-muted)]">
              Clique sur l’étoile en haut d’une page pour la retrouver ici en accès direct.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {favoritePages.map((page) => {
              const cover = resolvePageCover(page);
              const fallbackCover =
                cover.kind === 'none'
                  ? ({ kind: 'pattern', patternId: 'linen', paletteId: 'sand' } as const)
                  : cover;
              return (
                <button
                  key={page.id}
                  type="button"
                  onClick={() => onOpenPage(page.id)}
                  className="group text-left rounded-2xl border border-[#E7E2D8] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)] shadow-[0_2px_12px_rgba(23,107,94,0.06)] hover:shadow-[0_8px_24px_rgba(23,107,94,0.12)] hover:-translate-y-0.5 transition-all overflow-hidden flex flex-col cursor-pointer"
                >
                  <div className="relative h-24 w-full">
                    <CoverBanner cover={fallbackCover} className="w-full h-full" />
                    <div className="absolute -bottom-5 left-4 w-11 h-11 rounded-2xl bg-white dark:bg-[var(--sk-surface)] border border-[#E7E2D8] dark:border-[var(--sk-border)] shadow-sm flex items-center justify-center">
                      {page.icon ? (
                        <PageIconDisplay icon={page.icon} size="md" />
                      ) : (
                        <FileText className="w-5 h-5 text-[#176B5E]" />
                      )}
                    </div>
                  </div>
                  <div className="pt-7 px-4 pb-4 flex-1 flex flex-col">
                    <h3 className="text-sm font-semibold text-[var(--sk-ink)] group-hover:text-[#176B5E] transition-colors truncate">
                      {page.title || 'Page sans titre'}
                    </h3>
                    {page.subtitle ? (
                      <p className="text-xs text-[var(--sk-muted)] mt-1 line-clamp-2 leading-relaxed">
                        {page.subtitle}
                      </p>
                    ) : (
                      <p className="text-xs text-[var(--sk-muted)] mt-1">
                        {countPageWords(page)} mots
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* 2. Upcoming Deadlines + Quick Scratchpad Bento Row */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Prochaines échéances (with Craft Emerald MiniCalendar) */}
        <div className="lg:col-span-7 rounded-2xl border border-[#E7E2D8] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)] shadow-[0_2px_12px_rgba(23,107,94,0.05)] p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--sk-ink)]">
              Prochaines échéances
            </h2>
            {selectedDay ? (
              <button
                type="button"
                onClick={() => setSelectedDay(null)}
                className="text-xs text-[#176B5E] hover:underline cursor-pointer"
              >
                Tout afficher ({formatFrenchDate(selectedDay)})
              </button>
            ) : (
              <span className="text-xs text-[var(--sk-muted)]">
                {deadlines.length} date{deadlines.length > 1 ? 's' : ''} planifiée
                {deadlines.length > 1 ? 's' : ''}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start">
            <div className="sm:col-span-6">
              <MiniCalendar
                selectedIso={selectedDay}
                onSelectDate={(iso) =>
                  setSelectedDay((prev) => (prev === iso ? null : iso))
                }
                markedDates={markedDates}
                variant="emerald"
              />
            </div>

            <div className="sm:col-span-6 space-y-2.5">
              {visibleDeadlines.length === 0 ? (
                <div className="py-8 text-center text-xs text-[var(--sk-muted)]">
                  {selectedDay
                    ? 'Aucune échéance à cette date.'
                    : 'Ajoute des dates dans tes Bases pour les voir apparaître ici.'}
                </div>
              ) : (
                visibleDeadlines.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      item.linkedPageId
                        ? onOpenPage(item.linkedPageId)
                        : onOpenDatabase(item.dbId)
                    }
                    className="w-full text-left p-3 rounded-xl border border-[#EFEAE0] dark:border-[var(--sk-border)] hover:border-[#176B5E]/50 bg-[#FAF8F4] dark:bg-[var(--sk-bg)]/45 transition-colors cursor-pointer space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--sk-ink)] leading-snug">
                        {item.rowTitle}
                      </span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-[var(--sk-muted)] shrink-0" />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[var(--sk-muted)]">
                      <span>{formatFrenchDate(item.dateIso)}</span>
                      <span className="truncate max-w-[110px]">{item.dbName}</span>
                    </div>
                    {item.progress !== null && (
                      <div className="flex items-center gap-2 pt-0.5">
                        <div className="flex-1 h-1.5 rounded-full bg-[#E5E0D5] dark:bg-[var(--sk-border)] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#176B5E]"
                            style={{ width: `${Math.max(0, Math.min(100, item.progress))}%` }}
                          />
                        </div>
                        <span className="text-[10px] tabular-nums text-[var(--sk-muted)]">
                          {item.progress}%
                        </span>
                      </div>
                    )}
                  </button>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Bloc-notes éclair — Tactile Warm Cream Stationery Card */}
        <div className="lg:col-span-5 rounded-2xl border border-[#E5DAC4] dark:border-[var(--sk-border)] bg-[#F7F1E3] dark:bg-[#222019] shadow-[0_2px_12px_rgba(166,130,89,0.09)] p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--sk-ink)] flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#C88A2E]" />
              <span>Bloc-notes éclair</span>
            </h2>
            {scratchpad.trim().length > 0 && (
              <button
                type="button"
                onClick={() => onChangeScratchpad('')}
                title="Effacer le brouillon"
                className="p-1 rounded-lg text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <textarea
            value={scratchpad}
            onChange={(e) => onChangeScratchpad(e.target.value)}
            placeholder="Capture une idée au vol, un mémo rapide ou une liste… puis transforme-le en page quand tu veux."
            className="flex-1 min-h-[175px] w-full resize-none bg-transparent text-sm leading-relaxed text-[var(--sk-ink)] placeholder:text-[var(--sk-muted)]/80 focus:outline-none"
          />

          <div className="pt-2 border-t border-[#E6DAC2] dark:border-[var(--sk-border)] flex items-center justify-between gap-2">
            <span className="text-[11px] text-[var(--sk-muted)]">
              Sauvegardé automatiquement
            </span>
            <button
              type="button"
              disabled={!scratchpad.trim()}
              onClick={onConvertScratchpadToPage}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#176B5E] hover:bg-[#13594e] disabled:opacity-45 text-white text-xs font-medium transition-colors cursor-pointer"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              <span>Convertir en page</span>
            </button>
          </div>
        </div>
      </section>

      {/* 3. Recently Modified Pages */}
      <section className="rounded-2xl border border-[#E7E2D8] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)] shadow-[0_2px_12px_rgba(23,107,94,0.05)] p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--sk-ink)] flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-[#176B5E]" />
            <span>Modifiées récemment</span>
          </h2>
          <span className="text-xs text-[var(--sk-muted)]">
            {pages.length} page{pages.length > 1 ? 's' : ''} au total
          </span>
        </div>

        <div className="divide-y divide-[#F0ECE3] dark:divide-[var(--sk-border)]">
          {recentPages.map((page) => (
            <button
              key={page.id}
              type="button"
              onClick={() => onOpenPage(page.id)}
              className="w-full py-2.5 px-2 -mx-2 rounded-xl hover:bg-[#F8F6F1] dark:hover:bg-[var(--sk-surface-muted)] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-[#F4F1EA] dark:bg-[var(--sk-bg)] flex items-center justify-center shrink-0">
                  {page.icon ? (
                    <PageIconDisplay icon={page.icon} size="sm" />
                  ) : (
                    <FileText className="w-4 h-4 text-[var(--sk-muted)]" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[var(--sk-ink)] truncate">
                    {page.title || 'Page sans titre'}
                  </p>
                  {page.tags.length > 0 && (
                    <p className="text-[11px] text-[var(--sk-muted)] truncate">
                      {page.tags.map((t) => `#${t}`).join('  ')}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0 text-xs text-[var(--sk-muted)]">
                <span className="hidden sm:inline tabular-nums">
                  {countPageWords(page)} mots
                </span>
                <span className="tabular-nums">{formatShortRelative(page.updatedAt)}</span>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
