import { useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import {
  FONT_CATEGORY_LABELS,
  resolveSkouarFont,
  SKOUAR_FONTS,
  type SkouarFontCategory,
  type SkouarFontDef,
} from '../core/fonts';

interface FontPickerProps {
  value: string;
  onSelect: (font: SkouarFontDef) => void;
  /** Optional hook called right before opening the popover (e.g. to preserve contentEditable selection) */
  onBeforeOpen?: () => void;
  align?: 'left' | 'right';
  compact?: boolean;
  label?: string;
}

const CATEGORIES: Array<SkouarFontCategory | 'all'> = [
  'all',
  'systeme',
  'classique',
  'litteraire',
  'manuscrite',
  'creative',
  'machine',
];

export function FontPicker({
  value,
  onSelect,
  onBeforeOpen,
  align = 'left',
  compact = false,
  label = 'Choisir une police d’écriture',
}: FontPickerProps) {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<SkouarFontCategory | 'all'>('all');
  const [query, setQuery] = useState('');
  const [menuPos, setMenuPos] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const activeFont = useMemo(() => resolveSkouarFont(value), [value]);

  const visibleFonts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SKOUAR_FONTS.filter((f) => {
      if (category !== 'all' && f.category !== category) return false;
      if (!q) return true;
      return f.name.toLowerCase().includes(q) || f.hint.toLowerCase().includes(q);
    });
  }, [category, query]);

  const handleToggle = () => {
    if (!open) {
      onBeforeOpen?.();
      setQuery('');
      const rect = triggerRef.current?.getBoundingClientRect();
      if (rect) {
        const panelW = 304;
        const panelH = 420;
        const rawLeft = align === 'right' ? rect.right - panelW : rect.left;
        const left = Math.max(8, Math.min(window.innerWidth - panelW - 8, rawLeft));
        const spaceBelow = window.innerHeight - rect.bottom - 12;
        const top =
          spaceBelow >= 280
            ? rect.bottom + 6
            : Math.max(8, window.innerHeight - panelH - 12);
        setMenuPos({ top, left });
      }
    }
    setOpen((v) => !v);
  };

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        onMouseDown={(e) => {
          // Prevent stealing focus/selection from rich text editors
          e.preventDefault();
        }}
        onClick={handleToggle}
        title={`Police : ${activeFont.name}`}
        aria-label={label}
        aria-expanded={open}
        className={`inline-flex items-center justify-between gap-1.5 rounded-md border border-[var(--sk-border)] bg-[var(--sk-bg)] hover:border-[var(--sk-border-strong)] text-[var(--sk-ink)] cursor-pointer transition-colors ${
          compact ? 'h-8 px-2 w-[148px] text-xs' : 'w-full h-9 px-2.5 text-sm'
        }`}
      >
        <span className="truncate" style={{ fontFamily: activeFont.cssFamily }}>
          {activeFont.name}
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-[var(--sk-muted)] shrink-0" />
      </button>

      {open && menuPos && (
        <>
          <div onClick={() => setOpen(false)} className="fixed inset-0 z-50" />
          <div
            style={{ top: menuPos.top, left: menuPos.left }}
            className="fixed w-[304px] max-h-[calc(100vh-20px)] flex flex-col rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] shadow-2xl z-[60] overflow-hidden"
          >
            {/* Quick filter */}
            <div className="p-2 border-b border-[var(--sk-border)] bg-[var(--sk-bg)]/70 space-y-2 shrink-0">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[var(--sk-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={`Rechercher parmi ${SKOUAR_FONTS.length} polices…`}
                  className="w-full h-7 pl-8 pr-2.5 text-xs rounded-md border border-[var(--sk-border)] bg-[var(--sk-surface)] text-[var(--sk-ink)] placeholder:text-[var(--sk-muted)] focus:outline-none focus:border-[var(--sk-accent)]"
                />
              </div>

              {/* Category filter tabs */}
              <div className="flex flex-wrap gap-1">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setCategory(cat)}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-medium transition-colors cursor-pointer ${
                      category === cat
                        ? 'bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] font-semibold'
                        : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)]'
                    }`}
                  >
                    {FONT_CATEGORY_LABELS[cat]}
                  </button>
                ))}
              </div>
            </div>

            {/* Fonts list — every font name rendered in its own typeface */}
            <div className="max-h-72 overflow-y-auto p-1.5 space-y-0.5">
              {visibleFonts.length === 0 ? (
                <p className="px-3 py-6 text-center text-xs text-[var(--sk-muted)]">
                  Aucune police ne correspond à « {query} ».
                </p>
              ) : (
                visibleFonts.map((font) => {
                  const isSelected = font.id === activeFont.id;
                  return (
                    <button
                      key={font.id}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        onSelect(font);
                        setOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[var(--sk-accent-soft)] text-[var(--sk-accent)]'
                          : 'hover:bg-[var(--sk-surface-muted)] text-[var(--sk-ink)]'
                      }`}
                    >
                      <div className="min-w-0">
                        <span
                          className="block text-[16px] leading-snug truncate"
                          style={{ fontFamily: font.cssFamily }}
                        >
                          {font.name}
                        </span>
                        <span className="block text-[10px] text-[var(--sk-muted)] truncate">
                          {font.hint}
                        </span>
                      </div>
                      {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
