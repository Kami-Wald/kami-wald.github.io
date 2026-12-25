import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import {
  ArrowUpRight,
  Copy,
  Download,
  FolderKanban,
  Inbox,
  Pencil,
  Plus,
  Sparkles,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { useSuite } from '../../components/SuiteContext';
import { consumeInboxItem, sendToAppInbox } from '../../core/bus';
import { getAppById } from '../../core/registry';
import { ChartStudioView } from './ChartStudioView';
import { SpreadsheetGrid } from './SpreadsheetGrid';
import {
  createBlankSheet,
  createBlankWorkbook,
  csvRowsToSheet,
  deleteGrilleWorkbook,
  exportSheetToCsv,
  loadGrilleWorkbooks,
  makeGrilleId,
  parseCsvText,
  saveGrilleWorkbook,
  sheetToMarkdownTable,
} from './storage';
import { SPREADSHEET_TEMPLATES, type SpreadsheetTemplate } from './templates';
import type { GrilleSectionId, Sheet, Workbook } from './types';

export default function GrilleApp() {
  const app = getAppById('grille');
  const {
    activeSectionId,
    setActiveSectionId,
    openApp,
    recordRecent,
    getInboxForApp,
    notify,
    pendingLaunchMeta,
    clearPendingLaunchMeta,
  } = useSuite();

  const [loading, setLoading] = useState(true);
  const [workbooks, setWorkbooks] = useState<Workbook[]>([]);
  const [activeWorkbookId, setActiveWorkbookId] = useState<string | null>(null);

  // Sheet rename inline state
  const [renamingSheetId, setRenamingSheetId] = useState<string | null>(null);
  const [sheetNameDraft, setSheetNameDraft] = useState('');

  // Export CSV dropdown
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  // Templates category filter
  const [templateCategory, setTemplateCategory] = useState<string>('all');

  // Inline confirm delete workbook
  const [confirmDeleteWbId, setConfirmDeleteWbId] = useState<string | null>(null);

  const importInputRef = useRef<HTMLInputElement | null>(null);
  const pendingSavesRef = useRef<Map<string, Workbook>>(new Map());
  const saveTimerRef = useRef<number | null>(null);

  const flushPendingSaves = useCallback(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (pendingSavesRef.current.size === 0) return;
    const batch = Array.from(pendingSavesRef.current.values());
    pendingSavesRef.current.clear();
    batch.forEach((wb) => {
      void saveGrilleWorkbook(wb);
    });
  }, []);

  const scheduleSaveWorkbook = useCallback(
    (wb: Workbook) => {
      pendingSavesRef.current.set(wb.id, wb);
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = window.setTimeout(() => {
        flushPendingSaves();
      }, 350);
    },
    [flushPendingSaves],
  );

  useEffect(() => {
    return () => {
      flushPendingSaves();
    };
  }, [flushPendingSaves]);

  useEffect(() => {
    let active = true;
    void loadGrilleWorkbooks()
      .then((list) => {
        if (!active) return;
        setWorkbooks(list);
        setActiveWorkbookId(list[0]?.id ?? null);
        setLoading(false);
      })
      .catch(() => {
        if (active) {
          setLoading(false);
          notify('Impossible de charger vos classeurs locaux.', 'error');
        }
      });
    return () => {
      active = false;
    };
  }, [notify]);

  const currentSection: GrilleSectionId | '__inbox' =
    activeSectionId === 'charts' ||
    activeSectionId === 'workbooks' ||
    activeSectionId === 'templates' ||
    activeSectionId === '__inbox'
      ? activeSectionId
      : 'sheet';

  const activeWorkbook = useMemo(
    () => workbooks.find((wb) => wb.id === activeWorkbookId) ?? workbooks[0] ?? null,
    [workbooks, activeWorkbookId],
  );

  const activeSheet = useMemo(() => {
    if (!activeWorkbook) return null;
    return (
      activeWorkbook.sheets.find((s) => s.id === activeWorkbook.activeSheetId) ??
      activeWorkbook.sheets[0] ??
      null
    );
  }, [activeWorkbook]);

  const updateActiveWorkbook = useCallback(
    (updater: (prev: Workbook) => Workbook) => {
      if (!activeWorkbook) return;
      const targetId = activeWorkbook.id;
      const now = Date.now();
      setWorkbooks((prev) =>
        prev.map((wb) => {
          if (wb.id !== targetId) return wb;
          const next = { ...updater(wb), updatedAt: now };
          scheduleSaveWorkbook(next);
          return next;
        }),
      );
    },
    [activeWorkbook, scheduleSaveWorkbook],
  );

  const updateActiveSheet = useCallback(
    (updater: (prev: Sheet) => Sheet) => {
      updateActiveWorkbook((wb) => ({
        ...wb,
        sheets: wb.sheets.map((s) => (s.id === wb.activeSheetId ? updater(s) : s)),
      }));
    },
    [updateActiveWorkbook],
  );

  const handleCreateBlankWorkbook = useCallback(() => {
    const created = createBlankWorkbook(`Classeur ${workbooks.length + 1}`);
    setWorkbooks((prev) => [created, ...prev]);
    void saveGrilleWorkbook(created);
    setActiveWorkbookId(created.id);
    setActiveSectionId('sheet');
    notify('Nouveau classeur vierge créé.', 'success');
  }, [workbooks.length, setActiveSectionId, notify]);

  const handleUseTemplate = useCallback(
    (tpl: SpreadsheetTemplate) => {
      const created = tpl.build();
      setWorkbooks((prev) => [created, ...prev]);
      void saveGrilleWorkbook(created);
      setActiveWorkbookId(created.id);
      setActiveSectionId('sheet');
      notify(`Modèle « ${tpl.name} » créé et prêt à l’emploi.`, 'success');
    },
    [setActiveSectionId, notify],
  );

  // Handle quick actions / recents launch metadata
  useEffect(() => {
    if (loading || !pendingLaunchMeta) return;
    const action = pendingLaunchMeta.quickAction;
    const targetWbId = pendingLaunchMeta.workbookId;

    if (typeof targetWbId === 'string') {
      if (workbooks.some((w) => w.id === targetWbId)) {
        setActiveWorkbookId(targetWbId);
        setActiveSectionId('sheet');
      }
      clearPendingLaunchMeta();
      return;
    }

    if (action === 'grille:new') {
      handleCreateBlankWorkbook();
      clearPendingLaunchMeta();
    } else if (action === 'grille:templates') {
      setActiveSectionId('templates');
      clearPendingLaunchMeta();
    } else if (action === 'grille:charts') {
      setActiveSectionId('charts');
      clearPendingLaunchMeta();
    }
  }, [
    loading,
    pendingLaunchMeta,
    workbooks,
    handleCreateBlankWorkbook,
    setActiveSectionId,
    clearPendingLaunchMeta,
  ]);

  // Record opened workbook in Skouar recents
  useEffect(() => {
    if (!activeWorkbook) return;
    void recordRecent({
      id: `grille-${activeWorkbook.id}`,
      appId: 'grille',
      title: activeWorkbook.name,
      subtitle: `${activeWorkbook.sheets.length} feuille${activeWorkbook.sheets.length > 1 ? 's' : ''}`,
      meta: { workbookId: activeWorkbook.id },
    });
  }, [activeWorkbook?.id, activeWorkbook?.name, activeWorkbook?.sheets.length, recordRecent]);

  const handleImportCsvFile = async (file: File) => {
    try {
      const text = await file.text();
      const rows = parseCsvText(text);
      if (rows.length === 0) {
        notify('Ce fichier CSV semble vide.', 'error');
        return;
      }
      const cleanName = file.name.replace(/\.(csv|tsv|txt)$/i, '').trim() || 'Import CSV';
      const sheet = csvRowsToSheet(rows, cleanName);
      const now = Date.now();
      const created: Workbook = {
        id: makeGrilleId('wb'),
        name: cleanName,
        description: `Importé depuis ${file.name} (${rows.length} lignes)`,
        sheets: [sheet],
        activeSheetId: sheet.id,
        createdAt: now,
        updatedAt: now,
      };
      setWorkbooks((prev) => [created, ...prev]);
      void saveGrilleWorkbook(created);
      setActiveWorkbookId(created.id);
      setActiveSectionId('sheet');
      notify(`« ${file.name} » importé (${rows.length} lignes).`, 'success');
    } catch {
      notify('Impossible de lire ce fichier CSV / TSV.', 'error');
    }
  };

  const handleImportInputChange = (ev: ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    ev.target.value = '';
    if (file) void handleImportCsvFile(file);
  };

  const handleExportCsv = (delimiter: ';' | ',') => {
    if (!activeWorkbook || !activeSheet) return;
    const csv = exportSheetToCsv(activeSheet, delimiter);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const slug = `${activeWorkbook.name}-${activeSheet.name}`
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 52);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug || 'tableau'}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    setExportMenuOpen(false);
    notify(
      delimiter === ';'
        ? 'Feuille exportée en CSV (format Excel français « ; »).'
        : 'Feuille exportée en CSV standard (« , »).',
      'success',
    );
  };

  const handleSendToPlume = () => {
    if (!activeWorkbook || !activeSheet) return;
    const md = sheetToMarkdownTable(activeSheet, activeWorkbook.name);
    const safeName = `${(activeWorkbook.name || 'tableau').replace(/[^\w\s-]/g, '').trim() || 'tableau'}.md`;
    const file = new File([md], safeName, { type: 'text/markdown;charset=utf-8' });
    sendToAppInbox({
      sourceAppId: 'grille',
      targetAppId: 'plume',
      file,
      name: safeName,
      note: `Tableau exporté depuis ${app.name} : ${activeWorkbook.name}`,
    });
    notify('Tableau envoyé dans la boîte de réception de Plume.', 'success');
    openApp('plume', '__inbox');
  };

  const handleDuplicateWorkbook = (wb: Workbook) => {
    const now = Date.now();
    const copy: Workbook = {
      ...structuredClone(wb),
      id: makeGrilleId('wb'),
      name: `${wb.name} (copie)`,
      createdAt: now,
      updatedAt: now,
    };
    setWorkbooks((prev) => [copy, ...prev]);
    void saveGrilleWorkbook(copy);
    setActiveWorkbookId(copy.id);
    setActiveSectionId('sheet');
    notify(`Classeur « ${copy.name} » dupliqué.`, 'success');
  };

  const handleDeleteWorkbook = (wb: Workbook) => {
    pendingSavesRef.current.delete(wb.id);
    const remaining = workbooks.filter((item) => item.id !== wb.id);
    setWorkbooks(remaining);
    void deleteGrilleWorkbook(wb.id);
    setConfirmDeleteWbId(null);
    if (activeWorkbookId === wb.id) {
      setActiveWorkbookId(remaining[0]?.id ?? null);
    }
    notify(`Classeur « ${wb.name} » supprimé.`, 'info');
  };

  const handleAddSheetTab = () => {
    if (!activeWorkbook) return;
    const created = createBlankSheet(`Feuille ${activeWorkbook.sheets.length + 1}`);
    updateActiveWorkbook((wb) => ({
      ...wb,
      sheets: [...wb.sheets, created],
      activeSheetId: created.id,
    }));
  };

  const handleDeleteSheetTab = (sheetId: string) => {
    if (!activeWorkbook || activeWorkbook.sheets.length <= 1) return;
    updateActiveWorkbook((wb) => {
      const remaining = wb.sheets.filter((s) => s.id !== sheetId);
      return {
        ...wb,
        sheets: remaining,
        activeSheetId: wb.activeSheetId === sheetId ? remaining[0].id : wb.activeSheetId,
      };
    });
  };

  const commitRenameSheet = (sheetId: string) => {
    const clean = sheetNameDraft.trim();
    if (clean) {
      updateActiveWorkbook((wb) => ({
        ...wb,
        sheets: wb.sheets.map((s) => (s.id === sheetId ? { ...s, name: clean } : s)),
      }));
    }
    setRenamingSheetId(null);
  };

  const templateCategories = useMemo(() => {
    const set = new Set<string>(SPREADSHEET_TEMPLATES.map((t) => t.category));
    return ['all', ...Array.from(set)];
  }, []);

  const filteredTemplates = useMemo(() => {
    if (templateCategory === 'all') return SPREADSHEET_TEMPLATES;
    return SPREADSHEET_TEMPLATES.filter((t) => t.category === templateCategory);
  }, [templateCategory]);

  const inboxItems = getInboxForApp('grille');

  return (
    <AppShell
      app={app}
      contextTitle={
        currentSection === 'sheet' && activeWorkbook
          ? `${app.name} · ${activeWorkbook.name}`
          : undefined
      }
      newLabel="Nouveau classeur"
      importLabel="Importer CSV / TSV"
      onNewAction={handleCreateBlankWorkbook}
      onImportAction={() => importInputRef.current?.click()}
      headerActions={
        activeWorkbook && activeSheet && (currentSection === 'sheet' || currentSection === 'charts') ? (
          <div className="flex items-center gap-1.5 relative">
            <button
              type="button"
              onClick={handleSendToPlume}
              title="Envoyer ce tableau propre en Markdown vers Plume"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] text-xs font-medium text-[var(--sk-ink)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="hidden sm:inline">Plume</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-[var(--sk-muted)]" />
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setExportMenuOpen((o) => !o)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#7D3C5C] text-white text-xs font-semibold hover:opacity-95 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Exporter CSV</span>
              </button>
              {exportMenuOpen && (
                <div className="absolute right-0 top-full mt-1.5 z-30 w-56 p-1.5 rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] shadow-xl space-y-0.5">
                  <button
                    type="button"
                    onClick={() => handleExportCsv(';')}
                    className="w-full text-left px-3 py-2 rounded-lg text-xs hover:bg-[var(--sk-surface-muted)] text-[var(--sk-ink)] cursor-pointer"
                  >
                    <span className="font-medium block">CSV Excel français ( ; )</span>
                    <span className="text-[11px] text-[var(--sk-muted)]">
                      Recommandé avec virgules décimales
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportCsv(',')}
                    className="w-full text-left px-3 py-2 rounded-lg text-xs hover:bg-[var(--sk-surface-muted)] text-[var(--sk-ink)] cursor-pointer"
                  >
                    <span className="font-medium block">CSV standard ( , )</span>
                    <span className="text-[11px] text-[var(--sk-muted)]">
                      Format universel international
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : undefined
      }
      statusLine={
        <>
          <span>
            {workbooks.length} classeur{workbooks.length > 1 ? 's' : ''}
            {activeWorkbook ? ` · ${activeWorkbook.sheets.length} feuille${activeWorkbook.sheets.length > 1 ? 's' : ''}` : ''}
          </span>
          <span>Formules FR/EN · Stockage 100 % local</span>
        </>
      }
    >
      <input
        ref={importInputRef}
        type="file"
        accept=".csv,.tsv,text/csv,text/tab-separated-values"
        onChange={handleImportInputChange}
        className="hidden"
      />

      {loading ? (
        <div className="py-16 text-center text-xs text-[var(--sk-muted)]">
          Chargement de vos classeurs locaux…
        </div>
      ) : currentSection === '__inbox' ? (
        /* Exchange Bus Inbox */
        <div className="max-w-3xl mx-auto space-y-4">
          <h2 className="text-base font-semibold text-[var(--sk-ink)]">
            Fichiers CSV reçus ({inboxItems.length})
          </h2>
          {inboxItems.length === 0 ? (
            <div className="p-10 rounded-2xl border border-dashed border-[var(--sk-border-strong)] text-center space-y-2">
              <Inbox className="w-6 h-6 mx-auto text-[var(--sk-muted)]" />
              <p className="text-sm text-[var(--sk-muted)]">
                Aucun fichier en attente dans la boîte de réception.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {inboxItems.map((item) => (
                <div
                  key={item.id}
                  className="p-4 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[var(--sk-ink)] truncate">{item.name}</p>
                    {item.note && (
                      <p className="text-xs text-[var(--sk-muted)] truncate">{item.note}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const consumed = consumeInboxItem('grille', item.id);
                      if (!consumed) return;
                      const file = new File([consumed.blob], consumed.name, {
                        type: consumed.mimeType,
                      });
                      void handleImportCsvFile(file);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#7D3C5C] text-white text-xs font-semibold shrink-0 cursor-pointer"
                  >
                    Ouvrir comme classeur
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : currentSection === 'sheet' ? (
        /* SECTION 1: ACTIVE SHEET CANVAS */
        activeWorkbook && activeSheet ? (
          <div className="space-y-3">
            {/* Compact Workbook Title & Sheet Switcher Header */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <input
                  type="text"
                  aria-label="Nom du classeur"
                  value={activeWorkbook.name}
                  onChange={(e) =>
                    updateActiveWorkbook((wb) => ({ ...wb, name: e.target.value }))
                  }
                  className="text-base md:text-lg font-semibold tracking-tight text-[var(--sk-ink)] bg-transparent border-b border-transparent focus:border-[#7D3C5C] focus:outline-none truncate max-w-md"
                />
                <span className="text-xs text-[var(--sk-muted)] hidden sm:inline">
                  · {activeSheet.rowCount} × {activeSheet.colCount}
                </span>
              </div>

              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setActiveSectionId('templates')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] text-[var(--sk-ink)] font-medium whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#7D3C5C]" />
                  <span>Modèles (10)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSectionId('charts')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] text-[var(--sk-ink)] font-medium whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Graphiques ({activeSheet.charts.length})</span>
                </button>
              </div>
            </div>

            {/* Interactive Spreadsheet Grid */}
            <SpreadsheetGrid
              sheet={activeSheet}
              onChangeSheet={updateActiveSheet}
              onNotify={notify}
            />

            {/* Bottom Multi-Sheet Tabs Bar */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {activeWorkbook.sheets.map((s) => {
                const isActive = s.id === activeSheet.id;
                const isRenaming = renamingSheetId === s.id;
                return (
                  <div
                    key={s.id}
                    className={`group inline-flex items-center gap-1 px-3 h-9 rounded-lg border text-xs font-medium transition-colors ${
                      isActive
                        ? 'border-[#7D3C5C] bg-[#7D3C5C]/12 text-[#7D3C5C] dark:text-[#DF9EBE] font-semibold'
                        : 'border-[var(--sk-border)] bg-[var(--sk-surface)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                    }`}
                  >
                    {isRenaming ? (
                      <input
                        type="text"
                        value={sheetNameDraft}
                        onChange={(e) => setSheetNameDraft(e.target.value)}
                        onBlur={() => commitRenameSheet(s.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitRenameSheet(s.id);
                          if (e.key === 'Escape') setRenamingSheetId(null);
                        }}
                        autoFocus
                        className="w-28 bg-transparent focus:outline-none text-xs text-[var(--sk-ink)]"
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          updateActiveWorkbook((wb) => ({ ...wb, activeSheetId: s.id }))
                        }
                        onDoubleClick={() => {
                          setRenamingSheetId(s.id);
                          setSheetNameDraft(s.name);
                        }}
                        className="cursor-pointer whitespace-nowrap"
                      >
                        {s.name}
                      </button>
                    )}

                    {isActive && !isRenaming && (
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingSheetId(s.id);
                          setSheetNameDraft(s.name);
                        }}
                        title="Renommer cette feuille"
                        aria-label="Renommer cette feuille"
                        className="ml-1 opacity-60 hover:opacity-100 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                    )}

                    {activeWorkbook.sheets.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleDeleteSheetTab(s.id)}
                        title="Supprimer cette feuille"
                        aria-label="Supprimer cette feuille"
                        className="opacity-0 group-hover:opacity-75 hover:opacity-100 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                );
              })}

              <button
                type="button"
                onClick={handleAddSheetTab}
                title="Ajouter une nouvelle feuille"
                className="inline-flex items-center gap-1 px-2.5 h-9 rounded-lg border border-dashed border-[var(--sk-border-strong)] text-xs font-medium text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:border-[#7D3C5C] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Feuille</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="py-16 max-w-md mx-auto text-center space-y-3">
            <Table2 className="w-8 h-8 mx-auto text-[var(--sk-muted)]" />
            <p className="text-sm font-semibold text-[var(--sk-ink)]">Aucun classeur ouvert</p>
            <p className="text-xs text-[var(--sk-muted)]">
              Créez un classeur vierge ou partez d’un de nos 10 modèles prêts à l’emploi.
            </p>
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleCreateBlankWorkbook}
                className="px-4 py-2 rounded-xl bg-[#7D3C5C] text-white text-xs font-semibold cursor-pointer"
              >
                Classeur vierge
              </button>
              <button
                type="button"
                onClick={() => setActiveSectionId('templates')}
                className="px-4 py-2 rounded-xl border border-[var(--sk-border)] text-xs font-medium text-[var(--sk-ink)] cursor-pointer"
              >
                Voir les modèles
              </button>
            </div>
          </div>
        )
      ) : currentSection === 'charts' ? (
        /* SECTION 2: LIVE CHART STUDIO */
        activeSheet ? (
          <ChartStudioView
            sheet={activeSheet}
            onChangeSheet={updateActiveSheet}
            onNotify={notify}
          />
        ) : (
          <p className="text-xs text-[var(--sk-muted)] text-center py-12">
            Ouvrez d’abord un classeur pour créer des graphiques.
          </p>
        )
      ) : currentSection === 'workbooks' ? (
        /* SECTION 3: WORKBOOKS LIBRARY */
        <div className="max-w-5xl mx-auto space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[var(--sk-ink)]">
                Mes classeurs ({workbooks.length})
              </h2>
              <p className="text-xs text-[var(--sk-muted)]">
                Tous vos tableaux et formules restent enregistrés localement sur cet appareil.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveSectionId('templates')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] text-xs font-medium text-[var(--sk-ink)] cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#7D3C5C]" />
                <span>Depuis un modèle</span>
              </button>
              <button
                type="button"
                onClick={handleCreateBlankWorkbook}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#7D3C5C] text-white text-xs font-semibold hover:opacity-95 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Nouveau classeur</span>
              </button>
            </div>
          </div>

          {workbooks.length === 0 ? (
            <div className="py-16 rounded-2xl border border-dashed border-[var(--sk-border-strong)] text-center space-y-2">
              <FolderKanban className="w-7 h-7 mx-auto text-[var(--sk-muted)]" />
              <p className="text-sm font-medium text-[var(--sk-ink)]">Aucun classeur enregistré</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {workbooks.map((wb) => {
                const isActive = wb.id === activeWorkbook?.id;
                const totalCellsUsed = wb.sheets.reduce(
                  (acc, s) => acc + Object.keys(s.cells).length,
                  0,
                );
                const confirming = confirmDeleteWbId === wb.id;

                return (
                  <div
                    key={wb.id}
                    className={`rounded-xl border p-4 flex flex-col justify-between gap-4 transition-colors ${
                      isActive
                        ? 'border-[#7D3C5C] bg-[var(--sk-surface)]'
                        : 'border-[var(--sk-border)] bg-[var(--sk-surface)] hover:border-[var(--sk-border-strong)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveWorkbookId(wb.id);
                        setActiveSectionId('sheet');
                      }}
                      className="text-left space-y-1.5 cursor-pointer"
                    >
                      <h3 className="text-sm font-semibold text-[var(--sk-ink)] truncate">
                        {wb.name}
                      </h3>
                      {wb.description && (
                        <p className="text-xs text-[var(--sk-muted)] line-clamp-2">
                          {wb.description}
                        </p>
                      )}
                      <p className="text-[11px] text-[var(--sk-muted)] pt-1 tabular-nums">
                        {wb.sheets.length} feuille{wb.sheets.length > 1 ? 's' : ''} · {totalCellsUsed} cellule{totalCellsUsed > 1 ? 's' : ''} ·{' '}
                        {new Date(wb.updatedAt).toLocaleDateString('fr-FR')}
                      </p>
                    </button>

                    <div className="flex items-center justify-between pt-2.5 border-t border-[var(--sk-border)]">
                      {confirming ? (
                        <div className="flex items-center gap-2 w-full justify-between">
                          <span className="text-[11px] text-red-600 dark:text-red-400 font-medium">
                            Supprimer ?
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleDeleteWorkbook(wb)}
                              className="px-2.5 py-1 rounded-md bg-red-600 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Oui
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteWbId(null)}
                              className="px-2 py-1 rounded-md border border-[var(--sk-border)] text-[11px] cursor-pointer"
                            >
                              Non
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveWorkbookId(wb.id);
                              setActiveSectionId('sheet');
                            }}
                            className="text-xs font-semibold text-[#7D3C5C] dark:text-[#DF9EBE] hover:underline cursor-pointer"
                          >
                            {isActive ? 'Ouvert' : 'Ouvrir'}
                          </button>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDuplicateWorkbook(wb)}
                              title="Dupliquer ce classeur"
                              aria-label="Dupliquer ce classeur"
                              className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteWbId(wb.id)}
                              title="Supprimer ce classeur"
                              aria-label="Supprimer ce classeur"
                              className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* SECTION 4: 10 EVERYDAY TEMPLATES GALLERY */
        <div className="max-w-5xl mx-auto space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[var(--sk-ink)]">
                Modèles prêts à l’emploi ({SPREADSHEET_TEMPLATES.length})
              </h2>
              <p className="text-xs text-[var(--sk-muted)]">
                Formules, totaux, cases à cocher, barres de jauge et graphiques déjà branchés.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--sk-surface-muted)]">
              {templateCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setTemplateCategory(cat)}
                  className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    templateCategory === cat
                      ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] shadow-xs'
                      : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                  }`}
                >
                  {cat === 'all' ? 'Tous' : cat}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredTemplates.map((tpl) => (
              <div
                key={tpl.id}
                className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-4 flex flex-col justify-between gap-4 hover:border-[var(--sk-border-strong)] transition-colors"
              >
                <div className="space-y-1">
                  <p className="text-[11px] font-medium text-[var(--sk-muted)]">{tpl.category}</p>
                  <h3 className="text-sm font-semibold text-[var(--sk-ink)]">{tpl.name}</h3>
                  <p className="text-xs text-[var(--sk-muted)] leading-relaxed">
                    {tpl.description}
                  </p>
                </div>

                <div className="pt-2 border-t border-[var(--sk-border)] flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => handleUseTemplate(tpl)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#7D3C5C] text-white text-xs font-semibold hover:opacity-95 transition-opacity cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Utiliser ce modèle</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </AppShell>
  );
}
