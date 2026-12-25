import { useCallback, useEffect, useRef, useState } from 'react';
import { BookmarkPlus, X } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { useSuite } from '../../components/SuiteContext';
import { sendToAppInbox } from '../../core/bus';
import { getAppById } from '../../core/registry';
import { CalculatorView } from './CalculatorView';
import { ConverterView } from './ConverterView';
import { EverydayToolsView, type EverydayToolTab } from './EverydayToolsView';
import { MemosView } from './MemosView';
import { ScratchpadView } from './ScratchpadView';
import {
  DEFAULT_UNVEZ_PREFS,
  deleteUnvezFolder,
  deleteUnvezMemo,
  deleteUnvezScratchpad,
  loadUnvezWorkspace,
  makeUnvezId,
  saveCalcHistory,
  saveUnvezFolder,
  saveUnvezMemo,
  saveUnvezPrefs,
  saveUnvezScratchpad,
} from './storage';
import type {
  CalcHistoryItem,
  UnvezMemo,
  UnvezMemoFolder,
  UnvezMemoKind,
  UnvezMemoPayload,
  UnvezPrefs,
  UnvezScratchpadDoc,
  UnvezSectionId,
} from './types';

interface PendingMemoDraft {
  kind: UnvezMemoKind;
  title: string;
  summary: string;
  resultText: string;
  payload: UnvezMemoPayload;
}

export default function UnvezApp() {
  const app = getAppById('calibre');
  const { activeSectionId, setActiveSectionId, openApp, recordRecent, notify } = useSuite();

  const [loading, setLoading] = useState(true);
  const [prefs, setPrefs] = useState<UnvezPrefs>(DEFAULT_UNVEZ_PREFS);
  const [history, setHistory] = useState<CalcHistoryItem[]>([]);
  const [folders, setFolders] = useState<UnvezMemoFolder[]>([]);
  const [memos, setMemos] = useState<UnvezMemo[]>([]);
  const [scratchpads, setScratchpads] = useState<UnvezScratchpadDoc[]>([]);
  const [activeScratchpadId, setActiveScratchpadId] = useState('');

  const [externalCalcExpr, setExternalCalcExpr] = useState<{
    id: number;
    expression: string;
  } | null>(null);
  const [toolTabOverride, setToolTabOverride] = useState<EverydayToolTab>('percent');

  // Quick-save Memo Modal state
  const [pendingMemo, setPendingMemo] = useState<PendingMemoDraft | null>(null);
  const [memoTitle, setMemoTitle] = useState('');
  const [memoFolderId, setMemoFolderId] = useState('');
  const [memoNote, setMemoNote] = useState('');

  const scratchSaveTimers = useRef<Record<string, number>>({});

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const data = await loadUnvezWorkspace();
        if (!alive) return;
        setPrefs(data.prefs);
        setHistory(data.history);
        setFolders(data.folders);
        setMemos(data.memos);
        setScratchpads(data.scratchpads);
        setActiveScratchpadId(data.scratchpads[0]?.id ?? '');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const section: UnvezSectionId =
    activeSectionId === 'scratchpad' ||
    activeSectionId === 'convert' ||
    activeSectionId === 'tools' ||
    activeSectionId === 'memos'
      ? activeSectionId
      : 'calc';

  const updatePrefs = useCallback((patch: Partial<UnvezPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      void saveUnvezPrefs(next);
      return next;
    });
  }, []);

  const handlePushHistory = useCallback(
    (item: CalcHistoryItem) => {
      setHistory((prev) => {
        const next = [item, ...prev].slice(0, 60);
        void saveCalcHistory(next);
        return next;
      });
      void recordRecent({
        id: 'unvez-calc',
        appId: 'calibre',
        title: `${item.expression} = ${item.result}`,
        subtitle: 'Unvez · Calculatrice',
        meta: { sectionId: 'calc' },
      });
    },
    [recordRecent],
  );

  const handleClearHistory = useCallback(() => {
    setHistory([]);
    void saveCalcHistory([]);
    notify('Ruban d’historique vidé.', 'info');
  }, [notify]);

  const openSaveMemoModal = useCallback(
    (draft: PendingMemoDraft) => {
      setPendingMemo(draft);
      setMemoTitle(draft.title);
      setMemoFolderId(
        draft.kind === 'convert' && draft.payload.categoryId === 'cooking'
          ? folders.find((f) => f.id === 'folder-cuisine')?.id ?? folders[0]?.id ?? ''
          : folders[0]?.id ?? '',
      );
      setMemoNote('');
    },
    [folders],
  );

  const confirmSaveMemo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingMemo) return;
    const now = Date.now();
    const memo: UnvezMemo = {
      id: makeUnvezId('memo'),
      folderId: memoFolderId || folders[0]?.id || 'folder-general',
      title: memoTitle.trim() || pendingMemo.title,
      kind: pendingMemo.kind,
      summary: pendingMemo.summary,
      resultText: pendingMemo.resultText,
      note: memoNote.trim(),
      payload: pendingMemo.payload,
      createdAt: now,
      updatedAt: now,
    };
    setMemos((prev) => [memo, ...prev]);
    await saveUnvezMemo(memo);
    void recordRecent({
      id: memo.id,
      appId: 'calibre',
      title: memo.title,
      subtitle: `Unvez · Mémo (${memo.resultText})`,
      meta: { sectionId: 'memos' },
    });
    setPendingMemo(null);
    notify(`Mémo « ${memo.title} » enregistré.`, 'success');
  };

  // Scratchpad actions
  const handleCreateScratchpad = (preset?: { title: string; content: string }) => {
    const fresh: UnvezScratchpadDoc = {
      id: makeUnvezId('scratch'),
      title: preset?.title ?? 'Nouveau brouillon',
      content: preset?.content ?? '# Nouveau calcul\n',
      updatedAt: Date.now(),
    };
    setScratchpads((prev) => [fresh, ...prev]);
    setActiveScratchpadId(fresh.id);
    void saveUnvezScratchpad(fresh);
  };

  const handleUpdateScratchpad = (id: string, patch: Partial<UnvezScratchpadDoc>) => {
    setScratchpads((prev) =>
      prev.map((doc) => {
        if (doc.id !== id) return doc;
        const updated = { ...doc, ...patch, updatedAt: Date.now() };
        if (scratchSaveTimers.current[id]) {
          window.clearTimeout(scratchSaveTimers.current[id]);
        }
        scratchSaveTimers.current[id] = window.setTimeout(() => {
          void saveUnvezScratchpad(updated);
        }, 350);
        return updated;
      }),
    );
  };

  const handleDeleteScratchpad = (id: string) => {
    setScratchpads((prev) => {
      const next = prev.filter((d) => d.id !== id);
      if (activeScratchpadId === id) {
        setActiveScratchpadId(next[0]?.id ?? '');
      }
      return next;
    });
    void deleteUnvezScratchpad(id);
    notify('Brouillon supprimé.', 'info');
  };

  // Folder & Memo actions
  const handleCreateFolder = (name: string) => {
    const fresh: UnvezMemoFolder = {
      id: makeUnvezId('folder'),
      name,
      createdAt: Date.now(),
    };
    setFolders((prev) => [...prev, fresh]);
    void saveUnvezFolder(fresh);
    notify(`Dossier « ${name} » créé.`, 'success');
  };

  const handleDeleteFolder = (folderId: string) => {
    const fallback = folders.find((f) => f.id !== folderId);
    if (!fallback) return;
    setFolders((prev) => prev.filter((f) => f.id !== folderId));
    void deleteUnvezFolder(folderId);
    // Reassign any memos in deleted folder to fallback
    setMemos((prev) =>
      prev.map((m) => {
        if (m.folderId !== folderId) return m;
        const updated = { ...m, folderId: fallback.id, updatedAt: Date.now() };
        void saveUnvezMemo(updated);
        return updated;
      }),
    );
    notify(`Dossier supprimé (mémos déplacés vers « ${fallback.name} »).`, 'info');
  };

  const handleUpdateMemo = (id: string, patch: Partial<UnvezMemo>) => {
    setMemos((prev) =>
      prev.map((m) => {
        if (m.id !== id) return m;
        const updated = { ...m, ...patch, updatedAt: Date.now() };
        void saveUnvezMemo(updated);
        return updated;
      }),
    );
  };

  const handleDeleteMemo = (id: string) => {
    setMemos((prev) => prev.filter((m) => m.id !== id));
    void deleteUnvezMemo(id);
    notify('Mémo supprimé.', 'info');
  };

  const handleReopenMemo = (memo: UnvezMemo) => {
    if (memo.kind === 'calc' && memo.payload.expression) {
      setExternalCalcExpr({ id: Date.now(), expression: memo.payload.expression });
      setActiveSectionId('calc');
      notify('Calcul rechargé dans la calculatrice.', 'success');
      return;
    }
    if (memo.kind === 'convert' && memo.payload.categoryId) {
      updatePrefs({
        lastCategory: memo.payload.categoryId,
        lastFromUnit: memo.payload.fromUnitId ?? prefs.lastFromUnit,
        lastToUnit: memo.payload.toUnitId ?? prefs.lastToUnit,
        lastValue: memo.payload.inputValue ?? prefs.lastValue,
        lastIngredient: memo.payload.ingredientId ?? prefs.lastIngredient,
      });
      setActiveSectionId('convert');
      notify('Conversion rechargée dans le convertisseur.', 'success');
      return;
    }
    if (memo.kind === 'scratchpad' && memo.payload.scratchpadContent) {
      handleCreateScratchpad({
        title: memo.title,
        content: memo.payload.scratchpadContent,
      });
      setActiveSectionId('scratchpad');
      notify('Brouillon rouvert.', 'success');
      return;
    }
    if (memo.kind === 'tool' && memo.payload.toolTab) {
      setToolTabOverride(memo.payload.toolTab);
      setActiveSectionId('tools');
      notify('Outil rouvert.', 'info');
    }
  };

  const handleSendToPlume = (title: string, textBody: string) => {
    const safeName = title
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .slice(0, 48) || 'calcul-unvez';
    const md = `# ${title}\n\n${textBody}\n`;
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    sendToAppInbox({
      sourceAppId: 'calibre',
      targetAppId: 'plume',
      file: blob,
      name: `${safeName}.md`,
      note: 'Calcul envoyé depuis Unvez',
    });
    notify(`« ${title} » envoyé dans Plume.`, 'success');
    openApp('plume', 'documents');
  };

  return (
    <AppShell app={app}>
      {loading ? (
        <div className="p-10 text-center text-xs text-[var(--sk-muted)]">
          Chargement de votre espace Unvez…
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto">
          {section === 'calc' && (
            <CalculatorView
              mode={prefs.calcMode}
              angleUnit={prefs.angleUnit}
              memoryValue={prefs.memoryValue}
              history={history}
              externalExpression={externalCalcExpr}
              onChangeMode={(calcMode) => updatePrefs({ calcMode })}
              onChangeAngleUnit={(angleUnit) => updatePrefs({ angleUnit })}
              onChangeMemory={(memoryValue) => updatePrefs({ memoryValue })}
              onPushHistory={handlePushHistory}
              onClearHistory={handleClearHistory}
              onSaveMemo={(d) =>
                openSaveMemoModal({
                  kind: 'calc',
                  title: d.title,
                  summary: d.summary,
                  resultText: d.resultText,
                  payload: { expression: d.expression },
                })
              }
              onNotify={notify}
            />
          )}

          {section === 'scratchpad' && (
            <ScratchpadView
              docs={scratchpads}
              activeId={activeScratchpadId}
              angleUnit={prefs.angleUnit}
              onSelectDoc={setActiveScratchpadId}
              onCreateDoc={handleCreateScratchpad}
              onUpdateDoc={handleUpdateScratchpad}
              onDeleteDoc={handleDeleteScratchpad}
              onSaveAsMemo={(doc, summary, totalText) =>
                openSaveMemoModal({
                  kind: 'scratchpad',
                  title: doc.title || 'Brouillon de calcul',
                  summary,
                  resultText: totalText,
                  payload: { scratchpadContent: doc.content },
                })
              }
              onSendToPlume={handleSendToPlume}
              onNotify={notify}
            />
          )}

          {section === 'convert' && (
            <ConverterView
              categoryId={prefs.lastCategory}
              fromUnitId={prefs.lastFromUnit}
              toUnitId={prefs.lastToUnit}
              inputValue={prefs.lastValue}
              ingredientId={prefs.lastIngredient}
              onChangeState={updatePrefs}
              onSaveMemo={(d) =>
                openSaveMemoModal({
                  kind: 'convert',
                  title: d.title,
                  summary: d.summary,
                  resultText: d.resultText,
                  payload: {
                    categoryId: d.categoryId,
                    fromUnitId: d.fromUnitId,
                    toUnitId: d.toUnitId,
                    inputValue: d.inputValue,
                    ingredientId: d.ingredientId,
                  },
                })
              }
              onNotify={notify}
            />
          )}

          {section === 'tools' && (
            <EverydayToolsView
              key={toolTabOverride}
              initialTab={toolTabOverride}
              onSaveMemo={(d) =>
                openSaveMemoModal({
                  kind: 'tool',
                  title: d.title,
                  summary: d.summary,
                  resultText: d.resultText,
                  payload: { toolTab: d.toolTab },
                })
              }
              onNotify={notify}
            />
          )}

          {section === 'memos' && (
            <MemosView
              folders={folders}
              memos={memos}
              onCreateFolder={handleCreateFolder}
              onDeleteFolder={handleDeleteFolder}
              onUpdateMemo={handleUpdateMemo}
              onDeleteMemo={handleDeleteMemo}
              onReopenMemo={handleReopenMemo}
              onSendToPlume={handleSendToPlume}
              onNotify={notify}
            />
          )}
        </div>
      )}

      {/* Save Memo Modal */}
      {pendingMemo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Enregistrer un mémo Unvez"
          onClick={() => setPendingMemo(null)}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => void confirmSaveMemo(e)}
            className="max-w-md w-full rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] overflow-hidden"
          >
            <div className="px-5 h-13 border-b border-[var(--sk-border)] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BookmarkPlus className="w-4 h-4 text-[var(--sk-accent)]" />
                <h2 className="text-sm font-semibold">Enregistrer dans vos mémos</h2>
              </div>
              <button
                type="button"
                onClick={() => setPendingMemo(null)}
                aria-label="Fermer"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-xs">
              <div className="p-3 rounded-lg bg-[var(--sk-bg)]/70 border border-[var(--sk-border)] font-mono-tabular">
                <p className="text-[11px] text-[var(--sk-muted)] font-sans">Résultat</p>
                <p className="text-base font-bold text-[var(--sk-accent)]">
                  {pendingMemo.resultText}
                </p>
              </div>

              <label className="space-y-1 block">
                <span className="font-semibold text-[var(--sk-muted)]">Titre du mémo</span>
                <input
                  type="text"
                  autoFocus
                  value={memoTitle}
                  onChange={(e) => setMemoTitle(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] font-medium"
                />
              </label>

              <label className="space-y-1 block">
                <span className="font-semibold text-[var(--sk-muted)]">Dossier</span>
                <select
                  value={memoFolderId}
                  onChange={(e) => setMemoFolderId(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                >
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 block">
                <span className="font-semibold text-[var(--sk-muted)]">
                  Note personnelle (optionnel)
                </span>
                <textarea
                  rows={2}
                  value={memoNote}
                  onChange={(e) => setMemoNote(e.target.value)}
                  placeholder="Ex. Devis peinture, recette crêpes du dimanche…"
                  className="w-full p-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] resize-none"
                />
              </label>
            </div>

            <div className="px-5 py-3 border-t border-[var(--sk-border)] bg-[var(--sk-bg)]/50 flex items-center justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => setPendingMemo(null)}
                className="px-3 h-8 rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="px-4 h-8 rounded-lg bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] hover:bg-[var(--sk-accent-hover)] font-medium cursor-pointer"
              >
                Enregistrer
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
