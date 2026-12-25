import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Copy,
  Folder,
  FolderPlus,
  Search,
  Send,
  Trash2,
} from 'lucide-react';
import { MEMO_KIND_LABELS, type UnvezMemo, type UnvezMemoFolder } from './types';

interface MemosViewProps {
  folders: UnvezMemoFolder[];
  memos: UnvezMemo[];
  onCreateFolder: (name: string) => void;
  onDeleteFolder: (folderId: string) => void;
  onUpdateMemo: (id: string, patch: Partial<UnvezMemo>) => void;
  onDeleteMemo: (id: string) => void;
  onReopenMemo: (memo: UnvezMemo) => void;
  onSendToPlume: (title: string, textBody: string) => void;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

export function MemosView({
  folders,
  memos,
  onCreateFolder,
  onDeleteFolder,
  onUpdateMemo,
  onDeleteMemo,
  onReopenMemo,
  onSendToPlume,
  onNotify,
}: MemosViewProps) {
  const [selectedFolderId, setSelectedFolderId] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [activeMemoId, setActiveMemoId] = useState<string | null>(memos[0]?.id ?? null);
  const [newFolderName, setNewFolderName] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return memos.filter((m) => {
      if (selectedFolderId !== 'all' && m.folderId !== selectedFolderId) return false;
      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        m.summary.toLowerCase().includes(q) ||
        m.note.toLowerCase().includes(q) ||
        m.resultText.toLowerCase().includes(q)
      );
    });
  }, [memos, query, selectedFolderId]);

  const activeMemo = memos.find((m) => m.id === activeMemoId) ?? filtered[0] ?? null;

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      window.setTimeout(() => setCopiedId(null), 1300);
      onNotify('Résultat copié.', 'success');
    } catch {
      onNotify('Copie impossible.', 'error');
    }
  };

  return (
    <div className="max-w-6xl mx-auto p-4 md:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left: Folders & List */}
      <div className="lg:col-span-5 space-y-4">
        {/* Folders Strip */}
        <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-4 space-y-3">
          <div className="flex items-center justify-between text-xs font-semibold text-[var(--sk-muted)]">
            <span>Dossiers ({folders.length})</span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedFolderId('all')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs cursor-pointer ${
                selectedFolderId === 'all'
                  ? 'bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] font-semibold'
                  : 'bg-[var(--sk-bg)] border border-[var(--sk-border)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
              }`}
            >
              <span>Tous ({memos.length})</span>
            </button>
            {folders.map((folder) => {
              const count = memos.filter((m) => m.folderId === folder.id).length;
              const active = selectedFolderId === folder.id;
              return (
                <div
                  key={folder.id}
                  className={`inline-flex items-center gap-1 rounded-lg border text-xs ${
                    active
                      ? 'border-[var(--sk-accent)] bg-[var(--sk-accent-soft)]/60 text-[var(--sk-ink)] font-semibold'
                      : 'border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-muted)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedFolderId(folder.id)}
                    className="inline-flex items-center gap-1.5 pl-2.5 pr-2 py-1.5 cursor-pointer"
                  >
                    <Folder className="w-3.5 h-3.5" />
                    <span>
                      {folder.name} ({count})
                    </span>
                  </button>
                  {folders.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteFolder(folder.id);
                        if (selectedFolderId === folder.id) setSelectedFolderId('all');
                      }}
                      title="Supprimer ce dossier"
                      aria-label={`Supprimer le dossier ${folder.name}`}
                      className="pr-2 py-1 text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const clean = newFolderName.trim();
              if (!clean) return;
              onCreateFolder(clean);
              setNewFolderName('');
            }}
            className="flex items-center gap-1.5"
          >
            <input
              type="text"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="Nouveau dossier (ex. Travaux, Vacances)…"
              className="flex-1 h-8 px-2.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:border-[var(--sk-accent)] text-xs cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5 text-[var(--sk-accent)]" />
              <span>Créer</span>
            </button>
          </form>
        </div>

        {/* Search + Memo List */}
        <div className="space-y-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--sk-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher un mémo…"
              className="w-full h-9 pl-9 pr-3 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)]"
            />
          </div>

          {filtered.length === 0 ? (
            <div className="p-8 rounded-xl border border-dashed border-[var(--sk-border-strong)] bg-[var(--sk-surface)] text-center text-xs text-[var(--sk-muted)] space-y-1">
              <p className="font-medium text-[var(--sk-ink)]">Aucun mémo enregistré ici</p>
              <p>
                Cliquez sur « Mémo » depuis la Calculatrice, le Brouillon, le Convertisseur ou un
                Outil pour conserver vos calculs importants.
              </p>
            </div>
          ) : (
            <div className="space-y-1.5">
              {filtered.map((memo) => {
                const selected = activeMemo?.id === memo.id;
                return (
                  <button
                    key={memo.id}
                    type="button"
                    onClick={() => setActiveMemoId(memo.id)}
                    className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer space-y-1 ${
                      selected
                        ? 'border-[var(--sk-accent)] bg-[var(--sk-accent-soft)]/45'
                        : 'border-[var(--sk-border)] bg-[var(--sk-surface)] hover:border-[var(--sk-border-strong)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold truncate">{memo.title}</p>
                      <span className="text-[10px] text-[var(--sk-muted)] shrink-0">
                        {MEMO_KIND_LABELS[memo.kind]}
                      </span>
                    </div>
                    <p className="text-xs font-mono-tabular font-semibold text-[var(--sk-accent)] truncate">
                      {memo.resultText}
                    </p>
                    <p className="text-[11px] text-[var(--sk-muted)] line-clamp-1">
                      {memo.summary}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Right: Memo Detail & 1-click Reopen */}
      <div className="lg:col-span-7">
        {activeMemo ? (
          <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--sk-border)]">
              <div className="flex items-center gap-2">
                <select
                  aria-label="Dossier du mémo"
                  value={activeMemo.folderId}
                  onChange={(e) => onUpdateMemo(activeMemo.id, { folderId: e.target.value })}
                  className="h-8 px-2.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                >
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
                <span className="text-xs text-[var(--sk-muted)]">
                  {MEMO_KIND_LABELS[activeMemo.kind]}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => onReopenMemo(activeMemo)}
                  className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] hover:bg-[var(--sk-accent-hover)] font-medium cursor-pointer"
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  <span>Rouvrir dans l’outil</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopy(activeMemo.resultText, activeMemo.id)}
                  className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg border border-[var(--sk-border)] hover:border-[var(--sk-accent)] cursor-pointer"
                >
                  {copiedId === activeMemo.id ? (
                    <Check className="w-3.5 h-3.5 text-[var(--sk-accent)]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>Copier</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onSendToPlume(
                      activeMemo.title,
                      `${activeMemo.summary}\n\nRésultat : ${activeMemo.resultText}${activeMemo.note ? `\n\nNotes :\n${activeMemo.note}` : ''}`,
                    )
                  }
                  title="Envoyer vers Plume"
                  className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg border border-[var(--sk-border)] hover:border-[var(--sk-accent)] cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Plume</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteMemo(activeMemo.id)}
                  aria-label="Supprimer ce mémo"
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-red-600 hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <label className="space-y-1 text-xs block">
              <span className="font-semibold text-[var(--sk-muted)]">Titre</span>
              <input
                type="text"
                value={activeMemo.title}
                onChange={(e) => onUpdateMemo(activeMemo.id, { title: e.target.value })}
                className="w-full h-9 px-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] font-semibold text-sm"
              />
            </label>

            <div className="p-4 rounded-xl bg-[var(--sk-bg)]/60 border border-[var(--sk-border)] space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--sk-muted)]">
                Résultat mémorisé
              </p>
              <p className="font-mono-tabular text-xl font-bold text-[var(--sk-accent)]">
                {activeMemo.resultText}
              </p>
              <pre className="text-xs font-mono-tabular text-[var(--sk-ink)] whitespace-pre-wrap pt-1">
                {activeMemo.summary}
              </pre>
            </div>

            <label className="space-y-1 text-xs block">
              <span className="font-semibold text-[var(--sk-muted)]">Note personnelle</span>
              <textarea
                rows={4}
                value={activeMemo.note}
                onChange={(e) => onUpdateMemo(activeMemo.id, { note: e.target.value })}
                placeholder="Contexte, date, référence de devis, astuce…"
                className="w-full p-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] resize-y"
              />
            </label>

            <p className="text-[11px] font-mono-tabular text-[var(--sk-muted)]">
              Enregistré le{' '}
              {new Date(activeMemo.createdAt).toLocaleString('fr-FR', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </p>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-[var(--sk-border-strong)] bg-[var(--sk-surface)] p-12 text-center text-xs text-[var(--sk-muted)]">
            Sélectionnez un mémo à gauche pour consulter son détail ou le rouvrir en 1 clic.
          </div>
        )}
      </div>
    </div>
  );
}
