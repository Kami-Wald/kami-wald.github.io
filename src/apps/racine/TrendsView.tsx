import { useMemo, useState } from 'react';
import { Plus, Sparkles, Trash2 } from 'lucide-react';
import {
  computeCorrelations,
  formatShortFrDate,
  offsetDateIso,
  todayIso,
} from './storage';
import {
  VITAL_LABELS,
  type RacineProfile,
  type VitalEntry,
  type VitalType,
} from './types';

interface TrendsViewProps {
  profile: RacineProfile;
  discreet: boolean;
  onUpdateProfile: (updater: (prev: RacineProfile) => RacineProfile) => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

const TIMEFRAMES = [
  { id: 7, label: '7 j' },
  { id: 30, label: '30 j' },
  { id: 90, label: '3 mois' },
  { id: 365, label: '1 an' },
] as const;

/** Crisp SVG line chart for vitals (supports single series or dual systolic/diastolic) */
function VitalsChart({
  data,
  unit,
  isBloodPressure,
}: {
  data: VitalEntry[];
  unit: string;
  isBloodPressure: boolean;
}) {
  if (data.length === 0) {
    return (
      <div className="h-52 flex items-center justify-center text-xs text-[var(--sk-muted)]">
        Aucune mesure sur cette période. Ajoute une mesure ci-dessous pour tracer la courbe.
      </div>
    );
  }

  const w = 680;
  const h = 210;
  const padL = 44;
  const padR = 20;
  const padT = 18;
  const padB = 30;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;

  const allVals = isBloodPressure
    ? data.flatMap((d) => [d.value, ...(d.secondaryValue ? [d.secondaryValue] : [])])
    : data.map((d) => d.value);
  const rawMin = Math.min(...allVals);
  const rawMax = Math.max(...allVals);
  const padVal = Math.max((rawMax - rawMin) * 0.15, isBloodPressure ? 8 : 0.5);
  const minVal = rawMin - padVal;
  const maxVal = rawMax + padVal;
  const span = maxVal - minVal || 1;

  const xAt = (idx: number) =>
    data.length === 1 ? padL + innerW / 2 : padL + (idx / (data.length - 1)) * innerW;
  const yAt = (val: number) => padT + innerH - ((val - minVal) / span) * innerH;

  const primaryPath = data
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(d.value).toFixed(1)}`)
    .join(' ');
  const areaPath =
    data.length > 1
      ? `${primaryPath} L ${xAt(data.length - 1).toFixed(1)} ${(padT + innerH).toFixed(1)} L ${xAt(0).toFixed(1)} ${(padT + innerH).toFixed(1)} Z`
      : '';

  const secondaryPoints = isBloodPressure
    ? data
        .map((d, i) => (d.secondaryValue !== undefined ? { i, val: d.secondaryValue } : null))
        .filter((x): x is { i: number; val: number } => x !== null)
    : [];
  const secondaryPath = secondaryPoints
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${xAt(p.i).toFixed(1)} ${yAt(p.val).toFixed(1)}`)
    .join(' ');

  const gridTicks = 4;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-56 overflow-visible">
      <defs>
        <linearGradient id="racine-chart-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#4F7E68" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#4F7E68" stopOpacity="0.0" />
        </linearGradient>
      </defs>

      {Array.from({ length: gridTicks + 1 }).map((_, idx) => {
        const y = padT + (idx / gridTicks) * innerH;
        const val = maxVal - (idx / gridTicks) * span;
        return (
          <g key={idx}>
            <line
              x1={padL}
              x2={w - padR}
              y1={y}
              y2={y}
              stroke="var(--sk-border)"
              strokeDasharray="2 3"
            />
            <text
              x={padL - 8}
              y={y + 3}
              textAnchor="end"
              fontSize="10"
              fill="var(--sk-muted)"
              className="font-mono-tabular"
            >
              {val.toFixed(isBloodPressure ? 0 : 1)}
            </text>
          </g>
        );
      })}

      {areaPath && <path d={areaPath} fill="url(#racine-chart-grad)" />}
      {data.length > 1 && (
        <path
          d={primaryPath}
          fill="none"
          stroke="#4F7E68"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {secondaryPath && secondaryPoints.length > 1 && (
        <path
          d={secondaryPath}
          fill="none"
          stroke="#7E9E8E"
          strokeWidth="1.8"
          strokeDasharray="4 3"
          strokeLinecap="round"
        />
      )}

      {data.map((d, i) => {
        const cx = xAt(i);
        const cy = yAt(d.value);
        const showLabel =
          data.length <= 8 || i === 0 || i === data.length - 1 || i % Math.ceil(data.length / 6) === 0;
        return (
          <g key={d.id}>
            <circle cx={cx} cy={cy} r="4" fill="#4F7E68" stroke="var(--sk-surface)" strokeWidth="1.5">
              <title>
                {formatShortFrDate(d.date)} :{' '}
                {isBloodPressure ? `${d.value}/${d.secondaryValue ?? '—'} ${unit}` : `${d.value} ${unit}`}
              </title>
            </circle>
            {isBloodPressure && d.secondaryValue !== undefined && (
              <circle
                cx={cx}
                cy={yAt(d.secondaryValue)}
                r="3.2"
                fill="#7E9E8E"
                stroke="var(--sk-surface)"
                strokeWidth="1.5"
              />
            )}
            {showLabel && (
              <text
                x={cx}
                y={h - 8}
                textAnchor="middle"
                fontSize="10"
                fill="var(--sk-muted)"
                className="font-mono-tabular"
              >
                {formatShortFrDate(d.date)}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

export function TrendsView({
  profile,
  discreet,
  onUpdateProfile,
  onNotify,
}: TrendsViewProps) {
  const enabledVitalTypes = useMemo<VitalType[]>(() => {
    const list: VitalType[] = [];
    if (profile.modules.bloodPressure) list.push('blood_pressure');
    if (profile.modules.weight) list.push('weight');
    if (profile.modules.temperature) list.push('temperature');
    if (profile.modules.glycemia) list.push('glycemia');
    list.push('heart_rate', 'custom');
    return list;
  }, [profile.modules]);

  const [selectedVital, setSelectedVital] = useState<VitalType>(enabledVitalTypes[0] ?? 'weight');
  const [daysWindow, setDaysWindow] = useState<number>(30);

  // Quick add vital state
  const [vitalDate, setVitalDate] = useState(todayIso());
  const [vitalTime, setVitalTime] = useState('');
  const [val1, setVal1] = useState('');
  const [val2, setVal2] = useState('');
  const [pulse, setPulse] = useState('');
  const [customLabel, setCustomLabel] = useState('');
  const [customUnit, setCustomUnit] = useState('');
  const [vitalNote, setVitalNote] = useState('');

  // Correlations filter
  const [corrWindow, setCorrWindow] = useState<number | null>(90);
  const [corrSymptom, setCorrSymptom] = useState<string>('');

  const blurClass = discreet ? 'blur-md select-none transition-[filter] duration-150' : '';

  const activeVitalType = enabledVitalTypes.includes(selectedVital)
    ? selectedVital
    : enabledVitalTypes[0];

  const scopedVitals = useMemo(() => {
    const cutoff = offsetDateIso(-daysWindow);
    return profile.vitals
      .filter((v) => v.type === activeVitalType && v.date >= cutoff)
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [profile.vitals, activeVitalType, daysWindow]);

  const stats = useMemo(() => {
    if (scopedVitals.length === 0) return null;
    const vals = scopedVitals.map((v) => v.value);
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const secVals = scopedVitals
      .map((v) => v.secondaryValue)
      .filter((v): v is number => v !== undefined);
    const secAvg = secVals.length > 0 ? secVals.reduce((a, b) => a + b, 0) / secVals.length : null;
    return { avg, min, max, secAvg };
  }, [scopedVitals]);

  const loggedSymptoms = useMemo(() => {
    const set = new Set<string>();
    for (const e of profile.entries) {
      for (const s of e.symptoms) set.add(s.name);
    }
    return Array.from(set).sort();
  }, [profile.entries]);

  const correlations = useMemo(
    () => computeCorrelations(profile.entries, corrWindow, corrSymptom || undefined),
    [profile.entries, corrWindow, corrSymptom],
  );

  const handleAddVital = () => {
    const numeric = Number(val1.replace(',', '.'));
    if (!Number.isFinite(numeric) || numeric <= 0) {
      onNotify('Saisis une valeur numérique valide.', 'error');
      return;
    }
    const secNumeric = val2.trim() ? Number(val2.replace(',', '.')) : undefined;
    const pulseNumeric = pulse.trim() ? Number(pulse) : undefined;

    const entry: VitalEntry = {
      id: `vit-${Date.now()}`,
      date: vitalDate || todayIso(),
      time: vitalTime || undefined,
      type: activeVitalType,
      customLabel: activeVitalType === 'custom' ? customLabel.trim() || 'Mesure' : undefined,
      value: numeric,
      secondaryValue:
        activeVitalType === 'blood_pressure' && secNumeric && Number.isFinite(secNumeric)
          ? secNumeric
          : undefined,
      pulse:
        activeVitalType === 'blood_pressure' && pulseNumeric && Number.isFinite(pulseNumeric)
          ? pulseNumeric
          : undefined,
      unit:
        activeVitalType === 'custom'
          ? customUnit.trim()
          : VITAL_LABELS[activeVitalType].unit,
      note: vitalNote.trim() || undefined,
    };

    onUpdateProfile((prev) => ({ ...prev, vitals: [...prev.vitals, entry] }));
    setVal1('');
    setVal2('');
    setPulse('');
    setVitalNote('');
    onNotify('Mesure enregistrée.', 'success');
  };

  const deleteVital = (id: string) => {
    onUpdateProfile((prev) => ({ ...prev, vitals: prev.vitals.filter((v) => v.id !== id) }));
  };

  return (
    <div className="space-y-6">
      {/* Section 1: Constantes & Courbes */}
      <section className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 md:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold tracking-tight">
              Constantes &amp; évolutions
            </h2>
            <p className="text-xs text-[var(--sk-muted)]">
              Suivi sobre et lisible dans le temps, adapté aux modules actifs.
            </p>
          </div>

          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--sk-surface-muted)]">
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf.id}
                type="button"
                onClick={() => setDaysWindow(tf.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  daysWindow === tf.id
                    ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] shadow-xs'
                    : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                }`}
              >
                {tf.label}
              </button>
            ))}
          </div>
        </div>

        {/* Vital selector tabs */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--sk-border)] pb-3">
          {enabledVitalTypes.map((vt) => (
            <button
              key={vt}
              type="button"
              onClick={() => setSelectedVital(vt)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                activeVitalType === vt
                  ? 'bg-[var(--sk-accent)] text-white border-[var(--sk-accent)]'
                  : 'border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)] hover:border-[var(--sk-accent)]'
              }`}
            >
              {VITAL_LABELS[vt].label}
            </button>
          ))}
        </div>

        {/* Stats summary line + Chart */}
        <div className={blurClass}>
          {stats && (
            <div className="flex flex-wrap items-center gap-6 text-xs pb-3 font-mono-tabular">
              <div>
                <span className="text-[var(--sk-muted)]">Moyenne : </span>
                <span className="font-semibold text-[var(--sk-ink)]">
                  {activeVitalType === 'blood_pressure'
                    ? `${Math.round(stats.avg)}/${stats.secAvg ? Math.round(stats.secAvg) : '—'} mmHg`
                    : `${stats.avg.toFixed(1).replace('.', ',')} ${VITAL_LABELS[activeVitalType].unit}`}
                </span>
              </div>
              <div>
                <span className="text-[var(--sk-muted)]">Min : </span>
                <span className="font-medium text-[var(--sk-ink)]">
                  {stats.min.toFixed(activeVitalType === 'blood_pressure' ? 0 : 1)}
                </span>
              </div>
              <div>
                <span className="text-[var(--sk-muted)]">Max : </span>
                <span className="font-medium text-[var(--sk-ink)]">
                  {stats.max.toFixed(activeVitalType === 'blood_pressure' ? 0 : 1)}
                </span>
              </div>
              <div className="text-[var(--sk-muted)]">{scopedVitals.length} mesure(s)</div>
            </div>
          )}

          <VitalsChart
            data={scopedVitals}
            unit={VITAL_LABELS[activeVitalType].unit}
            isBloodPressure={activeVitalType === 'blood_pressure'}
          />
        </div>

        {/* Quick add form */}
        <div className="pt-4 border-t border-[var(--sk-border)] space-y-3">
          <p className="text-xs font-medium text-[var(--sk-ink)]">
            Nouvelle mesure · {VITAL_LABELS[activeVitalType].label}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <input
              type="date"
              aria-label="Date de mesure"
              value={vitalDate}
              onChange={(e) => setVitalDate(e.target.value)}
              className="sm:col-span-2 h-9 px-2.5 text-xs font-mono-tabular rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
            />
            {activeVitalType === 'custom' && (
              <>
                <input
                  type="text"
                  value={customLabel}
                  onChange={(e) => setCustomLabel(e.target.value)}
                  placeholder="Nom (ex. Saturation O2)"
                  className="sm:col-span-3 h-9 px-2.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                />
                <input
                  type="text"
                  value={customUnit}
                  onChange={(e) => setCustomUnit(e.target.value)}
                  placeholder="Unité (%)"
                  className="sm:col-span-1 h-9 px-2 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                />
              </>
            )}
            <input
              type="text"
              inputMode="decimal"
              value={val1}
              onChange={(e) => setVal1(e.target.value)}
              placeholder={
                activeVitalType === 'blood_pressure'
                  ? 'Systolique (ex. 120)'
                  : `Valeur (${VITAL_LABELS[activeVitalType].unit || 'nombre'})`
              }
              className="sm:col-span-2 h-9 px-2.5 text-xs font-mono-tabular rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
            />
            {activeVitalType === 'blood_pressure' && (
              <>
                <input
                  type="text"
                  inputMode="decimal"
                  value={val2}
                  onChange={(e) => setVal2(e.target.value)}
                  placeholder="Diastolique (ex. 78)"
                  className="sm:col-span-2 h-9 px-2.5 text-xs font-mono-tabular rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  value={pulse}
                  onChange={(e) => setPulse(e.target.value)}
                  placeholder="Pouls (bpm)"
                  className="sm:col-span-2 h-9 px-2.5 text-xs font-mono-tabular rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                />
              </>
            )}
            <input
              type="time"
              aria-label="Heure"
              value={vitalTime}
              onChange={(e) => setVitalTime(e.target.value)}
              className="sm:col-span-2 h-9 px-2.5 text-xs font-mono-tabular rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
            />
            <input
              type="text"
              value={vitalNote}
              onChange={(e) => setVitalNote(e.target.value)}
              placeholder="Note (au repos…)"
              className="sm:col-span-2 h-9 px-2.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
            />
            <button
              type="button"
              onClick={handleAddVital}
              className="sm:col-span-2 h-9 px-3 inline-flex items-center justify-center gap-1 text-xs font-medium rounded-lg bg-[var(--sk-accent)] text-white hover:bg-[var(--sk-accent-hover)] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Ajouter</span>
            </button>
          </div>
        </div>

        {/* Recent measurements table */}
        {scopedVitals.length > 0 && (
          <div className={`pt-2 overflow-x-auto ${blurClass}`}>
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--sk-border)] text-[var(--sk-muted)]">
                  <th className="text-left font-medium py-2">Date</th>
                  <th className="text-left font-medium py-2">Mesure</th>
                  <th className="text-left font-medium py-2">Note</th>
                  <th className="text-right font-medium py-2">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sk-border)]">
                {[...scopedVitals].reverse().slice(0, 10).map((v) => (
                  <tr key={v.id}>
                    <td className="py-2 font-mono-tabular text-[var(--sk-muted)]">
                      {formatShortFrDate(v.date)}
                      {v.time ? ` · ${v.time}` : ''}
                    </td>
                    <td className="py-2 font-mono-tabular font-semibold text-[var(--sk-ink)]">
                      {v.type === 'blood_pressure'
                        ? `${v.value}/${v.secondaryValue ?? '—'} ${v.unit}${v.pulse ? ` · ${v.pulse} bpm` : ''}`
                        : `${v.customLabel ? `${v.customLabel} : ` : ''}${v.value} ${v.unit}`}
                    </td>
                    <td className="py-2 text-[var(--sk-muted)]">{v.note || '—'}</td>
                    <td className="py-2 text-right">
                      <button
                        type="button"
                        onClick={() => deleteVital(v.id)}
                        aria-label="Supprimer cette mesure"
                        className="p-1 text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Section 2: Détecteur doux de corrélations (100 % local, façon Bearable) */}
      <section className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 md:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="font-display text-lg font-semibold tracking-tight inline-flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--sk-accent)]" />
              <span>Détecteur doux de corrélations (100 % local)</span>
            </h2>
            <p className="text-xs text-[var(--sk-muted)]">
              Croise automatiquement tes symptômes avec tes facteurs du jour (y compris sommeil
              &lt; 6 h et cycle) pour repérer des pistes personnelles. Ne remplace pas un avis
              médical.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filtrer par symptôme"
              value={corrSymptom}
              onChange={(e) => setCorrSymptom(e.target.value)}
              className="h-8 px-2.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
            >
              <option value="">Tous les symptômes</option>
              {loggedSymptoms.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--sk-surface-muted)]">
              {(
                [
                  { label: '30 j', val: 30 },
                  { label: '90 j', val: 90 },
                  { label: 'Tout', val: null },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => setCorrWindow(opt.val)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    corrWindow === opt.val
                      ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] shadow-xs'
                      : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className={blurClass}>
          {correlations.length === 0 ? (
            <div className="rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] p-6 text-center text-xs text-[var(--sk-muted)]">
              Pas encore assez de jours contrastés sur cette période pour dégager une tendance
              nette. Continue à noter tes facteurs et symptômes dans le Journal du jour.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {correlations.slice(0, 8).map((c) => (
                <div
                  key={`${c.symptom}-${c.factor}`}
                  className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-bg)] p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[var(--sk-ink)]">{c.symptom}</p>
                      <p className="text-xs text-[var(--sk-accent)] font-medium">
                        associé à « {c.factor} »
                      </p>
                    </div>
                    <span className="text-sm font-semibold font-mono-tabular text-[var(--sk-accent)] shrink-0">
                      +{c.deltaPercent} %
                    </span>
                  </div>

                  {/* Clean horizontal comparison bar */}
                  <div className="space-y-1.5 text-[11px] font-mono-tabular">
                    <div className="flex items-center justify-between text-[var(--sk-ink)]">
                      <span>Avec ce facteur ({c.symptomOnFactorDays}/{c.daysWithFactor} j.)</span>
                      <span>{c.rateWithFactor} %</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--sk-surface-muted)] overflow-hidden">
                      <div
                        className="h-full bg-[var(--sk-accent)] rounded-full"
                        style={{ width: `${c.rateWithFactor}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[var(--sk-muted)]">
                      <span>Sans ce facteur</span>
                      <span>
                        {c.rateWithoutFactor} % · Intensité moy. {c.avgIntensityWithFactor}/5
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
