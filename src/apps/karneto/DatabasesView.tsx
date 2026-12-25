import { useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Download,
  ExternalLink,
  FilePlus2,
  GanttChart,
  ImagePlus,
  LayoutGrid,
  List,
  Plus,
  Search,
  Star,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import { compressImageFile } from './covers';
import { formatFrenchDate, parseIsoDate, SkouarDatePicker, toIsoDate } from './SkouarDatePicker';
import { uid } from './storage';
import {
  COVER_TONE_CLASSES,
  SELECT_OPTION_CLASSES,
  type DbCalcType,
  type DbCellValue,
  type DbColumn,
  type DbColumnType,
  type DbRow,
  type DbSelectOption,
  type DbViewMode,
  type KarnetoDatabase,
  type KarnetoPage,
  type PageCoverTone,
} from './types';

interface DatabasesViewProps {
  databases: KarnetoDatabase[];
  activeDbId: string | null;
  pages: KarnetoPage[];
  onSelectDb: (id: string) => void;
  onCreateDb: (db: KarnetoDatabase) => void;
  onUpdateDb: (dbId: string, updater: (prev: KarnetoDatabase) => KarnetoDatabase) => void;
  onTrashDb: (dbId: string) => void;
  onOpenPage: (pageId: string) => void;
  onCreatePageFromRow: (dbId: string, row: DbRow) => void;
  onNotify: (msg: string) => void;
}

const COLUMN_TYPE_LABELS: Record<DbColumnType, string> = {
  text: 'Texte',
  select: 'Statut (choix unique)',
  multiselect: 'Multi-sélection',
  number: 'Nombre',
  progress: 'Barre de progression (%)',
  date: 'Date (calendrier)',
  checkbox: 'Case à cocher',
  rating: 'Note / 5',
  url: 'Lien cliquable',
};

const CALC_LABELS: Record<DbCalcType, string> = {
  none: 'Aucun calcul',
  count: 'Compter',
  filled: 'Remplis',
  sum: 'Somme',
  avg: 'Moyenne',
  min: 'Min',
  max: 'Max',
  checked_pct: '% cochés',
};

const DEFAULT_SELECT_OPTIONS: DbSelectOption[] = [
  { id: 'opt-1', label: 'À faire', color: 'slate' },
  { id: 'opt-2', label: 'En cours', color: 'amber' },
  { id: 'opt-3', label: 'Terminé', color: 'pine' },
];

const MONTHS_FR = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
];

const WEEKDAYS_SHORT = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

function computeColumnCalc(col: DbColumn, rows: DbRow[], calc: DbCalcType): string {
  if (calc === 'none') return '';
  if (calc === 'count') return `${rows.length}`;
  if (calc === 'filled') {
    const n = rows.filter((r) => {
      const v = r.values[col.id];
      if (Array.isArray(v)) return v.length > 0;
      return v !== null && v !== undefined && v !== '';
    }).length;
    return `${n} rempli${n > 1 ? 's' : ''}`;
  }
  if (calc === 'checked_pct') {
    if (rows.length === 0) return '0 %';
    const checked = rows.filter((r) => Boolean(r.values[col.id])).length;
    return `${Math.round((checked / rows.length) * 100)} %`;
  }
  const nums = rows
    .map((r) => r.values[col.id])
    .filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));
  if (nums.length === 0) return '—';
  if (calc === 'sum') {
    const total = nums.reduce((a, b) => a + b, 0);
    return col.type === 'progress' ? `${Math.round(total)} %` : `${Number(total.toFixed(2))}`;
  }
  if (calc === 'avg') {
    const avg = nums.reduce((a, b) => a + b, 0) / nums.length;
    return col.type === 'progress' ? `${Math.round(avg)} %` : `${Number(avg.toFixed(1))}`;
  }
  if (calc === 'min') return `${Math.min(...nums)}${col.type === 'progress' ? ' %' : ''}`;
  if (calc === 'max') return `${Math.max(...nums)}${col.type === 'progress' ? ' %' : ''}`;
  return '';
}

function allowedCalcsForColumn(type: DbColumnType): DbCalcType[] {
  if (type === 'number' || type === 'progress' || type === 'rating') {
    return ['none', 'sum', 'avg', 'min', 'max', 'filled', 'count'];
  }
  if (type === 'checkbox') {
    return ['none', 'checked_pct', 'count'];
  }
  return ['none', 'filled', 'count'];
}

export function DatabasesView({
  databases,
  activeDbId,
  pages,
  onSelectDb,
  onCreateDb,
  onUpdateDb,
  onTrashDb,
  onOpenPage,
  onCreatePageFromRow,
  onNotify,
}: DatabasesViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);
  const [addingDb, setAddingDb] = useState(false);
  const [newDbName, setNewDbName] = useState('');
  const [newDbTemplate, setNewDbTemplate] = useState<'projects' | 'reading' | 'blank'>('projects');
  const [addingCol, setAddingCol] = useState(false);
  const [newColName, setNewColName] = useState('');
  const [newColType, setNewColType] = useState<DbColumnType>('text');
  const [confirmTrashDb, setConfirmTrashDb] = useState(false);
  const [multiPopover, setMultiPopover] = useState<{ rowId: string; colId: string } | null>(null);
  const [newTagLabel, setNewTagLabel] = useState('');

  // Calendar view state
  const nowDate = new Date();
  const [calYear, setCalYear] = useState(nowDate.getFullYear());
  const [calMonth, setCalMonth] = useState(nowDate.getMonth());

  const thumbUploadRef = useRef<HTMLInputElement | null>(null);
  const pendingThumbRowId = useRef<string | null>(null);

  const activeDb = useMemo(() => {
    if (activeDbId) {
      const found = databases.find((d) => d.id === activeDbId);
      if (found) return found;
    }
    return databases[0] ?? null;
  }, [databases, activeDbId]);

  const primarySelectCol = useMemo(
    () => activeDb?.columns.find((c) => c.type === 'select') ?? null,
    [activeDb],
  );

  const dateColumns = useMemo(
    () => activeDb?.columns.filter((c) => c.type === 'date') ?? [],
    [activeDb],
  );

  const progressCol = useMemo(
    () => activeDb?.columns.find((c) => c.type === 'progress') ?? null,
    [activeDb],
  );

  const filteredRows = useMemo(() => {
    if (!activeDb) return [];
    const q = search.trim().toLowerCase();
    return activeDb.rows.filter((row) => {
      if (
        statusFilter !== 'all' &&
        primarySelectCol &&
        row.values[primarySelectCol.id] !== statusFilter
      ) {
        return false;
      }
      if (!q) return true;
      if (row.title.toLowerCase().includes(q)) return true;
      if ((row.notes ?? '').toLowerCase().includes(q)) return true;
      return Object.values(row.values).some((v) =>
        String(v ?? '').toLowerCase().includes(q),
      );
    });
  }, [activeDb, search, statusFilter, primarySelectCol]);

  const selectedRow = useMemo(
    () => activeDb?.rows.find((r) => r.id === selectedRowId) ?? null,
    [activeDb, selectedRowId],
  );

  const setViewMode = (mode: DbViewMode) => {
    if (!activeDb) return;
    onUpdateDb(activeDb.id, (prev) => ({
      ...prev,
      defaultView: mode,
      updatedAt: Date.now(),
    }));
  };

  const updateRowCell = (rowId: string, colId: string, value: DbCellValue) => {
    if (!activeDb) return;
    onUpdateDb(activeDb.id, (prev) => ({
      ...prev,
      rows: prev.rows.map((r) =>
        r.id === rowId
          ? { ...r, values: { ...r.values, [colId]: value }, updatedAt: Date.now() }
          : r,
      ),
      updatedAt: Date.now(),
    }));
  };

  const updateRowMeta = (rowId: string, patch: Partial<DbRow>) => {
    if (!activeDb) return;
    onUpdateDb(activeDb.id, (prev) => ({
      ...prev,
      rows: prev.rows.map((r) =>
        r.id === rowId ? { ...r, ...patch, updatedAt: Date.now() } : r,
      ),
      updatedAt: Date.now(),
    }));
  };

  const addRow = (presetValues: Record<string, DbCellValue> = {}, presetTitle = 'Nouvelle entrée') => {
    if (!activeDb) return;
    const now = Date.now();
    const defaults: Record<string, DbCellValue> = {};
    for (const col of activeDb.columns) {
      if (col.type === 'select' && col.options?.[0]) defaults[col.id] = col.options[0].id;
      else if (col.type === 'multiselect') defaults[col.id] = [];
      else if (col.type === 'checkbox') defaults[col.id] = false;
      else if (col.type === 'progress') defaults[col.id] = 0;
      else defaults[col.id] = '';
    }
    const row: DbRow = {
      id: uid('row'),
      title: presetTitle,
      values: { ...defaults, ...presetValues },
      coverTone: 'pine',
      createdAt: now,
      updatedAt: now,
    };
    onUpdateDb(activeDb.id, (prev) => ({
      ...prev,
      rows: [...prev.rows, row],
      updatedAt: now,
    }));
    setSelectedRowId(row.id);
  };

  const deleteRow = (rowId: string) => {
    if (!activeDb) return;
    onUpdateDb(activeDb.id, (prev) => ({
      ...prev,
      rows: prev.rows.filter((r) => r.id !== rowId),
      updatedAt: Date.now(),
    }));
    if (selectedRowId === rowId) setSelectedRowId(null);
  };

  const handleAddColumn = () => {
    if (!activeDb || !newColName.trim()) return;
    const col: DbColumn = {
      id: uid('col'),
      name: newColName.trim(),
      type: newColType,
      options:
        newColType === 'select' || newColType === 'multiselect'
          ? DEFAULT_SELECT_OPTIONS.map((o) => ({ ...o, id: uid('opt') }))
          : undefined,
    };
    onUpdateDb(activeDb.id, (prev) => ({
      ...prev,
      columns: [...prev.columns, col],
      updatedAt: Date.now(),
    }));
    setNewColName('');
    setAddingCol(false);
    onNotify(`Colonne « ${col.name} » ajoutée.`);
  };

  const handleAddOptionToColumn = (colId: string, label: string) => {
    if (!activeDb || !label.trim()) return;
    const colors: DbSelectOption['color'][] = ['pine', 'amber', 'indigo', 'terracotta', 'slate'];
    const col = activeDb.columns.find((c) => c.id === colId);
    const nextOpt: DbSelectOption = {
      id: uid('opt'),
      label: label.trim(),
      color: colors[(col?.options?.length ?? 0) % colors.length],
    };
    onUpdateDb(activeDb.id, (prev) => ({
      ...prev,
      columns: prev.columns.map((c) =>
        c.id === colId ? { ...c, options: [...(c.options ?? []), nextOpt] } : c,
      ),
      updatedAt: Date.now(),
    }));
    return nextOpt.id;
  };

  const handleThumbUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetRowId = pendingThumbRowId.current;
    if (!file || !targetRowId) return;
    try {
      const dataUrl = await compressImageFile(file, 800);
      updateRowMeta(targetRowId, { thumbnailUrl: dataUrl });
      onNotify('Photo miniature enregistrée localement.');
    } catch {
      onNotify('Impossible de charger cette image.');
    }
    e.target.value = '';
    pendingThumbRowId.current = null;
  };

  const handleCreateDatabase = () => {
    const title = newDbName.trim() || 'Nouvelle base';
    const now = Date.now();
    let columns: DbColumn[] = [];
    let defaultView: DbViewMode = 'table';

    if (newDbTemplate === 'projects') {
      columns = [
        {
          id: uid('col'),
          name: 'Statut',
          type: 'select',
          options: [
            { id: uid('opt'), label: 'À faire', color: 'slate' },
            { id: uid('opt'), label: 'En cours', color: 'amber' },
            { id: uid('opt'), label: 'Terminé', color: 'pine' },
          ],
        },
        {
          id: uid('col'),
          name: 'Étiquettes',
          type: 'multiselect',
          options: [
            { id: uid('opt'), label: 'Prioritaire', color: 'terracotta' },
            { id: uid('opt'), label: 'Perso', color: 'pine' },
            { id: uid('opt'), label: 'Idée', color: 'indigo' },
          ],
        },
        { id: uid('col'), name: 'Début', type: 'date' },
        { id: uid('col'), name: 'Échéance', type: 'date' },
        { id: uid('col'), name: 'Avancement', type: 'progress' },
        { id: uid('col'), name: 'Budget (€)', type: 'number' },
      ];
    } else if (newDbTemplate === 'reading') {
      defaultView = 'gallery';
      columns = [
        {
          id: uid('col'),
          name: 'Format',
          type: 'select',
          options: [
            { id: uid('opt'), label: 'Livre', color: 'pine' },
            { id: uid('opt'), label: 'Article', color: 'indigo' },
            { id: uid('opt'), label: 'Vidéo', color: 'amber' },
          ],
        },
        { id: uid('col'), name: 'Auteur', type: 'text' },
        { id: uid('col'), name: 'Lien', type: 'url' },
        { id: uid('col'), name: 'Note', type: 'rating' },
        { id: uid('col'), name: 'Terminé', type: 'checkbox' },
      ];
    } else {
      columns = [
        { id: uid('col'), name: 'Note', type: 'text' },
        { id: uid('col'), name: 'Date', type: 'date' },
        { id: uid('col'), name: 'Fait', type: 'checkbox' },
      ];
    }

    const db: KarnetoDatabase = {
      id: uid('db'),
      name: title,
      description: 'Base locale structurée.',
      defaultView,
      columns,
      rows: [],
      calculations: {},
      createdAt: now,
      updatedAt: now,
    };
    onCreateDb(db);
    setNewDbName('');
    setAddingDb(false);
    onNotify(`Base « ${title} » créée.`);
  };

  const exportCsv = () => {
    if (!activeDb) return;
    const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
    const header = ['Titre', ...activeDb.columns.map((c) => c.name)].map(esc).join(';');
    const body = activeDb.rows.map((r) => {
      const vals = activeDb.columns.map((c) => {
        const v = r.values[c.id];
        if (c.type === 'select') return c.options?.find((o) => o.id === v)?.label ?? '';
        if (c.type === 'multiselect' && Array.isArray(v)) {
          return v
            .map((id) => c.options?.find((o) => o.id === id)?.label ?? '')
            .filter(Boolean)
            .join(', ');
        }
        if (c.type === 'checkbox') return v ? 'Oui' : 'Non';
        return String(v ?? '');
      });
      return [r.title, ...vals].map(esc).join(';');
    });
    const csv = [header, ...body].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeDb.name.toLowerCase().replace(/[^a-z0-9]+/gi, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Base exportée en CSV.');
  };

  /* -------------------- CALENDAR VIEW GRID -------------------- */
  const calendarDateCol =
    dateColumns.find((c) => /échéance|echeance|fin/i.test(c.name)) ?? dateColumns[0] ?? null;

  const calendarCells = useMemo(() => {
    const first = new Date(calYear, calMonth, 1);
    const startDow = (first.getDay() + 6) % 7;
    const startDate = new Date(calYear, calMonth, 1 - startDow);
    const out: Array<{ date: Date; iso: string; inMonth: boolean }> = [];
    for (let i = 0; i < 42; i += 1) {
      const d = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i);
      out.push({ date: d, iso: toIsoDate(d), inMonth: d.getMonth() === calMonth });
    }
    return out;
  }, [calYear, calMonth]);

  /* -------------------- TIMELINE VIEW METRICS -------------------- */
  const timelineData = useMemo(() => {
    if (!activeDb || dateColumns.length === 0) return null;
    const startCol = dateColumns[0];
    const endCol = dateColumns.length > 1 ? dateColumns[1] : null;
    const dayMs = 86_400_000;

    const entries = filteredRows
      .map((row) => {
        const startRaw = row.values[startCol.id];
        const endRaw = endCol ? row.values[endCol.id] : null;
        const startD = typeof startRaw === 'string' ? parseIsoDate(startRaw) : null;
        const endD = typeof endRaw === 'string' ? parseIsoDate(endRaw) : null;
        if (!startD && !endD) return null;
        const s = startD ?? new Date((endD as Date).getTime() - dayMs * 4);
        const e = endD && endD >= s ? endD : new Date(s.getTime() + dayMs * 4);
        return { row, start: s, end: e };
      })
      .filter((x): x is { row: DbRow; start: Date; end: Date } => x !== null);

    if (entries.length === 0) return { entries: [], minTime: 0, totalDays: 1, ticks: [] as Date[] };

    const minMs = Math.min(...entries.map((e) => e.start.getTime())) - dayMs * 2;
    const maxMs = Math.max(...entries.map((e) => e.end.getTime())) + dayMs * 3;
    const totalDays = Math.max(10, Math.ceil((maxMs - minMs) / dayMs));

    const ticks: Date[] = [];
    const step = Math.max(2, Math.floor(totalDays / 7));
    for (let d = 0; d <= totalDays; d += step) {
      ticks.push(new Date(minMs + d * dayMs));
    }

    return { entries, minTime: minMs, totalDays, ticks };
  }, [activeDb, dateColumns, filteredRows]);

  const renderCell = (row: DbRow, col: DbColumn) => {
    const val = row.values[col.id];

    if (col.type === 'checkbox') {
      return (
        <button
          type="button"
          onClick={() => updateRowCell(row.id, col.id, !val)}
          className={`w-4 h-4 rounded-md border flex items-center justify-center transition-colors cursor-pointer ${
            val
              ? 'bg-[#176B5E] border-[#176B5E] text-white'
              : 'border-[#C9C2B5] dark:border-[var(--sk-border-strong)] hover:border-[#176B5E]'
          }`}
        >
          {Boolean(val) && <Check className="w-3 h-3" />}
        </button>
      );
    }

    if (col.type === 'rating') {
      const current = typeof val === 'number' ? val : 0;
      return (
        <div className="inline-flex items-center gap-0.5">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => updateRowCell(row.id, col.id, current === n ? 0 : n)}
              className="p-0.5 cursor-pointer"
            >
              <Star
                className={`w-3.5 h-3.5 ${
                  n <= current
                    ? 'text-[#C88A2E] fill-[#C88A2E]'
                    : 'text-[var(--sk-border-strong)]'
                }`}
              />
            </button>
          ))}
        </div>
      );
    }

    if (col.type === 'select') {
      const opt = col.options?.find((o) => o.id === val);
      return (
        <select
          value={typeof val === 'string' ? val : ''}
          onChange={(e) => updateRowCell(row.id, col.id, e.target.value)}
          className={`px-2 py-1 rounded-lg text-[11px] font-medium focus:outline-none cursor-pointer ${
            opt ? SELECT_OPTION_CLASSES[opt.color] : 'bg-[#F4F1EA] dark:bg-[var(--sk-surface-muted)] text-[var(--sk-muted)]'
          }`}
        >
          <option value="">—</option>
          {col.options?.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
      );
    }

    if (col.type === 'multiselect') {
      const selectedIds = Array.isArray(val) ? val : [];
      const isOpen = multiPopover?.rowId === row.id && multiPopover?.colId === col.id;
      return (
        <div className="relative">
          <button
            type="button"
            onClick={() =>
              setMultiPopover(isOpen ? null : { rowId: row.id, colId: col.id })
            }
            className="min-h-[26px] w-full flex flex-wrap items-center gap-1 px-1.5 py-0.5 rounded-lg hover:bg-[#F4F1EA] dark:hover:bg-[var(--sk-surface-muted)] text-left cursor-pointer"
          >
            {selectedIds.length === 0 ? (
              <span className="text-[11px] text-[var(--sk-muted)]">+ tags</span>
            ) : (
              selectedIds.map((id) => {
                const opt = col.options?.find((o) => o.id === id);
                if (!opt) return null;
                return (
                  <span
                    key={id}
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-medium ${SELECT_OPTION_CLASSES[opt.color]}`}
                  >
                    {opt.label}
                  </span>
                );
              })
            )}
          </button>

          {isOpen && (
            <div className="absolute left-0 top-full mt-1 z-30 w-52 rounded-2xl border border-[#E2DDD2] dark:border-[var(--sk-border-strong)] bg-white dark:bg-[var(--sk-surface)] shadow-xl p-2 space-y-1.5">
              <div className="space-y-1 max-h-40 overflow-y-auto">
                {(col.options ?? []).map((opt) => {
                  const active = selectedIds.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        const next = active
                          ? selectedIds.filter((i) => i !== opt.id)
                          : [...selectedIds, opt.id];
                        updateRowCell(row.id, col.id, next);
                      }}
                      className="w-full flex items-center justify-between gap-2 px-2 py-1 rounded-lg hover:bg-[#F8F6F1] dark:hover:bg-[var(--sk-surface-muted)] text-xs cursor-pointer"
                    >
                      <span
                        className={`px-1.5 py-0.5 rounded-md text-[11px] font-medium ${SELECT_OPTION_CLASSES[opt.color]}`}
                      >
                        {opt.label}
                      </span>
                      {active && <Check className="w-3.5 h-3.5 text-[#176B5E]" />}
                    </button>
                  );
                })}
              </div>
              <div className="pt-1.5 border-t border-[#F0ECE3] dark:border-[var(--sk-border)] flex gap-1">
                <input
                  type="text"
                  value={newTagLabel}
                  onChange={(e) => setNewTagLabel(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && newTagLabel.trim()) {
                      const createdId = handleAddOptionToColumn(col.id, newTagLabel);
                      if (createdId) updateRowCell(row.id, col.id, [...selectedIds, createdId]);
                      setNewTagLabel('');
                    }
                  }}
                  placeholder="Nouveau tag…"
                  className="flex-1 px-2 py-1 rounded-lg border border-[#E2DDD2] dark:border-[var(--sk-border)] bg-transparent text-[11px] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setMultiPopover(null)}
                  className="px-2 py-1 rounded-lg bg-[#176B5E] text-white text-[11px] cursor-pointer"
                >
                  OK
                </button>
              </div>
            </div>
          )}
        </div>
      );
    }

    if (col.type === 'progress') {
      const pct = typeof val === 'number' ? Math.max(0, Math.min(100, val)) : 0;
      return (
        <div className="flex items-center gap-2 min-w-[115px]">
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={pct}
            onChange={(e) => updateRowCell(row.id, col.id, Number(e.target.value))}
            className="w-20 accent-[#176B5E] cursor-pointer"
          />
          <span className="text-[11px] tabular-nums font-medium text-[var(--sk-ink)] w-8 text-right">
            {pct}%
          </span>
        </div>
      );
    }

    if (col.type === 'date') {
      return (
        <SkouarDatePicker
          value={typeof val === 'string' ? val : ''}
          onChange={(iso) => updateRowCell(row.id, col.id, iso)}
          placeholder="Date…"
          compact
        />
      );
    }

    if (col.type === 'url') {
      const str = typeof val === 'string' ? val : '';
      const valid = /^https?:\/\//i.test(str.trim());
      return (
        <div className="flex items-center gap-1 min-w-[120px]">
          <input
            type="url"
            value={str}
            onChange={(e) => updateRowCell(row.id, col.id, e.target.value)}
            placeholder="https://…"
            className="w-full bg-transparent text-xs text-[#176B5E] dark:text-[#6fd4c3] placeholder:text-[var(--sk-muted)]/50 focus:outline-none truncate"
          />
          {valid && (
            <a
              href={str.trim()}
              target="_blank"
              rel="noopener noreferrer"
              title="Ouvrir le lien"
              className="p-1 rounded-md text-[#176B5E] hover:bg-[#176B5E]/10 shrink-0"
            >
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      );
    }

    if (col.type === 'number') {
      return (
        <input
          type="number"
          value={typeof val === 'number' ? val : ''}
          onChange={(e) =>
            updateRowCell(row.id, col.id, e.target.value === '' ? null : Number(e.target.value))
          }
          placeholder="0"
          className="w-20 bg-transparent text-xs tabular-nums text-[var(--sk-ink)] focus:outline-none"
        />
      );
    }

    return (
      <input
        type="text"
        value={typeof val === 'string' ? val : ''}
        onChange={(e) => updateRowCell(row.id, col.id, e.target.value)}
        placeholder="—"
        className="w-full min-w-[100px] bg-transparent text-xs text-[var(--sk-ink)] focus:outline-none"
      />
    );
  };

  return (
    <div className="space-y-4">
      <input
        ref={thumbUploadRef}
        type="file"
        accept="image/*"
        onChange={handleThumbUpload}
        className="hidden"
      />

      {/* Top Database Selector Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {databases.map((db) => {
            const active = activeDb?.id === db.id;
            return (
              <button
                key={db.id}
                type="button"
                onClick={() => {
                  onSelectDb(db.id);
                  setStatusFilter('all');
                  setSelectedRowId(null);
                  setConfirmTrashDb(false);
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs transition-all cursor-pointer ${
                  active
                    ? 'bg-[#176B5E] text-white font-medium shadow-xs'
                    : 'bg-white dark:bg-[var(--sk-surface)] border border-[#E7E2D8] dark:border-[var(--sk-border)] text-[var(--sk-ink)] hover:border-[#176B5E]'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                <span>{db.name}</span>
                <span className={`text-[10px] ${active ? 'text-white/75' : 'text-[var(--sk-muted)]'}`}>
                  ({db.rows.length})
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setAddingDb((v) => !v)}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-dashed border-[#D6CFC0] dark:border-[var(--sk-border-strong)] text-xs text-[var(--sk-muted)] hover:text-[#176B5E] hover:border-[#176B5E] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nouvelle base</span>
          </button>
        </div>

        {activeDb && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E7E2D8] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)] text-xs text-[var(--sk-ink)] hover:border-[#176B5E] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#176B5E]" />
              <span>CSV</span>
            </button>
            {confirmTrashDb ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    onTrashDb(activeDb.id);
                    setConfirmTrashDb(false);
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-red-600 text-white text-xs font-medium cursor-pointer"
                >
                  Confirmer
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmTrashDb(false)}
                  className="px-2 py-1.5 rounded-xl border border-[#E7E2D8] text-xs text-[var(--sk-muted)] cursor-pointer"
                >
                  Annuler
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmTrashDb(true)}
                title="Mettre cette base à la corbeille"
                className="p-1.5 rounded-xl text-[var(--sk-muted)] hover:text-red-600 hover:bg-red-500/10 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Create New Database Inline Form */}
      {addingDb && (
        <div className="rounded-2xl border border-[#E2DDD2] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)] p-4 flex flex-wrap items-end gap-3 shadow-xs">
          <div className="flex-1 min-w-[180px] space-y-1">
            <label className="text-[11px] font-medium text-[var(--sk-muted)]">Nom de la base</label>
            <input
              type="text"
              value={newDbName}
              onChange={(e) => setNewDbName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleCreateDatabase()}
              placeholder="ex. Planning éditorial, Inventaire…"
              className="w-full px-3 py-1.5 rounded-xl border border-[#E2DDD2] dark:border-[var(--sk-border)] bg-[#FAF8F4] dark:bg-[var(--sk-bg)] text-xs focus:outline-none focus:border-[#176B5E]"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-medium text-[var(--sk-muted)]">Structure</label>
            <select
              value={newDbTemplate}
              onChange={(e) => setNewDbTemplate(e.target.value as 'projects' | 'reading' | 'blank')}
              className="px-3 py-1.5 rounded-xl border border-[#E2DDD2] dark:border-[var(--sk-border)] bg-[#FAF8F4] dark:bg-[var(--sk-bg)] text-xs"
            >
              <option value="projects">Suivi de projets (Dates + Avancement + Tags)</option>
              <option value="reading">Lectures & Veille (Galerie + Note + Lien)</option>
              <option value="blank">Tableau simple</option>
            </select>
          </div>
          <button
            type="button"
            onClick={handleCreateDatabase}
            className="px-4 py-1.5 rounded-xl bg-[#176B5E] text-white text-xs font-medium cursor-pointer"
          >
            Créer
          </button>
          <button
            type="button"
            onClick={() => setAddingDb(false)}
            className="px-3 py-1.5 rounded-xl border border-[#E2DDD2] text-xs text-[var(--sk-muted)] cursor-pointer"
          >
            Annuler
          </button>
        </div>
      )}

      {!activeDb ? (
        <div className="rounded-3xl border border-[#E7E2D8] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)] py-16 text-center">
          <p className="text-sm font-medium text-[var(--sk-ink)]">Aucune base active</p>
          <p className="text-xs text-[var(--sk-muted)] mt-1">
            Clique sur « Nouvelle base » pour créer ton premier tableau multi-vues.
          </p>
        </div>
      ) : (
        <div className="rounded-3xl border border-[#E7E2D8] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)] shadow-[0_4px_20px_rgba(23,107,94,0.05)] overflow-hidden">
          {/* Active DB Header + 6 View Switchers */}
          <div className="p-5 border-b border-[#F0ECE3] dark:border-[var(--sk-border)] space-y-3.5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-serif font-semibold text-[#174A41] dark:text-[var(--sk-ink)]">
                  {activeDb.name}
                </h2>
                <p className="text-xs text-[var(--sk-muted)] mt-0.5">{activeDb.description}</p>
              </div>
              <button
                type="button"
                onClick={() => addRow()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#176B5E] hover:bg-[#13594e] text-white text-xs font-medium shadow-xs cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nouvelle entrée</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5">
              {/* 6 Views */}
              <div className="inline-flex flex-wrap items-center rounded-xl bg-[#F4F1EA] dark:bg-[var(--sk-bg)] p-1 text-xs gap-0.5">
                {(
                  [
                    { id: 'table', label: 'Table', icon: Table2 },
                    { id: 'kanban', label: 'Kanban', icon: Columns3 },
                    { id: 'calendar', label: 'Calendrier', icon: CalendarIcon },
                    { id: 'timeline', label: 'Chronologie', icon: GanttChart },
                    { id: 'list', label: 'Liste', icon: List },
                    { id: 'gallery', label: 'Galerie', icon: LayoutGrid },
                  ] as const
                ).map((v) => {
                  const Icon = v.icon;
                  const active = activeDb.defaultView === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setViewMode(v.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg transition-all cursor-pointer ${
                        active
                          ? 'bg-white dark:bg-[var(--sk-surface)] text-[#176B5E] dark:text-[#6fd4c3] font-medium shadow-xs'
                          : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{v.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Search & Filter */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[var(--sk-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filtrer…"
                    className="pl-8 pr-2.5 py-1.5 w-40 rounded-xl border border-[#E7E2D8] dark:border-[var(--sk-border)] bg-[#FAF8F4] dark:bg-[var(--sk-bg)] text-xs focus:outline-none focus:border-[#176B5E]"
                  />
                </div>

                {primarySelectCol && (
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="px-2.5 py-1.5 rounded-xl border border-[#E7E2D8] dark:border-[var(--sk-border)] bg-[#FAF8F4] dark:bg-[var(--sk-bg)] text-xs"
                  >
                    <option value="all">Tous les statuts</option>
                    {primarySelectCol.options?.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={() => setAddingCol((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[#E7E2D8] dark:border-[var(--sk-border)] text-xs text-[var(--sk-ink)] hover:border-[#176B5E] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-[#176B5E]" />
                  <span>Colonne</span>
                </button>
              </div>
            </div>

            {addingCol && (
              <div className="pt-3 border-t border-[#F0ECE3] dark:border-[var(--sk-border)] flex flex-wrap items-center gap-2 text-xs">
                <input
                  type="text"
                  value={newColName}
                  onChange={(e) => setNewColName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAddColumn()}
                  placeholder="Nom de la nouvelle colonne…"
                  className="px-3 py-1.5 rounded-xl border border-[#E2DDD2] dark:border-[var(--sk-border)] bg-[#FAF8F4] dark:bg-[var(--sk-bg)] focus:outline-none focus:border-[#176B5E]"
                />
                <select
                  value={newColType}
                  onChange={(e) => setNewColType(e.target.value as DbColumnType)}
                  className="px-3 py-1.5 rounded-xl border border-[#E2DDD2] dark:border-[var(--sk-border)] bg-[#FAF8F4] dark:bg-[var(--sk-bg)]"
                >
                  {Object.entries(COLUMN_TYPE_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleAddColumn}
                  className="px-3 py-1.5 rounded-xl bg-[#176B5E] text-white font-medium cursor-pointer"
                >
                  Ajouter
                </button>
                <button
                  type="button"
                  onClick={() => setAddingCol(false)}
                  className="px-2.5 py-1.5 rounded-xl text-[var(--sk-muted)] cursor-pointer"
                >
                  Annuler
                </button>
              </div>
            )}
          </div>

          {/* VIEW 1: TABLE (with Calculation Footer Row!) */}
          {activeDb.defaultView === 'table' && (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-[#FAF8F4] dark:bg-[var(--sk-bg)]/60 border-b border-[#EFEAE0] dark:border-[var(--sk-border)] text-[var(--sk-muted)]">
                    <th className="text-left px-4 py-2.5 font-semibold min-w-[210px]">Entrée</th>
                    {activeDb.columns.map((col) => (
                      <th key={col.id} className="text-left px-3 py-2.5 font-semibold whitespace-nowrap">
                        {col.name}
                      </th>
                    ))}
                    <th className="w-16" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2EFE8] dark:divide-[var(--sk-border)]">
                  {filteredRows.map((row) => (
                    <tr
                      key={row.id}
                      className="group hover:bg-[#FAF8F4]/70 dark:hover:bg-[var(--sk-surface-muted)]/35 transition-colors"
                    >
                      <td className="px-4 py-2">
                        <div className="flex items-center gap-2">
                          {row.thumbnailUrl ? (
                            <img
                              src={row.thumbnailUrl}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="w-7 h-7 rounded-lg object-cover shrink-0 border border-[#E7E2D8]"
                            />
                          ) : null}
                          <input
                            type="text"
                            value={row.title}
                            onChange={(e) => updateRowMeta(row.id, { title: e.target.value })}
                            className="flex-1 min-w-0 bg-transparent font-medium text-[var(--sk-ink)] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setSelectedRowId(row.id)}
                            className="opacity-0 group-hover:opacity-100 px-2 py-0.5 rounded-lg border border-[#E2DDD2] dark:border-[var(--sk-border)] text-[10px] text-[#176B5E] bg-white dark:bg-[var(--sk-surface)] cursor-pointer shrink-0"
                          >
                            Détails
                          </button>
                        </div>
                      </td>
                      {activeDb.columns.map((col) => (
                        <td key={col.id} className="px-3 py-2">
                          {renderCell(row, col)}
                        </td>
                      ))}
                      <td className="px-2 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => deleteRow(row.id)}
                          title="Supprimer"
                          className="opacity-0 group-hover:opacity-100 p-1 text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>

                {/* Calculation Footer Row (Ligne de calcul) */}
                <tfoot>
                  <tr className="bg-[#F6F3EC] dark:bg-[var(--sk-bg)]/70 border-t border-[#E7E2D8] dark:border-[var(--sk-border)] text-[11px]">
                    <td className="px-4 py-2.5 font-semibold text-[#176B5E] dark:text-[#6fd4c3] tabular-nums">
                      Total : {filteredRows.length} entrée{filteredRows.length > 1 ? 's' : ''}
                    </td>
                    {activeDb.columns.map((col) => {
                      const calc = activeDb.calculations?.[col.id] ?? 'none';
                      const allowed = allowedCalcsForColumn(col.type);
                      const result = computeColumnCalc(col, filteredRows, calc);
                      return (
                        <td key={col.id} className="px-3 py-2">
                          <div className="flex items-center gap-1.5">
                            <select
                              value={calc}
                              onChange={(e) =>
                                onUpdateDb(activeDb.id, (prev) => ({
                                  ...prev,
                                  calculations: {
                                    ...(prev.calculations ?? {}),
                                    [col.id]: e.target.value as DbCalcType,
                                  },
                                  updatedAt: Date.now(),
                                }))
                              }
                              className="bg-transparent text-[11px] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] focus:outline-none cursor-pointer"
                            >
                              {allowed.map((c) => (
                                <option key={c} value={c}>
                                  {CALC_LABELS[c]}
                                </option>
                              ))}
                            </select>
                            {result && (
                              <span className="font-semibold tabular-nums text-[var(--sk-ink)]">
                                {result}
                              </span>
                            )}
                          </div>
                        </td>
                      );
                    })}
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}

          {/* VIEW 2: KANBAN */}
          {activeDb.defaultView === 'kanban' && (
            <div className="p-5 overflow-x-auto">
              {!primarySelectCol ? (
                <p className="text-xs text-[var(--sk-muted)] py-8 text-center">
                  Ajoute une colonne de type « Statut (choix unique) » pour afficher le tableau Kanban.
                </p>
              ) : (
                <div className="flex gap-4 min-w-max">
                  {(primarySelectCol.options ?? []).map((opt) => {
                    const colRows = filteredRows.filter(
                      (r) => r.values[primarySelectCol.id] === opt.id,
                    );
                    return (
                      <div
                        key={opt.id}
                        className="w-72 rounded-2xl bg-[#F8F6F1] dark:bg-[var(--sk-bg)]/60 border border-[#EAE4D9] dark:border-[var(--sk-border)] p-3 flex flex-col gap-2.5"
                      >
                        <div className="flex items-center justify-between px-1">
                          <span
                            className={`px-2 py-0.5 rounded-lg text-xs font-semibold ${SELECT_OPTION_CLASSES[opt.color]}`}
                          >
                            {opt.label}
                          </span>
                          <span className="text-xs tabular-nums text-[var(--sk-muted)]">
                            {colRows.length}
                          </span>
                        </div>

                        <div className="space-y-2.5">
                          {colRows.map((row) => {
                            const prog =
                              progressCol && typeof row.values[progressCol.id] === 'number'
                                ? Number(row.values[progressCol.id])
                                : null;
                            return (
                              <div
                                key={row.id}
                                onClick={() => setSelectedRowId(row.id)}
                                className="rounded-2xl border border-[#E7E2D8] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)] shadow-xs hover:border-[#176B5E]/50 overflow-hidden cursor-pointer transition-all"
                              >
                                {row.thumbnailUrl && (
                                  <img
                                    src={row.thumbnailUrl}
                                    alt={row.title}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-28 object-cover"
                                  />
                                )}
                                <div className="p-3 space-y-2">
                                  <p className="text-xs font-semibold text-[var(--sk-ink)]">
                                    {row.title || 'Sans titre'}
                                  </p>
                                  {row.notes && (
                                    <p className="text-[11px] text-[var(--sk-muted)] line-clamp-2">
                                      {row.notes}
                                    </p>
                                  )}
                                  {prog !== null && (
                                    <div className="flex items-center gap-2">
                                      <div className="flex-1 h-1.5 rounded-full bg-[#ECE7DD] dark:bg-[var(--sk-border)] overflow-hidden">
                                        <div
                                          className="h-full bg-[#176B5E] rounded-full"
                                          style={{ width: `${prog}%` }}
                                        />
                                      </div>
                                      <span className="text-[10px] tabular-nums text-[var(--sk-muted)]">
                                        {prog}%
                                      </span>
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        <button
                          type="button"
                          onClick={() => addRow({ [primarySelectCol.id]: opt.id })}
                          className="w-full py-1.5 rounded-xl border border-dashed border-[#D6CFC0] dark:border-[var(--sk-border)] text-xs text-[var(--sk-muted)] hover:text-[#176B5E] hover:border-[#176B5E] cursor-pointer"
                        >
                          + Ajouter
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* VIEW 3: STYLED MONTHLY CALENDAR */}
          {activeDb.defaultView === 'calendar' && (
            <div className="p-5 space-y-4">
              {!calendarDateCol ? (
                <p className="text-xs text-[var(--sk-muted)] py-10 text-center">
                  Ajoute une colonne de type « Date (calendrier) » pour utiliser la vue Calendrier.
                </p>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (calMonth === 0) {
                            setCalMonth(11);
                            setCalYear((y) => y - 1);
                          } else {
                            setCalMonth((m) => m - 1);
                          }
                        }}
                        className="p-1.5 rounded-xl border border-[#E7E2D8] dark:border-[var(--sk-border)] hover:border-[#176B5E] cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <h3 className="text-base font-serif font-semibold text-[var(--sk-ink)] min-w-[155px] text-center">
                        {MONTHS_FR[calMonth]} {calYear}
                      </h3>
                      <button
                        type="button"
                        onClick={() => {
                          if (calMonth === 11) {
                            setCalMonth(0);
                            setCalYear((y) => y + 1);
                          } else {
                            setCalMonth((m) => m + 1);
                          }
                        }}
                        className="p-1.5 rounded-xl border border-[#E7E2D8] dark:border-[var(--sk-border)] hover:border-[#176B5E] cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-[var(--sk-muted)]">
                        Basé sur : <strong className="text-[var(--sk-ink)]">{calendarDateCol.name}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const t = new Date();
                          setCalYear(t.getFullYear());
                          setCalMonth(t.getMonth());
                        }}
                        className="px-3 py-1 rounded-xl bg-[#176B5E]/12 text-[#176B5E] dark:text-[#6fd4c3] font-medium cursor-pointer"
                      >
                        Aujourd’hui
                      </button>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[#E7E2D8] dark:border-[var(--sk-border)] overflow-hidden">
                    <div className="grid grid-cols-7 bg-[#FAF8F4] dark:bg-[var(--sk-bg)]/60 border-b border-[#E7E2D8] dark:border-[var(--sk-border)]">
                      {WEEKDAYS_SHORT.map((d) => (
                        <div
                          key={d}
                          className="py-2 text-center text-[11px] font-semibold text-[var(--sk-muted)]"
                        >
                          {d}
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-7 divide-x divide-y divide-[#F0ECE3] dark:divide-[var(--sk-border)]">
                      {calendarCells.map((cell) => {
                        const isToday = cell.iso === toIsoDate(new Date());
                        const dayRows = filteredRows.filter(
                          (r) => r.values[calendarDateCol.id] === cell.iso,
                        );
                        return (
                          <div
                            key={cell.iso}
                            className={`group min-h-[96px] p-2 flex flex-col gap-1 transition-colors ${
                              cell.inMonth
                                ? 'bg-white dark:bg-[var(--sk-surface)]'
                                : 'bg-[#FAF8F4]/60 dark:bg-[var(--sk-bg)]/35 opacity-60'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span
                                className={`w-6 h-6 rounded-lg text-[11px] tabular-nums flex items-center justify-center ${
                                  isToday
                                    ? 'bg-[#176B5E] text-white font-bold'
                                    : 'text-[var(--sk-ink)] font-medium'
                                }`}
                              >
                                {cell.date.getDate()}
                              </span>
                              <button
                                type="button"
                                onClick={() => addRow({ [calendarDateCol.id]: cell.iso })}
                                title={`Ajouter le ${formatFrenchDate(cell.iso)}`}
                                className="opacity-0 group-hover:opacity-100 p-0.5 rounded-md text-[var(--sk-muted)] hover:text-[#176B5E] hover:bg-[#176B5E]/10 cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            <div className="space-y-1">
                              {dayRows.map((row) => (
                                <button
                                  key={row.id}
                                  type="button"
                                  onClick={() => setSelectedRowId(row.id)}
                                  className="w-full text-left px-2 py-1 rounded-lg bg-[#176B5E]/12 hover:bg-[#176B5E]/22 text-[#115248] dark:text-[#6fd4c3] text-[11px] font-medium truncate cursor-pointer"
                                >
                                  {row.title || 'Sans titre'}
                                </button>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* VIEW 4: TIMELINE / CHRONOLOGIE */}
          {activeDb.defaultView === 'timeline' && (
            <div className="p-5 space-y-4">
              {!timelineData || timelineData.entries.length === 0 ? (
                <div className="py-12 text-center text-xs text-[var(--sk-muted)]">
                  Renseigne au moins une colonne Date (ex. Début & Échéance) pour visualiser la
                  frise chronologique.
                </div>
              ) : (
                <div className="rounded-2xl border border-[#E7E2D8] dark:border-[var(--sk-border)] overflow-x-auto">
                  <div className="min-w-[680px]">
                    {/* Ticks header */}
                    <div className="flex items-center bg-[#FAF8F4] dark:bg-[var(--sk-bg)]/60 border-b border-[#EFEAE0] dark:border-[var(--sk-border)] px-4 py-2.5 text-[11px] text-[var(--sk-muted)]">
                      <div className="w-48 shrink-0 font-semibold">Élément</div>
                      <div className="flex-1 relative h-4">
                        {timelineData.ticks.map((tick, idx) => {
                          const leftPct =
                            ((tick.getTime() - timelineData.minTime) /
                              (timelineData.totalDays * 86_400_000)) *
                            100;
                          return (
                            <span
                              key={idx}
                              style={{ left: `${Math.min(92, Math.max(0, leftPct))}%` }}
                              className="absolute top-0 -translate-x-1/2 whitespace-nowrap tabular-nums"
                            >
                              {formatFrenchDate(toIsoDate(tick)).slice(0, 8)}
                            </span>
                          );
                        })}
                      </div>
                    </div>

                    {/* Timeline bars */}
                    <div className="divide-y divide-[#F2EFE8] dark:divide-[var(--sk-border)]">
                      {timelineData.entries.map(({ row, start, end }) => {
                        const spanMs = timelineData.totalDays * 86_400_000;
                        const leftPct = Math.max(
                          0,
                          ((start.getTime() - timelineData.minTime) / spanMs) * 100,
                        );
                        const widthPct = Math.max(
                          6,
                          ((end.getTime() - start.getTime() + 86_400_000) / spanMs) * 100,
                        );
                        const prog =
                          progressCol && typeof row.values[progressCol.id] === 'number'
                            ? Number(row.values[progressCol.id])
                            : null;

                        return (
                          <div
                            key={row.id}
                            className="flex items-center px-4 py-3 hover:bg-[#FAF8F4]/70 dark:hover:bg-[var(--sk-surface-muted)]/30"
                          >
                            <button
                              type="button"
                              onClick={() => setSelectedRowId(row.id)}
                              className="w-48 shrink-0 pr-3 text-left text-xs font-medium text-[var(--sk-ink)] hover:text-[#176B5E] truncate cursor-pointer"
                            >
                              {row.title}
                            </button>
                            <div className="flex-1 relative h-7">
                              <button
                                type="button"
                                onClick={() => setSelectedRowId(row.id)}
                                style={{
                                  left: `${leftPct}%`,
                                  width: `${Math.min(100 - leftPct, widthPct)}%`,
                                }}
                                title={`${row.title} · ${formatFrenchDate(toIsoDate(start))} → ${formatFrenchDate(toIsoDate(end))}`}
                                className="absolute top-0.5 h-6 rounded-xl bg-[#176B5E]/18 border border-[#176B5E]/40 overflow-hidden flex items-center px-2.5 text-[11px] font-medium text-[#115248] dark:text-[#b2f0e4] hover:border-[#176B5E] cursor-pointer"
                              >
                                {prog !== null && (
                                  <span
                                    className="absolute inset-y-0 left-0 bg-[#176B5E]/25 pointer-events-none"
                                    style={{ width: `${prog}%` }}
                                  />
                                )}
                                <span className="relative truncate">
                                  {row.title}
                                  {prog !== null ? ` (${prog}%)` : ''}
                                </span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* VIEW 5: LIST */}
          {activeDb.defaultView === 'list' && (
            <div className="divide-y divide-[#F2EFE8] dark:divide-[var(--sk-border)]">
              {filteredRows.map((row) => {
                const statusOpt =
                  primarySelectCol &&
                  primarySelectCol.options?.find((o) => o.id === row.values[primarySelectCol.id]);
                const prog =
                  progressCol && typeof row.values[progressCol.id] === 'number'
                    ? Number(row.values[progressCol.id])
                    : null;
                return (
                  <button
                    key={row.id}
                    type="button"
                    onClick={() => setSelectedRowId(row.id)}
                    className="w-full px-5 py-3 flex items-center justify-between gap-3 hover:bg-[#FAF8F4] dark:hover:bg-[var(--sk-surface-muted)]/40 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {row.thumbnailUrl && (
                        <img
                          src={row.thumbnailUrl}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-xl object-cover shrink-0 border border-[#E7E2D8]"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[var(--sk-ink)] truncate">
                          {row.title || 'Sans titre'}
                        </p>
                        {row.notes && (
                          <p className="text-xs text-[var(--sk-muted)] truncate">{row.notes}</p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      {prog !== null && (
                        <span className="text-xs tabular-nums text-[var(--sk-muted)]">{prog}%</span>
                      )}
                      {statusOpt && (
                        <span
                          className={`px-2 py-0.5 rounded-lg text-[11px] font-medium ${SELECT_OPTION_CLASSES[statusOpt.color]}`}
                        >
                          {statusOpt.label}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* VIEW 6: GALLERY (with Photo Miniatures!) */}
          {activeDb.defaultView === 'gallery' && (
            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredRows.map((row) => {
                const statusOpt =
                  primarySelectCol &&
                  primarySelectCol.options?.find((o) => o.id === row.values[primarySelectCol.id]);
                const prog =
                  progressCol && typeof row.values[progressCol.id] === 'number'
                    ? Number(row.values[progressCol.id])
                    : null;
                return (
                  <div
                    key={row.id}
                    onClick={() => setSelectedRowId(row.id)}
                    className="group rounded-2xl border border-[#E7E2D8] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)] shadow-xs hover:shadow-md hover:border-[#176B5E]/50 overflow-hidden flex flex-col cursor-pointer transition-all"
                  >
                    <div className="relative h-32 w-full overflow-hidden">
                      {row.thumbnailUrl ? (
                        <img
                          src={row.thumbnailUrl}
                          alt={row.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                        />
                      ) : (
                        <div
                          className={`w-full h-full ${
                            COVER_TONE_CLASSES[row.coverTone ?? 'pine'] || COVER_TONE_CLASSES.pine
                          }`}
                        />
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          pendingThumbRowId.current = row.id;
                          thumbUploadRef.current?.click();
                        }}
                        className="opacity-0 group-hover:opacity-100 absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-black/60 text-white text-[11px] font-medium transition-opacity cursor-pointer"
                      >
                        <ImagePlus className="w-3 h-3" />
                        <span>{row.thumbnailUrl ? 'Changer' : 'Photo'}</span>
                      </button>
                    </div>

                    <div className="p-4 flex-1 flex flex-col gap-2">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-semibold text-[var(--sk-ink)] leading-snug">
                          {row.title || 'Sans titre'}
                        </h3>
                        {statusOpt && (
                          <span
                            className={`px-2 py-0.5 rounded-lg text-[10px] font-medium shrink-0 ${SELECT_OPTION_CLASSES[statusOpt.color]}`}
                          >
                            {statusOpt.label}
                          </span>
                        )}
                      </div>
                      {row.notes && (
                        <p className="text-xs text-[var(--sk-muted)] line-clamp-2 flex-1">
                          {row.notes}
                        </p>
                      )}
                      {prog !== null && (
                        <div className="flex items-center gap-2 pt-1">
                          <div className="flex-1 h-1.5 rounded-full bg-[#ECE7DD] dark:bg-[var(--sk-border)] overflow-hidden">
                            <div
                              className="h-full bg-[#176B5E] rounded-full"
                              style={{ width: `${prog}%` }}
                            />
                          </div>
                          <span className="text-[11px] tabular-nums text-[var(--sk-muted)]">
                            {prog}%
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Row Detail Slide-Over Drawer */}
      {activeDb && selectedRow && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex justify-end"
          onClick={() => setSelectedRowId(null)}
        >
          <div
            className="w-full max-w-md h-full bg-[#F8F6F1] dark:bg-[var(--sk-bg)] border-l border-[#E7E2D8] dark:border-[var(--sk-border-strong)] shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 bg-white dark:bg-[var(--sk-surface)] border-b border-[#E7E2D8] dark:border-[var(--sk-border)]">
              <span className="text-xs font-semibold text-[#176B5E] dark:text-[#6fd4c3]">
                Fiche · {activeDb.name}
              </span>
              <button
                type="button"
                onClick={() => setSelectedRowId(null)}
                className="p-1.5 rounded-xl text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {/* Thumbnail photo block */}
              <div className="rounded-2xl overflow-hidden border border-[#E7E2D8] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)]">
                {selectedRow.thumbnailUrl ? (
                  <div className="relative h-36">
                    <img
                      src={selectedRow.thumbnailUrl}
                      alt={selectedRow.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute bottom-2 right-2 flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          pendingThumbRowId.current = selectedRow.id;
                          thumbUploadRef.current?.click();
                        }}
                        className="px-2.5 py-1 rounded-lg bg-black/65 text-white text-[11px] cursor-pointer"
                      >
                        Changer
                      </button>
                      <button
                        type="button"
                        onClick={() => updateRowMeta(selectedRow.id, { thumbnailUrl: undefined })}
                        className="px-2.5 py-1 rounded-lg bg-black/65 hover:bg-red-600 text-white text-[11px] cursor-pointer"
                      >
                        Retirer
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      pendingThumbRowId.current = selectedRow.id;
                      thumbUploadRef.current?.click();
                    }}
                    className="w-full py-5 flex items-center justify-center gap-2 text-xs text-[var(--sk-muted)] hover:text-[#176B5E] cursor-pointer"
                  >
                    <ImagePlus className="w-4 h-4 text-[#176B5E]" />
                    <span>Ajouter une photo miniature (Galerie & Kanban)</span>
                  </button>
                )}
              </div>

              <input
                type="text"
                value={selectedRow.title}
                onChange={(e) => updateRowMeta(selectedRow.id, { title: e.target.value })}
                className="w-full bg-transparent font-serif text-xl font-semibold text-[var(--sk-ink)] focus:outline-none"
                placeholder="Titre de la fiche…"
              />

              {/* Linked Page */}
              <div className="rounded-2xl border border-[#E7E2D8] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)] p-3.5 flex items-center justify-between gap-2">
                {selectedRow.linkedPageId &&
                pages.some((p) => p.id === selectedRow.linkedPageId) ? (
                  <>
                    <span className="text-xs text-[var(--sk-muted)]">Page complète reliée</span>
                    <button
                      type="button"
                      onClick={() => {
                        onOpenPage(selectedRow.linkedPageId!);
                        setSelectedRowId(null);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#176B5E] text-white text-xs font-medium cursor-pointer"
                    >
                      <span>Ouvrir la page</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </>
                ) : (
                  <>
                    <span className="text-xs text-[var(--sk-muted)]">Besoin de plus d’espace ?</span>
                    <button
                      type="button"
                      onClick={() => {
                        onCreatePageFromRow(activeDb.id, selectedRow);
                        setSelectedRowId(null);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#176B5E] text-[#176B5E] hover:bg-[#176B5E]/10 text-xs font-medium cursor-pointer"
                    >
                      <FilePlus2 className="w-3.5 h-3.5" />
                      <span>Développer en page</span>
                    </button>
                  </>
                )}
              </div>

              {/* Properties */}
              <div className="rounded-2xl border border-[#E7E2D8] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)] p-4 space-y-3">
                {activeDb.columns.map((col) => (
                  <div key={col.id} className="grid grid-cols-12 items-center gap-2">
                    <span className="col-span-4 text-xs text-[var(--sk-muted)] truncate">
                      {col.name}
                    </span>
                    <div className="col-span-8">{renderCell(selectedRow, col)}</div>
                  </div>
                ))}
              </div>

              {/* Cover tone fallback */}
              {!selectedRow.thumbnailUrl && (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-[var(--sk-muted)]">Teinte carte :</span>
                  {(['pine', 'sand', 'slate', 'terracotta', 'indigo'] as PageCoverTone[]).map(
                    (tone) => (
                      <button
                        key={tone}
                        type="button"
                        onClick={() => updateRowMeta(selectedRow.id, { coverTone: tone })}
                        className={`w-6 h-6 rounded-lg cursor-pointer ${COVER_TONE_CLASSES[tone]} ${
                          selectedRow.coverTone === tone ? 'ring-2 ring-offset-2 ring-[#176B5E]' : ''
                        }`}
                      />
                    ),
                  )}
                </div>
              )}

              {/* Notes */}
              <div className="rounded-2xl border border-[#E7E2D8] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)] p-4 space-y-1.5">
                <label className="text-xs font-semibold text-[var(--sk-ink)]">Notes</label>
                <textarea
                  rows={4}
                  value={selectedRow.notes ?? ''}
                  onChange={(e) => updateRowMeta(selectedRow.id, { notes: e.target.value })}
                  placeholder="Ajoute du contexte ou un résumé…"
                  className="w-full resize-none bg-transparent text-xs leading-relaxed text-[var(--sk-ink)] focus:outline-none"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
