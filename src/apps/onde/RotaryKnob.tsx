import { useRef } from 'react';

interface RotaryKnobProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  defaultValue: number;
  formatValue: (v: number) => string;
  accent?: 'red' | 'amber' | 'teal';
  bipolar?: boolean;
  indexLabel?: string;
  onChange: (next: number) => void;
}

const START_ANGLE = -135;
const END_ANGLE = 135;
const TICK_COUNT = 11;
const FLUTE_COUNT = 20;

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  if (Math.abs(endAngle - startAngle) < 0.5) return '';
  const a0 = Math.min(startAngle, endAngle);
  const a1 = Math.max(startAngle, endAngle);
  const start = polarToCartesian(cx, cy, r, a1);
  const end = polarToCartesian(cx, cy, r, a0);
  const largeArcFlag = a1 - a0 <= 180 ? '0' : '1';
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArcFlag} 0 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

const TICKS = Array.from({ length: TICK_COUNT }, (_, i) => {
  const ratio = i / (TICK_COUNT - 1);
  const deg = START_ANGLE + ratio * (END_ANGLE - START_ANGLE);
  const isMajor = i === 0 || i === TICK_COUNT - 1 || i === Math.floor(TICK_COUNT / 2);
  const inner = polarToCartesian(36, 36, isMajor ? 28.5 : 29.5, deg);
  const outer = polarToCartesian(36, 36, 33, deg);
  return { x1: inner.x, y1: inner.y, x2: outer.x, y2: outer.y, isMajor };
});

const FLUTES = Array.from({ length: FLUTE_COUNT }, (_, i) => {
  const deg = (i / FLUTE_COUNT) * 360;
  const p1 = polarToCartesian(36, 36, 17.5, deg);
  const p2 = polarToCartesian(36, 36, 20.5, deg);
  return { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y };
});

export function RotaryKnob({
  label,
  value,
  min,
  max,
  step = 1,
  defaultValue,
  formatValue,
  accent = 'red',
  bipolar = false,
  indexLabel,
  onChange,
}: RotaryKnobProps) {
  const dragRef = useRef<{ startY: number; startVal: number } | null>(null);

  const clamped = Math.max(min, Math.min(max, value));
  const ratio = (clamped - min) / Math.max(0.0001, max - min);
  const angle = START_ANGLE + ratio * (END_ANGLE - START_ANGLE);
  const centerRatio = bipolar ? (0 - min) / Math.max(0.0001, max - min) : 0;
  const centerAngle = START_ANGLE + centerRatio * (END_ANGLE - START_ANGLE);

  const isActive = Math.abs(clamped - defaultValue) > step * 0.4;
  const strokeHex =
    accent === 'amber' ? '#F59E0B' : accent === 'teal' ? '#38BDF8' : '#EF4444';

  const quantize = (raw: number) => {
    const stepped = Math.round(raw / step) * step;
    const decimals = step < 1 ? (String(step).split('.')[1]?.length ?? 2) : 0;
    return Number(Math.max(min, Math.min(max, stepped)).toFixed(decimals));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragRef.current = { startY: e.clientY, startVal: clamped };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dy = dragRef.current.startY - e.clientY;
    const span = max - min;
    const next = quantize(dragRef.current.startVal + (dy / 130) * span);
    if (next !== clamped) onChange(next);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    dragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const dir = e.deltaY < 0 ? 1 : -1;
    const next = quantize(clamped + dir * step);
    if (next !== clamped) onChange(next);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
      e.preventDefault();
      onChange(quantize(clamped + step));
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
      e.preventDefault();
      onChange(quantize(clamped - step));
    } else if (e.key === 'Home') {
      e.preventDefault();
      onChange(defaultValue);
    }
  };

  const trackArc = describeArc(36, 36, 25.2, START_ANGLE, END_ANGLE);
  const valueArc = describeArc(36, 36, 25.2, bipolar ? centerAngle : START_ANGLE, angle);
  const pointerInner = polarToCartesian(36, 36, 5.5, angle);
  const pointerOuter = polarToCartesian(36, 36, 15.8, angle);

  return (
    <div className="flex flex-col items-center gap-1 select-none min-w-0">
      {indexLabel && (
        <span className="font-mono-tabular text-[9px] tracking-wider text-[#6E737D] leading-none">
          {indexLabel}
        </span>
      )}
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={clamped}
        aria-valuetext={formatValue(clamped)}
        title={`${label} · Glisser haut/bas ou double-clic pour remettre à zéro`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onDoubleClick={() => onChange(defaultValue)}
        onWheel={handleWheel}
        onKeyDown={handleKeyDown}
        className="w-[62px] h-[62px] cursor-ns-resize touch-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4444] rounded-full"
      >
        <svg viewBox="0 0 72 72" className="w-full h-full overflow-visible">
          {/* Silkscreened radial hardware ticks */}
          {TICKS.map((t, i) => (
            <line
              key={i}
              x1={t.x1}
              y1={t.y1}
              x2={t.x2}
              y2={t.y2}
              stroke={t.isMajor ? 'rgba(255,255,255,0.34)' : 'rgba(255,255,255,0.14)'}
              strokeWidth={t.isMajor ? '1.3' : '0.9'}
              strokeLinecap="round"
            />
          ))}

          {/* Recessed LED ring track */}
          <path
            d={trackArc}
            fill="none"
            stroke="rgba(0,0,0,0.65)"
            strokeWidth="3.4"
            strokeLinecap="round"
          />
          {/* Illuminated LED collar */}
          {valueArc && (
            <path
              d={valueArc}
              fill="none"
              stroke={strokeHex}
              strokeWidth="2.8"
              strokeLinecap="round"
            />
          )}

          {/* Cast shadow under physical Q-Link encoder */}
          <circle cx="36" cy="38.2" r="20.5" fill="rgba(0,0,0,0.65)" />

          {/* Rubberized knurled skirt */}
          <circle
            cx="36"
            cy="36"
            r="20.5"
            fill="#1D1F23"
            stroke="#090A0C"
            strokeWidth="1.2"
          />
          {/* Knurled grip flutes */}
          {FLUTES.map((f, i) => (
            <line
              key={i}
              x1={f.x1}
              y1={f.y1}
              x2={f.x2}
              y2={f.y2}
              stroke="rgba(255,255,255,0.11)"
              strokeWidth="1.1"
            />
          ))}

          {/* Beveled anodized metallic cap */}
          <circle
            cx="36"
            cy="36"
            r="16.2"
            fill="#282B30"
            stroke={isActive ? strokeHex : 'rgba(255,255,255,0.18)'}
            strokeWidth="1.1"
          />
          <circle cx="36" cy="36" r="13.4" fill="#17191C" />
          <circle
            cx="36"
            cy="36"
            r="12.6"
            fill="none"
            stroke="rgba(255,255,255,0.06)"
            strokeWidth="0.8"
          />

          {/* High-contrast Akai pointer indicator notch */}
          <line
            x1={pointerInner.x}
            y1={pointerInner.y}
            x2={pointerOuter.x}
            y2={pointerOuter.y}
            stroke={isActive ? strokeHex : '#F4F5F7'}
            strokeWidth="2.7"
            strokeLinecap="round"
          />
        </svg>
      </div>
      <span className="text-[11px] font-semibold text-[#D6D9E0] leading-tight text-center truncate max-w-full">
        {label}
      </span>
      <span
        className={`font-mono-tabular text-[10px] leading-none ${
          isActive ? 'text-[#F87171]' : 'text-[#848994]'
        }`}
      >
        {formatValue(clamped)}
      </span>
    </div>
  );
}
