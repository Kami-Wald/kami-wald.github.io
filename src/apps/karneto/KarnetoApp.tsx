import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FilePlus2,
  FileText,
  Inbox,
  LayoutTemplate,
  PanelLeft,
  Plus,
  RotateCcw,
  Search,
  Star,
  Table2,
  Trash2,
  Upload,
} from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { useSuite } from '../../components/SuiteContext';
import { consumeInboxItem } from '../../core/bus';
import { getAppById } from '../../core/registry';
import { BlockEditor } from './BlockEditor';
import { PageIconDisplay, resolvePageCover } from './covers';
import { DashboardView } from './DashboardView';
import { DatabasesView } from './DatabasesView';
import { GraphView } from './GraphView';
import { toIsoDate } from './SkouarDatePicker';
import {
  countPageWords,
  createStarterData,
  loadKarnetoData,
  markdownToBlocks,
  saveKarnetoData,
  uid,
} from './storage';
import { TemplateGalleryModal } from './TemplateGalleryModal';
import { BUILTIN_TEMPLATES, instantiateTemplate } from './templates';
import type {
  DbCellValue,
  DbRow,
  KarnetoData,
  KarnetoDatabase,
  KarnetoPage,
  KarnetoPageTemplate,
} from './types';

function formatRelativeDate(ts: number): string {
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

export default function KarnetoApp() {
  const app = getAppById('karneto');
  const {
    activeSectionId,
    setActiveSectionId,
    pendingLaunchMeta,
    clearPendingLaunchMeta,
    recordRecent,
    getInboxForApp,
    notify,
  } = useSuite();

  const [data, setData] = useState<KarnetoData>(() => createStarterData());
  const [hydrated, setHydrated] = useState(false);
  const [treeSearch, setTreeSearch] = useState('');
  const [treeOpen, setTreeOpen] = useState(true);
  const [focusMode, setFocusMode] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [templateParentId, setTemplateParentId] = useState<string | null>(null);
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});
  const [confirmPurgeId, setConfirmPurgeId] = useState<string | null>(null);
  const [confirmEmptyTrash, setConfirmEmptyTrash] = useState(false);

  const importInputRef = useRef<HTMLInputElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  const section = activeSectionId ?? 'home';
  const inboxItems = getInboxForApp('karneto');

  useEffect(() => {
    let active = true;
    void loadKarnetoData().then((loaded) => {
      if (!active) return;
      setData(loaded);
      setHydrated(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      void saveKarnetoData(data);
    }, 260);
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, [data, hydrated]);

  // Honor launcher deep-link (e.g. from recents)
  useEffect(() => {
    if (!hydrated || !pendingLaunchMeta) return;
    const targetPageId =
      typeof pendingLaunchMeta.pageId === 'string' ? pendingLaunchMeta.pageId : null;
    if (targetPageId && data.pages.some((p) => p.id === targetPageId && !p.trashedAt)) {
      setData((prev) => ({ ...prev, activePageId: targetPageId }));
      setActiveSectionId('pages');
    }
    clearPendingLaunchMeta();
  }, [hydrated, pendingLaunchMeta, data.pages, setActiveSectionId, clearPendingLaunchMeta]);

  const activePages = useMemo(
    () => data.pages.filter((p) => !p.trashedAt),
    [data.pages],
  );
  const trashedPages = useMemo(
    () =>
      data.pages
        .filter((p) => Boolean(p.trashedAt))
        .sort((a, b) => (b.trashedAt ?? 0) - (a.trashedAt ?? 0)),
    [data.pages],
  );
  const activeDatabases = useMemo(
    () => data.databases.filter((d) => !d.trashedAt),
    [data.databases],
  );
  const trashedDatabases = useMemo(
    () =>
      data.databases
        .filter((d) => Boolean(d.trashedAt))
        .sort((a, b) => (b.trashedAt ?? 0) - (a.trashedAt ?? 0)),
    [data.databases],
  );

  const activePage = useMemo(() => {
    if (data.activePageId) {
      const found = activePages.find((p) => p.id === data.activePageId);
      if (found) return found;
    }
    return activePages[0] ?? null;
  }, [activePages, data.activePageId]);

  const selectPage = useCallback(
    (pageId: string) => {
      setData((prev) => ({ ...prev, activePageId: pageId }));
      const target = data.pages.find((p) => p.id === pageId);
      if (target) {
        void recordRecent({
          id: `karneto-page-${target.id}`,
          appId: 'karneto',
          title: target.title || 'Page sans titre',
          subtitle: 'Page Karneto',
          meta: { pageId: target.id },
        });
      }
    },
    [data.pages, recordRecent],
  );

  const openPageFromElsewhere = useCallback(
    (pageId: string) => {
      selectPage(pageId);
      setActiveSectionId('pages');
    },
    [selectPage, setActiveSectionId],
  );

  const openDatabaseFromElsewhere = useCallback(
    (dbId: string) => {
      setData((prev) => ({ ...prev, activeDbId: dbId }));
      setActiveSectionId('databases');
    },
    [setActiveSectionId],
  );

  const createPage = useCallback(
    (parentId: string | null = null, presetTitle?: string) => {
      const now = Date.now();
      const newPage: KarnetoPage = {
        id: uid('page'),
        parentId,
        title: presetTitle?.trim() || 'Nouvelle page',
        subtitle: '',
        icon: { kind: 'emoji', value: '📝' },
        cover: { kind: 'none' },
        coverTone: 'none',
        favorite: false,
        tags: [],
        blocks: [{ id: uid('blk'), type: 'paragraph', content: '' }],
        createdAt: now,
        updatedAt: now,
      };
      setData((prev) => ({
        ...prev,
        pages: [...prev.pages, newPage],
        activePageId: newPage.id,
      }));
      if (parentId) {
        setCollapsedIds((prev) => ({ ...prev, [parentId]: false }));
      }
      setActiveSectionId('pages');
      notify(`Page « ${newPage.title} » créée.`, 'success');
    },
    [notify, setActiveSectionId],
  );

  const createPageFromTemplate = useCallback(
    (template: KarnetoPageTemplate, parentId: string | null = null) => {
      const created = instantiateTemplate(template, parentId);
      setData((prev) => ({
        ...prev,
        pages: [...prev.pages, created],
        activePageId: created.id,
      }));
      if (parentId) {
        setCollapsedIds((prev) => ({ ...prev, [parentId]: false }));
      }
      setActiveSectionId('pages');
      notify(`Page créée depuis « ${template.name} ».`, 'success');
    },
    [notify, setActiveSectionId],
  );

  const createChildFromTemplateId = useCallback(
    (parentId: string, templateId: string) => {
      const allTpls = [...(data.customTemplates ?? []), ...BUILTIN_TEMPLATES];
      const found = allTpls.find((t) => t.id === templateId) ?? BUILTIN_TEMPLATES[0];
      if (found) createPageFromTemplate(found, parentId);
    },
    [data.customTemplates, createPageFromTemplate],
  );

  const savePageAsTemplate = useCallback(
    (page: KarnetoPage) => {
      const customTpl: KarnetoPageTemplate = {
        id: uid('tpl'),
        name: page.title || 'Modèle personnel',
        category: 'Mes modèles',
        description: page.subtitle || 'Modèle personnel enregistré depuis une de tes pages.',
        icon: page.icon ?? { kind: 'emoji', value: '✨' },
        cover: resolvePageCover(page),
        tags: [...page.tags],
        subtitle: page.subtitle,
        blocks: page.blocks.map(({ id: _ignored, ...rest }) => rest),
        isCustom: true,
      };
      setData((prev) => ({
        ...prev,
        customTemplates: [customTpl, ...(prev.customTemplates ?? [])],
      }));
      notify(`« ${customTpl.name} » enregistré dans tes modèles personnels.`, 'success');
    },
    [notify],
  );

  const deleteCustomTemplate = useCallback(
    (templateId: string) => {
      setData((prev) => ({
        ...prev,
        customTemplates: (prev.customTemplates ?? []).filter((t) => t.id !== templateId),
      }));
      notify('Modèle personnel supprimé.', 'info');
    },
    [notify],
  );

  const convertScratchpadToPage = useCallback(() => {
    const raw = (data.scratchpad ?? '').trim();
    if (!raw) return;
    const now = Date.now();
    const lines = raw.split('\n');
    const firstLine = lines[0].replace(/^#+\s*/, '').trim();
    const title = firstLine.length > 0 && firstLine.length <= 60 ? firstLine : 'Note rapide';
    const bodyText = firstLine === title ? lines.slice(1).join('\n').trim() : raw;
    const blocks = markdownToBlocks(bodyText || raw);

    const newPage: KarnetoPage = {
      id: uid('page'),
      parentId: null,
      title,
      subtitle: 'Converti depuis le bloc-notes éclair',
      icon: { kind: 'emoji', value: '✨' },
      cover: { kind: 'pattern', patternId: 'linen', paletteId: 'sand' },
      coverTone: 'none',
      favorite: false,
      tags: ['rapide'],
      blocks,
      createdAt: now,
      updatedAt: now,
    };

    setData((prev) => ({
      ...prev,
      pages: [...prev.pages, newPage],
      activePageId: newPage.id,
      scratchpad: '',
    }));
    setActiveSectionId('pages');
    notify(`Brouillon converti en page « ${title} ».`, 'success');
  }, [data.scratchpad, notify, setActiveSectionId]);

  const updatePage = useCallback(
    (pageId: string, updater: (prev: KarnetoPage) => KarnetoPage) => {
      setData((prev) => ({
        ...prev,
        pages: prev.pages.map((p) => (p.id === pageId ? updater(p) : p)),
      }));
    },
    [],
  );

  const trashPage = useCallback(
    (pageId: string) => {
      const now = Date.now();
      const toTrash = new Set<string>([pageId]);
      let added = true;
      while (added) {
        added = false;
        for (const p of data.pages) {
          if (!p.trashedAt && p.parentId && toTrash.has(p.parentId) && !toTrash.has(p.id)) {
            toTrash.add(p.id);
            added = true;
          }
        }
      }

      setData((prev) => {
        const nextPages = prev.pages.map((p) =>
          toTrash.has(p.id) ? { ...p, trashedAt: now } : p,
        );
        const remaining = nextPages.filter((p) => !p.trashedAt);
        const nextActiveId =
          prev.activePageId && !toTrash.has(prev.activePageId)
            ? prev.activePageId
            : remaining[0]?.id ?? null;
        return {
          ...prev,
          pages: nextPages,
          activePageId: nextActiveId,
        };
      });
      notify(
        toTrash.size > 1
          ? `Page et ${toTrash.size - 1} sous-page(s) déplacées dans la corbeille.`
          : 'Page déplacée dans la corbeille.',
        'info',
      );
    },
    [data.pages, notify],
  );

  const restorePage = useCallback(
    (pageId: string) => {
      setData((prev) => {
        const activeIdSet = new Set(prev.pages.filter((p) => !p.trashedAt).map((p) => p.id));
        const nextPages = prev.pages.map((p) => {
          if (p.id !== pageId) return p;
          const safeParent = p.parentId && activeIdSet.has(p.parentId) ? p.parentId : null;
          return { ...p, parentId: safeParent, trashedAt: null };
        });
        return {
          ...prev,
          pages: nextPages,
          activePageId: pageId,
        };
      });
      setConfirmPurgeId(null);
      notify('Page restaurée.', 'success');
    },
    [notify],
  );

  const purgePage = useCallback(
    (pageId: string) => {
      setData((prev) => ({
        ...prev,
        pages: prev.pages
          .filter((p) => p.id !== pageId)
          .map((p) => (p.parentId === pageId ? { ...p, parentId: null } : p)),
        databases: prev.databases.map((db) => ({
          ...db,
          rows: db.rows.map((r) =>
            r.linkedPageId === pageId ? { ...r, linkedPageId: undefined } : r,
          ),
        })),
      }));
      setConfirmPurgeId(null);
      notify('Page supprimée définitivement.', 'info');
    },
    [notify],
  );

  // Database handlers
  const handleSelectDb = useCallback((dbId: string) => {
    setData((prev) => ({ ...prev, activeDbId: dbId }));
  }, []);

  const handleCreateDb = useCallback((db: KarnetoDatabase) => {
    setData((prev) => ({
      ...prev,
      databases: [...prev.databases, db],
      activeDbId: db.id,
    }));
  }, []);

  const handleUpdateDb = useCallback(
    (dbId: string, updater: (prev: KarnetoDatabase) => KarnetoDatabase) => {
      setData((prev) => ({
        ...prev,
        databases: prev.databases.map((d) => (d.id === dbId ? updater(d) : d)),
      }));
    },
    [],
  );

  const handleAddDatabaseRowFromAutomation = useCallback(
    (dbId: string, title: string) => {
      const targetDb = data.databases.find((d) => d.id === dbId && !d.trashedAt);
      if (!targetDb) return;
      const now = Date.now();
      const todayIso = toIsoDate(new Date());
      const values: Record<string, DbCellValue> = {};
      for (const col of targetDb.columns) {
        if (col.type === 'select' && col.options?.[0]) values[col.id] = col.options[0].id;
        else if (col.type === 'date') values[col.id] = todayIso;
        else if (col.type === 'multiselect') values[col.id] = [];
        else if (col.type === 'checkbox') values[col.id] = false;
        else if (col.type === 'progress') values[col.id] = 0;
        else values[col.id] = '';
      }
      const row: DbRow = {
        id: uid('row'),
        title,
        values,
        coverTone: 'pine',
        createdAt: now,
        updatedAt: now,
      };
      setData((prev) => ({
        ...prev,
        databases: prev.databases.map((d) =>
          d.id === dbId ? { ...d, rows: [...d.rows, row], updatedAt: now } : d,
        ),
      }));
      notify(`« ${title} » ajouté dans la base « ${targetDb.name} ».`, 'success');
    },
    [data.databases, notify],
  );

  const handleTrashDb = useCallback(
    (dbId: string) => {
      const now = Date.now();
      setData((prev) => {
        const nextDbs = prev.databases.map((d) =>
          d.id === dbId ? { ...d, trashedAt: now } : d,
        );
        const remaining = nextDbs.filter((d) => !d.trashedAt);
        return {
          ...prev,
          databases: nextDbs,
          activeDbId:
            prev.activeDbId === dbId ? remaining[0]?.id ?? null : prev.activeDbId,
        };
      });
      notify('Base déplacée dans la corbeille.', 'info');
    },
    [notify],
  );

  const restoreDb = useCallback(
    (dbId: string) => {
      setData((prev) => ({
        ...prev,
        databases: prev.databases.map((d) =>
          d.id === dbId ? { ...d, trashedAt: null } : d,
        ),
        activeDbId: dbId,
      }));
      setConfirmPurgeId(null);
      notify('Base restaurée.', 'success');
    },
    [notify],
  );

  const purgeDb = useCallback(
    (dbId: string) => {
      setData((prev) => ({
        ...prev,
        databases: prev.databases.filter((d) => d.id !== dbId),
      }));
      setConfirmPurgeId(null);
      notify('Base supprimée définitivement.', 'info');
    },
    [notify],
  );

  const emptyTrash = useCallback(() => {
    setData((prev) => {
      const trashedPageIds = new Set(
        prev.pages.filter((p) => Boolean(p.trashedAt)).map((p) => p.id),
      );
      return {
        ...prev,
        pages: prev.pages.filter((p) => !p.trashedAt),
        databases: prev.databases
          .filter((d) => !d.trashedAt)
          .map((db) => ({
            ...db,
            rows: db.rows.map((r) =>
              r.linkedPageId && trashedPageIds.has(r.linkedPageId)
                ? { ...r, linkedPageId: undefined }
                : r,
            ),
          })),
      };
    });
    setConfirmEmptyTrash(false);
    setConfirmPurgeId(null);
    notify('Corbeille vidée.', 'info');
  }, [notify]);

  const handleCreatePageFromRow = useCallback(
    (dbId: string, row: DbRow) => {
      const sourceDb = data.databases.find((d) => d.id === dbId);
      const now = Date.now();
      const summaryLines: string[] = [];
      if (sourceDb) {
        for (const col of sourceDb.columns) {
          const val = row.values[col.id];
          if (val === undefined || val === null || val === '') continue;
          if (col.type === 'select') {
            const opt = col.options?.find((o) => o.id === val);
            if (opt) summaryLines.push(`${col.name} : ${opt.label}`);
          } else if (col.type === 'multiselect' && Array.isArray(val) && val.length > 0) {
            const labels = val
              .map((id) => col.options?.find((o) => o.id === id)?.label)
              .filter(Boolean);
            if (labels.length > 0) summaryLines.push(`${col.name} : ${labels.join(', ')}`);
          } else if (col.type === 'checkbox') {
            summaryLines.push(`${col.name} : ${val ? 'Oui' : 'Non'}`);
          } else if (col.type === 'progress') {
            summaryLines.push(`${col.name} : ${val} %`);
          } else if (col.type === 'rating') {
            summaryLines.push(`${col.name} : ${val} / 5`);
          } else {
            summaryLines.push(`${col.name} : ${String(val)}`);
          }
        }
      }

      const blocks = [
        {
          id: uid('blk'),
          type: 'callout' as const,
          calloutTone: 'pine' as const,
          content: sourceDb
            ? `Fiche développée depuis la base **${sourceDb.name}**.`
            : 'Fiche développée depuis une base locale.',
        },
        ...(row.notes?.trim()
          ? [{ id: uid('blk'), type: 'paragraph' as const, content: row.notes.trim() }]
          : []),
        ...(summaryLines.length > 0
          ? [
              { id: uid('blk'), type: 'h2' as const, content: 'Propriétés' },
              ...summaryLines.map((line) => ({
                id: uid('blk'),
                type: 'bullet' as const,
                content: line,
              })),
            ]
          : []),
        { id: uid('blk'), type: 'h2' as const, content: 'Notes détaillées' },
        { id: uid('blk'), type: 'paragraph' as const, content: '' },
      ];

      const newPage: KarnetoPage = {
        id: uid('page'),
        parentId: null,
        title: row.title || 'Fiche sans titre',
        subtitle: sourceDb ? `Issu de la base ${sourceDb.name}` : '',
        icon: { kind: 'emoji', value: '📄' },
        cover: row.thumbnailUrl
          ? { kind: 'custom', url: row.thumbnailUrl, positionY: 50, offlineCached: true }
          : { kind: 'color', id: row.coverTone ?? 'pine' },
        coverTone: row.coverTone ?? 'pine',
        favorite: false,
        tags: sourceDb ? [sourceDb.name.toLowerCase().replace(/\s+/g, '-')] : [],
        blocks,
        createdAt: now,
        updatedAt: now,
      };

      setData((prev) => ({
        ...prev,
        pages: [...prev.pages, newPage],
        activePageId: newPage.id,
        databases: prev.databases.map((db) =>
          db.id === dbId
            ? {
                ...db,
                rows: db.rows.map((r) =>
                  r.id === row.id ? { ...r, linkedPageId: newPage.id, updatedAt: now } : r,
                ),
                updatedAt: now,
              }
            : db,
        ),
      }));
      setActiveSectionId('pages');
      notify(`Page « ${newPage.title} » créée et reliée à la base.`, 'success');
    },
    [data.databases, notify, setActiveSectionId],
  );

  // Import Markdown / plain text files
  const importMarkdownText = useCallback(
    (fileName: string, rawText: string) => {
      const now = Date.now();
      const baseTitle = fileName.replace(/\.(md|markdown|txt)$/i, '').trim() || 'Note importée';
      const blocks = markdownToBlocks(rawText);
      let title = baseTitle;
      let finalBlocks = blocks;

      if (blocks.length > 0 && blocks[0].type === 'h1' && blocks[0].content.trim()) {
        title = blocks[0].content.trim();
        finalBlocks = blocks.slice(1);
        if (finalBlocks.length === 0) {
          finalBlocks = [{ id: uid('blk'), type: 'paragraph', content: '' }];
        }
      }

      const newPage: KarnetoPage = {
        id: uid('page'),
        parentId: null,
        title,
        subtitle: `Importé depuis ${fileName}`,
        icon: { kind: 'emoji', value: '📥' },
        cover: { kind: 'none' },
        coverTone: 'none',
        favorite: false,
        tags: ['import'],
        blocks: finalBlocks,
        createdAt: now,
        updatedAt: now,
      };

      setData((prev) => ({
        ...prev,
        pages: [...prev.pages, newPage],
        activePageId: newPage.id,
      }));
      setActiveSectionId('pages');
      notify(`« ${title} » importé dans Karneto.`, 'success');
    },
    [notify, setActiveSectionId],
  );

  const handleFileImportChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    for (const file of Array.from(files)) {
      try {
        const text = await file.text();
        importMarkdownText(file.name, text);
      } catch {
        notify(`Impossible de lire « ${file.name} ».`, 'error');
      }
    }
    e.target.value = '';
  };

  const handleImportFromInbox = async (itemId: string) => {
    const item = consumeInboxItem('karneto', itemId);
    if (!item) return;
    try {
      const text = await item.blob.text();
      importMarkdownText(item.name, text);
    } catch {
      notify(`Impossible d’importer « ${item.name} ».`, 'error');
    }
  };

  // Tree hierarchy helpers
  const activePageIdSet = useMemo(() => new Set(activePages.map((p) => p.id)), [activePages]);

  const childrenMap = useMemo(() => {
    const map = new Map<string | null, KarnetoPage[]>();
    for (const p of activePages) {
      const key = p.parentId && activePageIdSet.has(p.parentId) ? p.parentId : null;
      const list = map.get(key) ?? [];
      list.push(p);
      map.set(key, list);
    }
    return map;
  }, [activePages, activePageIdSet]);

  const favoritePages = useMemo(
    () => activePages.filter((p) => p.favorite),
    [activePages],
  );

  const normalizedTreeSearch = treeSearch.trim().toLowerCase();
  const filteredFlatPages = useMemo(() => {
    if (!normalizedTreeSearch) return [];
    return activePages.filter(
      (p) =>
        p.title.toLowerCase().includes(normalizedTreeSearch) ||
        (p.subtitle ?? '').toLowerCase().includes(normalizedTreeSearch) ||
        p.tags.some((t) => t.toLowerCase().includes(normalizedTreeSearch)),
    );
  }, [activePages, normalizedTreeSearch]);

  const renderTreeBranch = (parentId: string | null, depth: number): React.ReactNode => {
    const nodes = childrenMap.get(parentId) ?? [];
    if (nodes.length === 0) return null;

    return nodes.map((node) => {
      const kids = childrenMap.get(node.id) ?? [];
      const hasKids = kids.length > 0;
      const isCollapsed = Boolean(collapsedIds[node.id]);
      const isSelected = activePage?.id === node.id;

      return (
        <div key={node.id}>
          <div
            className={`group flex items-center gap-1 rounded-xl pr-1.5 py-1.5 text-xs transition-colors ${
              isSelected
                ? 'bg-[#176B5E]/12 text-[#115248] dark:text-[#6fd4c3] font-medium'
                : 'text-[var(--sk-ink)] hover:bg-[#F4F1EA] dark:hover:bg-[var(--sk-surface-muted)]'
            }`}
            style={{ paddingLeft: `${8 + depth * 14}px` }}
          >
            <button
              type="button"
              onClick={() =>
                hasKids &&
                setCollapsedIds((prev) => ({ ...prev, [node.id]: !prev[node.id] }))
              }
              aria-label={isCollapsed ? 'Déplier' : 'Replier'}
              className={`w-4 h-4 flex items-center justify-center shrink-0 rounded hover:bg-[var(--sk-border)]/60 ${
                hasKids ? 'text-[var(--sk-muted)] cursor-pointer' : 'opacity-0 pointer-events-none'
              }`}
            >
              {isCollapsed ? (
                <ChevronRight className="w-3 h-3" />
              ) : (
                <ChevronDown className="w-3 h-3" />
              )}
            </button>

            <button
              type="button"
              onClick={() => selectPage(node.id)}
              className="flex-1 min-w-0 flex items-center gap-1.5 text-left cursor-pointer"
            >
              {node.icon ? (
                <PageIconDisplay icon={node.icon} size="xs" />
              ) : (
                <FileText
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isSelected ? 'text-[#176B5E]' : 'text-[var(--sk-muted)]'
                  }`}
                />
              )}
              <span className="truncate">{node.title || 'Page sans titre'}</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                createPage(node.id);
              }}
              title="Ajouter une sous-page"
              aria-label={`Ajouter une sous-page dans ${node.title}`}
              className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded-lg text-[var(--sk-muted)] hover:text-[#176B5E] hover:bg-white dark:hover:bg-[var(--sk-surface)] transition-opacity cursor-pointer"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>

          {hasKids && !isCollapsed && renderTreeBranch(node.id, depth + 1)}
        </div>
      );
    });
  };

  const contextTitle = useMemo(() => {
    if (section === '__inbox') return `Boîte de réception (${inboxItems.length})`;
    if (section === 'home') return 'Tableau de bord';
    if (section === 'databases') return 'Bases structurées';
    if (section === 'graph') return 'Liens & graphe';
    if (section === 'trash') {
      const total = trashedPages.length + trashedDatabases.length;
      return total > 0 ? `Corbeille (${total})` : 'Corbeille';
    }
    return activePage?.title || 'Pages';
  }, [section, inboxItems.length, trashedPages.length, trashedDatabases.length, activePage]);

  const totalWords = useMemo(
    () => activePages.reduce((sum, p) => sum + countPageWords(p), 0),
    [activePages],
  );

  const statusLine = (
    <span>
      {activePages.length} page{activePages.length > 1 ? 's' : ''} · {activeDatabases.length} base
      {activeDatabases.length > 1 ? 's' : ''} · {totalWords} mots · Stockage local hors-ligne
    </span>
  );

  const headerActions = (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => {
          setTemplateParentId(null);
          setTemplatesOpen(true);
        }}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[#E2DDD2] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)] text-xs text-[var(--sk-ink)] hover:border-[#176B5E] transition-colors cursor-pointer"
      >
        <LayoutTemplate className="w-3.5 h-3.5 text-[#176B5E]" />
        <span className="hidden sm:inline">Modèles</span>
      </button>

      {section === 'pages' && !focusMode && (
        <button
          type="button"
          onClick={() => setTreeOpen((v) => !v)}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs transition-colors cursor-pointer ${
            treeOpen
              ? 'border-[#176B5E]/35 bg-[#176B5E]/10 text-[#115248] dark:text-[#6fd4c3]'
              : 'border-[#E2DDD2] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
          }`}
          title="Afficher ou masquer l’arborescence des pages"
        >
          <PanelLeft className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Arborescence</span>
        </button>
      )}
    </div>
  );

  return (
    <>
      <input
        ref={importInputRef}
        type="file"
        accept=".md,.markdown,.txt"
        multiple
        onChange={handleFileImportChange}
        className="hidden"
      />

      <TemplateGalleryModal
        open={templatesOpen}
        customTemplates={data.customTemplates ?? []}
        onClose={() => setTemplatesOpen(false)}
        onUseTemplate={(tpl) => createPageFromTemplate(tpl, templateParentId)}
        onDeleteCustomTemplate={deleteCustomTemplate}
      />

      <AppShell
        app={app}
        contextTitle={contextTitle}
        headerActions={headerActions}
        statusLine={statusLine}
        onNewAction={() => createPage(null)}
        onImportAction={() => importInputRef.current?.click()}
        newLabel="Nouvelle page"
        importLabel="Importer .md"
      >
        {/* Warm Craft Ivory Paper Canvas */}
        <div className="min-h-[calc(100vh-9rem)] rounded-3xl bg-[#F8F6F1] dark:bg-[var(--sk-bg)]/40 p-3 sm:p-5">
          {section === '__inbox' ? (
            <div className="max-w-3xl mx-auto py-4 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-serif font-semibold text-[var(--sk-ink)]">
                    Fichiers reçus dans Karneto
                  </h2>
                  <p className="text-xs text-[var(--sk-muted)] mt-0.5">
                    Convertis chaque fichier texte ou Markdown en nouvelle page structurée.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => importInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E2DDD2] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)] text-xs text-[var(--sk-ink)] hover:border-[#176B5E] cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Choisir un fichier .md</span>
                </button>
              </div>

              {inboxItems.length === 0 ? (
                <div className="rounded-2xl border border-[#E7E2D8] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)] py-14 text-center px-6">
                  <Inbox className="w-7 h-7 text-[var(--sk-muted)] mx-auto mb-2.5" />
                  <p className="text-sm font-medium text-[var(--sk-ink)]">Boîte de réception vide</p>
                  <p className="text-xs text-[var(--sk-muted)] mt-1">
                    Glisse un fichier .md ou .txt depuis le lanceur Skouar ou utilise « Importer .md ».
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {inboxItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 p-4 rounded-2xl border border-[#E7E2D8] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)] shadow-xs"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[var(--sk-ink)] truncate">
                          {item.name}
                        </p>
                        <p className="text-xs text-[var(--sk-muted)] mt-0.5">
                          {(item.size / 1024).toFixed(1)} Ko · reçu à {formatRelativeDate(item.createdAt)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleImportFromInbox(item.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#176B5E] hover:bg-[#13594e] text-white text-xs font-medium cursor-pointer"
                        >
                          <FilePlus2 className="w-3.5 h-3.5" />
                          <span>Importer en page</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => consumeInboxItem('karneto', item.id)}
                          className="px-2.5 py-1.5 rounded-xl border border-[#E7E2D8] text-xs text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
                        >
                          Ignorer
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : section === 'home' ? (
            <DashboardView
              pages={activePages}
              databases={activeDatabases}
              scratchpad={data.scratchpad ?? ''}
              onChangeScratchpad={(val) =>
                setData((prev) => ({ ...prev, scratchpad: val }))
              }
              onConvertScratchpadToPage={convertScratchpadToPage}
              onOpenPage={openPageFromElsewhere}
              onOpenDatabase={openDatabaseFromElsewhere}
              onCreateBlankPage={() => createPage(null)}
              onOpenTemplates={() => {
                setTemplateParentId(null);
                setTemplatesOpen(true);
              }}
            />
          ) : section === 'databases' ? (
            <DatabasesView
              databases={activeDatabases}
              activeDbId={data.activeDbId}
              pages={activePages}
              onSelectDb={handleSelectDb}
              onCreateDb={handleCreateDb}
              onUpdateDb={handleUpdateDb}
              onTrashDb={handleTrashDb}
              onOpenPage={openPageFromElsewhere}
              onCreatePageFromRow={handleCreatePageFromRow}
              onNotify={(msg) => notify(msg, 'success')}
            />
          ) : section === 'graph' ? (
            <GraphView
              pages={activePages}
              activePageId={activePage?.id ?? null}
              onOpenPage={openPageFromElsewhere}
              onCreatePageFromTitle={(title) => createPage(null, title)}
            />
          ) : section === 'trash' ? (
            <div className="max-w-3xl mx-auto py-4 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-serif font-semibold text-[var(--sk-ink)]">
                    Corbeille locale
                  </h2>
                  <p className="text-xs text-[var(--sk-muted)] mt-0.5">
                    Les éléments supprimés restent récupérables ici jusqu’à suppression définitive.
                  </p>
                </div>
                {(trashedPages.length > 0 || trashedDatabases.length > 0) && (
                  <div className="flex items-center gap-2">
                    {confirmEmptyTrash ? (
                      <>
                        <button
                          type="button"
                          onClick={emptyTrash}
                          className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-medium cursor-pointer"
                        >
                          Confirmer le vidage
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmEmptyTrash(false)}
                          className="px-2.5 py-1.5 rounded-xl border border-[#E7E2D8] text-xs text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
                        >
                          Annuler
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmEmptyTrash(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E7E2D8] bg-white dark:bg-[var(--sk-surface)] text-xs text-red-600 dark:text-red-400 hover:border-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Vider la corbeille</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {trashedPages.length === 0 && trashedDatabases.length === 0 ? (
                <div className="rounded-2xl border border-[#E7E2D8] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)] py-16 text-center px-6">
                  <Trash2 className="w-7 h-7 text-[var(--sk-muted)] mx-auto mb-2.5" />
                  <p className="text-sm font-medium text-[var(--sk-ink)]">La corbeille est vide</p>
                  <p className="text-xs text-[var(--sk-muted)] mt-1">
                    Les pages ou bases supprimées apparaîtront ici si tu souhaites les restaurer.
                  </p>
                </div>
              ) : (
                <div className="space-y-5">
                  {trashedPages.length > 0 && (
                    <section className="space-y-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--sk-muted)]">
                        Pages ({trashedPages.length})
                      </h3>
                      <div className="divide-y divide-[#F0ECE3] dark:divide-[var(--sk-border)] rounded-2xl border border-[#E7E2D8] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)] overflow-hidden">
                        {trashedPages.map((p) => (
                          <div
                            key={p.id}
                            className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              {p.icon ? (
                                <PageIconDisplay icon={p.icon} size="sm" />
                              ) : (
                                <FileText className="w-4 h-4 text-[var(--sk-muted)] shrink-0" />
                              )}
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-[var(--sk-ink)] truncate">
                                  {p.title || 'Page sans titre'}
                                </p>
                                <p className="text-[11px] text-[var(--sk-muted)]">
                                  {countPageWords(p)} mots · mis à la corbeille le{' '}
                                  {formatRelativeDate(p.trashedAt ?? p.updatedAt)}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => restorePage(p.id)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[#E7E2D8] hover:border-[#176B5E] text-xs text-[var(--sk-ink)] hover:text-[#176B5E] cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Restaurer</span>
                              </button>

                              {confirmPurgeId === p.id ? (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => purgePage(p.id)}
                                    className="px-2.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-medium cursor-pointer"
                                  >
                                    Confirmer
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmPurgeId(null)}
                                    className="px-2 py-1.5 rounded-xl border border-[#E7E2D8] text-xs text-[var(--sk-muted)] cursor-pointer"
                                  >
                                    Annuler
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmPurgeId(p.id)}
                                  className="px-2.5 py-1.5 rounded-xl text-xs text-red-600 dark:text-red-400 hover:bg-red-500/10 cursor-pointer"
                                >
                                  Supprimer
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {trashedDatabases.length > 0 && (
                    <section className="space-y-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--sk-muted)]">
                        Bases ({trashedDatabases.length})
                      </h3>
                      <div className="divide-y divide-[#F0ECE3] dark:divide-[var(--sk-border)] rounded-2xl border border-[#E7E2D8] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)] overflow-hidden">
                        {trashedDatabases.map((db) => (
                          <div
                            key={db.id}
                            className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Table2 className="w-4 h-4 text-[var(--sk-muted)] shrink-0" />
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-[var(--sk-ink)] truncate">
                                  {db.name}
                                </p>
                                <p className="text-[11px] text-[var(--sk-muted)]">
                                  {db.rows.length} entrée{db.rows.length > 1 ? 's' : ''} · mis à la
                                  corbeille le {formatRelativeDate(db.trashedAt ?? db.updatedAt)}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => restoreDb(db.id)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[#E7E2D8] hover:border-[#176B5E] text-xs text-[var(--sk-ink)] hover:text-[#176B5E] cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Restaurer</span>
                              </button>

                              {confirmPurgeId === db.id ? (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => purgeDb(db.id)}
                                    className="px-2.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-medium cursor-pointer"
                                  >
                                    Confirmer
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmPurgeId(null)}
                                    className="px-2 py-1.5 rounded-xl border border-[#E7E2D8] text-xs text-[var(--sk-muted)] cursor-pointer"
                                  >
                                    Annuler
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmPurgeId(db.id)}
                                  className="px-2.5 py-1.5 rounded-xl text-xs text-red-600 dark:text-red-400 hover:bg-red-500/10 cursor-pointer"
                                >
                                  Supprimer
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}
                </div>
              )}
            </div>
          ) : (
            /* Pages Workspace: Craft Tree + Craft Paper Editor */
            <div className="flex flex-col md:flex-row gap-5 min-h-[calc(100vh-11rem)]">
              {treeOpen && !focusMode && (
                <aside className="w-full md:w-64 lg:w-72 shrink-0 rounded-2xl border border-[#E7E2D8] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)] shadow-[0_2px_12px_rgba(23,107,94,0.04)] flex flex-col max-h-[340px] md:max-h-[calc(100vh-10rem)] md:sticky md:top-4">
                  <div className="p-3 border-b border-[#F0ECE3] dark:border-[var(--sk-border)] space-y-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-[var(--sk-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={treeSearch}
                        onChange={(e) => setTreeSearch(e.target.value)}
                        placeholder="Filtrer les pages ou #tags…"
                        className="w-full pl-8 pr-2.5 py-1.5 rounded-xl border border-[#E7E2D8] dark:border-[var(--sk-border)] bg-[#FAF8F4] dark:bg-[var(--sk-bg)]/50 text-xs text-[var(--sk-ink)] placeholder:text-[var(--sk-muted)] focus:outline-none focus:border-[#176B5E]"
                      />
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => createPage(null)}
                        className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#176B5E] hover:bg-[#13594e] text-white text-xs font-medium transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Page</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTemplateParentId(null);
                          setTemplatesOpen(true);
                        }}
                        className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl border border-[#E2DDD2] dark:border-[var(--sk-border)] bg-[#FAF8F4] dark:bg-[var(--sk-bg)] hover:border-[#176B5E] text-xs text-[var(--sk-ink)] cursor-pointer"
                      >
                        <LayoutTemplate className="w-3.5 h-3.5 text-[#176B5E]" />
                        <span>Modèle</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto p-2 space-y-4">
                    {normalizedTreeSearch ? (
                      <div>
                        <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--sk-muted)]">
                          Résultats ({filteredFlatPages.length})
                        </p>
                        {filteredFlatPages.length === 0 ? (
                          <p className="px-2 py-3 text-xs text-[var(--sk-muted)]">
                            Aucune page trouvée.
                          </p>
                        ) : (
                          <div className="space-y-0.5">
                            {filteredFlatPages.map((p) => {
                              const isSelected = activePage?.id === p.id;
                              return (
                                <button
                                  key={p.id}
                                  type="button"
                                  onClick={() => selectPage(p.id)}
                                  className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-xs text-left cursor-pointer ${
                                    isSelected
                                      ? 'bg-[#176B5E]/12 text-[#115248] dark:text-[#6fd4c3] font-medium'
                                      : 'text-[var(--sk-ink)] hover:bg-[#F4F1EA] dark:hover:bg-[var(--sk-surface-muted)]'
                                  }`}
                                >
                                  {p.icon ? (
                                    <PageIconDisplay icon={p.icon} size="xs" />
                                  ) : (
                                    <FileText className="w-3.5 h-3.5 text-[var(--sk-muted)] shrink-0" />
                                  )}
                                  <span className="truncate">{p.title || 'Page sans titre'}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    ) : (
                      <>
                        {favoritePages.length > 0 && (
                          <div>
                            <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--sk-muted)]">
                              Favoris
                            </p>
                            <div className="space-y-0.5">
                              {favoritePages.map((fav) => {
                                const isSelected = activePage?.id === fav.id;
                                return (
                                  <button
                                    key={fav.id}
                                    type="button"
                                    onClick={() => selectPage(fav.id)}
                                    className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-xs text-left cursor-pointer ${
                                      isSelected
                                        ? 'bg-[#176B5E]/12 text-[#115248] dark:text-[#6fd4c3] font-medium'
                                        : 'text-[var(--sk-ink)] hover:bg-[#F4F1EA] dark:hover:bg-[var(--sk-surface-muted)]'
                                    }`}
                                  >
                                    {fav.icon ? (
                                      <PageIconDisplay icon={fav.icon} size="xs" />
                                    ) : (
                                      <Star className="w-3.5 h-3.5 text-[#C88A2E] fill-[#C88A2E] shrink-0" />
                                    )}
                                    <span className="truncate">{fav.title || 'Page sans titre'}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        <div>
                          <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--sk-muted)]">
                            Arborescence ({activePages.length})
                          </p>
                          {activePages.length === 0 ? (
                            <p className="px-2 py-3 text-xs text-[var(--sk-muted)]">
                              Aucune page active.
                            </p>
                          ) : (
                            <div className="space-y-0.5">{renderTreeBranch(null, 0)}</div>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </aside>
              )}

              {/* Main Craft Block Editor */}
              <div className="flex-1 min-w-0">
                {activePage ? (
                  <BlockEditor
                    page={activePage}
                    allActivePages={activePages}
                    allDatabases={activeDatabases}
                    customTemplates={data.customTemplates ?? []}
                    focusMode={focusMode}
                    onToggleFocusMode={() => setFocusMode((v) => !v)}
                    onUpdatePage={updatePage}
                    onSelectPage={selectPage}
                    onOpenDatabase={openDatabaseFromElsewhere}
                    onCreateChildPage={(parentId, presetTitle) => createPage(parentId, presetTitle)}
                    onCreateChildFromTemplate={createChildFromTemplateId}
                    onAddDatabaseRow={handleAddDatabaseRowFromAutomation}
                    onSaveAsTemplate={savePageAsTemplate}
                    onTrashPage={trashPage}
                    onNotify={(msg) => notify(msg, 'success')}
                  />
                ) : (
                  <div className="rounded-3xl border border-[#E7E2D8] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)] py-20 px-6 text-center">
                    <FileText className="w-8 h-8 text-[var(--sk-muted)] mx-auto mb-3" />
                    <p className="text-sm font-medium text-[var(--sk-ink)]">
                      Aucune page ouverte
                    </p>
                    <p className="text-xs text-[var(--sk-muted)] mt-1 mb-4">
                      Crée une nouvelle page, choisis un modèle ou importe un fichier Markdown.
                    </p>
                    <div className="inline-flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => createPage(null)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#176B5E] hover:bg-[#13594e] text-white text-xs font-medium cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Nouvelle page</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTemplateParentId(null);
                          setTemplatesOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2DDD2] bg-white dark:bg-[var(--sk-surface)] text-xs text-[var(--sk-ink)] hover:border-[#176B5E] cursor-pointer"
                      >
                        <LayoutTemplate className="w-3.5 h-3.5 text-[#176B5E]" />
                        <span>Parcourir les modèles</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </AppShell>
    </>
  );
}
