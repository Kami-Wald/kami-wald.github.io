import { useEffect, useMemo, useRef, useState } from 'react';
import { ZoomIn, ZoomOut } from 'lucide-react';
import type { DetectedSilence } from './audioEngine';
import { extractWaveformPeaks, formatTimecode } from './audioEngine';
import type { OndeMarker, OndeRegion } from './types';

interface WaveformCanvasProps {
  buffer: AudioBuffer;
  dark: boolean;
  playheadSec: number;
  trimStart: number;
  trimEnd: number;
  fadeInSec: number;
  fadeOutSec: number;
  regions: OndeRegion[];
  markers: OndeMarker[];
  detectedSilences?: DetectedSilence[];
  selection: { start: number; end: number } | null;
  onSeek: (sec: number) => void;
  onSelectRange: (range: { start: number; end: number } | null) => void;
  onChangeTrim: (trimStart: number, trimEnd: number) => void;
  onClickMarker?: (marker: OndeMarker) => void;
}

type DragKind = 'none' | 'select' | 'trim-start' | 'trim-end';

const RULER_HEIGHT = 24;
const CANVAS_HEIGHT = 208;

export function WaveformCanvas({
  buffer,
  dark,
  playheadSec,
  trimStart,
  trimEnd,
  fadeInSec,
  fadeOutSec,
  regions,
  markers,
  detectedSilences = [],
  selection,
  onSeek,
  onSelectRange,
  onChangeTrim,
  onClickMarker,
}: WaveformCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [containerWidth, setContainerWidth] = useState(800);
  const [zoom, setZoom] = useState(1);
  const [viewStartSec, setViewStartSec] = useState(0);
  const [hoverSec, setHoverSec] = useState<number | null>(null);

  const dragRef = useRef<{
    kind: DragKind;
    anchorSec: number;
    moved: boolean;
  }>({ kind: 'none', anchorSec: 0, moved: false });

  const duration = Math.max(0.01, buffer.duration);
  const effectiveTrimEnd = trimEnd > 0 ? Math.min(duration, trimEnd) : duration;
  const visibleDuration = duration / zoom;
  const maxViewStart = Math.max(0, duration - visibleDuration);
  const clampedViewStart = Math.max(0, Math.min(maxViewStart, viewStartSec));
  const viewEndSec = clampedViewStart + visibleDuration;

  // Keep viewStart valid when zoom or buffer changes
  useEffect(() => {
    setViewStartSec((prev) => Math.max(0, Math.min(Math.max(0, duration - duration / zoom), prev)));
  }, [duration, zoom]);

  // Precompute high-res waveform peaks whenever buffer changes
  const peaks = useMemo(() => extractWaveformPeaks(buffer, 2400), [buffer]);

  // Track container width smoothly
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w && w > 0) setContainerWidth(Math.round(w));
    });
    ro.observe(el);
    setContainerWidth(Math.round(el.getBoundingClientRect().width || 800));
    return () => ro.disconnect();
  }, []);

  const secToX = (sec: number): number =>
    ((sec - clampedViewStart) / visibleDuration) * containerWidth;

  const xToSec = (x: number): number => {
    const ratio = Math.max(0, Math.min(1, x / Math.max(1, containerWidth)));
    return clampedViewStart + ratio * visibleDuration;
  };

  // Paint high-DPI waveform canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(200, containerWidth);
    const h = CANVAS_HEIGHT;

    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.scale(dpr, dpr);

    // Palette
    const bgColor = dark ? '#161B1A' : '#F8FAF9';
    const rulerBg = dark ? '#1C2221' : '#EFF3F2';
    const gridColor = dark ? 'rgba(255,255,255,0.06)' : 'rgba(21,34,30,0.07)';
    const textMuted = dark ? '#8E9B97' : '#64746F';
    const waveMain = '#2B879E';
    const waveMuted = dark ? 'rgba(148,163,168,0.28)' : 'rgba(100,116,111,0.25)';
    const trimShade = dark ? 'rgba(0,0,0,0.48)' : 'rgba(21,34,30,0.08)';
    const playheadColor = '#C2593F';

    // Background & Ruler strip
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = rulerBg;
    ctx.fillRect(0, 0, w, RULER_HEIGHT);

    ctx.strokeStyle = gridColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, RULER_HEIGHT + 0.5);
    ctx.lineTo(w, RULER_HEIGHT + 0.5);
    ctx.stroke();

    // Time ruler ticks
    const targetTicks = Math.max(4, Math.floor(w / 100));
    const rawStep = visibleDuration / targetTicks;
    const niceSteps = [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300];
    const step = niceSteps.find((s) => s >= rawStep) ?? 60;
    const firstTick = Math.ceil(clampedViewStart / step) * step;

    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.fillStyle = textMuted;
    ctx.textBaseline = 'middle';

    for (let t = firstTick; t <= viewEndSec + 0.001; t += step) {
      const x = Math.round(secToX(t)) + 0.5;
      ctx.strokeStyle = gridColor;
      ctx.beginPath();
      ctx.moveTo(x, RULER_HEIGHT);
      ctx.lineTo(x, h);
      ctx.stroke();

      const label =
        step < 1
          ? formatTimecode(t)
          : `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
      ctx.fillText(label, x + 4, RULER_HEIGHT / 2);
    }

    // Center axis line
    const waveTop = RULER_HEIGHT + 6;
    const waveHeight = h - waveTop - 8;
    const centerY = waveTop + waveHeight / 2;
    ctx.strokeStyle = gridColor;
    ctx.beginPath();
    ctx.moveTo(0, centerY + 0.5);
    ctx.lineTo(w, centerY + 0.5);
    ctx.stroke();

    // Highlight detected silences (preview)
    for (const sil of detectedSilences) {
      const x1 = Math.max(0, secToX(sil.cutStart));
      const x2 = Math.min(w, secToX(sil.cutEnd));
      if (x2 > x1) {
        ctx.fillStyle = dark ? 'rgba(56,189,248,0.14)' : 'rgba(43,135,158,0.12)';
        ctx.fillRect(x1, RULER_HEIGHT, x2 - x1, h - RULER_HEIGHT);
      }
    }

    // Draw cut & mute regions
    for (const reg of regions) {
      const x1 = Math.max(0, secToX(reg.start));
      const x2 = Math.min(w, secToX(reg.end));
      if (x2 <= x1) continue;
      ctx.fillStyle =
        reg.kind === 'cut'
          ? dark
            ? 'rgba(220,38,38,0.22)'
            : 'rgba(220,38,38,0.14)'
          : dark
            ? 'rgba(217,119,6,0.22)'
            : 'rgba(217,119,6,0.14)';
      ctx.fillRect(x1, RULER_HEIGHT, x2 - x1, h - RULER_HEIGHT);
    }

    // Draw active selection range
    if (selection && Math.abs(selection.end - selection.start) > 0.005) {
      const sStart = Math.min(selection.start, selection.end);
      const sEnd = Math.max(selection.start, selection.end);
      const x1 = Math.max(0, secToX(sStart));
      const x2 = Math.min(w, secToX(sEnd));
      if (x2 > x1) {
        ctx.fillStyle = dark ? 'rgba(43,135,158,0.28)' : 'rgba(43,135,158,0.18)';
        ctx.fillRect(x1, RULER_HEIGHT, x2 - x1, h - RULER_HEIGHT);
        ctx.strokeStyle = '#2B879E';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x1, RULER_HEIGHT);
        ctx.lineTo(x1, h);
        ctx.moveTo(x2, RULER_HEIGHT);
        ctx.lineTo(x2, h);
        ctx.stroke();
      }
    }

    // Draw mirrored waveform bars
    const barStep = 3;
    const barW = 2;
    const maxHalfH = waveHeight * 0.45;
    for (let x = 0; x < w; x += barStep) {
      const tStart = xToSec(x);
      const tEnd = xToSec(x + barStep);
      const idxStart = Math.max(0, Math.floor((tStart / duration) * peaks.length));
      const idxEnd = Math.min(peaks.length, Math.max(idxStart + 1, Math.ceil((tEnd / duration) * peaks.length)));
      let amp = 0;
      for (let i = idxStart; i < idxEnd; i += 1) {
        if (peaks[i] > amp) amp = peaks[i];
      }
      const barHalf = Math.max(1.5, amp * maxHalfH);
      const midT = (tStart + tEnd) * 0.5;
      const outsideTrim = midT < trimStart || midT > effectiveTrimEnd;
      const inCutOrMute = regions.some((r) => midT >= r.start && midT <= r.end);

      ctx.fillStyle = outsideTrim || inCutOrMute ? waveMuted : waveMain;
      ctx.fillRect(x, centerY - barHalf, barW, barHalf * 2);
    }

    // Fade-in & Fade-out envelope curves
    const trimStartX = secToX(trimStart);
    const trimEndX = secToX(effectiveTrimEnd);

    if (fadeInSec > 0.02) {
      const fEndX = secToX(Math.min(effectiveTrimEnd, trimStart + fadeInSec));
      ctx.strokeStyle = dark ? '#F59E0B' : '#B45309';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(trimStartX, h - 6);
      ctx.quadraticCurveTo((trimStartX + fEndX) / 2, h - 6, fEndX, waveTop + 4);
      ctx.stroke();
    }

    if (fadeOutSec > 0.02) {
      const fStartX = secToX(Math.max(trimStart, effectiveTrimEnd - fadeOutSec));
      ctx.strokeStyle = dark ? '#F59E0B' : '#B45309';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(fStartX, waveTop + 4);
      ctx.quadraticCurveTo((fStartX + trimEndX) / 2, h - 6, trimEndX, h - 6);
      ctx.stroke();
    }

    // Trimmed-out shading
    if (trimStartX > 0) {
      ctx.fillStyle = trimShade;
      ctx.fillRect(0, RULER_HEIGHT, Math.min(w, trimStartX), h - RULER_HEIGHT);
    }
    if (trimEndX < w) {
      ctx.fillStyle = trimShade;
      ctx.fillRect(Math.max(0, trimEndX), RULER_HEIGHT, w - Math.max(0, trimEndX), h - RULER_HEIGHT);
    }

    // Trim Start & End vertical handles
    const drawTrimHandle = (x: number, side: 'left' | 'right') => {
      if (x < -8 || x > w + 8) return;
      ctx.strokeStyle = '#2B879E';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, RULER_HEIGHT);
      ctx.lineTo(x, h);
      ctx.stroke();

      ctx.fillStyle = '#2B879E';
      const tabW = 10;
      const tabH = 22;
      const tabX = side === 'left' ? x : x - tabW;
      ctx.fillRect(tabX, RULER_HEIGHT + 2, tabW, tabH);
    };
    drawTrimHandle(trimStartX, 'left');
    drawTrimHandle(trimEndX, 'right');

    // Markers pins
    for (const m of markers) {
      const mx = secToX(m.time);
      if (mx < -4 || mx > w + 4) continue;
      ctx.strokeStyle = '#D97706';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(mx, RULER_HEIGHT);
      ctx.lineTo(mx, h);
      ctx.stroke();
      ctx.setLineDash([]);

      // Small pin head
      ctx.fillStyle = '#D97706';
      ctx.beginPath();
      ctx.moveTo(mx - 5, RULER_HEIGHT);
      ctx.lineTo(mx + 5, RULER_HEIGHT);
      ctx.lineTo(mx, RULER_HEIGHT + 7);
      ctx.closePath();
      ctx.fill();
    }

    // Hover hairline
    if (hoverSec !== null) {
      const hx = secToX(hoverSec);
      if (hx >= 0 && hx <= w) {
        ctx.strokeStyle = dark ? 'rgba(255,255,255,0.22)' : 'rgba(21,34,30,0.22)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(hx, RULER_HEIGHT);
        ctx.lineTo(hx, h);
        ctx.stroke();
      }
    }

    // Live Playhead needle
    const px = secToX(playheadSec);
    if (px >= -2 && px <= w + 2) {
      ctx.strokeStyle = playheadColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, h);
      ctx.stroke();

      ctx.fillStyle = playheadColor;
      ctx.beginPath();
      ctx.moveTo(px - 6, 0);
      ctx.lineTo(px + 6, 0);
      ctx.lineTo(px, 9);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }, [
    containerWidth,
    dark,
    peaks,
    duration,
    clampedViewStart,
    visibleDuration,
    viewEndSec,
    trimStart,
    effectiveTrimEnd,
    fadeInSec,
    fadeOutSec,
    regions,
    markers,
    detectedSilences,
    selection,
    playheadSec,
    hoverSec,
  ]);

  const getLocalX = (e: React.PointerEvent<HTMLCanvasElement>): number => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return 0;
    return e.clientX - rect.left;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const x = getLocalX(e);
    const sec = xToSec(x);
    const trimStartX = secToX(trimStart);
    const trimEndX = secToX(effectiveTrimEnd);

    // Check if clicking near a marker pin at the top
    const rect = canvasRef.current?.getBoundingClientRect();
    const localY = rect ? e.clientY - rect.top : 50;
    if (localY <= RULER_HEIGHT + 16 && onClickMarker) {
      const hitMarker = markers.find((m) => Math.abs(secToX(m.time) - x) <= 10);
      if (hitMarker) {
        onClickMarker(hitMarker);
        return;
      }
    }

    let kind: DragKind = 'select';
    if (Math.abs(x - trimStartX) <= 11) {
      kind = 'trim-start';
    } else if (Math.abs(x - trimEndX) <= 11) {
      kind = 'trim-end';
    }

    dragRef.current = { kind, anchorSec: sec, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const x = getLocalX(e);
    const sec = Math.max(0, Math.min(duration, xToSec(x)));
    setHoverSec(sec);

    const drag = dragRef.current;
    if (drag.kind === 'none') return;

    if (drag.kind === 'trim-start') {
      drag.moved = true;
      const clamped = Math.max(0, Math.min(effectiveTrimEnd - 0.1, sec));
      onChangeTrim(clamped, effectiveTrimEnd);
    } else if (drag.kind === 'trim-end') {
      drag.moved = true;
      const clamped = Math.min(duration, Math.max(trimStart + 0.1, sec));
      onChangeTrim(trimStart, clamped);
    } else if (drag.kind === 'select') {
      if (Math.abs(sec - drag.anchorSec) > visibleDuration * 0.004) {
        drag.moved = true;
        onSelectRange({
          start: Math.min(drag.anchorSec, sec),
          end: Math.max(drag.anchorSec, sec),
        });
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (drag.kind === 'select' && !drag.moved) {
      onSelectRange(null);
      onSeek(Math.max(0, Math.min(duration, drag.anchorSec)));
    }
    dragRef.current = { kind: 'none', anchorSec: 0, moved: false };
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if capture already released
    }
  };

  return (
    <div className="space-y-2">
      <div
        ref={containerRef}
        className="w-full rounded-xl border border-[var(--sk-border)] overflow-hidden bg-[var(--sk-surface)] select-none"
      >
        <canvas
          ref={canvasRef}
          style={{ width: '100%', height: `${CANVAS_HEIGHT}px`, display: 'block' }}
          className="cursor-crosshair touch-none"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={() => setHoverSec(null)}
        />
      </div>

      {/* Zoom & Pan + live cursor indicator */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--sk-muted)]">
        <div className="flex items-center gap-2 font-mono-tabular">
          <span>
            Curseur : <strong className="text-[var(--sk-ink)]">{formatTimecode(hoverSec ?? playheadSec)}</strong>
          </span>
          {selection && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#2B879E] font-medium">
                Sélection : {formatTimecode(selection.start)} – {formatTimecode(selection.end)} (
                {(selection.end - selection.start).toFixed(2)} s)
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          {zoom > 1 && (
            <input
              type="range"
              aria-label="Déplacer la vue horizontale"
              min={0}
              max={maxViewStart}
              step={0.01}
              value={clampedViewStart}
              onChange={(e) => setViewStartSec(Number(e.target.value))}
              className="w-28 accent-[#2B879E] cursor-pointer"
            />
          )}
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(1, Number((z / 1.5).toFixed(2))))}
            disabled={zoom <= 1}
            title="Dézoomer la forme d’onde"
            className="w-7 h-7 rounded-md border border-[var(--sk-border)] flex items-center justify-center hover:bg-[var(--sk-surface-muted)] disabled:opacity-40 cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="font-mono-tabular w-10 text-center text-[11px]">{zoom.toFixed(1)}×</span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(12, Number((z * 1.5).toFixed(2))))}
            disabled={zoom >= 12}
            title="Zoomer sur la forme d’onde"
            className="w-7 h-7 rounded-md border border-[var(--sk-border)] flex items-center justify-center hover:bg-[var(--sk-surface-muted)] disabled:opacity-40 cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
