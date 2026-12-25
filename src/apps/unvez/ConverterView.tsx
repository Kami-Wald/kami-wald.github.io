import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  BookmarkPlus,
  Check,
  ChefHat,
  Copy,
  Scale,
} from 'lucide-react';
import { cleanPrecision, formatFrenchNumber } from './mathEngine';
import type { CookingIngredientId, UnitCategoryId } from './types';
import {
  COOKING_INGREDIENTS,
  convertToAllCategoryUnits,
  convertUnitValue,
  getCookingIngredient,
  getUnitCategory,
  UNIT_CATEGORIES,
} from './unitEngine';

interface ConverterViewProps {
  categoryId: UnitCategoryId;
  fromUnitId: string;
  toUnitId: string;
  inputValue: string;
  ingredientId: CookingIngredientId;
  onChangeState: (patch: {
    lastCategory?: UnitCategoryId;
    lastFromUnit?: string;
    lastToUnit?: string;
    lastValue?: string;
    lastIngredient?: CookingIngredientId;
  }) => void;
  onSaveMemo: (draft: {
    title: string;
    summary: string;
    resultText: string;
    categoryId: UnitCategoryId;
    fromUnitId: string;
    toUnitId: string;
    inputValue: string;
    ingredientId: CookingIngredientId;
  }) => void;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

export function ConverterView({
  categoryId,
  fromUnitId,
  toUnitId,
  inputValue,
  ingredientId,
  onChangeState,
  onSaveMemo,
  onNotify,
}: ConverterViewProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const category = getUnitCategory(categoryId);
  const safeFromUnit = category.units.some((u) => u.id === fromUnitId)
    ? fromUnitId
    : category.defaultFrom;
  const safeToUnit = category.units.some((u) => u.id === toUnitId)
    ? toUnitId
    : category.defaultTo;

  const numericInput = useMemo(() => {
    const cleaned = inputValue.replace(/\s+/g, '').replace(',', '.');
    if (cleaned === '' || cleaned === '-' || cleaned === '.') return Number.NaN;
    return Number(cleaned);
  }, [inputValue]);

  const convertedValue = useMemo(() => {
    if (!Number.isFinite(numericInput)) return Number.NaN;
    return convertUnitValue(numericInput, categoryId, safeFromUnit, safeToUnit, ingredientId);
  }, [categoryId, ingredientId, numericInput, safeFromUnit, safeToUnit]);

  const allEquivalents = useMemo(() => {
    if (!Number.isFinite(numericInput)) return [];
    return convertToAllCategoryUnits(numericInput, categoryId, safeFromUnit, ingredientId);
  }, [categoryId, ingredientId, numericInput, safeFromUnit]);

  const fromUnitDef = category.units.find((u) => u.id === safeFromUnit) ?? category.units[0];
  const toUnitDef = category.units.find((u) => u.id === safeToUnit) ?? category.units[1] ?? category.units[0];

  const handleSelectCategory = (nextCatId: UnitCategoryId) => {
    const nextCat = getUnitCategory(nextCatId);
    onChangeState({
      lastCategory: nextCatId,
      lastFromUnit: nextCat.defaultFrom,
      lastToUnit: nextCat.defaultTo,
    });
  };

  const handleSwap = () => {
    onChangeState({
      lastFromUnit: safeToUnit,
      lastToUnit: safeFromUnit,
    });
  };

  const handleRightInputChange = (rawRight: string) => {
    const cleaned = rawRight.replace(/\s+/g, '').replace(',', '.');
    const n = Number(cleaned);
    if (!Number.isFinite(n) || cleaned === '') {
      onChangeState({ lastValue: '' });
      return;
    }
    const back = convertUnitValue(n, categoryId, safeToUnit, safeFromUnit, ingredientId);
    if (Number.isFinite(back)) {
      onChangeState({ lastValue: String(cleanPrecision(back)).replace('.', ',') });
    }
  };

  const copyResult = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1300);
      onNotify(`Copié : ${text}`, 'success');
    } catch {
      onNotify('Copie impossible dans ce navigateur.', 'error');
    }
  };

  const formattedResult = Number.isFinite(convertedValue)
    ? formatFrenchNumber(convertedValue, 6)
    : '—';

  const handleSave = () => {
    if (!Number.isFinite(numericInput) || !Number.isFinite(convertedValue)) {
      onNotify('Saisissez une valeur valide avant de sauvegarder.', 'info');
      return;
    }
    const ingLabel =
      categoryId === 'cooking' ? ` (${getCookingIngredient(ingredientId).label})` : '';
    const leftText = `${formatFrenchNumber(numericInput, 4)} ${fromUnitDef.symbol}`;
    const rightText = `${formatFrenchNumber(convertedValue, 4)} ${toUnitDef.symbol}`;
    onSaveMemo({
      title: `${leftText} → ${rightText}${ingLabel}`,
      summary: `${category.label}${ingLabel} : ${leftText} = ${rightText}`,
      resultText: rightText,
      categoryId,
      fromUnitId: safeFromUnit,
      toUnitId: safeToUnit,
      inputValue,
      ingredientId,
    });
  };

  return (
    <div className="max-w-5xl mx-auto p-4 md:p-6 space-y-5">
      {/* Category Selector */}
      <div className="flex flex-wrap items-center gap-1.5">
        {UNIT_CATEGORIES.map((cat) => {
          const active = cat.id === categoryId;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => handleSelectCategory(cat.id)}
              className={`px-3 h-8 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                active
                  ? 'border-[var(--sk-accent)] bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] font-semibold'
                  : 'border-[var(--sk-border)] bg-[var(--sk-surface)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:border-[var(--sk-border-strong)]'
              }`}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      {/* Main Bidirectional Converter Card */}
      <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-[var(--sk-accent)]" />
            <h2 className="text-sm font-semibold">Convertisseur · {category.label}</h2>
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => void copyResult(`${formattedResult} ${toUnitDef.symbol}`, 'main')}
              disabled={!Number.isFinite(convertedValue)}
              className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] hover:border-[var(--sk-accent)] disabled:opacity-40 cursor-pointer"
            >
              {copiedKey === 'main' ? (
                <Check className="w-3.5 h-3.5 text-[var(--sk-accent)]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>Copier</span>
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] hover:bg-[var(--sk-accent-hover)] font-medium cursor-pointer"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              <span>Garder en mémo</span>
            </button>
          </div>
        </div>

        {/* Ingredient Density Bar for Cooking */}
        {categoryId === 'cooking' && (
          <div className="p-3.5 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-bg)]/60 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <ChefHat className="w-4 h-4 text-[var(--sk-accent)] shrink-0" />
              <div>
                <p className="font-semibold text-[var(--sk-ink)]">
                  Ingrédient (conversion poids ↔ volume précise)
                </p>
                <p className="text-[11px] text-[var(--sk-muted)]">
                  1 tasse US de {getCookingIngredient(ingredientId).label.toLowerCase()} ≈{' '}
                  {formatFrenchNumber(240 * getCookingIngredient(ingredientId).gramsPerMl, 0)} g
                </p>
              </div>
            </div>
            <select
              aria-label="Ingrédient de cuisine"
              value={ingredientId}
              onChange={(e) =>
                onChangeState({ lastIngredient: e.target.value as CookingIngredientId })
              }
              className="h-9 px-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] text-xs font-medium"
            >
              {COOKING_INGREDIENTS.map((ing) => (
                <option key={ing.id} value={ing.id}>
                  {ing.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* From / Swap / To Grid */}
        <div className="grid grid-cols-1 md:grid-cols-11 gap-3 items-end">
          {/* Source */}
          <div className="md:col-span-5 space-y-2">
            <label className="text-xs font-semibold text-[var(--sk-muted)] block">
              Valeur de départ
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={inputValue}
              onChange={(e) => onChangeState({ lastValue: e.target.value })}
              placeholder="0"
              aria-label="Valeur de départ"
              className="w-full h-12 px-3.5 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-bg)] font-mono-tabular text-xl font-semibold text-[var(--sk-ink)] focus:outline-none focus:border-[var(--sk-accent)]"
            />
            <select
              aria-label="Unité de départ"
              value={safeFromUnit}
              onChange={(e) => onChangeState({ lastFromUnit: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] text-xs font-medium"
            >
              {category.units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.label} ({u.symbol})
                </option>
              ))}
            </select>
          </div>

          {/* Swap Button */}
          <div className="md:col-span-1 flex justify-center pb-1">
            <button
              type="button"
              onClick={handleSwap}
              title="Inverser les deux unités"
              aria-label="Inverser les deux unités"
              className="w-10 h-10 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-bg)] hover:border-[var(--sk-accent)] hover:text-[var(--sk-accent)] flex items-center justify-center transition-colors cursor-pointer"
            >
              <ArrowLeftRight className="w-4 h-4" />
            </button>
          </div>

          {/* Target */}
          <div className="md:col-span-5 space-y-2">
            <label className="text-xs font-semibold text-[var(--sk-muted)] block">
              Résultat converti (modifiable aussi)
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={
                Number.isFinite(convertedValue)
                  ? String(cleanPrecision(convertedValue)).replace('.', ',')
                  : ''
              }
              onChange={(e) => handleRightInputChange(e.target.value)}
              placeholder="—"
              aria-label="Valeur convertie"
              className="w-full h-12 px-3.5 rounded-xl border border-[var(--sk-accent)]/50 bg-[var(--sk-accent-soft)]/35 font-mono-tabular text-xl font-bold text-[var(--sk-accent)] focus:outline-none focus:border-[var(--sk-accent)]"
            />
            <select
              aria-label="Unité d’arrivée"
              value={safeToUnit}
              onChange={(e) => onChangeState({ lastToUnit: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] text-xs font-medium"
            >
              {category.units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.label} ({u.symbol})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Readable Sentence Recap */}
        {Number.isFinite(numericInput) && Number.isFinite(convertedValue) && (
          <div className="pt-2 border-t border-[var(--sk-border)] flex flex-wrap items-center justify-between gap-2 text-xs">
            <p className="font-mono-tabular text-[var(--sk-ink)]">
              <strong>
                {formatFrenchNumber(numericInput, 6)} {fromUnitDef.symbol}
              </strong>{' '}
              ={' '}
              <strong className="text-[var(--sk-accent)]">
                {formattedResult} {toUnitDef.symbol}
              </strong>
            </p>
            <span className="text-[11px] text-[var(--sk-muted)]">
              1 {fromUnitDef.symbol} ={' '}
              {formatFrenchNumber(
                convertUnitValue(1, categoryId, safeFromUnit, safeToUnit, ingredientId),
                5,
              )}{' '}
              {toUnitDef.symbol}
            </span>
          </div>
        )}
      </div>

      {/* Multi-Unit Overview Table */}
      <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--sk-muted)]">
            Toutes les équivalences ({category.label})
          </h3>
          <span className="text-[11px] text-[var(--sk-muted)]">
            Cliquez sur une carte pour copier
          </span>
        </div>

        {allEquivalents.length === 0 ? (
          <p className="text-xs text-[var(--sk-muted)] py-4">
            Saisissez un nombre ci-dessus pour voir toutes les conversions instantanément.
          </p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
            {allEquivalents.map(({ unit, value }) => {
              const display = Number.isFinite(value) ? formatFrenchNumber(value, 4) : '—';
              const isTarget = unit.id === safeToUnit;
              return (
                <button
                  key={unit.id}
                  type="button"
                  onClick={() => void copyResult(`${display} ${unit.symbol}`, unit.id)}
                  className={`p-3 rounded-xl border text-left transition-colors cursor-pointer space-y-1 ${
                    isTarget
                      ? 'border-[var(--sk-accent)] bg-[var(--sk-accent-soft)]/35'
                      : 'border-[var(--sk-border)] bg-[var(--sk-bg)]/50 hover:border-[var(--sk-border-strong)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-[11px] text-[var(--sk-muted)]">
                    <span className="truncate">{unit.label}</span>
                    {copiedKey === unit.id ? (
                      <Check className="w-3 h-3 text-[var(--sk-accent)] shrink-0" />
                    ) : (
                      <span className="font-mono-tabular shrink-0">{unit.symbol}</span>
                    )}
                  </div>
                  <p className="font-mono-tabular text-sm font-bold text-[var(--sk-ink)] truncate">
                    {display}{' '}
                    <span className="font-normal text-xs text-[var(--sk-muted)]">
                      {unit.symbol}
                    </span>
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
