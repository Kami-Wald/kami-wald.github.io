import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Download,
  Film,
  ImagePlus,
  Pause,
  Play,
  Square,
  Trash2,
} from 'lucide-react';
import { FontPicker } from '../../components/FontPicker';
import { resolveSkouarFont } from '../../core/fonts';
import { formatTimecode, getAudioContext } from './audioEngine';
import type { OndeClip } from './types';

interface AudiogramStudioViewProps {
  clip: OndeClip;
  getPlaybackBuffer: () => Promise<AudioBuffer>;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

type VisualizerStyle =
  | 'bars'
  | 'wave'
  | 'ring'
  | 'ripples'
  | 'ribbon'
  | 'led'
  | 'particles'
  | 'mountains'
  | 'flower'
  | 'vinyl';

type ResolutionId = '1440p-16-9' | '1440p-9-16' | '1440p-1-1' | '1080p-16-9';

interface ResolutionSpec {
  id: ResolutionId;
  label: string;
  hint: string;
  width: number;
  height: number;
  bitrate: number;
}

const RESOLUTIONS: ResolutionSpec[] = [
  {
    id: '1440p-16-9',
    label: '1440p QHD YouTube (16:9)',
    hint: '2560 × 1440 · Active le codec VP9/AV1 haute qualité sur YouTube',
    width: 2560,
    height: 1440,
    bitrate: 14_000_000,
  },
  {
    id: '1440p-9-16',
    label: '1440p Vertical Shorts / Reels (9:16)',
    hint: '1440 × 2560 · Format vertical net',
    width: 1440,
    height: 2560,
    bitrate: 12_000_000,
  },
  {
    id: '1440p-1-1',
    label: '1440p Carré (1:1)',
    hint: '1440 × 1440 · Podcast & réseaux',
    width: 1440,
    height: 1440,
    bitrate: 10_000_000,
  },
  {
    id: '1080p-16-9',
    label: '1080p HD rapide (16:9)',
    hint: '1920 × 1080 · Fichier plus léger',
    width: 1920,
    height: 1080,
    bitrate: 8_000_000,
  },
];

const VISUALIZER_STYLES: Array<{ id: VisualizerStyle; label: string; kind: string }> = [
  { id: 'bars', label: 'Barres spectre', kind: 'Classique' },
  { id: 'wave', label: 'Onde fluide', kind: 'Classique' },
  { id: 'ring', label: 'Anneau solaire', kind: 'Circulaire' },
  { id: 'ripples', label: 'Ondes concentriques', kind: 'Acoustique' },
  { id: 'ribbon', label: 'Ruban miroir', kind: 'Organique' },
  { id: 'led', label: 'Égaliseur LED', kind: 'Console' },
  { id: 'particles', label: 'Constellation', kind: 'Original' },
  { id: 'mountains', label: 'Montagnes', kind: 'Original' },
  { id: 'flower', label: 'Rosace polaire', kind: 'Original' },
  { id: 'vinyl', label: 'Vinyle & sillon', kind: 'Original' },
];

const BG_THEMES = [
  { id: 'studio-night', label: 'Nuit studio', c1: '#0F171A', c2: '#1C2E35', text: '#F8FAFC' },
  { id: 'forest', label: 'Forêt sapin', c1: '#0E1F1B', c2: '#1B4339', text: '#F4F7F5' },
  { id: 'sunset', label: 'Aurore ambrée', c1: '#241614', c2: '#6A3424', text: '#FFF7ED' },
  { id: 'midnight', label: 'Encre minuit', c1: '#111322', c2: '#2B2E52', text: '#F8FAFC' },
  { id: 'paper', label: 'Papier clair', c1: '#F4F3EE', c2: '#E3E5DF', text: '#15221E' },
  { id: 'warm-sand', label: 'Sable doux', c1: '#F2E9DE', c2: '#DFCEBC', text: '#231C16' },
];

const ACCENT_SWATCHES = ['#5EEAD4', '#38BDF8', '#F59E0B', '#FB7185', '#A78BFA', '#FFFFFF', '#176B5E'];

function drawVisualizerFrame(params: {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  freqData: Uint8Array;
  timeData: Uint8Array;
  elapsedSec: number;
  totalSec: number;
  style: VisualizerStyle;
  bgImage: HTMLImageElement | null;
  bgTheme: (typeof BG_THEMES)[number];
  bgDim: number;
  bgBlur: number;
  accent: string;
  title: string;
  subtitle: string;
  fontCss: string;
  showProgress: boolean;
}) {
  const {
    ctx,
    w,
    h,
    freqData,
    timeData,
    elapsedSec,
    totalSec,
    style,
    bgImage,
    bgTheme,
    bgDim,
    bgBlur,
    accent,
    title,
    subtitle,
    fontCss,
    showProgress,
  } = params;

  const scale = Math.min(w, h) / 1080;

  // 1) Background: Photo (cover crop) or Studio Gradient
  ctx.save();
  if (bgImage && bgImage.naturalWidth > 0) {
    const imgRatio = bgImage.naturalWidth / bgImage.naturalHeight;
    const canvasRatio = w / h;
    let drawW = w;
    let drawH = h;
    let dx = 0;
    let dy = 0;
    if (imgRatio > canvasRatio) {
      drawH = h;
      drawW = h * imgRatio;
      dx = (w - drawW) / 2;
    } else {
      drawW = w;
      drawH = w / imgRatio;
      dy = (h - drawH) / 2;
    }
    if (bgBlur > 0) {
      ctx.filter = `blur(${Math.round(bgBlur * scale)}px)`;
      const pad = bgBlur * scale * 2;
      ctx.drawImage(bgImage, dx - pad, dy - pad, drawW + pad * 2, drawH + pad * 2);
      ctx.filter = 'none';
    } else {
      ctx.drawImage(bgImage, dx, dy, drawW, drawH);
    }
    ctx.fillStyle = `rgba(10, 14, 16, ${bgDim})`;
    ctx.fillRect(0, 0, w, h);
  } else {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, bgTheme.c1);
    grad.addColorStop(1, bgTheme.c2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();

  const textColor = bgImage ? '#F8FAFC' : bgTheme.text;
  const mutedText = bgImage ? 'rgba(248,250,252,0.72)' : `${bgTheme.text}B0`;

  // Energy metrics from FFT
  let bassSum = 0;
  let midSum = 0;
  for (let i = 1; i < 16 && i < freqData.length; i += 1) bassSum += freqData[i];
  for (let i = 16; i < 80 && i < freqData.length; i += 1) midSum += freqData[i];
  const bass = bassSum / (15 * 255);
  const mid = midSum / (64 * 255);

  const cx = w / 2;
  const cy = h * 0.54;

  // 2) Draw Selected Audio-Reactive Visualizer (10 styles)
  ctx.save();
  ctx.strokeStyle = accent;
  ctx.fillStyle = accent;

  if (style === 'bars') {
    const barCount = 72;
    const areaW = w * 0.78;
    const startX = (w - areaW) / 2;
    const slotW = areaW / barCount;
    const barW = Math.max(3 * scale, slotW * 0.62);
    const maxH = h * 0.34;
    for (let i = 0; i < barCount; i += 1) {
      const idx = Math.min(freqData.length - 1, Math.floor((i / barCount) * 140) + 1);
      const v = freqData[idx] / 255;
      const bh = Math.max(6 * scale, v * maxH);
      const x = startX + i * slotW + (slotW - barW) / 2;
      ctx.globalAlpha = 0.35 + v * 0.65;
      ctx.beginPath();
      ctx.roundRect(x, cy - bh / 2, barW, bh, barW / 2);
      ctx.fill();
    }
  } else if (style === 'wave') {
    const areaW = w * 0.84;
    const startX = (w - areaW) / 2;
    const amp = h * 0.22;
    // Soft secondary echo wave
    ctx.lineWidth = 3 * scale;
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    for (let i = 0; i < timeData.length; i += 2) {
      const x = startX + (i / (timeData.length - 1)) * areaW;
      const v = (timeData[i] - 128) / 128;
      const y = cy + v * amp * 1.35 + Math.sin(elapsedSec * 3 + i * 0.04) * 10 * scale;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Primary crisp wave
    ctx.globalAlpha = 0.96;
    ctx.lineWidth = 6 * scale;
    ctx.beginPath();
    for (let i = 0; i < timeData.length; i += 2) {
      const x = startX + (i / (timeData.length - 1)) * areaW;
      const v = (timeData[i] - 128) / 128;
      const y = cy + v * amp;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  } else if (style === 'ring') {
    const baseR = Math.min(w, h) * 0.17 + bass * 26 * scale;
    const spokes = 108;
    const maxLen = Math.min(w, h) * 0.14;
    ctx.lineWidth = 4 * scale;
    ctx.lineCap = 'round';
    for (let i = 0; i < spokes; i += 1) {
      const ang = (i / spokes) * Math.PI * 2 - Math.PI / 2 + elapsedSec * 0.18;
      const idx = Math.min(freqData.length - 1, Math.floor(((i % (spokes / 2)) / (spokes / 2)) * 120) + 1);
      const v = freqData[idx] / 255;
      const len = 10 * scale + v * maxLen;
      ctx.globalAlpha = 0.35 + v * 0.65;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * baseR, cy + Math.sin(ang) * baseR);
      ctx.lineTo(cx + Math.cos(ang) * (baseR + len), cy + Math.sin(ang) * (baseR + len));
      ctx.stroke();
    }
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 2.5 * scale;
    ctx.beginPath();
    ctx.arc(cx, cy, baseR - 10 * scale, 0, Math.PI * 2);
    ctx.stroke();
  } else if (style === 'ripples') {
    const ringCount = 9;
    const maxR = Math.min(w, h) * 0.31;
    for (let r = 0; r < ringCount; r += 1) {
      const phase = ((elapsedSec * 0.42 + r / ringCount) % 1);
      const idx = Math.min(freqData.length - 1, r * 10 + 2);
      const energy = freqData[idx] / 255;
      const radius = 36 * scale + phase * maxR + energy * 24 * scale;
      ctx.globalAlpha = (1 - phase) * (0.28 + energy * 0.68);
      ctx.lineWidth = (2.5 + energy * 6) * scale;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.arc(cx, cy, (24 + bass * 28) * scale, 0, Math.PI * 2);
    ctx.fill();
  } else if (style === 'ribbon') {
    const pts = 64;
    const areaW = w * 0.82;
    const startX = (w - areaW) / 2;
    const maxH = h * 0.22;
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    ctx.moveTo(startX, cy);
    for (let i = 0; i <= pts; i += 1) {
      const u = i / pts;
      const idx = Math.min(freqData.length - 1, Math.floor(Math.abs(u - 0.5) * 2 * 110) + 1);
      const v = (freqData[idx] / 255) * Math.sin(u * Math.PI);
      ctx.lineTo(startX + u * areaW, cy - Math.max(8 * scale, v * maxH));
    }
    for (let i = pts; i >= 0; i -= 1) {
      const u = i / pts;
      const idx = Math.min(freqData.length - 1, Math.floor(Math.abs(u - 0.5) * 2 * 110) + 1);
      const v = (freqData[idx] / 255) * Math.sin(u * Math.PI);
      ctx.lineTo(startX + u * areaW, cy + Math.max(8 * scale, v * maxH));
    }
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = 0.95;
    ctx.lineWidth = 3.5 * scale;
    ctx.stroke();
  } else if (style === 'led') {
    const cols = 32;
    const rows = 14;
    const areaW = w * 0.76;
    const areaH = h * 0.34;
    const startX = (w - areaW) / 2;
    const bottomY = cy + areaH / 2;
    const colW = areaW / cols;
    const cellW = colW * 0.72;
    const cellH = (areaH / rows) * 0.66;
    for (let c = 0; c < cols; c += 1) {
      const idx = Math.min(freqData.length - 1, Math.floor((c / cols) * 128) + 1);
      const litRows = Math.max(1, Math.round((freqData[idx] / 255) * rows));
      for (let r = 0; r < rows; r += 1) {
        const x = startX + c * colW + (colW - cellW) / 2;
        const y = bottomY - (r + 1) * (areaH / rows);
        const lit = r < litRows;
        ctx.globalAlpha = lit ? 0.92 : 0.1;
        ctx.fillStyle = lit && r >= rows - 2 ? '#F59E0B' : accent;
        ctx.beginPath();
        ctx.roundRect(x, y, cellW, cellH, 3 * scale);
        ctx.fill();
      }
    }
  } else if (style === 'particles') {
    const count = 88;
    const maxR = Math.min(w, h) * 0.3;
    const points: Array<{ x: number; y: number; r: number; a: number }> = [];
    for (let i = 0; i < count; i += 1) {
      const idx = Math.min(freqData.length - 1, (i * 2) % 140 + 1);
      const v = freqData[idx] / 255;
      const goldenAngle = i * 2.39996 + elapsedSec * (0.25 + (i % 5) * 0.04);
      const dist = (0.18 + (i / count) * 0.82) * maxR * (0.82 + v * 0.45);
      const px = cx + Math.cos(goldenAngle) * dist;
      const py = cy + Math.sin(goldenAngle) * dist * 0.72;
      const radius = (3.5 + v * 11) * scale;
      points.push({ x: px, y: py, r: radius, a: 0.3 + v * 0.7 });
    }
    ctx.lineWidth = 1.5 * scale;
    for (let i = 0; i < points.length; i += 1) {
      const p = points[i];
      const next = points[(i + 7) % points.length];
      ctx.globalAlpha = p.a * 0.25;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(next.x, next.y);
      ctx.stroke();

      ctx.globalAlpha = p.a;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (style === 'mountains') {
    const layers = 4;
    const areaW = w * 0.88;
    const startX = (w - areaW) / 2;
    const baseY = cy + h * 0.16;
    for (let l = 0; l < layers; l += 1) {
      const pts = 48;
      const layerOffset = l * 22 * scale;
      ctx.beginPath();
      ctx.moveTo(startX, baseY + layerOffset);
      for (let i = 0; i <= pts; i += 1) {
        const u = i / pts;
        const idx = Math.min(freqData.length - 1, l * 22 + Math.floor(u * 60) + 1);
        const v = (freqData[idx] / 255) * Math.sin(u * Math.PI);
        const x = startX + u * areaW;
        const y = baseY - layerOffset - v * (h * (0.24 - l * 0.03));
        ctx.lineTo(x, y);
      }
      ctx.lineTo(startX + areaW, baseY + layerOffset);
      ctx.closePath();
      ctx.globalAlpha = 0.14 + (layers - l) * 0.08;
      ctx.fill();
      ctx.globalAlpha = 0.55 + (layers - l) * 0.1;
      ctx.lineWidth = 2.5 * scale;
      ctx.stroke();
    }
  } else if (style === 'flower') {
    const petals = 120;
    const baseR = Math.min(w, h) * 0.16;
    for (let layer = 0; layer < 2; layer += 1) {
      ctx.beginPath();
      for (let i = 0; i <= petals; i += 1) {
        const u = i / petals;
        const ang = u * Math.PI * 2 + elapsedSec * (layer === 0 ? 0.22 : -0.15);
        const idx = Math.min(freqData.length - 1, Math.floor(Math.abs(Math.sin(u * Math.PI * 6)) * 100) + 2);
        const v = freqData[idx] / 255;
        const harmonic = Math.cos(ang * (layer === 0 ? 6 : 8)) * (24 + mid * 48) * scale;
        const r = baseR + harmonic + v * 110 * scale * (layer === 0 ? 1 : 0.65);
        const px = cx + Math.cos(ang) * r;
        const py = cy + Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.globalAlpha = layer === 0 ? 0.16 : 0.24;
      ctx.fill();
      ctx.globalAlpha = layer === 0 ? 0.92 : 0.55;
      ctx.lineWidth = (layer === 0 ? 4 : 2.5) * scale;
      ctx.stroke();
    }
  } else if (style === 'vinyl') {
    const discR = Math.min(w, h) * 0.2;
    // Outer reactive spectrum ticks
    const ticks = 84;
    ctx.lineWidth = 3.5 * scale;
    ctx.lineCap = 'round';
    for (let i = 0; i < ticks; i += 1) {
      const ang = (i / ticks) * Math.PI * 2;
      const idx = Math.min(freqData.length - 1, Math.floor((i / ticks) * 110) + 1);
      const v = freqData[idx] / 255;
      const r1 = discR + 14 * scale;
      const r2 = r1 + (8 + v * 80) * scale;
      ctx.globalAlpha = 0.3 + v * 0.7;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
      ctx.lineTo(cx + Math.cos(ang) * r2, cy + Math.sin(ang) * r2);
      ctx.stroke();
    }
    // Vinyl body
    ctx.globalAlpha = 0.94;
    ctx.fillStyle = '#141718';
    ctx.beginPath();
    ctx.arc(cx, cy, discR, 0, Math.PI * 2);
    ctx.fill();
    // Subtle grooves
    ctx.strokeStyle = 'rgba(255,255,255,0.09)';
    ctx.lineWidth = 1.6 * scale;
    for (let g = 0.45; g <= 0.9; g += 0.11) {
      ctx.beginPath();
      ctx.arc(cx, cy, discR * g, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Spinning glossy sheen & center label
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(elapsedSec * 1.4);
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 10 * scale;
    ctx.beginPath();
    ctx.arc(0, 0, discR * 0.72, -0.4, 0.35);
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(0, 0, discR * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#141718';
    ctx.beginPath();
    ctx.arc(0, 0, discR * 0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // 3) Title & Subtitle Typography
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = textColor;
  const titleSize = Math.round(58 * scale);
  ctx.font = `700 ${titleSize}px ${fontCss}`;
  if (title.trim()) {
    ctx.fillText(title.trim(), cx, h * 0.095, w * 0.86);
  }
  if (subtitle.trim()) {
    const subSize = Math.round(28 * scale);
    ctx.fillStyle = mutedText;
    ctx.font = `400 ${subSize}px ${fontCss}`;
    ctx.fillText(subtitle.trim(), cx, h * 0.095 + titleSize * 1.24, w * 0.82);
  }
  ctx.restore();

  // 4) Optional Crisp Progress Bar + Timecode
  if (showProgress) {
    const barW = w * 0.72;
    const barX = (w - barW) / 2;
    const barY = h * 0.9;
    const progress = totalSec > 0 ? Math.max(0, Math.min(1, elapsedSec / totalSec)) : 0;

    ctx.save();
    ctx.fillStyle = bgImage ? 'rgba(255,255,255,0.2)' : `${textColor}24`;
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, 8 * scale, 4 * scale);
    ctx.fill();

    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.roundRect(barX, barY, Math.max(8 * scale, barW * progress), 8 * scale, 4 * scale);
    ctx.fill();

    ctx.font = `500 ${Math.round(22 * scale)}px "JetBrains Mono", monospace`;
    ctx.fillStyle = mutedText;
    ctx.textBaseline = 'bottom';
    ctx.textAlign = 'left';
    ctx.fillText(formatTimecode(elapsedSec), barX, barY - 12 * scale);
    ctx.textAlign = 'right';
    ctx.fillText(formatTimecode(totalSec), barX + barW, barY - 12 * scale);
    ctx.restore();
  }
}

export function AudiogramStudioView({
  clip,
  getPlaybackBuffer,
  onNotify,
}: AudiogramStudioViewProps) {
  const [resolutionId, setResolutionId] = useState<ResolutionId>('1440p-16-9');
  const [style, setStyle] = useState<VisualizerStyle>('bars');
  const [bgThemeId, setBgThemeId] = useState(BG_THEMES[0].id);
  const [bgImage, setBgImage] = useState<HTMLImageElement | null>(null);
  const [bgImageName, setBgImageName] = useState<string | null>(null);
  const [bgDim, setBgDim] = useState(0.45);
  const [bgBlur, setBgBlur] = useState(4);
  const [accent, setAccent] = useState('#5EEAD4');
  const [title, setTitle] = useState(clip.title);
  const [subtitle, setSubtitle] = useState('Enregistré & monté avec Onde');
  const [fontId, setFontId] = useState('jakarta');
  const [showProgress, setShowProgress] = useState(true);

  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isRecordingVideo, setIsRecordingVideo] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const activeSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const rafRef = useRef<number | null>(null);
  const exportCancelledRef = useRef(false);

  const resSpec = RESOLUTIONS.find((r) => r.id === resolutionId) ?? RESOLUTIONS[0];
  const bgTheme = BG_THEMES.find((t) => t.id === bgThemeId) ?? BG_THEMES[0];
  const resolvedFont = resolveSkouarFont(fontId);

  useEffect(() => {
    setTitle(clip.title);
  }, [clip.id, clip.title]);

  const stopAll = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (activeSourceRef.current) {
      activeSourceRef.current.onended = null;
      try {
        activeSourceRef.current.stop();
      } catch {
        // Ignore
      }
      activeSourceRef.current.disconnect();
      activeSourceRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // Ignore
      }
    }
    recorderRef.current = null;
    setIsPreviewing(false);
    setIsRecordingVideo(false);
  }, []);

  useEffect(() => {
    return () => stopAll();
  }, [stopAll]);

  // Paint idle preview frame whenever visual settings change
  useEffect(() => {
    if (isPreviewing || isRecordingVideo) return;
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Gentle synthetic wave preview so the user sees each of the 10 styles live immediately
    const freqData = new Uint8Array(256);
    const timeData = new Uint8Array(512);
    for (let i = 0; i < freqData.length; i += 1) {
      const wave = 0.55 + 0.45 * Math.sin(i * 0.17) * Math.cos(i * 0.06);
      freqData[i] = Math.round(Math.max(12, Math.min(240, wave * 190 * Math.exp(-i / 150))));
    }
    for (let i = 0; i < timeData.length; i += 1) {
      const u = i / timeData.length;
      timeData[i] = Math.round(128 + Math.sin(u * Math.PI * 10) * Math.sin(u * Math.PI) * 72);
    }

    drawVisualizerFrame({
      ctx,
      w: canvas.width,
      h: canvas.height,
      freqData,
      timeData,
      elapsedSec: clip.durationSec * 0.25,
      totalSec: clip.durationSec,
      style,
      bgImage,
      bgTheme,
      bgDim,
      bgBlur,
      accent,
      title,
      subtitle,
      fontCss: resolvedFont.cssFamily,
      showProgress,
    });
  }, [
    isPreviewing,
    isRecordingVideo,
    resSpec.width,
    resSpec.height,
    style,
    bgImage,
    bgTheme,
    bgDim,
    bgBlur,
    accent,
    title,
    subtitle,
    resolvedFont.cssFamily,
    showProgress,
    clip.durationSec,
  ]);

  const handleLoadBgImage = (file: File | undefined) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setBgImage(img);
      setBgImageName(file.name);
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      onNotify('Impossible de charger cette image de fond.', 'error');
    };
    img.src = url;
  };

  const startLivePreview = async () => {
    stopAll();
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx2d = canvas.getContext('2d');
    if (!ctx2d) return;

    const audioCtx = getAudioContext();
    if (audioCtx.state === 'suspended') await audioCtx.resume();
    const buf = await getPlaybackBuffer();

    const src = audioCtx.createBufferSource();
    src.buffer = buf;
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.8;
    src.connect(analyser);
    analyser.connect(audioCtx.destination);

    const freqData = new Uint8Array(analyser.frequencyBinCount);
    const timeData = new Uint8Array(analyser.fftSize);
    const startTime = audioCtx.currentTime;

    src.onended = () => {
      stopAll();
    };
    activeSourceRef.current = src;
    setIsPreviewing(true);
    src.start(0);

    const tick = () => {
      if (!activeSourceRef.current) return;
      analyser.getByteFrequencyData(freqData);
      analyser.getByteTimeDomainData(timeData);
      const elapsed = Math.min(buf.duration, audioCtx.currentTime - startTime);
      drawVisualizerFrame({
        ctx: ctx2d,
        w: canvas.width,
        h: canvas.height,
        freqData,
        timeData,
        elapsedSec: elapsed,
        totalSec: buf.duration,
        style,
        bgImage,
        bgTheme,
        bgDim,
        bgBlur,
        accent,
        title,
        subtitle,
        fontCss: resolvedFont.cssFamily,
        showProgress,
      });
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  const handleExportVideo = async () => {
    if (typeof MediaRecorder === 'undefined') {
      onNotify('L’export vidéo n’est pas pris en charge par ce navigateur.', 'error');
      return;
    }
    stopAll();
    exportCancelledRef.current = false;
    setIsRecordingVideo(true);
    setExportProgress(0);

    try {
      const audioCtx = getAudioContext();
      if (audioCtx.state === 'suspended') await audioCtx.resume();
      const buf = await getPlaybackBuffer();

      // Dedicated full-resolution 1440p offscreen canvas for crisp YouTube VP9/AV1 output
      const exportCanvas = document.createElement('canvas');
      exportCanvas.width = resSpec.width;
      exportCanvas.height = resSpec.height;
      const exportCtx = exportCanvas.getContext('2d');
      if (!exportCtx) throw new Error('Canvas indisponible');

      const previewCtx = previewCanvasRef.current?.getContext('2d') ?? null;

      const src = audioCtx.createBufferSource();
      src.buffer = buf;
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.82;
      const mediaDest = audioCtx.createMediaStreamDestination();

      src.connect(analyser);
      analyser.connect(mediaDest);
      // Silent monitor or muted? Let's keep a low-latency silent render or direct monitor — no speaker blast needed while exporting, just clean mediaDest!

      const canvasStream = exportCanvas.captureStream(30);
      const combinedStream = new MediaStream([
        ...canvasStream.getVideoTracks(),
        ...mediaDest.stream.getAudioTracks(),
      ]);

      const mimeCandidates = [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
        'video/mp4',
      ];
      const chosenMime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m));
      const recorder = chosenMime
        ? new MediaRecorder(combinedStream, {
            mimeType: chosenMime,
            videoBitsPerSecond: resSpec.bitrate,
            audioBitsPerSecond: 192_000,
          })
        : new MediaRecorder(combinedStream);

      const chunks: Blob[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = () => {
        canvasStream.getTracks().forEach((t) => t.stop());
        mediaDest.stream.getTracks().forEach((t) => t.stop());
        setIsRecordingVideo(false);
        setExportProgress(0);

        if (exportCancelledRef.current || chunks.length === 0) return;

        const mime = recorder.mimeType || chosenMime || 'video/webm';
        const ext = mime.includes('mp4') ? 'mp4' : 'webm';
        const videoBlob = new Blob(chunks, { type: mime });
        const url = URL.createObjectURL(videoBlob);
        const a = document.createElement('a');
        const slug = (title || clip.title || 'onde-audiogramme')
          .toLowerCase()
          .replace(/[^a-z0-9à-ÿ]+/gi, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 44);
        a.href = url;
        a.download = `${slug}-${resSpec.width}x${resSpec.height}.${ext}`;
        a.click();
        URL.revokeObjectURL(url);
        onNotify(
          `Vidéo ${resSpec.width}×${resSpec.height} exportée (${(videoBlob.size / (1024 * 1024)).toFixed(1)} Mo).`,
          'success',
        );
      };

      const freqData = new Uint8Array(analyser.frequencyBinCount);
      const timeData = new Uint8Array(analyser.fftSize);
      const startTime = audioCtx.currentTime;

      activeSourceRef.current = src;
      recorderRef.current = recorder;

      src.onended = () => {
        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        if (recorder.state !== 'inactive') {
          recorder.stop();
        }
      };

      recorder.start(250);
      src.start(0);

      const tick = () => {
        if (exportCancelledRef.current || recorder.state === 'inactive') return;
        analyser.getByteFrequencyData(freqData);
        analyser.getByteTimeDomainData(timeData);
        const elapsed = Math.min(buf.duration, audioCtx.currentTime - startTime);
        setExportProgress(Math.min(100, Math.round((elapsed / Math.max(0.1, buf.duration)) * 100)));

        drawVisualizerFrame({
          ctx: exportCtx,
          w: exportCanvas.width,
          h: exportCanvas.height,
          freqData,
          timeData,
          elapsedSec: elapsed,
          totalSec: buf.duration,
          style,
          bgImage,
          bgTheme,
          bgDim,
          bgBlur,
          accent,
          title,
          subtitle,
          fontCss: resolvedFont.cssFamily,
          showProgress,
        });

        // Mirror smoothly to preview canvas
        if (previewCtx && previewCanvasRef.current) {
          previewCtx.drawImage(
            exportCanvas,
            0,
            0,
            previewCanvasRef.current.width,
            previewCanvasRef.current.height,
          );
        }

        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      stopAll();
      onNotify('Erreur lors de la création de la vidéo audiogramme.', 'error');
    }
  };

  // Preview canvas scaled cleanly to match chosen aspect ratio
  const previewW = resSpec.width >= resSpec.height ? 960 : 540;
  const previewH = Math.round((previewW * resSpec.height) / resSpec.width);

  return (
    <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          handleLoadBgImage(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {/* Left: Live 1440p Audiogram Stage + Video Export Bar */}
      <section className="lg:col-span-7 rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold tracking-tight text-[var(--sk-ink)] flex items-center gap-2">
              <Film className="w-4 h-4 text-[#2B879E]" />
              <span>Studio Vidéo & Audiogramme 1440p</span>
            </h2>
            <p className="text-xs text-[var(--sk-muted)] mt-0.5">
              {resSpec.width} × {resSpec.height} px · pensé pour YouTube haute qualité (codec VP9/AV1)
            </p>
          </div>

          <button
            type="button"
            disabled={isRecordingVideo}
            onClick={() => (isPreviewing ? stopAll() : void startLivePreview())}
            className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] text-xs font-semibold cursor-pointer disabled:opacity-40"
          >
            {isPreviewing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isPreviewing ? 'Arrêter l’aperçu' : 'Aperçu animé avec le son'}</span>
          </button>
        </div>

        {/* Preview Stage */}
        <div className="rounded-xl border border-[var(--sk-border)] bg-[#0E1315] p-3 flex items-center justify-center overflow-hidden">
          <canvas
            ref={previewCanvasRef}
            width={previewW}
            height={previewH}
            className="max-w-full max-h-[420px] w-auto h-auto rounded-lg shadow-lg"
          />
        </div>

        {/* Export Action Bar */}
        {isRecordingVideo ? (
          <div className="p-4 rounded-xl border border-[#2B879E]/40 bg-[#2B879E]/8 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--sk-ink)]">
                Encodage vidéo {resSpec.width}×{resSpec.height} en temps réel…
              </span>
              <span className="font-mono-tabular font-semibold text-[#2B879E]">
                {exportProgress} %
              </span>
            </div>
            <div className="h-2 rounded-full bg-[var(--sk-bg)] overflow-hidden">
              <div
                className="h-full bg-[#2B879E] transition-[width] duration-150"
                style={{ width: `${exportProgress}%` }}
              />
            </div>
            <button
              type="button"
              onClick={() => {
                exportCancelledRef.current = true;
                stopAll();
                onNotify('Export vidéo annulé.', 'info');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] text-xs font-medium cursor-pointer"
            >
              <Square className="w-3 h-3" />
              <span>Annuler</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-xs text-[var(--sk-muted)] max-w-md">
              L’export utilise votre piste montée avec tous les effets de la Console FX et enregistre
              en temps réel ({formatTimecode(clip.durationSec)}).
            </p>
            <button
              type="button"
              onClick={() => void handleExportVideo()}
              className="inline-flex items-center gap-2 px-5 h-10 rounded-xl bg-[#2B879E] hover:bg-[#237286] text-white text-sm font-semibold cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Exporter la vidéo ({resSpec.width >= 2560 ? '1440p' : resSpec.id.split('-')[0]})</span>
            </button>
          </div>
        )}
      </section>

      {/* Right: Visualizers (10), Resolution, Background & Typography */}
      <aside className="lg:col-span-5 rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-5 text-xs">
        {/* 10 Animated Shapes */}
        <div className="space-y-2">
          <span className="text-sm font-semibold text-[var(--sk-ink)] block">
            Forme animée au rythme du son (10 styles)
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {VISUALIZER_STYLES.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setStyle(item.id)}
                className={`px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                  style === item.id
                    ? 'border-[#2B879E] bg-[#2B879E]/12 text-[#2B879E]'
                    : 'border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] text-[var(--sk-ink)]'
                }`}
              >
                <span className="block font-semibold">{item.label}</span>
                <span className="block text-[10px] text-[var(--sk-muted)]">{item.kind}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Resolution */}
        <div className="pt-4 border-t border-[var(--sk-border)] space-y-2">
          <span className="font-semibold text-[var(--sk-ink)] block">Format & résolution vidéo</span>
          <select
            value={resolutionId}
            onChange={(e) => setResolutionId(e.target.value as ResolutionId)}
            className="w-full h-9 px-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
          >
            {RESOLUTIONS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
          <p className="text-[11px] text-[var(--sk-muted)]">{resSpec.hint}</p>
        </div>

        {/* Background Image OR Studio Theme */}
        <div className="pt-4 border-t border-[var(--sk-border)] space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[var(--sk-ink)]">Arrière-plan</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[var(--sk-border)] hover:border-[#2B879E] text-[11px] font-medium cursor-pointer"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span>{bgImage ? 'Changer d’image' : 'Image de fond'}</span>
              </button>
              {bgImage && (
                <button
                  type="button"
                  onClick={() => {
                    setBgImage(null);
                    setBgImageName(null);
                  }}
                  title="Retirer l’image de fond"
                  className="p-1 rounded-md text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {bgImage ? (
            <div className="space-y-2.5 p-3 rounded-xl bg-[var(--sk-bg)] border border-[var(--sk-border)]">
              <p className="text-[11px] text-[var(--sk-muted)] truncate">
                Image active : <strong className="text-[var(--sk-ink)]">{bgImageName}</strong>
              </p>
              <label className="block space-y-1">
                <span className="flex justify-between text-[11px]">
                  <span>Voile sombre (lisibilité)</span>
                  <span className="font-mono-tabular">{Math.round(bgDim * 100)} %</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={0.85}
                  step={0.05}
                  value={bgDim}
                  onChange={(e) => setBgDim(Number(e.target.value))}
                  className="w-full accent-[#2B879E] cursor-pointer"
                />
              </label>
              <label className="block space-y-1">
                <span className="flex justify-between text-[11px]">
                  <span>Flou doux de l’image</span>
                  <span className="font-mono-tabular">{bgBlur} px</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={24}
                  step={1}
                  value={bgBlur}
                  onChange={(e) => setBgBlur(Number(e.target.value))}
                  className="w-full accent-[#2B879E] cursor-pointer"
                />
              </label>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-1.5">
              {BG_THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setBgThemeId(t.id)}
                  className={`p-2 rounded-lg border text-left cursor-pointer ${
                    bgThemeId === t.id
                      ? 'border-[#2B879E] ring-1 ring-[#2B879E]'
                      : 'border-[var(--sk-border)]'
                  }`}
                >
                  <span
                    className="block h-5 rounded-md mb-1 border border-black/10"
                    style={{ background: `linear-gradient(135deg, ${t.c1}, ${t.c2})` }}
                  />
                  <span className="block text-[10px] font-medium truncate">{t.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Title, Subtitle, FontPicker & Accent Color */}
        <div className="pt-4 border-t border-[var(--sk-border)] space-y-3">
          <span className="font-semibold text-[var(--sk-ink)] block">Texte & couleur d’onde</span>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Titre affiché sur la vidéo"
            className="w-full h-8 px-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
          />
          <input
            type="text"
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
            placeholder="Sous-titre (optionnel)"
            className="w-full h-8 px-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
          />
          <FontPicker
            align="right"
            value={fontId}
            onSelect={(f) => setFontId(f.id)}
            label="Police du titre vidéo"
          />

          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-1.5">
              {ACCENT_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setAccent(hex)}
                  style={{ backgroundColor: hex }}
                  aria-label={`Couleur ${hex}`}
                  className={`w-6 h-6 rounded-full border cursor-pointer ${
                    accent === hex ? 'ring-2 ring-[#2B879E] ring-offset-1' : 'border-black/20'
                  }`}
                />
              ))}
            </div>
            <input
              type="color"
              value={accent}
              onChange={(e) => setAccent(e.target.value)}
              title="Couleur personnalisée"
              className="w-7 h-6 rounded border border-[var(--sk-border)] bg-transparent cursor-pointer"
            />
          </div>

          <label className="flex items-center justify-between pt-1 cursor-pointer">
            <span>Afficher la barre de lecture & le chrono</span>
            <input
              type="checkbox"
              checked={showProgress}
              onChange={(e) => setShowProgress(e.target.checked)}
              className="accent-[#2B879E] w-4 h-4"
            />
          </label>
        </div>
      </aside>
    </div>
  );
}
