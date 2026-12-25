import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  Copy,
  Delete,
  History,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { cleanPrecision, evaluateMathExpression, formatFrenchNumber } from './mathEngine';
import { makeUnvezId } from './storage';
import type { AngleUnit, CalcHistoryItem, CalcMode } from './types';

interface CalculatorViewProps {
  mode: CalcMode;
  angleUnit: AngleUnit;
  memoryValue: number;
  history: CalcHistoryItem[];
  externalExpression?: { id: number; expression: string } | null;
  onChangeMode: (mode: CalcMode) => void;
  onChangeAngleUnit: (unit: AngleUnit) => void;
  onChangeMemory: (value: number) => void;
  onPushHistory: (item: CalcHistoryItem) => void;
  onClearHistory: () => void;
  onSaveMemo: (draft: {
    title: string;
    summary: string;
    resultText: string;
    expression: string;
  }) => void;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

export function CalculatorView({
  mode,
  angleUnit,
  memoryValue,
  history,
  externalExpression,
  onChangeMode,
  onChangeAngleUnit,
  onChangeMemory,
  onPushHistory,
  onClearHistory,
  onSaveMemo,
  onNotify,
}: CalculatorViewProps) {
  const [expression, setExpression] = useState('');
  const [justEvaluated, setJustEvaluated] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (externalExpression) {
      setExpression(externalExpression.expression);
      setJustEvaluated(false);
      setLastError(null);
      inputRef.current?.focus();
    }
  }, [externalExpression]);

  const livePreview = useMemo(() => {
    const trimmed = expression.trim();
    if (!trimmed) return null;
    const outcome = evaluateMathExpression(trimmed, { angleUnit });
    return outcome.ok ? outcome : null;
  }, [angleUnit, expression]);

  const appendToken = useCallback(
    (token: string, isOperator = false) => {
      setLastError(null);
      setExpression((prev) => {
        if (justEvaluated && !isOperator) {
          return token;
        }
        return prev + token;
      });
      setJustEvaluated(false);
    },
    [justEvaluated],
  );

  const handleBackspace = useCallback(() => {
    setLastError(null);
    setJustEvaluated(false);
    setExpression((prev) => prev.slice(0, -1));
  }, []);

  const handleClear = useCallback(() => {
    setExpression('');
    setLastError(null);
    setJustEvaluated(false);
  }, []);

  const handleEvaluate = useCallback(() => {
    const trimmed = expression.trim();
    if (!trimmed) return;
    const outcome = evaluateMathExpression(trimmed, { angleUnit });
    if (!outcome.ok) {
      setLastError(outcome.error);
      return;
    }
    const item: CalcHistoryItem = {
      id: makeUnvezId('hist'),
      expression: trimmed,
      result: outcome.formatted,
      numericValue: outcome.value,
      timestamp: Date.now(),
    };
    onPushHistory(item);
    setExpression(String(outcome.value).replace('.', ','));
    setJustEvaluated(true);
    setLastError(null);
  }, [angleUnit, expression, onPushHistory]);

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      window.setTimeout(() => setCopiedId(null), 1500);
      onNotify(`Résultat « ${text} » copié.`, 'success');
    } catch {
      onNotify('Copie impossible dans ce navigateur.', 'error');
    }
  };

  const currentNumericValue = (): number | null => {
    if (livePreview) return livePreview.value;
    const n = Number(expression.replace(/\s+/g, '').replace(',', '.'));
    return Number.isFinite(n) && expression.trim() !== '' ? n : null;
  };

  const handleMemoryOp = (op: 'MC' | 'MR' | 'M+' | 'M-') => {
    if (op === 'MC') {
      onChangeMemory(0);
      onNotify('Mémoire effacée.', 'info');
      return;
    }
    if (op === 'MR') {
      const formatted = String(cleanPrecision(memoryValue)).replace('.', ',');
      appendToken(formatted, false);
      return;
    }
    const val = currentNumericValue();
    if (val === null) return;
    const next = cleanPrecision(op === 'M+' ? memoryValue + val : memoryValue - val);
    onChangeMemory(next);
    onNotify(`Mémoire : ${formatFrenchNumber(next)}`, 'info');
  };

  // Global keyboard handler when calculator tab is mounted & no other input is focused
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isOurInput = target === inputRef.current;
      const isOtherField =
        target &&
        !isOurInput &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isOtherField || e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === 'Enter' || e.key === '=') {
        e.preventDefault();
        handleEvaluate();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        handleClear();
      } else if (!isOurInput) {
        if (/^[0-9]$/.test(e.key)) {
          e.preventDefault();
          appendToken(e.key, false);
        } else if (e.key === '.' || e.key === ',') {
          e.preventDefault();
          appendToken(',', false);
        } else if (['+', '-', '*', '/', '^', '(', ')', '%'].includes(e.key)) {
          e.preventDefault();
          const map: Record<string, string> = { '*': '×', '/': '÷' };
          appendToken(map[e.key] ?? e.key, true);
        } else if (e.key === 'Backspace') {
          e.preventDefault();
          handleBackspace();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [appendToken, handleBackspace, handleClear, handleEvaluate]);

  const handleSaveCurrent = () => {
    const trimmed = expression.trim();
    if (!trimmed) {
      onNotify('Saisissez d’abord un calcul à mémoriser.', 'info');
      return;
    }
    const outcome = evaluateMathExpression(trimmed, { angleUnit });
    const resultText = outcome.ok ? outcome.formatted : trimmed;
    const latestHist = history[0];
    const exprToSave =
      justEvaluated && latestHist && latestHist.result === resultText
        ? latestHist.expression
        : trimmed;
    onSaveMemo({
      title: `Calcul · ${resultText}`,
      summary: `${exprToSave} = ${resultText}`,
      resultText,
      expression: exprToSave,
    });
  };

  const sciButtons: Array<{ label: string; insert: string; title: string }> = [
    { label: '(', insert: '(', title: 'Parenthèse ouvrante' },
    { label: ')', insert: ')', title: 'Parenthèse fermante' },
    { label: 'x²', insert: '^2', title: 'Au carré' },
    { label: 'xʸ', insert: '^', title: 'Puissance' },
    { label: '√', insert: 'sqrt(', title: 'Racine carrée' },
    { label: 'π', insert: 'π', title: 'Nombre Pi' },
    { label: 'sin', insert: 'sin(', title: 'Sinus' },
    { label: 'cos', insert: 'cos(', title: 'Cosinus' },
    { label: 'tan', insert: 'tan(', title: 'Tangente' },
    { label: 'ln', insert: 'ln(', title: 'Logarithme népérien' },
    { label: 'log', insert: 'log(', title: 'Logarithme base 10' },
    { label: 'n!', insert: '!', title: 'Factorielle' },
  ];

  const mainButtons: Array<{
    label: string;
    kind: 'num' | 'op' | 'action' | 'equals';
    onClick: () => void;
    span2?: boolean;
  }> = [
    { label: 'AC', kind: 'action', onClick: handleClear },
    { label: '%', kind: 'action', onClick: () => appendToken('%', true) },
    { label: '±', kind: 'action', onClick: () => appendToken('(-', false) },
    { label: '÷', kind: 'op', onClick: () => appendToken(' ÷ ', true) },

    { label: '7', kind: 'num', onClick: () => appendToken('7') },
    { label: '8', kind: 'num', onClick: () => appendToken('8') },
    { label: '9', kind: 'num', onClick: () => appendToken('9') },
    { label: '×', kind: 'op', onClick: () => appendToken(' × ', true) },

    { label: '4', kind: 'num', onClick: () => appendToken('4') },
    { label: '5', kind: 'num', onClick: () => appendToken('5') },
    { label: '6', kind: 'num', onClick: () => appendToken('6') },
    { label: '−', kind: 'op', onClick: () => appendToken(' - ', true) },

    { label: '1', kind: 'num', onClick: () => appendToken('1') },
    { label: '2', kind: 'num', onClick: () => appendToken('2') },
    { label: '3', kind: 'num', onClick: () => appendToken('3') },
    { label: '+', kind: 'op', onClick: () => appendToken(' + ', true) },

    { label: '0', kind: 'num', onClick: () => appendToken('0'), span2: true },
    { label: ',', kind: 'num', onClick: () => appendToken(',') },
    { label: '=', kind: 'equals', onClick: handleEvaluate },
  ];

  return (
    <div className="max-w-5xl mx-auto p-4 md:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left: Calculator body */}
      <div className="lg:col-span-7 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] overflow-hidden">
        {/* Top Mode & Memory Bar */}
        <div className="px-4 py-2.5 border-b border-[var(--sk-border)] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="inline-flex items-center p-0.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]">
            <button
              type="button"
              onClick={() => onChangeMode('simple')}
              className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                mode === 'simple'
                  ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] font-semibold shadow-2xs'
                  : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
              }`}
            >
              Simple
            </button>
            <button
              type="button"
              onClick={() => onChangeMode('scientific')}
              className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                mode === 'scientific'
                  ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] font-semibold shadow-2xs'
                  : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
              }`}
            >
              Scientifique
            </button>
          </div>

          <div className="flex items-center gap-1">
            {mode === 'scientific' && (
              <button
                type="button"
                onClick={() => onChangeAngleUnit(angleUnit === 'deg' ? 'rad' : 'deg')}
                title="Basculer Degrés / Radians"
                className="px-2 h-7 rounded-md border border-[var(--sk-border)] bg-[var(--sk-bg)] font-mono-tabular font-semibold text-[11px] text-[var(--sk-accent)] cursor-pointer mr-1"
              >
                {angleUnit.toUpperCase()}
              </button>
            )}
            {(['MC', 'MR', 'M+', 'M-'] as const).map((op) => (
              <button
                key={op}
                type="button"
                onClick={() => handleMemoryOp(op)}
                disabled={(op === 'MC' || op === 'MR') && memoryValue === 0}
                className="px-2 h-7 rounded-md border border-[var(--sk-border)] bg-[var(--sk-bg)] hover:border-[var(--sk-accent)] disabled:opacity-35 font-mono-tabular text-[11px] cursor-pointer"
              >
                {op}
              </button>
            ))}
          </div>
        </div>

        {/* Display Screen */}
        <div className="p-5 bg-[var(--sk-bg)]/55 border-b border-[var(--sk-border)] space-y-2">
          <div className="flex items-center justify-between text-[11px] text-[var(--sk-muted)] font-mono-tabular min-h-[18px]">
            <span>
              {memoryValue !== 0 ? `Mémoire : ${formatFrenchNumber(memoryValue)}` : 'Clavier actif · Entrée pour calculer'}
            </span>
            <div className="flex items-center gap-1">
              {livePreview && (
                <button
                  type="button"
                  onClick={() => void handleCopy(livePreview.formatted, 'main')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:border-[var(--sk-accent)] text-[var(--sk-ink)] cursor-pointer"
                >
                  {copiedId === 'main' ? (
                    <Check className="w-3 h-3 text-[var(--sk-accent)]" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  <span>Copier</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleSaveCurrent}
                title="Enregistrer ce calcul dans vos mémos"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:border-[var(--sk-accent)] text-[var(--sk-ink)] cursor-pointer"
              >
                <BookmarkPlus className="w-3 h-3" />
                <span>Mémo</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              ref={inputRef}
              type="text"
              value={expression}
              onChange={(e) => {
                setExpression(e.target.value);
                setJustEvaluated(false);
                setLastError(null);
              }}
              placeholder="0"
              aria-label="Expression mathématique"
              className="w-full bg-transparent text-right font-mono-tabular text-2xl sm:text-3xl font-semibold text-[var(--sk-ink)] placeholder:text-[var(--sk-muted)]/40 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleBackspace}
              aria-label="Effacer le dernier caractère"
              className="w-9 h-9 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] shrink-0 cursor-pointer"
            >
              <Delete className="w-4 h-4" />
            </button>
          </div>

          <div className="min-h-[24px] flex items-center justify-end font-mono-tabular">
            {lastError ? (
              <span className="text-xs text-red-600 dark:text-red-400">{lastError}</span>
            ) : livePreview && !justEvaluated ? (
              <span className="text-base text-[var(--sk-accent)] font-semibold">
                = {livePreview.formatted}
              </span>
            ) : (
              <span className="text-xs text-[var(--sk-muted)]">
                Astuce : essayez « 79 - 30% » ou « 20% de 150 »
              </span>
            )}
          </div>
        </div>

        {/* Scientific Extension Row */}
        {mode === 'scientific' && (
          <div className="p-3 pb-0 grid grid-cols-6 gap-1.5">
            {sciButtons.map((btn) => (
              <button
                key={btn.label}
                type="button"
                title={btn.title}
                onClick={() => appendToken(btn.insert, btn.insert.startsWith('^') || btn.insert === '!')}
                className="h-9 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] hover:border-[var(--sk-accent)] text-xs font-mono-tabular font-medium text-[var(--sk-ink)] cursor-pointer"
              >
                {btn.label}
              </button>
            ))}
          </div>
        )}

        {/* Main Keypad */}
        <div className="p-3 grid grid-cols-4 gap-2">
          {mainButtons.map((btn) => (
            <button
              key={btn.label}
              type="button"
              onClick={btn.onClick}
              className={`h-12 sm:h-13 rounded-xl font-mono-tabular text-base font-semibold transition-colors cursor-pointer ${
                btn.span2 ? 'col-span-2' : ''
              } ${
                btn.kind === 'equals'
                  ? 'bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] hover:bg-[var(--sk-accent-hover)]'
                  : btn.kind === 'op'
                    ? 'bg-[var(--sk-accent-soft)] text-[var(--sk-accent)] hover:brightness-95'
                    : btn.kind === 'action'
                      ? 'bg-[var(--sk-surface-muted)] text-[var(--sk-ink)] hover:brightness-95'
                      : 'border border-[var(--sk-border)] bg-[var(--sk-bg)]/60 text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)]'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>
      </div>

      {/* Right: Clickable History Tape ("Ruban de caisse") */}
      <aside className="lg:col-span-5 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] flex flex-col overflow-hidden max-h-[540px]">
        <div className="px-4 h-12 border-b border-[var(--sk-border)] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <History className="w-4 h-4 text-[var(--sk-accent)]" />
            <span>Ruban d’historique ({history.length})</span>
          </div>
          {history.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="inline-flex items-center gap-1 text-[11px] text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Vider</span>
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {history.length === 0 ? (
            <div className="py-12 px-4 text-center text-xs text-[var(--sk-muted)] space-y-1.5">
              <p className="font-medium text-[var(--sk-ink)]">Aucun calcul enregistré</p>
              <p>
                Chaque calcul validé avec « = » ou Entrée apparaît ici. Cliquez sur un résultat pour
                le réinjecter immédiatement.
              </p>
            </div>
          ) : (
            history.map((item) => (
              <div
                key={item.id}
                className="p-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]/50 hover:border-[var(--sk-border-strong)] space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setExpression(item.expression);
                      setJustEvaluated(false);
                      inputRef.current?.focus();
                    }}
                    title="Recharger cette expression"
                    className="text-left text-xs font-mono-tabular text-[var(--sk-muted)] hover:text-[var(--sk-ink)] break-all cursor-pointer"
                  >
                    {item.expression}
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleCopy(item.result, item.id)}
                      title="Copier le résultat"
                      aria-label="Copier le résultat"
                      className="w-6 h-6 rounded flex items-center justify-center text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                    >
                      {copiedId === item.id ? (
                        <Check className="w-3 h-3 text-[var(--sk-accent)]" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onSaveMemo({
                          title: `Calcul · ${item.result}`,
                          summary: `${item.expression} = ${item.result}`,
                          resultText: item.result,
                          expression: item.expression,
                        })
                      }
                      title="Sauvegarder en mémo"
                      aria-label="Sauvegarder en mémo"
                      className="w-6 h-6 rounded flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-accent)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                    >
                      <BookmarkPlus className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      appendToken(String(item.numericValue).replace('.', ','), false)
                    }
                    title="Insérer ce résultat dans le calcul en cours"
                    className="inline-flex items-center gap-1 font-mono-tabular text-base font-bold text-[var(--sk-ink)] hover:text-[var(--sk-accent)] cursor-pointer"
                  >
                    <span>= {item.result}</span>
                    <RotateCcw className="w-3 h-3 opacity-50" />
                  </button>
                  <span className="text-[10px] font-mono-tabular text-[var(--sk-muted)]">
                    {new Date(item.timestamp).toLocaleTimeString('fr-FR', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}
