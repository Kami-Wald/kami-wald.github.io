import { Fragment, useRef, useState, type ReactNode } from 'react';
import {
  ArrowUpRight,
  Bold,
  Check,
  Code2,
  Columns2,
  Columns3,
  ExternalLink,
  Globe,
  Highlighter,
  ImagePlus,
  Italic,
  Link2,
  Minus,
  Palette,
  Pencil,
  Plus,
  Settings2,
  Smile,
  Strikethrough,
  Trash2,
  Underline,
  Zap,
} from 'lucide-react';
import { compressImageFile, EMOJI_CATEGORIES } from './covers';
import { BUILTIN_TEMPLATES } from './templates';
import { uid } from './storage';
import type {
  AutomationActionType,
  AutomationBlockData,
  AutomationPresetBlock,
  BookmarkBlockData,
  ButtonBlockData,
  ColumnCell,
  KarnetoDatabase,
  KarnetoPage,
  KarnetoPageTemplate,
  ProsConsBlockData,
  TableBlockData,
} from './types';

/* -------------------------------------------------------------------------- */
/*  SAFE INLINE RICH-TEXT RENDERER (ZERO dangerouslySetInnerHTML)             */
/* -------------------------------------------------------------------------- */

const HIGHLIGHT_CLASSES: Record<string, string> = {
  yellow: 'bg-[#FBE8A6] text-[#2C2515] dark:bg-amber-400/30 dark:text-amber-100',
  mint: 'bg-[#CDECE1] text-[#114239] dark:bg-[#176B5E]/40 dark:text-[#b2f0e4]',
  peach: 'bg-[#FAD9C8] text-[#5C2616] dark:bg-[#C2593F]/35 dark:text-[#ffd2c4]',
  lavender: 'bg-[#E5DDF7] text-[#332757] dark:bg-indigo-400/30 dark:text-indigo-100',
  sky: 'bg-[#D2E8F8] text-[#173A52] dark:bg-sky-400/30 dark:text-sky-100',
};

const TEXT_COLOR_MAP: Record<string, string> = {
  pine: '#176B5E',
  terracotta: '#C2593F',
  amber: '#B4761A',
  indigo: '#43538C',
  plum: '#7D3C5C',
};

const INLINE_TOKEN_RE =
  /(\[\[[^[\]]+\]\]|\[[^\]]+\]\(https?:\/\/[^)\s]+\)|==(?:(yellow|mint|peach|lavender|sky):)?([^=]+)==|\{color:(pine|terracotta|amber|indigo|plum):([^}]+)\}|\*\*([^*]+)\*\*|__([^_]+)__|~~([^~]+)~~|`([^`]+)`|\*([^*]+)\*)/g;

export function hasRichSyntax(text: string): boolean {
  return /(\[\[|==|\{color:|\*\*|__|~~|`|\[[^\]]+\]\(https?:\/\/|\*[^*\s])/.test(text);
}

export function RichFormattedText({
  text,
  allPages,
  onOpenPage,
  onCreateLinkedPage,
  className = '',
}: {
  text: string;
  allPages: KarnetoPage[];
  onOpenPage: (pageId: string) => void;
  onCreateLinkedPage: (title: string) => void;
  className?: string;
}) {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null = INLINE_TOKEN_RE.exec(text);
  let keyIdx = 0;

  while (match !== null) {
    if (match.index > lastIndex) {
      nodes.push(<Fragment key={keyIdx++}>{text.slice(lastIndex, match.index)}</Fragment>);
    }

    const token = match[0];
    if (token.startsWith('[[')) {
      const targetTitle = token.slice(2, -2).trim();
      const target = allPages.find(
        (p) => p.title.trim().toLowerCase() === targetTitle.toLowerCase(),
      );
      nodes.push(
        <button
          key={keyIdx++}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (target) onOpenPage(target.id);
            else onCreateLinkedPage(targetTitle);
          }}
          className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 mx-0.5 rounded-md text-[0.92em] font-medium transition-colors cursor-pointer ${
            target
              ? 'bg-[#176B5E]/12 text-[#115248] dark:text-[#6fd4c3] hover:bg-[#176B5E]/22'
              : 'bg-amber-500/12 text-amber-800 dark:text-amber-300 border border-dashed border-amber-500/45'
          }`}
          title={target ? `Ouvrir « ${target.title} »` : `Créer la page « ${targetTitle} »`}
        >
          <span>{targetTitle}</span>
        </button>,
      );
    } else if (token.startsWith('[') && token.includes('](')) {
      const m = /^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/.exec(token);
      if (m) {
        nodes.push(
          <a
            key={keyIdx++}
            href={m[2]}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="text-[#176B5E] dark:text-[#6fd4c3] underline decoration-[#176B5E]/45 underline-offset-2 hover:decoration-[#176B5E]"
          >
            {m[1]}
          </a>,
        );
      }
    } else if (token.startsWith('==')) {
      const colorKey = match[2] || 'mint';
      const inner = match[3] || '';
      nodes.push(
        <mark
          key={keyIdx++}
          className={`px-1 py-0.5 rounded-md ${HIGHLIGHT_CLASSES[colorKey] ?? HIGHLIGHT_CLASSES.mint}`}
        >
          {inner}
        </mark>,
      );
    } else if (token.startsWith('{color:')) {
      const colorKey = match[4] || 'pine';
      const inner = match[5] || '';
      nodes.push(
        <span key={keyIdx++} style={{ color: TEXT_COLOR_MAP[colorKey] ?? '#176B5E' }}>
          {inner}
        </span>,
      );
    } else if (token.startsWith('**')) {
      nodes.push(
        <strong key={keyIdx++} className="font-semibold">
          {match[6]}
        </strong>,
      );
    } else if (token.startsWith('__')) {
      nodes.push(
        <span key={keyIdx++} className="underline decoration-[#176B5E]/60 underline-offset-2">
          {match[7]}
        </span>,
      );
    } else if (token.startsWith('~~')) {
      nodes.push(
        <span key={keyIdx++} className="line-through opacity-65">
          {match[8]}
        </span>,
      );
    } else if (token.startsWith('`')) {
      nodes.push(
        <code
          key={keyIdx++}
          className="px-1.5 py-0.5 rounded-md bg-[#F2EFE8] dark:bg-[var(--sk-surface-muted)] text-[#176B5E] dark:text-[#6fd4c3] font-mono text-[0.88em]"
        >
          {match[9]}
        </code>,
      );
    } else if (token.startsWith('*')) {
      nodes.push(
        <em key={keyIdx++} className="italic">
          {match[10]}
        </em>,
      );
    }

    lastIndex = INLINE_TOKEN_RE.lastIndex;
    match = INLINE_TOKEN_RE.exec(text);
  }

  INLINE_TOKEN_RE.lastIndex = 0;

  if (lastIndex < text.length) {
    nodes.push(<Fragment key={keyIdx++}>{text.slice(lastIndex)}</Fragment>);
  }

  return <span className={`whitespace-pre-wrap break-words ${className}`}>{nodes}</span>;
}

/* -------------------------------------------------------------------------- */
/*  FLOATING TEXT-SELECTION FORMATTING TOOLBAR (CRAFT DARK CHARCOAL)          */
/* -------------------------------------------------------------------------- */

export interface FloatingFormatToolbarProps {
  onApplyWrap: (prefix: string, suffix: string) => void;
  onInsertEmoji: (emoji: string) => void;
}

export function FloatingFormatToolbar({
  onApplyWrap,
  onInsertEmoji,
}: FloatingFormatToolbarProps) {
  const [subMenu, setSubMenu] = useState<'none' | 'highlight' | 'color' | 'link' | 'emoji'>('none');
  const [linkUrl, setLinkUrl] = useState('https://');

  const quickEmojis = EMOJI_CATEGORIES[0].items.slice(0, 12);

  return (
    <div
      onMouseDown={(e) => {
        // Keep textarea selection intact when clicking buttons
        if ((e.target as HTMLElement).tagName !== 'INPUT') {
          e.preventDefault();
        }
      }}
      className="relative z-30 inline-flex flex-wrap items-center gap-0.5 px-1.5 py-1 rounded-xl bg-[#222826] text-white shadow-xl border border-white/10 text-xs"
    >
      <button
        type="button"
        title="Gras"
        onClick={() => onApplyWrap('**', '**')}
        className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
      >
        <Bold className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        title="Italique"
        onClick={() => onApplyWrap('*', '*')}
        className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
      >
        <Italic className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        title="Souligné"
        onClick={() => onApplyWrap('__', '__')}
        className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
      >
        <Underline className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        title="Barré"
        onClick={() => onApplyWrap('~~', '~~')}
        className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
      >
        <Strikethrough className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        title="Code inline"
        onClick={() => onApplyWrap('`', '`')}
        className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
      >
        <Code2 className="w-3.5 h-3.5" />
      </button>

      <span className="w-px h-4 bg-white/15 mx-0.5" />

      {/* Highlight pastel */}
      <button
        type="button"
        title="Surligner"
        onClick={() => setSubMenu((m) => (m === 'highlight' ? 'none' : 'highlight'))}
        className={`p-1.5 rounded-lg cursor-pointer ${
          subMenu === 'highlight' ? 'bg-white/20' : 'hover:bg-white/15'
        }`}
      >
        <Highlighter className="w-3.5 h-3.5" />
      </button>

      {/* Text color */}
      <button
        type="button"
        title="Couleur du texte"
        onClick={() => setSubMenu((m) => (m === 'color' ? 'none' : 'color'))}
        className={`p-1.5 rounded-lg cursor-pointer ${
          subMenu === 'color' ? 'bg-white/20' : 'hover:bg-white/15'
        }`}
      >
        <Palette className="w-3.5 h-3.5" />
      </button>

      {/* Web link */}
      <button
        type="button"
        title="Ajouter un lien web"
        onClick={() => setSubMenu((m) => (m === 'link' ? 'none' : 'link'))}
        className={`p-1.5 rounded-lg cursor-pointer ${
          subMenu === 'link' ? 'bg-white/20' : 'hover:bg-white/15'
        }`}
      >
        <Link2 className="w-3.5 h-3.5" />
      </button>

      {/* Internal Wiki Link */}
      <button
        type="button"
        title="Transformer en lien [[page]]"
        onClick={() => onApplyWrap('[[', ']]')}
        className="px-2 py-1 rounded-lg hover:bg-white/15 text-[11px] font-medium cursor-pointer"
      >
        [[Lien]]
      </button>

      {/* Quick Emoji */}
      <button
        type="button"
        title="Insérer une émoticône"
        onClick={() => setSubMenu((m) => (m === 'emoji' ? 'none' : 'emoji'))}
        className={`p-1.5 rounded-lg cursor-pointer ${
          subMenu === 'emoji' ? 'bg-white/20' : 'hover:bg-white/15'
        }`}
      >
        <Smile className="w-3.5 h-3.5" />
      </button>

      {/* Sub-popovers */}
      {subMenu === 'highlight' && (
        <div className="absolute left-0 top-full mt-1.5 p-1.5 rounded-xl bg-[#222826] border border-white/15 shadow-xl flex items-center gap-1.5">
          {(
            [
              { id: 'mint', bg: '#CDECE1', label: 'Menthe' },
              { id: 'yellow', bg: '#FBE8A6', label: 'Soleil' },
              { id: 'peach', bg: '#FAD9C8', label: 'Pêche' },
              { id: 'lavender', bg: '#E5DDF7', label: 'Lavande' },
              { id: 'sky', bg: '#D2E8F8', label: 'Ciel' },
            ] as const
          ).map((hl) => (
            <button
              key={hl.id}
              type="button"
              title={`Surligner (${hl.label})`}
              onClick={() => {
                onApplyWrap(`==${hl.id}:`, '==');
                setSubMenu('none');
              }}
              className="w-6 h-6 rounded-lg border border-white/25 hover:scale-110 transition-transform cursor-pointer"
              style={{ backgroundColor: hl.bg }}
            />
          ))}
        </div>
      )}

      {subMenu === 'color' && (
        <div className="absolute left-0 top-full mt-1.5 p-1.5 rounded-xl bg-[#222826] border border-white/15 shadow-xl flex items-center gap-1.5">
          {Object.entries(TEXT_COLOR_MAP).map(([id, hex]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                onApplyWrap(`{color:${id}:`, '}');
                setSubMenu('none');
              }}
              className="w-6 h-6 rounded-full border-2 border-white/30 hover:scale-110 transition-transform cursor-pointer"
              style={{ backgroundColor: hex }}
            />
          ))}
        </div>
      )}

      {subMenu === 'link' && (
        <div className="absolute left-0 top-full mt-1.5 p-2 rounded-xl bg-[#222826] border border-white/15 shadow-xl flex items-center gap-1.5 w-64">
          <input
            type="url"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && /^https?:\/\//i.test(linkUrl.trim())) {
                onApplyWrap('[', `](${linkUrl.trim()})`);
                setSubMenu('none');
              }
            }}
            placeholder="https://…"
            className="flex-1 px-2 py-1 rounded-lg bg-white/10 text-white text-xs placeholder:text-white/50 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => {
              if (/^https?:\/\//i.test(linkUrl.trim())) {
                onApplyWrap('[', `](${linkUrl.trim()})`);
                setSubMenu('none');
              }
            }}
            className="px-2 py-1 rounded-lg bg-[#176B5E] text-white text-xs font-medium cursor-pointer"
          >
            OK
          </button>
        </div>
      )}

      {subMenu === 'emoji' && (
        <div className="absolute right-0 top-full mt-1.5 p-2 rounded-xl bg-[#222826] border border-white/15 shadow-xl grid grid-cols-6 gap-1">
          {quickEmojis.map((em) => (
            <button
              key={em}
              type="button"
              onClick={() => {
                onInsertEmoji(em);
                setSubMenu('none');
              }}
              className="w-7 h-7 rounded-lg hover:bg-white/15 flex items-center justify-center text-base cursor-pointer"
            >
              {em}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  CRAFT BLOCK 1: COLUMNS (2 OR 3 SIDE-BY-SIDE CARDS)                        */
/* -------------------------------------------------------------------------- */

export function ColumnsBlockCard({
  columns,
  onChange,
}: {
  columns: ColumnCell[];
  onChange: (next: ColumnCell[]) => void;
}) {
  const safeCols =
    columns.length >= 2
      ? columns
      : [
          { id: uid('col'), title: 'Colonne 1', content: '' },
          { id: uid('col'), title: 'Colonne 2', content: '' },
        ];

  const toggleCount = (count: 2 | 3) => {
    if (count === 3 && safeCols.length < 3) {
      onChange([...safeCols, { id: uid('col'), title: 'Colonne 3', content: '' }]);
    } else if (count === 2 && safeCols.length > 2) {
      onChange(safeCols.slice(0, 2));
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-end gap-1 text-[11px] text-[var(--sk-muted)]">
        <button
          type="button"
          onClick={() => toggleCount(2)}
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg cursor-pointer ${
            safeCols.length === 2
              ? 'bg-[#176B5E]/12 text-[#176B5E] dark:text-[#6fd4c3] font-medium'
              : 'hover:bg-[#F4F1EA] dark:hover:bg-[var(--sk-surface-muted)]'
          }`}
        >
          <Columns2 className="w-3 h-3" />
          <span>2 col.</span>
        </button>
        <button
          type="button"
          onClick={() => toggleCount(3)}
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg cursor-pointer ${
            safeCols.length === 3
              ? 'bg-[#176B5E]/12 text-[#176B5E] dark:text-[#6fd4c3] font-medium'
              : 'hover:bg-[#F4F1EA] dark:hover:bg-[var(--sk-surface-muted)]'
          }`}
        >
          <Columns3 className="w-3 h-3" />
          <span>3 col.</span>
        </button>
      </div>

      <div
        className={`grid gap-3 ${
          safeCols.length === 3 ? 'grid-cols-1 md:grid-cols-3' : 'grid-cols-1 md:grid-cols-2'
        }`}
      >
        {safeCols.map((col, idx) => (
          <div
            key={col.id}
            className="rounded-2xl border border-[#EAE4D9] dark:border-[var(--sk-border)] bg-[#FAF8F4] dark:bg-[var(--sk-bg)]/50 p-3.5 space-y-1.5"
          >
            <input
              type="text"
              value={col.title}
              onChange={(e) => {
                const next = safeCols.map((c, i) =>
                  i === idx ? { ...c, title: e.target.value } : c,
                );
                onChange(next);
              }}
              placeholder={`Titre colonne ${idx + 1}`}
              className="w-full bg-transparent text-xs font-semibold text-[#176B5E] dark:text-[#6fd4c3] placeholder:text-[var(--sk-muted)] focus:outline-none"
            />
            <textarea
              rows={3}
              value={col.content}
              onChange={(e) => {
                const next = safeCols.map((c, i) =>
                  i === idx ? { ...c, content: e.target.value } : c,
                );
                onChange(next);
              }}
              placeholder="Contenu de cette colonne…"
              className="w-full resize-y bg-transparent text-sm leading-relaxed text-[var(--sk-ink)] placeholder:text-[var(--sk-muted)]/70 focus:outline-none"
            />
          </div>
        ))}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  CRAFT BLOCK 2: SIMPLE INLINE TABLE                                        */
/* -------------------------------------------------------------------------- */

export function TableBlockCard({
  table,
  onChange,
}: {
  table: TableBlockData;
  onChange: (next: TableBlockData) => void;
}) {
  const safeTable: TableBlockData =
    table && table.headers.length > 0
      ? table
      : {
          headers: ['Colonne 1', 'Colonne 2', 'Colonne 3'],
          rows: [
            ['', '', ''],
            ['', '', ''],
          ],
        };

  const addRow = () => {
    onChange({
      ...safeTable,
      rows: [...safeTable.rows, safeTable.headers.map(() => '')],
    });
  };

  const addCol = () => {
    onChange({
      headers: [...safeTable.headers, `Col. ${safeTable.headers.length + 1}`],
      rows: safeTable.rows.map((r) => [...r, '']),
    });
  };

  const removeRow = (rIdx: number) => {
    if (safeTable.rows.length <= 1) return;
    onChange({ ...safeTable, rows: safeTable.rows.filter((_, i) => i !== rIdx) });
  };

  const removeCol = (cIdx: number) => {
    if (safeTable.headers.length <= 1) return;
    onChange({
      headers: safeTable.headers.filter((_, i) => i !== cIdx),
      rows: safeTable.rows.map((r) => r.filter((_, i) => i !== cIdx)),
    });
  };

  return (
    <div className="rounded-2xl border border-[#EAE4D9] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-bg)]/40 overflow-hidden shadow-xs">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="bg-[#F6F3EC] dark:bg-[var(--sk-surface-muted)]/60 border-b border-[#EAE4D9] dark:border-[var(--sk-border)]">
              {safeTable.headers.map((h, cIdx) => (
                <th key={cIdx} className="p-0 text-left font-semibold min-w-[120px] group relative">
                  <div className="flex items-center">
                    <input
                      type="text"
                      value={h}
                      onChange={(e) => {
                        const headers = [...safeTable.headers];
                        headers[cIdx] = e.target.value;
                        onChange({ ...safeTable, headers });
                      }}
                      className="w-full px-3 py-2 bg-transparent text-[var(--sk-ink)] font-semibold focus:outline-none"
                    />
                    {safeTable.headers.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeCol(cIdx)}
                        title="Supprimer la colonne"
                        className="opacity-0 group-hover:opacity-100 p-1 mr-1 text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </th>
              ))}
              <th className="w-8" />
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F0ECE3] dark:divide-[var(--sk-border)]">
            {safeTable.rows.map((row, rIdx) => (
              <tr key={rIdx} className="group">
                {safeTable.headers.map((_, cIdx) => (
                  <td key={cIdx} className="p-0">
                    <input
                      type="text"
                      value={row[cIdx] ?? ''}
                      onChange={(e) => {
                        const rows = safeTable.rows.map((r, ri) => {
                          if (ri !== rIdx) return r;
                          const copy = [...r];
                          copy[cIdx] = e.target.value;
                          return copy;
                        });
                        onChange({ ...safeTable, rows });
                      }}
                      placeholder="…"
                      className="w-full px-3 py-2 bg-transparent text-[var(--sk-ink)] placeholder:text-[var(--sk-muted)]/40 focus:outline-none focus:bg-[#FAF8F4] dark:focus:bg-[var(--sk-surface-muted)]/40"
                    />
                  </td>
                ))}
                <td className="pr-1.5 text-right">
                  {safeTable.rows.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeRow(rIdx)}
                      title="Supprimer la ligne"
                      className="opacity-0 group-hover:opacity-100 p-1 text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between px-3 py-1.5 border-t border-[#F0ECE3] dark:border-[var(--sk-border)] bg-[#FAF8F4] dark:bg-[var(--sk-surface-muted)]/30 text-[11px]">
        <button
          type="button"
          onClick={addRow}
          className="inline-flex items-center gap-1 text-[#176B5E] dark:text-[#6fd4c3] hover:underline font-medium cursor-pointer"
        >
          <Plus className="w-3 h-3" />
          <span>Ajouter une ligne</span>
        </button>
        <button
          type="button"
          onClick={addCol}
          className="inline-flex items-center gap-1 text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
        >
          <Plus className="w-3 h-3" />
          <span>Ajouter une colonne</span>
        </button>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  CRAFT BLOCK 3: BOOKMARK / FAVORITE LINK CARD                              */
/* -------------------------------------------------------------------------- */

export function BookmarkBlockCard({
  bookmark,
  onChange,
}: {
  bookmark: BookmarkBlockData;
  onChange: (next: BookmarkBlockData) => void;
}) {
  const safe: BookmarkBlockData = bookmark ?? {
    url: '',
    title: '',
    description: '',
  };
  const [editing, setEditing] = useState(!safe.url && !safe.title);
  const thumbInputRef = useRef<HTMLInputElement | null>(null);

  const displayHost = (() => {
    try {
      return new URL(safe.url).hostname.replace(/^www\./, '');
    } catch {
      return safe.url || 'Ajouter un lien';
    }
  })();

  const handleThumbUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, 640);
      onChange({ ...safe, thumbnailUrl: dataUrl });
    } catch {
      // Ignore
    }
    e.target.value = '';
  };

  if (editing) {
    return (
      <div className="rounded-2xl border border-[#E2DDD2] dark:border-[var(--sk-border)] bg-[#FAF8F4] dark:bg-[var(--sk-bg)]/60 p-4 space-y-2.5">
        <input
          ref={thumbInputRef}
          type="file"
          accept="image/*"
          onChange={handleThumbUpload}
          className="hidden"
        />
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-[#176B5E] dark:text-[#6fd4c3] flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5" />
            <span>Carte favori / Lien</span>
          </span>
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#176B5E] text-white text-[11px] font-medium cursor-pointer"
          >
            <Check className="w-3 h-3" />
            <span>Terminer</span>
          </button>
        </div>

        <input
          type="url"
          value={safe.url}
          onChange={(e) => onChange({ ...safe, url: e.target.value })}
          placeholder="https://exemple.fr"
          className="w-full px-3 py-1.5 rounded-xl border border-[#E2DDD2] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)] text-xs focus:outline-none focus:border-[#176B5E]"
        />
        <input
          type="text"
          value={safe.title}
          onChange={(e) => onChange({ ...safe, title: e.target.value })}
          placeholder="Titre de la carte"
          className="w-full px-3 py-1.5 rounded-xl border border-[#E2DDD2] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)] text-xs font-medium focus:outline-none focus:border-[#176B5E]"
        />
        <input
          type="text"
          value={safe.description ?? ''}
          onChange={(e) => onChange({ ...safe, description: e.target.value })}
          placeholder="Courte description ou note personnelle…"
          className="w-full px-3 py-1.5 rounded-xl border border-[#E2DDD2] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)] text-xs focus:outline-none focus:border-[#176B5E]"
        />
        <div className="flex items-center gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => thumbInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#E2DDD2] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)] text-[11px] text-[var(--sk-ink)] hover:border-[#176B5E] cursor-pointer"
          >
            <ImagePlus className="w-3.5 h-3.5 text-[#176B5E]" />
            <span>{safe.thumbnailUrl ? 'Changer la miniature' : 'Ajouter une miniature'}</span>
          </button>
          {safe.thumbnailUrl && (
            <button
              type="button"
              onClick={() => onChange({ ...safe, thumbnailUrl: undefined })}
              className="text-[11px] text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
            >
              Retirer l’image
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="group rounded-2xl border border-[#E7E2D8] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)] shadow-[0_2px_10px_rgba(23,107,94,0.05)] hover:border-[#176B5E]/45 transition-all overflow-hidden flex items-stretch">
      {safe.thumbnailUrl ? (
        <div className="w-28 sm:w-36 shrink-0 bg-[#F4F1EA] dark:bg-[var(--sk-surface-muted)]">
          <img
            src={safe.thumbnailUrl}
            alt={safe.title || 'Miniature'}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
      ) : (
        <div className="w-16 shrink-0 bg-[#F5F2EB] dark:bg-[var(--sk-surface-muted)] flex items-center justify-center text-[#176B5E]">
          <Globe className="w-5 h-5" />
        </div>
      )}

      <div className="flex-1 min-w-0 p-3.5 flex flex-col justify-between gap-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[var(--sk-ink)] truncate">
              {safe.title || displayHost}
            </p>
            {safe.description && (
              <p className="text-xs text-[var(--sk-muted)] mt-0.5 line-clamp-2 leading-relaxed">
                {safe.description}
              </p>
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setEditing(true)}
              title="Modifier la carte"
              className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[#F4F1EA] dark:hover:bg-[var(--sk-surface-muted)] cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            {/^https?:\/\//i.test(safe.url) && (
              <a
                href={safe.url}
                target="_blank"
                rel="noopener noreferrer"
                title="Ouvrir le lien"
                className="p-1.5 rounded-lg text-[#176B5E] hover:bg-[#176B5E]/10"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>
        <p className="text-[11px] text-[#176B5E] dark:text-[#6fd4c3] truncate">{displayHost}</p>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  CRAFT BLOCK 4: PROS / CONS CARD                                           */
/* -------------------------------------------------------------------------- */

export function ProsConsBlockCard({
  data,
  onChange,
}: {
  data: ProsConsBlockData;
  onChange: (next: ProsConsBlockData) => void;
}) {
  const safe: ProsConsBlockData = data ?? {
    prosTitle: 'Pour',
    consTitle: 'Contre',
    pros: [''],
    cons: [''],
  };

  const updateItem = (side: 'pros' | 'cons', idx: number, val: string) => {
    const list = [...safe[side]];
    list[idx] = val;
    onChange({ ...safe, [side]: list });
  };

  const addItem = (side: 'pros' | 'cons') => {
    onChange({ ...safe, [side]: [...safe[side], ''] });
  };

  const removeItem = (side: 'pros' | 'cons', idx: number) => {
    if (safe[side].length <= 1) {
      updateItem(side, 0, '');
      return;
    }
    onChange({ ...safe, [side]: safe[side].filter((_, i) => i !== idx) });
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      {/* Pros */}
      <div className="rounded-2xl border border-[#176B5E]/25 bg-[#176B5E]/[0.05] dark:bg-[#176B5E]/10 p-4 space-y-2.5">
        <div className="flex items-center gap-2">
          <span className="w-5 h-5 rounded-md bg-[#176B5E] text-white flex items-center justify-center shrink-0">
            <Plus className="w-3.5 h-3.5" />
          </span>
          <input
            type="text"
            value={safe.prosTitle}
            onChange={(e) => onChange({ ...safe, prosTitle: e.target.value })}
            className="flex-1 bg-transparent text-xs font-semibold text-[#115248] dark:text-[#6fd4c3] focus:outline-none"
          />
        </div>
        <div className="space-y-1.5">
          {safe.pros.map((item, idx) => (
            <div key={idx} className="group flex items-center gap-2">
              <span className="text-[#176B5E] font-bold text-xs">+</span>
              <input
                type="text"
                value={item}
                onChange={(e) => updateItem('pros', idx, e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addItem('pros')}
                placeholder="Ajouter un point positif…"
                className="flex-1 bg-transparent text-sm text-[var(--sk-ink)] placeholder:text-[var(--sk-muted)]/60 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => removeItem('pros', idx)}
                className="opacity-0 group-hover:opacity-100 p-1 text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={() => addItem('pros')}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#176B5E] dark:text-[#6fd4c3] hover:underline cursor-pointer"
        >
          <Plus className="w-3 h-3" />
          <span>Ajouter un argument Pour</span>
        </button>
      </div>

      {/* Cons */}
      <div className="rounded-2xl border border-[#C2593F]/25 bg-[#C2593F]/[0.05] dark:bg-[#C2593F]/10 p-4 space-y-2.5">
        <div className="flex items-center gap-2">
          <span className="w-5 h-5 rounded-md bg-[#C2593F] text-white flex items-center justify-center shrink-0">
            <Minus className="w-3.5 h-3.5" />
          </span>
          <input
            type="text"
            value={safe.consTitle}
            onChange={(e) => onChange({ ...safe, consTitle: e.target.value })}
            className="flex-1 bg-transparent text-xs font-semibold text-[#9A3F29] dark:text-[#f09b86] focus:outline-none"
          />
        </div>
        <div className="space-y-1.5">
          {safe.cons.map((item, idx) => (
            <div key={idx} className="group flex items-center gap-2">
              <span className="text-[#C2593F] font-bold text-xs">−</span>
              <input
                type="text"
                value={item}
                onChange={(e) => updateItem('cons', idx, e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addItem('cons')}
                placeholder="Ajouter un point de vigilance…"
                className="flex-1 bg-transparent text-sm text-[var(--sk-ink)] placeholder:text-[var(--sk-muted)]/60 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => removeItem('cons', idx)}
                className="opacity-0 group-hover:opacity-100 p-1 text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={() => addItem('cons')}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#C2593F] dark:text-[#f09b86] hover:underline cursor-pointer"
        >
          <Plus className="w-3 h-3" />
          <span>Ajouter un argument Contre</span>
        </button>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  CRAFT BLOCK 5: ACTION BUTTON                                              */
/* -------------------------------------------------------------------------- */

export function ButtonBlockCard({
  data,
  pages,
  databases,
  onChange,
  onOpenPage,
  onOpenDatabase,
}: {
  data: ButtonBlockData;
  pages: KarnetoPage[];
  databases: KarnetoDatabase[];
  onChange: (next: ButtonBlockData) => void;
  onOpenPage: (pageId: string) => void;
  onOpenDatabase: (dbId: string) => void;
}) {
  const safe: ButtonBlockData = data ?? {
    label: 'Ouvrir une page',
    emoji: '➡️',
    style: 'solid',
    actionType: 'page',
    targetId: pages[0]?.id,
  };
  const [configuring, setConfiguring] = useState(false);

  const btnStyleClass =
    safe.style === 'solid'
      ? 'bg-[#176B5E] hover:bg-[#13594e] text-white shadow-xs'
      : safe.style === 'outline'
        ? 'border border-[#176B5E] text-[#176B5E] dark:text-[#6fd4c3] hover:bg-[#176B5E]/10 bg-white dark:bg-[var(--sk-surface)]'
        : 'bg-[#176B5E]/12 hover:bg-[#176B5E]/20 text-[#115248] dark:text-[#6fd4c3]';

  const handleTrigger = () => {
    if (safe.actionType === 'page' && safe.targetId) {
      onOpenPage(safe.targetId);
    } else if (safe.actionType === 'database' && safe.targetId) {
      onOpenDatabase(safe.targetId);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        {safe.actionType === 'url' && safe.url && /^https?:\/\//i.test(safe.url) ? (
          <a
            href={safe.url}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium transition-colors ${btnStyleClass}`}
          >
            {safe.emoji && <span>{safe.emoji}</span>}
            <span>{safe.label || 'Bouton'}</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </a>
        ) : (
          <button
            type="button"
            onClick={handleTrigger}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer ${btnStyleClass}`}
          >
            {safe.emoji && <span>{safe.emoji}</span>}
            <span>{safe.label || 'Bouton'}</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        )}

        <button
          type="button"
          onClick={() => setConfiguring((v) => !v)}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[#F4F1EA] dark:hover:bg-[var(--sk-surface-muted)] cursor-pointer"
        >
          <Settings2 className="w-3.5 h-3.5" />
          <span>{configuring ? 'Fermer' : 'Configurer'}</span>
        </button>
      </div>

      {configuring && (
        <div className="rounded-2xl border border-[#E2DDD2] dark:border-[var(--sk-border)] bg-[#FAF8F4] dark:bg-[var(--sk-bg)]/60 p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <div className="flex gap-1.5">
            <input
              type="text"
              value={safe.emoji ?? ''}
              onChange={(e) => onChange({ ...safe, emoji: e.target.value })}
              placeholder="✨"
              className="w-11 text-center px-2 py-1.5 rounded-xl border border-[#E2DDD2] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)]"
            />
            <input
              type="text"
              value={safe.label}
              onChange={(e) => onChange({ ...safe, label: e.target.value })}
              placeholder="Texte du bouton"
              className="flex-1 px-2.5 py-1.5 rounded-xl border border-[#E2DDD2] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)]"
            />
          </div>

          <div className="flex gap-1.5">
            <select
              value={safe.style}
              onChange={(e) =>
                onChange({ ...safe, style: e.target.value as ButtonBlockData['style'] })
              }
              className="px-2.5 py-1.5 rounded-xl border border-[#E2DDD2] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)]"
            >
              <option value="solid">Style plein</option>
              <option value="soft">Style doux</option>
              <option value="outline">Style contour</option>
            </select>

            <select
              value={safe.actionType}
              onChange={(e) =>
                onChange({
                  ...safe,
                  actionType: e.target.value as ButtonBlockData['actionType'],
                })
              }
              className="flex-1 px-2.5 py-1.5 rounded-xl border border-[#E2DDD2] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)]"
            >
              <option value="page">Ouvrir une page</option>
              <option value="database">Ouvrir une base</option>
              <option value="url">Ouvrir un lien web</option>
            </select>
          </div>

          {safe.actionType === 'page' && (
            <select
              value={safe.targetId ?? ''}
              onChange={(e) => onChange({ ...safe, targetId: e.target.value })}
              className="sm:col-span-2 px-2.5 py-1.5 rounded-xl border border-[#E2DDD2] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)]"
            >
              <option value="">— Choisir une page —</option>
              {pages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          )}

          {safe.actionType === 'database' && (
            <select
              value={safe.targetId ?? ''}
              onChange={(e) => onChange({ ...safe, targetId: e.target.value })}
              className="sm:col-span-2 px-2.5 py-1.5 rounded-xl border border-[#E2DDD2] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)]"
            >
              <option value="">— Choisir une base —</option>
              {databases.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          )}

          {safe.actionType === 'url' && (
            <input
              type="url"
              value={safe.url ?? ''}
              onChange={(e) => onChange({ ...safe, url: e.target.value })}
              placeholder="https://…"
              className="sm:col-span-2 px-2.5 py-1.5 rounded-xl border border-[#E2DDD2] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)]"
            />
          )}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  CRAFT BLOCK 6: AUTOMATION BUTTON                                          */
/* -------------------------------------------------------------------------- */

const AUTOMATION_LABELS: Record<AutomationActionType, string> = {
  insert_blocks: 'Insérer des blocs sous le bouton',
  create_subpage: 'Créer une sous-page depuis un modèle',
  add_db_row: 'Ajouter une entrée dans une base',
  reset_todos: 'Décocher toutes les tâches de la page',
  check_all_todos: 'Cocher toutes les tâches de la page',
};

export function AutomationBlockCard({
  data,
  databases,
  customTemplates,
  onChange,
  onRun,
}: {
  data: AutomationBlockData;
  databases: KarnetoDatabase[];
  customTemplates: KarnetoPageTemplate[];
  onChange: (next: AutomationBlockData) => void;
  onRun: (automation: AutomationBlockData) => void;
}) {
  const safe: AutomationBlockData = data ?? {
    label: 'Ajouter un point du jour',
    emoji: '⚡',
    actionType: 'insert_blocks',
    presetBlocks: [
      { type: 'h3', content: 'Point du {{date}}' },
      { type: 'todo', content: 'Prochaine action' },
    ],
  };
  const [configuring, setConfiguring] = useState(false);

  const allTemplates = [...customTemplates, ...BUILTIN_TEMPLATES];
  const presets = safe.presetBlocks ?? [];

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => onRun(safe)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#176B5E]/35 bg-[#176B5E]/10 hover:bg-[#176B5E] text-[#115248] dark:text-[#6fd4c3] hover:text-white text-xs font-semibold transition-all shadow-xs cursor-pointer"
        >
          <span>{safe.emoji || '⚡'}</span>
          <span>{safe.label || 'Lancer l’automatisation'}</span>
        </button>

        <span className="text-[11px] text-[var(--sk-muted)] flex items-center gap-1">
          <Zap className="w-3 h-3 text-[#C88A2E]" />
          <span>{AUTOMATION_LABELS[safe.actionType]}</span>
        </span>

        <button
          type="button"
          onClick={() => setConfiguring((v) => !v)}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[#F4F1EA] dark:hover:bg-[var(--sk-surface-muted)] cursor-pointer ml-auto"
        >
          <Settings2 className="w-3.5 h-3.5" />
          <span>{configuring ? 'Fermer' : 'Configurer'}</span>
        </button>
      </div>

      {configuring && (
        <div className="rounded-2xl border border-[#E2DDD2] dark:border-[var(--sk-border)] bg-[#FAF8F4] dark:bg-[var(--sk-bg)]/60 p-4 space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="flex gap-1.5">
              <input
                type="text"
                value={safe.emoji ?? ''}
                onChange={(e) => onChange({ ...safe, emoji: e.target.value })}
                placeholder="⚡"
                className="w-11 text-center px-2 py-1.5 rounded-xl border border-[#E2DDD2] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)]"
              />
              <input
                type="text"
                value={safe.label}
                onChange={(e) => onChange({ ...safe, label: e.target.value })}
                placeholder="Nom du bouton d’automatisation"
                className="flex-1 px-2.5 py-1.5 rounded-xl border border-[#E2DDD2] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)]"
              />
            </div>

            <select
              value={safe.actionType}
              onChange={(e) =>
                onChange({
                  ...safe,
                  actionType: e.target.value as AutomationActionType,
                })
              }
              className="px-2.5 py-1.5 rounded-xl border border-[#E2DDD2] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)]"
            >
              {Object.entries(AUTOMATION_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          {safe.actionType === 'insert_blocks' && (
            <div className="space-y-2 pt-1">
              <p className="text-[11px] text-[var(--sk-muted)]">
                Blocs générés au clic (astuce : <code className="font-mono">{'{{date}}'}</code>{' '}
                insère automatiquement la date du jour) :
              </p>
              {presets.map((pb, idx) => (
                <div key={idx} className="flex items-center gap-1.5">
                  <select
                    value={pb.type}
                    onChange={(e) => {
                      const next = presets.map((item, i) =>
                        i === idx
                          ? { ...item, type: e.target.value as AutomationPresetBlock['type'] }
                          : item,
                      );
                      onChange({ ...safe, presetBlocks: next });
                    }}
                    className="px-2 py-1.5 rounded-lg border border-[#E2DDD2] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)] text-[11px]"
                  >
                    <option value="h2">Titre 2</option>
                    <option value="h3">Titre 3</option>
                    <option value="paragraph">Paragraphe</option>
                    <option value="todo">Tâche</option>
                    <option value="bullet">Puce</option>
                    <option value="callout">Encadré</option>
                    <option value="divider">Séparateur</option>
                  </select>
                  <input
                    type="text"
                    value={pb.content}
                    disabled={pb.type === 'divider'}
                    onChange={(e) => {
                      const next = presets.map((item, i) =>
                        i === idx ? { ...item, content: e.target.value } : item,
                      );
                      onChange({ ...safe, presetBlocks: next });
                    }}
                    placeholder="Texte du bloc…"
                    className="flex-1 px-2.5 py-1.5 rounded-lg border border-[#E2DDD2] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)] disabled:opacity-40"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...safe,
                        presetBlocks: presets.filter((_, i) => i !== idx),
                      })
                    }
                    className="p-1 text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...safe,
                    presetBlocks: [...presets, { type: 'todo', content: 'Nouvelle tâche' }],
                  })
                }
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#176B5E] dark:text-[#6fd4c3] hover:underline cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Ajouter un bloc à générer</span>
              </button>
            </div>
          )}

          {safe.actionType === 'create_subpage' && (
            <select
              value={safe.templateId ?? allTemplates[0]?.id ?? ''}
              onChange={(e) => onChange({ ...safe, templateId: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded-xl border border-[#E2DDD2] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)]"
            >
              {allTemplates.map((t) => (
                <option key={t.id} value={t.id}>
                  Modèle : {t.name}
                </option>
              ))}
            </select>
          )}

          {safe.actionType === 'add_db_row' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select
                value={safe.targetDbId ?? databases[0]?.id ?? ''}
                onChange={(e) => onChange({ ...safe, targetDbId: e.target.value })}
                className="px-2.5 py-1.5 rounded-xl border border-[#E2DDD2] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)]"
              >
                {databases.map((db) => (
                  <option key={db.id} value={db.id}>
                    Base : {db.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={safe.rowTitle ?? ''}
                onChange={(e) => onChange({ ...safe, rowTitle: e.target.value })}
                placeholder="Titre de la ligne (ex. Suivi du {{date}})"
                className="px-2.5 py-1.5 rounded-xl border border-[#E2DDD2] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)]"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
