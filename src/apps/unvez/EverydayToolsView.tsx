import { useMemo, useState } from 'react';
import {
  BookmarkPlus,
  CalendarDays,
  Car,
  Check,
  ChefHat,
  Copy,
  Percent,
  Plus,
  Trash2,
} from 'lucide-react';
import { formatCurrencyFr, formatFrenchNumber } from './mathEngine';

export type EverydayToolTab = 'percent' | 'recipe' | 'dates' | 'trip';

interface EverydayToolsViewProps {
  initialTab?: EverydayToolTab;
  onSaveMemo: (draft: {
    title: string;
    summary: string;
    resultText: string;
    toolTab: EverydayToolTab;
  }) => void;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

interface RecipeIngredient {
  id: string;
  name: string;
  amount: string;
  unit: string;
}

interface DurationEntry {
  id: string;
  label: string;
  hours: string;
  minutes: string;
}

function parseFrNum(raw: string): number {
  const n = Number(raw.replace(/\s+/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function addDaysIso(isoDate: string, days: number, businessOnly: boolean): string {
  const base = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(base.getTime())) return isoDate;
  if (!businessOnly) {
    base.setDate(base.getDate() + days);
    return base.toISOString().slice(0, 10);
  }
  const step = days >= 0 ? 1 : -1;
  let remaining = Math.abs(days);
  while (remaining > 0) {
    base.setDate(base.getDate() + step);
    const wd = base.getDay();
    if (wd !== 0 && wd !== 6) remaining -= 1;
  }
  return base.toISOString().slice(0, 10);
}

function countDaysBetween(startIso: string, endIso: string): {
  calendarDays: number;
  businessDays: number;
} {
  const d1 = new Date(`${startIso}T12:00:00`);
  const d2 = new Date(`${endIso}T12:00:00`);
  if (Number.isNaN(d1.getTime()) || Number.isNaN(d2.getTime())) {
    return { calendarDays: 0, businessDays: 0 };
  }
  const diffMs = d2.getTime() - d1.getTime();
  const calendarDays = Math.round(diffMs / 86_400_000);
  const start = d1 <= d2 ? new Date(d1) : new Date(d2);
  const end = d1 <= d2 ? new Date(d2) : new Date(d1);
  let businessDays = 0;
  const cursor = new Date(start);
  while (cursor < end) {
    cursor.setDate(cursor.getDate() + 1);
    const wd = cursor.getDay();
    if (wd !== 0 && wd !== 6) businessDays += 1;
  }
  return {
    calendarDays,
    businessDays: calendarDays < 0 ? -businessDays : businessDays,
  };
}

function formatDateFr(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function EverydayToolsView({
  initialTab = 'percent',
  onSaveMemo,
  onNotify,
}: EverydayToolsViewProps) {
  const [tab, setTab] = useState<EverydayToolTab>(initialTab);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // 1. Percentages, Sales & VAT
  const [saleBase, setSaleBase] = useState('79');
  const [salePct, setSalePct] = useState('30');
  const [saleDir, setSaleDir] = useState<'discount' | 'increase'>('discount');

  const [diffA, setDiffA] = useState('120');
  const [diffB, setDiffB] = useState('144');

  const [vatAmount, setVatAmount] = useState('100');
  const [vatRate, setVatRate] = useState('20');
  const [vatDir, setVatDir] = useState<'ht-to-ttc' | 'ttc-to-ht'>('ht-to-ttc');

  // 2. Proportions & Recipes (Rule of 3 + full recipe scaler)
  const [r3A, setR3A] = useState('4');
  const [r3B, setR3B] = useState('250');
  const [r3C, setR3C] = useState('7');

  const [recipeMode, setRecipeMode] = useState<'servings' | 'ingredient'>('servings');
  const [baseServings, setBaseServings] = useState('4');
  const [targetServings, setTargetServings] = useState('6');
  const [pivotIngredientId, setPivotIngredientId] = useState('ing-1');
  const [pivotAvailable, setPivotAvailable] = useState('180');
  const [ingredients, setIngredients] = useState<RecipeIngredient[]>([
    { id: 'ing-1', name: 'Farine', amount: '250', unit: 'g' },
    { id: 'ing-2', name: 'Lait', amount: '500', unit: 'mL' },
    { id: 'ing-3', name: 'Œufs', amount: '3', unit: 'pièces' },
    { id: 'ing-4', name: 'Beurre fondu', amount: '50', unit: 'g' },
  ]);

  // 3. Dates & Durations
  const [dateStart, setDateStart] = useState(todayIso());
  const [dateEnd, setDateEnd] = useState(() => addDaysIso(todayIso(), 30, false));
  const [dateShiftBase, setDateShiftBase] = useState(todayIso());
  const [dateShiftDays, setDateShiftDays] = useState('45');
  const [dateShiftBusiness, setDateShiftBusiness] = useState(false);
  const [durations, setDurations] = useState<DurationEntry[]>([
    { id: 'dur-1', label: 'Session matin', hours: '1', minutes: '45' },
    { id: 'dur-2', label: 'Session après-midi', hours: '2', minutes: '30' },
    { id: 'dur-3', label: 'Relecture', hours: '0', minutes: '50' },
  ]);

  // 4. Trip & Bill Split
  const [tripKm, setTripKm] = useState('320');
  const [tripCons, setTripCons] = useState('6,2');
  const [tripFuelPrice, setTripFuelPrice] = useState('1,82');
  const [tripToll, setTripToll] = useState('24,50');
  const [tripRoundTrip, setTripRoundTrip] = useState(true);
  const [tripPassengers, setTripPassengers] = useState('3');

  const [billTotal, setBillTotal] = useState('84,50');
  const [billTipPct, setBillTipPct] = useState('5');
  const [billPeople, setBillPeople] = useState('4');

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1300);
      onNotify('Copié dans le presse-papiers.', 'success');
    } catch {
      onNotify('Copie impossible.', 'error');
    }
  };

  // Derived: Percentages
  const saleBaseNum = parseFrNum(saleBase);
  const salePctNum = parseFrNum(salePct);
  const saleDelta = (saleBaseNum * salePctNum) / 100;
  const saleFinal = saleDir === 'discount' ? saleBaseNum - saleDelta : saleBaseNum + saleDelta;

  const diffANum = parseFrNum(diffA);
  const diffBNum = parseFrNum(diffB);
  const diffPct = diffANum !== 0 ? ((diffBNum - diffANum) / Math.abs(diffANum)) * 100 : 0;

  const vatAmtNum = parseFrNum(vatAmount);
  const vatRateNum = parseFrNum(vatRate);
  const vatHT = vatDir === 'ht-to-ttc' ? vatAmtNum : vatAmtNum / (1 + vatRateNum / 100);
  const vatTTC = vatDir === 'ht-to-ttc' ? vatAmtNum * (1 + vatRateNum / 100) : vatAmtNum;
  const vatTax = vatTTC - vatHT;

  // Derived: Rule of 3 & Recipe
  const r3Result = parseFrNum(r3A) !== 0 ? (parseFrNum(r3B) * parseFrNum(r3C)) / parseFrNum(r3A) : 0;

  const recipeRatio = useMemo(() => {
    if (recipeMode === 'servings') {
      const b = parseFrNum(baseServings);
      const t = parseFrNum(targetServings);
      return b > 0 ? t / b : 1;
    }
    const pivot = ingredients.find((i) => i.id === pivotIngredientId) ?? ingredients[0];
    const baseAmt = pivot ? parseFrNum(pivot.amount) : 0;
    const availAmt = parseFrNum(pivotAvailable);
    return baseAmt > 0 ? availAmt / baseAmt : 1;
  }, [baseServings, ingredients, pivotAvailable, pivotIngredientId, recipeMode, targetServings]);

  const effectiveServings = parseFrNum(baseServings) * recipeRatio;

  // Derived: Dates & Durations
  const dateDiff = useMemo(() => countDaysBetween(dateStart, dateEnd), [dateEnd, dateStart]);
  const shiftedDateIso = useMemo(
    () => addDaysIso(dateShiftBase, Math.round(parseFrNum(dateShiftDays)), dateShiftBusiness),
    [dateShiftBase, dateShiftBusiness, dateShiftDays],
  );
  const totalDurationMinutes = useMemo(
    () =>
      durations.reduce(
        (acc, d) => acc + Math.max(0, parseFrNum(d.hours)) * 60 + Math.max(0, parseFrNum(d.minutes)),
        0,
      ),
    [durations],
  );
  const totalDurH = Math.floor(totalDurationMinutes / 60);
  const totalDurM = Math.round(totalDurationMinutes % 60);

  // Derived: Trip & Bill
  const mult = tripRoundTrip ? 2 : 1;
  const totalKm = parseFrNum(tripKm) * mult;
  const totalLiters = (totalKm / 100) * parseFrNum(tripCons);
  const fuelCost = totalLiters * parseFrNum(tripFuelPrice);
  const tollCost = parseFrNum(tripToll) * mult;
  const tripTotal = fuelCost + tollCost;
  const passengersNum = Math.max(1, Math.round(parseFrNum(tripPassengers)));
  const tripPerPerson = tripTotal / passengersNum;

  const billBaseNum = parseFrNum(billTotal);
  const billTipAmt = (billBaseNum * parseFrNum(billTipPct)) / 100;
  const billGrand = billBaseNum + billTipAmt;
  const billPeopleNum = Math.max(1, Math.round(parseFrNum(billPeople)));
  const billPerPerson = billGrand / billPeopleNum;

  const tabs: Array<{ id: EverydayToolTab; label: string; icon: typeof Percent }> = [
    { id: 'percent', label: 'Pourcentages & TVA', icon: Percent },
    { id: 'recipe', label: 'Proportions & Recettes', icon: ChefHat },
    { id: 'dates', label: 'Dates & Durées', icon: CalendarDays },
    { id: 'trip', label: 'Trajet & Partage', icon: Car },
  ];

  return (
    <div className="max-w-5xl mx-auto p-4 md:p-6 space-y-5">
      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap items-center gap-1.5">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 h-9 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                active
                  ? 'border-[var(--sk-accent)] bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] font-semibold'
                  : 'border-[var(--sk-border)] bg-[var(--sk-surface)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. PERCENTAGES, SALES & VAT */}
      {tab === 'percent' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Remise / Hausse */}
          <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Soldes, remise ou hausse</h2>
              <div className="inline-flex p-0.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[11px]">
                <button
                  type="button"
                  onClick={() => setSaleDir('discount')}
                  className={`px-2 py-0.5 rounded cursor-pointer ${
                    saleDir === 'discount'
                      ? 'bg-[var(--sk-surface)] font-semibold text-[var(--sk-ink)]'
                      : 'text-[var(--sk-muted)]'
                  }`}
                >
                  − Remise
                </button>
                <button
                  type="button"
                  onClick={() => setSaleDir('increase')}
                  className={`px-2 py-0.5 rounded cursor-pointer ${
                    saleDir === 'increase'
                      ? 'bg-[var(--sk-surface)] font-semibold text-[var(--sk-ink)]'
                      : 'text-[var(--sk-muted)]'
                  }`}
                >
                  + Hausse
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-semibold text-[var(--sk-muted)]">Prix initial (€)</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={saleBase}
                  onChange={(e) => setSaleBase(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] font-mono-tabular text-sm"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-[var(--sk-muted)]">Pourcentage (%)</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={salePct}
                  onChange={(e) => setSalePct(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] font-mono-tabular text-sm"
                />
              </label>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {['10', '20', '30', '40', '50'].map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setSalePct(p)}
                  className={`px-2.5 py-1 rounded-md border text-[11px] font-mono-tabular cursor-pointer ${
                    salePct === p
                      ? 'border-[var(--sk-accent)] bg-[var(--sk-accent-soft)] text-[var(--sk-accent)] font-semibold'
                      : 'border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-muted)]'
                  }`}
                >
                  {saleDir === 'discount' ? `-${p}%` : `+${p}%`}
                </button>
              ))}
            </div>

            <div className="p-3.5 rounded-xl bg-[var(--sk-accent-soft)]/35 border border-[var(--sk-accent)]/40 flex items-center justify-between">
              <div>
                <p className="text-[11px] text-[var(--sk-muted)]">
                  {saleDir === 'discount' ? 'Économie' : 'Supplément'} :{' '}
                  <strong className="font-mono-tabular text-[var(--sk-ink)]">
                    {formatCurrencyFr(saleDelta)} €
                  </strong>
                </p>
                <p className="text-xl font-bold font-mono-tabular text-[var(--sk-accent)]">
                  {formatCurrencyFr(saleFinal)} €
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onSaveMemo({
                    title: `${saleDir === 'discount' ? 'Remise' : 'Hausse'} ${salePct}% sur ${saleBase} €`,
                    summary: `${saleBase} € ${saleDir === 'discount' ? '-' : '+'} ${salePct}% = ${formatCurrencyFr(saleFinal)} €`,
                    resultText: `${formatCurrencyFr(saleFinal)} €`,
                    toolTab: 'percent',
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] text-xs hover:border-[var(--sk-accent)] cursor-pointer"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>Mémo</span>
              </button>
            </div>
          </div>

          {/* HT <-> TTC */}
          <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">TVA (HT ↔ TTC)</h2>
              <div className="inline-flex p-0.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[11px]">
                <button
                  type="button"
                  onClick={() => setVatDir('ht-to-ttc')}
                  className={`px-2 py-0.5 rounded cursor-pointer ${
                    vatDir === 'ht-to-ttc'
                      ? 'bg-[var(--sk-surface)] font-semibold text-[var(--sk-ink)]'
                      : 'text-[var(--sk-muted)]'
                  }`}
                >
                  HT → TTC
                </button>
                <button
                  type="button"
                  onClick={() => setVatDir('ttc-to-ht')}
                  className={`px-2 py-0.5 rounded cursor-pointer ${
                    vatDir === 'ttc-to-ht'
                      ? 'bg-[var(--sk-surface)] font-semibold text-[var(--sk-ink)]'
                      : 'text-[var(--sk-muted)]'
                  }`}
                >
                  TTC → HT
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-semibold text-[var(--sk-muted)]">
                  Montant {vatDir === 'ht-to-ttc' ? 'HT' : 'TTC'} (€)
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={vatAmount}
                  onChange={(e) => setVatAmount(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] font-mono-tabular text-sm"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-[var(--sk-muted)]">Taux TVA (%)</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={vatRate}
                  onChange={(e) => setVatRate(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] font-mono-tabular text-sm"
                />
              </label>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {['5,5', '10', '20'].map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setVatRate(r)}
                  className={`px-2.5 py-1 rounded-md border text-[11px] font-mono-tabular cursor-pointer ${
                    vatRate === r
                      ? 'border-[var(--sk-accent)] bg-[var(--sk-accent-soft)] text-[var(--sk-accent)] font-semibold'
                      : 'border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-muted)]'
                  }`}
                >
                  TVA {r} %
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs font-mono-tabular">
              <div className="p-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]/60">
                <p className="text-[10px] text-[var(--sk-muted)]">Montant HT</p>
                <p className="font-bold text-sm">{formatCurrencyFr(vatHT)} €</p>
              </div>
              <div className="p-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]/60">
                <p className="text-[10px] text-[var(--sk-muted)]">Dont TVA</p>
                <p className="font-bold text-sm">{formatCurrencyFr(vatTax)} €</p>
              </div>
              <div className="p-2.5 rounded-lg border border-[var(--sk-accent)]/50 bg-[var(--sk-accent-soft)]/35">
                <p className="text-[10px] text-[var(--sk-muted)]">Total TTC</p>
                <p className="font-bold text-sm text-[var(--sk-accent)]">
                  {formatCurrencyFr(vatTTC)} €
                </p>
              </div>
            </div>
          </div>

          {/* Écart entre deux valeurs */}
          <div className="md:col-span-2 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-wrap items-end gap-3 text-xs">
              <div>
                <h2 className="text-sm font-semibold mb-2">Écart en % entre deux chiffres</h2>
                <div className="flex items-center gap-2">
                  <label className="space-y-1">
                    <span className="text-[11px] text-[var(--sk-muted)] block">Avant</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={diffA}
                      onChange={(e) => setDiffA(e.target.value)}
                      className="w-28 h-9 px-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] font-mono-tabular"
                    />
                  </label>
                  <span className="pt-4 text-[var(--sk-muted)]">→</span>
                  <label className="space-y-1">
                    <span className="text-[11px] text-[var(--sk-muted)] block">Après</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={diffB}
                      onChange={(e) => setDiffB(e.target.value)}
                      className="w-28 h-9 px-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] font-mono-tabular"
                    />
                  </label>
                </div>
              </div>
            </div>

            <div className="text-right font-mono-tabular">
              <p className="text-[11px] text-[var(--sk-muted)]">
                Variation absolue : {diffBNum - diffANum >= 0 ? '+' : ''}
                {formatFrenchNumber(diffBNum - diffANum, 2)}
              </p>
              <p className="text-2xl font-bold text-[var(--sk-accent)]">
                {diffPct >= 0 ? '+' : ''}
                {formatFrenchNumber(diffPct, 2)} %
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 2. PROPORTIONS & RECIPES */}
      {tab === 'recipe' && (
        <div className="space-y-5">
          {/* Quick Rule of 3 */}
          <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-3">
            <h2 className="text-sm font-semibold">Règle de trois express</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end text-xs">
              <label className="space-y-1">
                <span className="text-[var(--sk-muted)]">Pour</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={r3A}
                  onChange={(e) => setR3A(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] font-mono-tabular text-sm"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--sk-muted)]">il faut</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={r3B}
                  onChange={(e) => setR3B(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] font-mono-tabular text-sm"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--sk-muted)]">Donc pour</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={r3C}
                  onChange={(e) => setR3C(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] font-mono-tabular text-sm"
                />
              </label>
              <div className="p-2.5 rounded-lg border border-[var(--sk-accent)]/50 bg-[var(--sk-accent-soft)]/35">
                <span className="text-[10px] text-[var(--sk-muted)] block">Il faudra</span>
                <strong className="font-mono-tabular text-lg text-[var(--sk-accent)]">
                  {formatFrenchNumber(r3Result, 3)}
                </strong>
              </div>
            </div>
          </div>

          {/* Full Recipe Scaler */}
          <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold">Adaptateur de recette complet</h2>
                <p className="text-xs text-[var(--sk-muted)]">
                  Adaptez tous les ingrédients selon le nombre de parts ou selon ce que vous avez
                  dans le placard.
                </p>
              </div>
              <div className="inline-flex p-0.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-xs">
                <button
                  type="button"
                  onClick={() => setRecipeMode('servings')}
                  className={`px-2.5 py-1 rounded-md cursor-pointer ${
                    recipeMode === 'servings'
                      ? 'bg-[var(--sk-surface)] font-semibold text-[var(--sk-ink)]'
                      : 'text-[var(--sk-muted)]'
                  }`}
                >
                  Par nombre de parts
                </button>
                <button
                  type="button"
                  onClick={() => setRecipeMode('ingredient')}
                  className={`px-2.5 py-1 rounded-md cursor-pointer ${
                    recipeMode === 'ingredient'
                      ? 'bg-[var(--sk-surface)] font-semibold text-[var(--sk-ink)]'
                      : 'text-[var(--sk-muted)]'
                  }`}
                >
                  Selon un ingrédient disponible
                </button>
              </div>
            </div>

            {recipeMode === 'servings' ? (
              <div className="flex flex-wrap items-center gap-3 p-3.5 rounded-xl bg-[var(--sk-bg)]/60 border border-[var(--sk-border)] text-xs">
                <span>Recette d’origine pour</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={baseServings}
                  onChange={(e) => setBaseServings(e.target.value)}
                  className="w-16 h-8 px-2 text-center rounded-md border border-[var(--sk-border)] bg-[var(--sk-surface)] font-mono-tabular font-semibold"
                />
                <span>personnes → adapter pour</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={targetServings}
                  onChange={(e) => setTargetServings(e.target.value)}
                  className="w-16 h-8 px-2 text-center rounded-md border border-[var(--sk-accent)] bg-[var(--sk-surface)] font-mono-tabular font-bold text-[var(--sk-accent)]"
                />
                <span>personnes</span>
                <span className="ml-auto font-mono-tabular text-[var(--sk-muted)]">
                  Coefficient : ×{formatFrenchNumber(recipeRatio, 2)}
                </span>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2.5 p-3.5 rounded-xl bg-[var(--sk-bg)]/60 border border-[var(--sk-border)] text-xs">
                <span>Je n’ai que</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={pivotAvailable}
                  onChange={(e) => setPivotAvailable(e.target.value)}
                  className="w-20 h-8 px-2 text-center rounded-md border border-[var(--sk-accent)] bg-[var(--sk-surface)] font-mono-tabular font-bold text-[var(--sk-accent)]"
                />
                <span>de</span>
                <select
                  value={pivotIngredientId}
                  onChange={(e) => setPivotIngredientId(e.target.value)}
                  className="h-8 px-2.5 rounded-md border border-[var(--sk-border)] bg-[var(--sk-surface)] font-medium"
                >
                  {ingredients.map((ing) => (
                    <option key={ing.id} value={ing.id}>
                      {ing.name || 'Ingrédient'} ({ing.amount} {ing.unit})
                    </option>
                  ))}
                </select>
                <span className="ml-auto font-mono-tabular text-[var(--sk-muted)]">
                  ≈ {formatFrenchNumber(effectiveServings, 1)} parts (×
                  {formatFrenchNumber(recipeRatio, 2)})
                </span>
              </div>
            )}

            <div className="space-y-2">
              {ingredients.map((ing) => {
                const scaled = parseFrNum(ing.amount) * recipeRatio;
                return (
                  <div
                    key={ing.id}
                    className="grid grid-cols-12 gap-2 items-center text-xs"
                  >
                    <input
                      type="text"
                      value={ing.name}
                      onChange={(e) =>
                        setIngredients((prev) =>
                          prev.map((x) => (x.id === ing.id ? { ...x, name: e.target.value } : x)),
                        )
                      }
                      placeholder="Ingrédient"
                      className="col-span-4 h-9 px-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                    />
                    <input
                      type="text"
                      inputMode="decimal"
                      value={ing.amount}
                      onChange={(e) =>
                        setIngredients((prev) =>
                          prev.map((x) => (x.id === ing.id ? { ...x, amount: e.target.value } : x)),
                        )
                      }
                      placeholder="Qté"
                      className="col-span-2 h-9 px-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] font-mono-tabular text-right"
                    />
                    <input
                      type="text"
                      value={ing.unit}
                      onChange={(e) =>
                        setIngredients((prev) =>
                          prev.map((x) => (x.id === ing.id ? { ...x, unit: e.target.value } : x)),
                        )
                      }
                      placeholder="Unité"
                      className="col-span-2 h-9 px-2 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                    />
                    <div className="col-span-3 h-9 px-3 rounded-lg bg-[var(--sk-accent-soft)]/40 flex items-center justify-end font-mono-tabular font-bold text-[var(--sk-accent)]">
                      {formatFrenchNumber(scaled, 1)} {ing.unit}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setIngredients((prev) =>
                          prev.length > 1 ? prev.filter((x) => x.id !== ing.id) : prev,
                        )
                      }
                      aria-label="Retirer cet ingrédient"
                      className="col-span-1 h-9 flex items-center justify-center text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--sk-border)] text-xs">
              <button
                type="button"
                onClick={() =>
                  setIngredients((prev) => [
                    ...prev,
                    { id: `ing-${Date.now()}`, name: '', amount: '100', unit: 'g' },
                  ])
                }
                className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg border border-[var(--sk-border)] hover:border-[var(--sk-accent)] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Ajouter un ingrédient</span>
              </button>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const text = ingredients
                      .map(
                        (i) =>
                          `- ${i.name || 'Ingrédient'} : ${formatFrenchNumber(parseFrNum(i.amount) * recipeRatio, 1)} ${i.unit}`,
                      )
                      .join('\n');
                    void copyText(text, 'recipe');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg border border-[var(--sk-border)] hover:border-[var(--sk-accent)] cursor-pointer"
                >
                  {copiedKey === 'recipe' ? (
                    <Check className="w-3.5 h-3.5 text-[var(--sk-accent)]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>Copier la liste</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const summary = ingredients
                      .map(
                        (i) =>
                          `${i.name || 'Ingrédient'} : ${formatFrenchNumber(parseFrNum(i.amount) * recipeRatio, 1)} ${i.unit}`,
                      )
                      .join(' · ');
                    onSaveMemo({
                      title: `Recette adaptée (${formatFrenchNumber(effectiveServings, 1)} parts)`,
                      summary,
                      resultText: `×${formatFrenchNumber(recipeRatio, 2)}`,
                      toolTab: 'recipe',
                    });
                  }}
                  className="inline-flex items-center gap-1 px-3 h-8 rounded-lg bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] font-medium cursor-pointer"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  <span>Mémo</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. DATES & DURATIONS */}
      {tab === 'dates' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Difference between two dates */}
          <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-4">
            <h2 className="text-sm font-semibold">Écart entre deux dates</h2>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-[var(--sk-muted)] font-semibold">Date de début</span>
                <input
                  type="date"
                  value={dateStart}
                  onChange={(e) => setDateStart(e.target.value)}
                  className="w-full h-10 px-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] font-mono-tabular"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--sk-muted)] font-semibold">Date de fin</span>
                <input
                  type="date"
                  value={dateEnd}
                  onChange={(e) => setDateEnd(e.target.value)}
                  className="w-full h-10 px-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] font-mono-tabular"
                />
              </label>
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs font-mono-tabular">
              <div className="p-3 rounded-lg bg-[var(--sk-accent-soft)]/35 border border-[var(--sk-accent)]/40">
                <p className="text-[10px] text-[var(--sk-muted)]">Jours calendaires</p>
                <p className="text-lg font-bold text-[var(--sk-accent)]">{dateDiff.calendarDays} j</p>
              </div>
              <div className="p-3 rounded-lg bg-[var(--sk-bg)]/60 border border-[var(--sk-border)]">
                <p className="text-[10px] text-[var(--sk-muted)]">Jours ouvrés</p>
                <p className="text-lg font-bold">{dateDiff.businessDays} j</p>
              </div>
              <div className="p-3 rounded-lg bg-[var(--sk-bg)]/60 border border-[var(--sk-border)]">
                <p className="text-[10px] text-[var(--sk-muted)]">Semaines</p>
                <p className="text-lg font-bold">
                  {formatFrenchNumber(dateDiff.calendarDays / 7, 1)}
                </p>
              </div>
            </div>
          </div>

          {/* Add / subtract days */}
          <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-4">
            <h2 className="text-sm font-semibold">Quelle date dans X jours ?</h2>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-[var(--sk-muted)] font-semibold">À partir du</span>
                <input
                  type="date"
                  value={dateShiftBase}
                  onChange={(e) => setDateShiftBase(e.target.value)}
                  className="w-full h-10 px-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] font-mono-tabular"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--sk-muted)] font-semibold">Ajouter / retirer (j)</span>
                <input
                  type="number"
                  value={dateShiftDays}
                  onChange={(e) => setDateShiftDays(e.target.value)}
                  className="w-full h-10 px-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] font-mono-tabular"
                />
              </label>
            </div>
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={dateShiftBusiness}
                onChange={(e) => setDateShiftBusiness(e.target.checked)}
                className="accent-[var(--sk-accent)]"
              />
              <span>Compter uniquement les jours ouvrés (hors samedi &amp; dimanche)</span>
            </label>
            <div className="p-3.5 rounded-xl bg-[var(--sk-accent-soft)]/35 border border-[var(--sk-accent)]/40">
              <p className="text-[11px] text-[var(--sk-muted)]">Date obtenue</p>
              <p className="text-base font-bold capitalize text-[var(--sk-accent)]">
                {formatDateFr(shiftedDateIso)}
              </p>
            </div>
          </div>

          {/* Duration Adder */}
          <div className="md:col-span-2 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Additionneur d’heures &amp; minutes</h2>
              <span className="font-mono-tabular text-lg font-bold text-[var(--sk-accent)]">
                Total : {totalDurH} h {String(totalDurM).padStart(2, '0')} min{' '}
                <span className="text-xs font-normal text-[var(--sk-muted)]">
                  ({formatFrenchNumber(totalDurationMinutes / 60, 2)} h décimales)
                </span>
              </span>
            </div>

            <div className="space-y-2">
              {durations.map((d) => (
                <div key={d.id} className="grid grid-cols-12 gap-2 items-center text-xs">
                  <input
                    type="text"
                    value={d.label}
                    onChange={(e) =>
                      setDurations((prev) =>
                        prev.map((x) => (x.id === d.id ? { ...x, label: e.target.value } : x)),
                      )
                    }
                    placeholder="Libellé…"
                    className="col-span-5 h-9 px-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                  />
                  <div className="col-span-3 flex items-center gap-1">
                    <input
                      type="number"
                      min={0}
                      value={d.hours}
                      onChange={(e) =>
                        setDurations((prev) =>
                          prev.map((x) => (x.id === d.id ? { ...x, hours: e.target.value } : x)),
                        )
                      }
                      className="w-full h-9 px-2 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] font-mono-tabular text-right"
                    />
                    <span className="text-[var(--sk-muted)]">h</span>
                  </div>
                  <div className="col-span-3 flex items-center gap-1">
                    <input
                      type="number"
                      min={0}
                      value={d.minutes}
                      onChange={(e) =>
                        setDurations((prev) =>
                          prev.map((x) => (x.id === d.id ? { ...x, minutes: e.target.value } : x)),
                        )
                      }
                      className="w-full h-9 px-2 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] font-mono-tabular text-right"
                    />
                    <span className="text-[var(--sk-muted)]">min</span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setDurations((prev) =>
                        prev.length > 1 ? prev.filter((x) => x.id !== d.id) : prev,
                      )
                    }
                    aria-label="Supprimer cette durée"
                    className="col-span-1 h-9 flex items-center justify-center text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() =>
                setDurations((prev) => [
                  ...prev,
                  { id: `dur-${Date.now()}`, label: 'Nouvelle étape', hours: '0', minutes: '30' },
                ])
              }
              className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg border border-[var(--sk-border)] text-xs hover:border-[var(--sk-accent)] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Ajouter une durée</span>
            </button>
          </div>
        </div>
      )}

      {/* 4. TRIP COST & BILL SPLIT */}
      {tab === 'trip' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Fuel & Toll Trip Cost */}
          <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Coût d’un trajet voiture</h2>
              <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={tripRoundTrip}
                  onChange={(e) => setTripRoundTrip(e.target.checked)}
                  className="accent-[var(--sk-accent)]"
                />
                <span>Aller-retour</span>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-[var(--sk-muted)] font-semibold">Distance aller (km)</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={tripKm}
                  onChange={(e) => setTripKm(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] font-mono-tabular"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--sk-muted)] font-semibold">Conso (L / 100 km)</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={tripCons}
                  onChange={(e) => setTripCons(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] font-mono-tabular"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--sk-muted)] font-semibold">Prix carburant (€/L)</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={tripFuelPrice}
                  onChange={(e) => setTripFuelPrice(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] font-mono-tabular"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--sk-muted)] font-semibold">Péage aller (€)</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={tripToll}
                  onChange={(e) => setTripToll(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] font-mono-tabular"
                />
              </label>
              <label className="col-span-2 space-y-1">
                <span className="text-[var(--sk-muted)] font-semibold">
                  Nombre de personnes à bord
                </span>
                <input
                  type="number"
                  min={1}
                  value={tripPassengers}
                  onChange={(e) => setTripPassengers(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] font-mono-tabular"
                />
              </label>
            </div>

            <div className="p-3.5 rounded-xl bg-[var(--sk-accent-soft)]/35 border border-[var(--sk-accent)]/40 space-y-1 font-mono-tabular">
              <div className="flex justify-between text-xs text-[var(--sk-muted)]">
                <span>
                  Carburant ({formatFrenchNumber(totalLiters, 1)} L sur {formatFrenchNumber(totalKm, 0)}{' '}
                  km)
                </span>
                <span>{formatCurrencyFr(fuelCost)} €</span>
              </div>
              <div className="flex justify-between text-xs text-[var(--sk-muted)]">
                <span>Péages</span>
                <span>{formatCurrencyFr(tollCost)} €</span>
              </div>
              <div className="pt-1.5 border-t border-[var(--sk-border)] flex items-baseline justify-between">
                <span className="text-xs font-sans font-semibold text-[var(--sk-ink)]">
                  Total ({formatCurrencyFr(tripTotal)} €)
                </span>
                <span className="text-lg font-bold text-[var(--sk-accent)]">
                  {formatCurrencyFr(tripPerPerson)} € / pers.
                </span>
              </div>
            </div>
          </div>

          {/* Bill Split */}
          <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-4">
            <h2 className="text-sm font-semibold">Partage d’addition / dépenses</h2>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="col-span-2 space-y-1">
                <span className="text-[var(--sk-muted)] font-semibold">Montant total (€)</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={billTotal}
                  onChange={(e) => setBillTotal(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] font-mono-tabular text-base"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--sk-muted)] font-semibold">Pourboire (%)</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={billTipPct}
                  onChange={(e) => setBillTipPct(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] font-mono-tabular"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--sk-muted)] font-semibold">Nombre de parts</span>
                <input
                  type="number"
                  min={1}
                  value={billPeople}
                  onChange={(e) => setBillPeople(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] font-mono-tabular"
                />
              </label>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {['0', '5', '10', '15'].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setBillTipPct(t)}
                  className={`px-2.5 py-1 rounded-md border text-[11px] font-mono-tabular cursor-pointer ${
                    billTipPct === t
                      ? 'border-[var(--sk-accent)] bg-[var(--sk-accent-soft)] text-[var(--sk-accent)] font-semibold'
                      : 'border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-muted)]'
                  }`}
                >
                  Pourboire {t} %
                </button>
              ))}
            </div>

            <div className="p-3.5 rounded-xl bg-[var(--sk-accent-soft)]/35 border border-[var(--sk-accent)]/40 flex items-center justify-between font-mono-tabular">
              <div>
                <p className="text-[11px] text-[var(--sk-muted)] font-sans">
                  Total avec pourboire : {formatCurrencyFr(billGrand)} €
                </p>
                <p className="text-xl font-bold text-[var(--sk-accent)]">
                  {formatCurrencyFr(billPerPerson)} € / personne
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onSaveMemo({
                    title: `Partage ${formatCurrencyFr(billGrand)} € (${billPeopleNum} pers.)`,
                    summary: `Addition ${formatCurrencyFr(billBaseNum)} € + ${billTipPct}% pourboire = ${formatCurrencyFr(billPerPerson)} € par personne`,
                    resultText: `${formatCurrencyFr(billPerPerson)} €`,
                    toolTab: 'trip',
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] text-xs font-sans hover:border-[var(--sk-accent)] cursor-pointer"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>Mémo</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
