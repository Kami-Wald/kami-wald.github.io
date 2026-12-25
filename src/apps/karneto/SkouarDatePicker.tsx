import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, X } from 'lucide-react';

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

const MONTHS_SHORT_FR = [
  'janv.',
  'févr.',
  'mars',
  'avr.',
  'mai',
  'juin',
  'juil.',
  'août',
  'sept.',
  'oct.',
  'nov.',
  'déc.',
];

const WEEKDAYS_FR = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

export function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseIsoDate(iso?: string | null): Date | null {
  if (!iso || typeof iso !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatFrenchDate(iso?: string | null): string {
  const d = parseIsoDate(iso);
  if (!d) return '';
  return `${d.getDate()} ${MONTHS_SHORT_FR[d.getMonth()]} ${d.getFullYear()}`;
}

function getMonthGrid(year: number, month: number): Array<{ date: Date; iso: string; inMonth: boolean }> {
  const first = new Date(year, month, 1);
  // Monday-first index (0 = Mon ... 6 = Sun)
  const startDow = (first.getDay() + 6) % 7;
  const days: Array<{ date: Date; iso: string; inMonth: boolean }> = [];
  const startDate = new Date(year, month, 1 - startDow);
  for (let i = 0; i < 42; i += 1) {
    const cur = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i);
    days.push({
      date: cur,
      iso: toIsoDate(cur),
      inMonth: cur.getMonth() === month,
    });
  }
  return days;
}

interface MiniCalendarProps {
  selectedIso?: string | null;
  onSelectDate?: (iso: string) => void;
  markedDates?: Set<string>;
  variant?: 'emerald' | 'paper';
}

export function MiniCalendar({
  selectedIso,
  onSelectDate,
  markedDates,
  variant = 'paper',
}: MiniCalendarProps) {
  const initialDate = parseIsoDate(selectedIso) ?? new Date();
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());

  const todayIso = toIsoDate(new Date());
  const grid = useMemo(() => getMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);

  const goPrev = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNext = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const isEmerald = variant === 'emerald';

  return (
    <div
      className={`rounded-2xl p-3.5 select-none ${
        isEmerald
          ? 'bg-[#176B5E] text-white shadow-sm'
          : 'bg-white dark:bg-[var(--sk-surface)] text-[var(--sk-ink)]'
      }`}
    >
      <div className="flex items-center justify-between mb-2.5">
        <button
          type="button"
          onClick={goPrev}
          aria-label="Mois précédent"
          className={`p-1 rounded-lg transition-colors cursor-pointer ${
            isEmerald
              ? 'text-white/80 hover:text-white hover:bg-white/15'
              : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[#F4F1EA] dark:hover:bg-[var(--sk-surface-muted)]'
          }`}
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>

        <span className="text-xs font-semibold tracking-tight">
          {MONTHS_FR[viewMonth]} {viewYear}
        </span>

        <button
          type="button"
          onClick={goNext}
          aria-label="Mois suivant"
          className={`p-1 rounded-lg transition-colors cursor-pointer ${
            isEmerald
              ? 'text-white/80 hover:text-white hover:bg-white/15'
              : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[#F4F1EA] dark:hover:bg-[var(--sk-surface-muted)]'
          }`}
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-0.5 text-center mb-1">
        {WEEKDAYS_FR.map((d, idx) => (
          <span
            key={`${d}-${idx}`}
            className={`text-[10px] font-medium py-0.5 ${
              isEmerald ? 'text-white/65' : 'text-[var(--sk-muted)]'
            }`}
          >
            {d}
          </span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-0.5 text-center">
        {grid.map((cell) => {
          const isSelected = Boolean(selectedIso && cell.iso === selectedIso);
          const isToday = cell.iso === todayIso;
          const isMarked = Boolean(markedDates?.has(cell.iso));

          return (
            <button
              key={cell.iso}
              type="button"
              onClick={() => onSelectDate?.(cell.iso)}
              className={`relative h-7 w-7 mx-auto rounded-lg text-[11px] tabular-nums flex items-center justify-center transition-colors cursor-pointer ${
                isSelected
                  ? isEmerald
                    ? 'bg-white text-[#176B5E] font-bold shadow-xs'
                    : 'bg-[#176B5E] text-white font-semibold'
                  : isToday
                    ? isEmerald
                      ? 'bg-white/22 text-white font-semibold ring-1 ring-white/50'
                      : 'bg-[#176B5E]/12 text-[#176B5E] dark:text-[#6fd4c3] font-semibold'
                    : cell.inMonth
                      ? isEmerald
                        ? 'text-white/95 hover:bg-white/15'
                        : 'text-[var(--sk-ink)] hover:bg-[#F4F1EA] dark:hover:bg-[var(--sk-surface-muted)]'
                      : isEmerald
                        ? 'text-white/32 hover:bg-white/10'
                        : 'text-[var(--sk-muted)]/45 hover:bg-[#F4F1EA]/50'
              }`}
            >
              <span>{cell.date.getDate()}</span>
              {isMarked && !isSelected && (
                <span
                  className={`absolute bottom-0.5 w-1 h-1 rounded-full ${
                    isEmerald ? 'bg-[#F6D68B]' : 'bg-[#176B5E]'
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface SkouarDatePickerProps {
  value: string;
  onChange: (iso: string) => void;
  placeholder?: string;
  compact?: boolean;
}

export function SkouarDatePicker({
  value,
  onChange,
  placeholder = 'Choisir une date',
  compact = false,
}: SkouarDatePickerProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const setRelativeDays = (offset: number) => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    onChange(toIsoDate(d));
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative inline-block w-full">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`w-full inline-flex items-center justify-between gap-2 rounded-xl border transition-colors text-left cursor-pointer ${
          compact
            ? 'px-2 py-1 text-xs border-transparent hover:border-[#E2DDD2] dark:hover:border-[var(--sk-border)] bg-transparent hover:bg-[#F8F6F1] dark:hover:bg-[var(--sk-surface-muted)]'
            : 'px-3 py-2 text-xs border-[#E2DDD2] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-bg)] hover:border-[#176B5E]'
        }`}
      >
        <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
          <CalendarIcon className="w-3.5 h-3.5 text-[#176B5E] shrink-0" />
          {value ? (
            <span className="text-[var(--sk-ink)] tabular-nums truncate">
              {formatFrenchDate(value)}
            </span>
          ) : (
            <span className="text-[var(--sk-muted)] truncate">{placeholder}</span>
          )}
        </span>
        {value && !compact && (
          <span
            role="button"
            tabIndex={0}
            aria-label="Effacer la date"
            onClick={(e) => {
              e.stopPropagation();
              onChange('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.stopPropagation();
                onChange('');
              }
            }}
            className="text-[var(--sk-muted)] hover:text-[var(--sk-ink)] p-0.5 rounded"
          >
            <X className="w-3 h-3" />
          </span>
        )}
      </button>

      {open && (
        <div className="absolute left-0 top-full mt-1.5 z-40 w-64 rounded-2xl border border-[#E2DDD2] dark:border-[var(--sk-border-strong)] bg-white dark:bg-[var(--sk-surface)] shadow-xl overflow-hidden">
          <MiniCalendar
            selectedIso={value || null}
            onSelectDate={(iso) => {
              onChange(iso);
              setOpen(false);
            }}
            variant="paper"
          />
          <div className="flex items-center justify-between gap-1 px-3 py-2 border-t border-[#ECE7DD] dark:border-[var(--sk-border)] bg-[#FAF8F4] dark:bg-[var(--sk-bg)]/50 text-[11px]">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setRelativeDays(0)}
                className="px-2 py-1 rounded-lg hover:bg-[#176B5E]/12 text-[#176B5E] dark:text-[#6fd4c3] font-medium cursor-pointer"
              >
                Auj.
              </button>
              <button
                type="button"
                onClick={() => setRelativeDays(1)}
                className="px-2 py-1 rounded-lg hover:bg-[#ECE7DD] dark:hover:bg-[var(--sk-surface-muted)] text-[var(--sk-ink)] cursor-pointer"
              >
                Demain
              </button>
              <button
                type="button"
                onClick={() => setRelativeDays(7)}
                className="px-2 py-1 rounded-lg hover:bg-[#ECE7DD] dark:hover:bg-[var(--sk-surface-muted)] text-[var(--sk-ink)] cursor-pointer"
              >
                +7 j
              </button>
            </div>
            {value && (
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setOpen(false);
                }}
                className="px-2 py-1 rounded-lg text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
              >
                Effacer
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
