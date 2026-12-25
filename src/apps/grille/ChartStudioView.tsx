import { useMemo, useRef, useState } from 'react';
import {
  BarChart2,
  Download,
  LineChart as LineChartIcon,
  PieChart,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  colIndexToLetter,
  coordToKey,
  evaluateSheet,
  formatCellValue,
} from './formulaEngine';
import { makeGrilleId } from './storage';
import type { ChartType, Sheet, SheetChart } from './types';

interface ChartStudioViewProps {
  sheet: Sheet;
  onChangeSheet: (updater: (prev: Sheet) => Sheet) => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

const SERIES_COLORS = ['#7D3C5C', '#3B6E8C', '#4F7E68', '#C88A2E', '#6C5494', '#C2593F'];

interface ChartSeriesPoint {
  label: string;
  values: number[];
}

function extractChartSeries(
  sheet: Sheet,
  chart: SheetChart,
): { points: ChartSeriesPoint[]; seriesNames: string[] } {
  const evaluated = evaluateSheet(sheet);
  const startRow = sheet.frozenHeader ? 1 : 0;

  const seriesNames = chart.valueCols.map((col) => {
    const header = sheet.cells[coordToKey(0, col)]?.raw.trim();
    return header || `Colonne ${colIndexToLetter(col)}`;
  });

  const points: ChartSeriesPoint[] = [];

  for (let r = startRow; r < sheet.rowCount; r += 1) {
    const labelKey = coordToKey(r, chart.labelCol);
    const labelRaw = (evaluated.get(labelKey)?.display ?? '').trim();
    if (!labelRaw) continue;
    const upper = labelRaw.toUpperCase();
    // Skip summary rows so charts reflect individual items cleanly
    if (
      upper.startsWith('TOTAL') ||
      upper.startsWith('BILAN') ||
      upper.startsWith('MOYENNE') ||
      upper.startsWith('DÉJÀ') ||
      upper.startsWith('VALEUR TOTALE')
    ) {
      continue;
    }

    const vals = chart.valueCols.map((col) => {
      const ev = evaluated.get(coordToKey(r, col));
      return ev?.numericValue ?? 0;
    });

    if (vals.some((v) => v !== 0)) {
      points.push({ label: labelRaw, values: vals });
    }
  }

  return { points: points.slice(0, 16), seriesNames };
}

function ChartCard({
  chart,
  sheet,
  colOptions,
  onUpdate,
  onDelete,
  onNotify,
}: {
  chart: SheetChart;
  sheet: Sheet;
  colOptions: { col: number; label: string }[];
  onUpdate: (updated: SheetChart) => void;
  onDelete: () => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const { points, seriesNames } = useMemo(() => extractChartSeries(sheet, chart), [sheet, chart]);

  const valueFormat = useMemo(() => {
    const firstCol = chart.valueCols[0];
    if (firstCol === undefined) return 'auto' as const;
    return sheet.cells[coordToKey(1, firstCol)]?.format ?? 'auto';
  }, [sheet, chart.valueCols]);

  const handleExportPng = () => {
    const svg = svgRef.current;
    if (!svg) return;
    const serializer = new XMLSerializer();
    const svgStr = serializer.serializeToString(svg);
    const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const svgUrl = URL.createObjectURL(svgBlob);

    const img = new Image();
    img.onload = () => {
      const scale = 2;
      const w = 720;
      const h = 380;
      const canvas = document.createElement('canvas');
      canvas.width = w * scale;
      canvas.height = h * scale;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(svgUrl);
        return;
      }
      ctx.scale(scale, scale);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(svgUrl);

      canvas.toBlob((pngBlob) => {
        if (!pngBlob) return;
        const dlUrl = URL.createObjectURL(pngBlob);
        const a = document.createElement('a');
        a.href = dlUrl;
        const slug = (chart.title || 'graphique')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '');
        a.download = `${slug || 'graphique'}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(dlUrl), 1500);
        onNotify('Graphique exporté en PNG.', 'success');
      }, 'image/png');
    };
    img.onerror = () => {
      URL.revokeObjectURL(svgUrl);
      onNotify('Impossible d’exporter ce graphique en PNG.', 'error');
    };
    img.src = svgUrl;
  };

  const maxVal = useMemo(() => {
    let m = 0;
    points.forEach((p) =>
      p.values.forEach((v) => {
        m = Math.max(m, Math.abs(v));
      }),
    );
    return m || 1;
  }, [points]);

  const donutTotal = useMemo(
    () => points.reduce((sum, p) => sum + Math.max(0, p.values[0] ?? 0), 0),
    [points],
  );

  return (
    <section className="rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-4">
      {/* Header & config */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <input
          type="text"
          value={chart.title}
          onChange={(e) => onUpdate({ ...chart, title: e.target.value })}
          placeholder="Titre du graphique…"
          className="text-base font-semibold text-[var(--sk-ink)] bg-transparent focus:outline-none border-b border-transparent focus:border-[#7D3C5C] pb-0.5 min-w-[200px] flex-1"
        />

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex items-center p-0.5 rounded-lg bg-[var(--sk-surface-muted)]">
            {(
              [
                { id: 'bar', label: 'Barres', icon: BarChart2 },
                { id: 'line', label: 'Courbe', icon: LineChartIcon },
                { id: 'donut', label: 'Anneau', icon: PieChart },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => onUpdate({ ...chart, type: id as ChartType })}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  chart.type === id
                    ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] shadow-xs'
                    : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportPng}
            disabled={points.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] text-xs font-medium text-[var(--sk-ink)] disabled:opacity-40 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>PNG</span>
          </button>

          <button
            type="button"
            onClick={onDelete}
            title="Supprimer ce graphique"
            aria-label="Supprimer ce graphique"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Column selectors */}
      <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--sk-muted)] pb-3 border-b border-[var(--sk-border)]">
        <label className="inline-flex items-center gap-2">
          <span>Étiquettes :</span>
          <select
            value={chart.labelCol}
            onChange={(e) => onUpdate({ ...chart, labelCol: Number(e.target.value) })}
            className="h-7 px-2 rounded-md border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)] font-medium"
          >
            {colOptions.map((opt) => (
              <option key={opt.col} value={opt.col}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <div className="flex flex-wrap items-center gap-2">
          <span>Valeurs :</span>
          {colOptions
            .filter((opt) => opt.col !== chart.labelCol)
            .slice(0, 7)
            .map((opt) => {
              const active = chart.valueCols.includes(opt.col);
              return (
                <button
                  key={opt.col}
                  type="button"
                  onClick={() => {
                    const next = active
                      ? chart.valueCols.filter((c) => c !== opt.col)
                      : chart.type === 'donut'
                        ? [opt.col]
                        : [...chart.valueCols, opt.col].slice(-2);
                    if (next.length > 0) onUpdate({ ...chart, valueCols: next });
                  }}
                  className={`px-2 py-1 rounded-md border text-xs transition-colors cursor-pointer ${
                    active
                      ? 'border-[#7D3C5C] bg-[#7D3C5C]/12 text-[#7D3C5C] dark:text-[#DF9EBE] font-medium'
                      : 'border-[var(--sk-border)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
        </div>
      </div>

      {/* SVG Visualization */}
      {points.length === 0 ? (
        <div className="py-12 text-center text-xs text-[var(--sk-muted)]">
          Aucune donnée numérique trouvée pour ces colonnes. Choisissez une colonne d’étiquettes et une colonne de valeurs ci-dessus.
        </div>
      ) : (
        <div className="space-y-3">
          <div className="w-full overflow-x-auto">
            <svg
              ref={svgRef}
              viewBox="0 0 720 360"
              xmlns="http://www.w3.org/2000/svg"
              className="w-full max-w-3xl mx-auto h-auto"
            >
              {/* Title inside SVG so PNG export includes it cleanly */}
              <text
                x="24"
                y="26"
                fill="currentColor"
                fontSize="14"
                fontWeight="600"
                fontFamily="sans-serif"
              >
                {chart.title}
              </text>

              {chart.type === 'bar' && (() => {
                const left = 64;
                const right = 24;
                const top = 48;
                const bottom = 78;
                const plotW = 720 - left - right;
                const plotH = 360 - top - bottom;
                const groupW = plotW / points.length;
                const seriesCount = chart.valueCols.length;
                const barW = Math.min(44, Math.max(10, (groupW * 0.68) / seriesCount));

                return (
                  <g>
                    {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                      const y = top + plotH * (1 - ratio);
                      const tickVal = maxVal * ratio;
                      return (
                        <g key={ratio}>
                          <line
                            x1={left}
                            y1={y}
                            x2={720 - right}
                            y2={y}
                            stroke="currentColor"
                            strokeOpacity="0.1"
                          />
                          <text
                            x={left - 8}
                            y={y + 4}
                            textAnchor="end"
                            fontSize="10"
                            fill="currentColor"
                            opacity="0.6"
                            fontFamily="monospace"
                          >
                            {Math.round(tickVal)}
                          </text>
                        </g>
                      );
                    })}

                    {points.map((pt, idx) => {
                      const cx = left + idx * groupW + groupW / 2;
                      const totalBarsW = barW * seriesCount + (seriesCount - 1) * 4;
                      const startX = cx - totalBarsW / 2;
                      const shortLabel =
                        pt.label.length > 13 ? `${pt.label.slice(0, 12)}…` : pt.label;

                      return (
                        <g
                          key={pt.label + idx}
                          onMouseEnter={() => setHoveredIdx(idx)}
                          onMouseLeave={() => setHoveredIdx(null)}
                          className="cursor-pointer"
                        >
                          {pt.values.map((val, sIdx) => {
                            const h = Math.max(2, (Math.abs(val) / maxVal) * plotH);
                            const x = startX + sIdx * (barW + 4);
                            const y = top + plotH - h;
                            return (
                              <rect
                                key={sIdx}
                                x={x}
                                y={y}
                                width={barW}
                                height={h}
                                rx="4"
                                fill={SERIES_COLORS[sIdx % SERIES_COLORS.length]}
                                opacity={hoveredIdx === null || hoveredIdx === idx ? 0.92 : 0.45}
                              />
                            );
                          })}
                          <text
                            x={cx}
                            y={top + plotH + 18}
                            textAnchor="middle"
                            fontSize="10.5"
                            fill="currentColor"
                            opacity="0.75"
                            fontFamily="sans-serif"
                          >
                            {shortLabel}
                          </text>
                        </g>
                      );
                    })}
                  </g>
                );
              })()}

              {chart.type === 'line' && (() => {
                const left = 64;
                const right = 28;
                const top = 48;
                const bottom = 74;
                const plotW = 720 - left - right;
                const plotH = 360 - top - bottom;
                const stepX = points.length > 1 ? plotW / (points.length - 1) : plotW / 2;

                return (
                  <g>
                    {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                      const y = top + plotH * (1 - ratio);
                      return (
                        <g key={ratio}>
                          <line
                            x1={left}
                            y1={y}
                            x2={720 - right}
                            y2={y}
                            stroke="currentColor"
                            strokeOpacity="0.1"
                          />
                          <text
                            x={left - 8}
                            y={y + 4}
                            textAnchor="end"
                            fontSize="10"
                            fill="currentColor"
                            opacity="0.6"
                            fontFamily="monospace"
                          >
                            {Math.round(maxVal * ratio)}
                          </text>
                        </g>
                      );
                    })}

                    {chart.valueCols.map((_, sIdx) => {
                      const coords = points.map((pt, idx) => {
                        const x = points.length > 1 ? left + idx * stepX : left + plotW / 2;
                        const y = top + plotH - (Math.max(0, pt.values[sIdx] ?? 0) / maxVal) * plotH;
                        return { x, y, val: pt.values[sIdx] ?? 0 };
                      });
                      const pathD = coords
                        .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`)
                        .join(' ');
                      const color = SERIES_COLORS[sIdx % SERIES_COLORS.length];

                      return (
                        <g key={sIdx}>
                          <path
                            d={pathD}
                            fill="none"
                            stroke={color}
                            strokeWidth="2.8"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                          {coords.map((c, idx) => (
                            <circle
                              key={idx}
                              cx={c.x}
                              cy={c.y}
                              r={hoveredIdx === idx ? 6 : 4.5}
                              fill={color}
                              stroke="#FFFFFF"
                              strokeWidth="2"
                              onMouseEnter={() => setHoveredIdx(idx)}
                              onMouseLeave={() => setHoveredIdx(null)}
                              className="cursor-pointer"
                            />
                          ))}
                        </g>
                      );
                    })}

                    {points.map((pt, idx) => {
                      const x = points.length > 1 ? left + idx * stepX : left + plotW / 2;
                      const shortLabel =
                        pt.label.length > 12 ? `${pt.label.slice(0, 11)}…` : pt.label;
                      return (
                        <text
                          key={idx}
                          x={x}
                          y={top + plotH + 20}
                          textAnchor="middle"
                          fontSize="10.5"
                          fill="currentColor"
                          opacity="0.75"
                          fontFamily="sans-serif"
                        >
                          {shortLabel}
                        </text>
                      );
                    })}
                  </g>
                );
              })()}

              {chart.type === 'donut' && (() => {
                const cx = 210;
                const cy = 195;
                const r = 104;
                const circumference = 2 * Math.PI * r;
                let cumulative = 0;

                return (
                  <g>
                    {points.map((pt, idx) => {
                      const val = Math.max(0, pt.values[0] ?? 0);
                      const frac = donutTotal > 0 ? val / donutTotal : 0;
                      const dash = frac * circumference;
                      const offset = -cumulative * circumference;
                      cumulative += frac;
                      const color = SERIES_COLORS[idx % SERIES_COLORS.length];

                      return (
                        <circle
                          key={pt.label + idx}
                          cx={cx}
                          cy={cy}
                          r={r}
                          fill="none"
                          stroke={color}
                          strokeWidth={hoveredIdx === idx ? 36 : 30}
                          strokeDasharray={`${dash} ${circumference}`}
                          strokeDashoffset={offset}
                          transform={`rotate(-90 ${cx} ${cy})`}
                          opacity={hoveredIdx === null || hoveredIdx === idx ? 0.95 : 0.45}
                          onMouseEnter={() => setHoveredIdx(idx)}
                          onMouseLeave={() => setHoveredIdx(null)}
                          className="cursor-pointer transition-all"
                        />
                      );
                    })}

                    <text
                      x={cx}
                      y={cy - 4}
                      textAnchor="middle"
                      fontSize="11"
                      fill="currentColor"
                      opacity="0.6"
                      fontFamily="sans-serif"
                    >
                      Total
                    </text>
                    <text
                      x={cx}
                      y={cy + 16}
                      textAnchor="middle"
                      fontSize="15"
                      fontWeight="700"
                      fill="currentColor"
                      fontFamily="monospace"
                    >
                      {formatCellValue(donutTotal, valueFormat)}
                    </text>

                    {/* Right-side clean legend */}
                    {points.slice(0, 9).map((pt, idx) => {
                      const val = Math.max(0, pt.values[0] ?? 0);
                      const pct = donutTotal > 0 ? Math.round((val / donutTotal) * 100) : 0;
                      const y = 78 + idx * 28;
                      return (
                        <g
                          key={idx}
                          onMouseEnter={() => setHoveredIdx(idx)}
                          onMouseLeave={() => setHoveredIdx(null)}
                          className="cursor-pointer"
                        >
                          <rect
                            x={370}
                            y={y - 9}
                            width={10}
                            height={10}
                            rx={2}
                            fill={SERIES_COLORS[idx % SERIES_COLORS.length]}
                          />
                          <text
                            x={388}
                            y={y}
                            fontSize="11.5"
                            fill="currentColor"
                            fontFamily="sans-serif"
                          >
                            {pt.label.length > 22 ? `${pt.label.slice(0, 21)}…` : pt.label}
                          </text>
                          <text
                            x={700}
                            y={y}
                            textAnchor="end"
                            fontSize="11"
                            fill="currentColor"
                            opacity="0.7"
                            fontFamily="monospace"
                          >
                            {formatCellValue(val, valueFormat)} ({pct}%)
                          </text>
                        </g>
                      );
                    })}
                  </g>
                );
              })()}
            </svg>
          </div>

          {/* Interactive readout footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--sk-border)] text-xs text-[var(--sk-muted)]">
            <div className="flex flex-wrap items-center gap-3">
              {seriesNames.map((name, i) => (
                <span key={name + i} className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-xs"
                    style={{ backgroundColor: SERIES_COLORS[i % SERIES_COLORS.length] }}
                  />
                  <span>{name}</span>
                </span>
              ))}
            </div>

            {hoveredIdx !== null && points[hoveredIdx] ? (
              <span className="font-mono text-[var(--sk-ink)] font-medium tabular-nums">
                {points[hoveredIdx].label} :{' '}
                {points[hoveredIdx].values
                  .map((v) => formatCellValue(v, valueFormat))
                  .join(' / ')}
              </span>
            ) : (
              <span>Survolez un élément pour lire sa valeur exacte.</span>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

export function ChartStudioView({ sheet, onChangeSheet, onNotify }: ChartStudioViewProps) {
  const colOptions = useMemo(() => {
    const opts: { col: number; label: string }[] = [];
    for (let c = 0; c < sheet.colCount; c += 1) {
      const header = sheet.cells[coordToKey(0, c)]?.raw.trim();
      if (header || c < 6) {
        opts.push({
          col: c,
          label: header ? `${colIndexToLetter(c)} · ${header}` : `Colonne ${colIndexToLetter(c)}`,
        });
      }
    }
    return opts;
  }, [sheet]);

  const handleAddChart = () => {
    const evaluated = evaluateSheet(sheet);
    // Find first numeric column automatically
    let firstNumCol = 1;
    for (let c = 1; c < sheet.colCount; c += 1) {
      if (evaluated.get(coordToKey(1, c))?.numericValue !== null) {
        firstNumCol = c;
        break;
      }
    }
    const created: SheetChart = {
      id: makeGrilleId('chart'),
      title: `Graphique — ${sheet.name}`,
      type: 'bar',
      labelCol: 0,
      valueCols: [firstNumCol],
    };
    onChangeSheet((prev) => ({ ...prev, charts: [...prev.charts, created] }));
    onNotify('Nouveau graphique ajouté à la feuille.', 'success');
  };

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[var(--sk-ink)]">
            Graphiques de « {sheet.name} »
          </h2>
          <p className="text-xs text-[var(--sk-muted)]">
            Mis à jour en direct dès que vous modifiez une cellule ou une formule dans la feuille.
          </p>
        </div>
        <button
          type="button"
          onClick={handleAddChart}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#7D3C5C] text-white text-xs font-semibold hover:opacity-95 transition-opacity cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Nouveau graphique</span>
        </button>
      </div>

      {sheet.charts.length === 0 ? (
        <div className="py-16 rounded-2xl border border-dashed border-[var(--sk-border-strong)] text-center space-y-3">
          <p className="text-sm font-medium text-[var(--sk-ink)]">
            Aucun graphique configuré sur cette feuille
          </p>
          <p className="text-xs text-[var(--sk-muted)]">
            Créez un graphique en barres, courbe ou anneau en un clic à partir de vos colonnes.
          </p>
          <button
            type="button"
            onClick={handleAddChart}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#7D3C5C] text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Créer un graphique</span>
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {sheet.charts.map((chart) => (
            <ChartCard
              key={chart.id}
              chart={chart}
              sheet={sheet}
              colOptions={colOptions}
              onUpdate={(updated) =>
                onChangeSheet((prev) => ({
                  ...prev,
                  charts: prev.charts.map((c) => (c.id === updated.id ? updated : c)),
                }))
              }
              onDelete={() =>
                onChangeSheet((prev) => ({
                  ...prev,
                  charts: prev.charts.filter((c) => c.id !== chart.id),
                }))
              }
              onNotify={onNotify}
            />
          ))}
        </div>
      )}
    </div>
  );
}
