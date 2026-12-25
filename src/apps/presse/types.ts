export type FileCategory = 'image' | 'pdf' | 'audio' | 'video' | 'data' | 'text' | 'zip' | 'other';

export type ImageOutputFormat =
  | 'webp'
  | 'jpeg'
  | 'png'
  | 'ico'
  | 'icon-pack'
  | 'svg'
  | 'pdf'
  | 'gif-frames';

export type PdfOutputFormat =
  | 'pdf-compress'
  | 'pdf-strip'
  | 'pdf-watermark'
  | 'pdf-images-png'
  | 'pdf-images-jpeg'
  | 'pdf-images-webp'
  | 'pdf-text'
  | 'pdf-markdown';

export type AudioOutputFormat = 'mp3' | 'wav' | 'webm';

export type VideoOutputFormat = 'video-mp3' | 'video-wav' | 'video-frames' | 'video-gif';

export type DataOutputFormat = 'csv' | 'tsv' | 'json' | 'json-min' | 'md-table' | 'html-table';

export type TextOutputFormat = 'md' | 'html' | 'txt' | 'base64';

export type TargetFormat =
  | ImageOutputFormat
  | PdfOutputFormat
  | AudioOutputFormat
  | VideoOutputFormat
  | DataOutputFormat
  | TextOutputFormat;

export type AspectCropPreset = 'none' | '1:1' | '16:9' | '4:3' | '3:2' | '9:16' | 'banner';

export interface MetadataEntry {
  group: 'gps' | 'camera' | 'ai' | 'author' | 'software' | 'other';
  label: string;
  value: string;
  sensitive?: boolean;
}

export interface MetadataReport {
  scanned: boolean;
  entries: MetadataEntry[];
  hasAiMarkers: boolean;
  hasGps: boolean;
  summary: string;
}

export interface ConversionOptions {
  // Image
  quality: number; // 0.2 .. 1
  targetSizeKb: number | null;
  scaleMode: 'original' | 'upscale' | 'max-dim';
  upscaleFactor: 1.5 | 2 | 3 | 4;
  sharpenOnUpscale: boolean;
  maxDimension: number | null;
  aspectCrop: AspectCropPreset;
  svgColors: 2 | 4 | 8 | 16;
  svgRemoveWhiteBg: boolean;
  stripMetadata: boolean;
  jpegBackground: string;

  // Batch Security Watermark (Images & PDF)
  watermarkEnabled: boolean;
  watermarkText: string;
  watermarkStyle: 'diagonal' | 'tiled';
  watermarkOpacity: number; // 0.12 .. 0.45
  watermarkIncludeDate: boolean;

  // PDF
  pdfDpi: 96 | 144 | 200;
  pdfQuality: number; // 0.45 .. 0.9
  pdfTargetKb: number | null;

  // Audio
  audioBitrateKbps: 64 | 96 | 128 | 192 | 256;
  audioChannels: 'original' | 'mono';
  audioSampleRate: 'original' | 22050 | 44100;
  audioNormalize: boolean;

  // Video & Animated GIF
  videoFrameCount: 6 | 12 | 20;
  gifFps: 4 | 6 | 8 | 10;
  gifWidth: 360 | 480 | 640;

  // Data
  csvDelimiter: ';' | ',';
}

export const DEFAULT_CONVERSION_OPTIONS: ConversionOptions = {
  quality: 0.84,
  targetSizeKb: null,
  scaleMode: 'original',
  upscaleFactor: 2,
  sharpenOnUpscale: true,
  maxDimension: null,
  aspectCrop: 'none',
  svgColors: 4,
  svgRemoveWhiteBg: true,
  stripMetadata: true,
  jpegBackground: '#FFFFFF',

  watermarkEnabled: false,
  watermarkText: 'COPIE DESTINÉE UNIQUEMENT AU DOSSIER',
  watermarkStyle: 'tiled',
  watermarkOpacity: 0.22,
  watermarkIncludeDate: true,

  pdfDpi: 144,
  pdfQuality: 0.72,
  pdfTargetKb: null,

  audioBitrateKbps: 128,
  audioChannels: 'original',
  audioSampleRate: 'original',
  audioNormalize: false,

  videoFrameCount: 8 as 6 | 12 | 20, // normalized below
  gifFps: 6,
  gifWidth: 480,

  csvDelimiter: ';',
};
DEFAULT_CONVERSION_OPTIONS.videoFrameCount = 12;

export interface BatchRenameConfig {
  enabled: boolean;
  prefix: string;
  suffix: string;
  findText: string;
  replaceText: string;
  numbering: boolean;
  startNumber: number;
  padLength: number;
  slugify: boolean;
}

export const DEFAULT_RENAME_CONFIG: BatchRenameConfig = {
  enabled: false,
  prefix: '',
  suffix: '',
  findText: '',
  replaceText: '',
  numbering: false,
  startNumber: 1,
  padLength: 2,
  slugify: false,
};

export interface PresseProfile {
  id: string;
  name: string;
  description: string;
  builtIn?: boolean;
  tag: string;
  imageTarget: ImageOutputFormat;
  pdfTarget: PdfOutputFormat;
  audioTarget: AudioOutputFormat;
  videoTarget?: VideoOutputFormat;
  dataTarget: DataOutputFormat;
  textTarget: TextOutputFormat;
  options: Partial<ConversionOptions>;
  rename?: Partial<BatchRenameConfig>;
}

export interface ConvertedOutput {
  blob: Blob;
  filename: string;
  size: number;
  mimeType: string;
  previewUrl?: string;
  textPreview?: string;
  dimensions?: { width: number; height: number };
  strippedCount: number;
  notes?: string;
}

export interface QueueItem {
  id: string;
  file: File;
  originalName: string;
  originalSize: number;
  detectedFormat: string;
  detectedExt: string;
  extensionMismatch: boolean;
  category: FileCategory;
  previewUrl?: string;
  dimensions?: { width: number; height: number };
  pageCount?: number;
  durationSec?: number;
  metadata: MetadataReport;
  targetFormat: TargetFormat;
  status: 'idle' | 'processing' | 'done' | 'error';
  progress: number;
  progressLabel?: string;
  error?: string;
  warning?: string;
  output?: ConvertedOutput;
}

export const TARGET_LABELS: Record<TargetFormat, string> = {
  webp: 'WebP (léger)',
  jpeg: 'JPEG',
  png: 'PNG (sans perte)',
  ico: 'Favicon ICO (multi-tailles)',
  'icon-pack': 'Pack icônes app / Web (ZIP)',
  svg: 'SVG vectorisé (logo / dessin)',
  pdf: 'PDF (page image)',
  'gif-frames': 'Extraire images du GIF (ZIP)',
  'pdf-compress': 'PDF compressé',
  'pdf-strip': 'PDF sans métadonnées',
  'pdf-watermark': 'PDF filigrané (sécurité)',
  'pdf-images-png': 'Pages en PNG (ZIP)',
  'pdf-images-jpeg': 'Pages en JPEG (ZIP)',
  'pdf-images-webp': 'Pages en WebP (ZIP)',
  'pdf-text': 'Texte brut (.txt)',
  'pdf-markdown': 'Markdown (.md)',
  mp3: 'MP3 (universel)',
  wav: 'WAV (PCM 16-bit)',
  webm: 'WebM / Opus',
  'video-mp3': 'Extraire audio en MP3',
  'video-wav': 'Extraire audio en WAV',
  'video-frames': 'Captures d’images clés (ZIP)',
  'video-gif': 'Extrait en GIF animé',
  csv: 'CSV (tableur)',
  tsv: 'TSV (tabulations)',
  json: 'JSON (indenté)',
  'json-min': 'JSON (compact)',
  'md-table': 'Tableau Markdown',
  'html-table': 'Tableau HTML',
  md: 'Markdown (.md)',
  html: 'Page HTML propre',
  txt: 'Texte brut (.txt)',
  base64: 'Base64 (.txt)',
};

export const CATEGORY_LABELS: Record<FileCategory, string> = {
  image: 'Image',
  pdf: 'PDF',
  audio: 'Audio',
  video: 'Vidéo',
  data: 'Données',
  text: 'Document',
  zip: 'Archive ZIP',
  other: 'Fichier',
};

export function getAllowedTargetsForCategory(
  category: FileCategory,
  detectedExt?: string,
): TargetFormat[] {
  switch (category) {
    case 'image':
      return detectedExt === 'gif'
        ? ['gif-frames', 'webp', 'png', 'jpeg', 'svg', 'ico', 'icon-pack', 'pdf']
        : ['webp', 'jpeg', 'png', 'svg', 'ico', 'icon-pack', 'pdf'];
    case 'pdf':
      return [
        'pdf-compress',
        'pdf-watermark',
        'pdf-strip',
        'pdf-images-jpeg',
        'pdf-images-png',
        'pdf-images-webp',
        'pdf-markdown',
        'pdf-text',
      ];
    case 'audio':
      return ['mp3', 'wav', 'webm'];
    case 'video':
      return ['video-mp3', 'video-frames', 'video-gif', 'video-wav'];
    case 'data':
      return ['csv', 'json', 'json-min', 'tsv', 'md-table', 'html-table'];
    case 'text':
      return ['md', 'html', 'txt', 'base64'];
    default:
      return ['base64'];
  }
}

export function getDefaultTargetForFile(category: FileCategory, detectedExt: string): TargetFormat {
  switch (category) {
    case 'image':
      if (detectedExt === 'heic' || detectedExt === 'heif') return 'jpeg';
      if (detectedExt === 'gif') return 'gif-frames';
      if (detectedExt === 'png') return 'webp';
      if (detectedExt === 'svg') return 'png';
      if (detectedExt === 'webp') return 'jpeg';
      return 'webp';
    case 'pdf':
      return 'pdf-compress';
    case 'audio':
      return 'mp3';
    case 'video':
      return 'video-mp3';
    case 'data':
      if (detectedExt === 'xlsx') return 'csv';
      return detectedExt === 'json' ? 'csv' : 'json';
    case 'text':
      if (detectedExt === 'docx') return 'md';
      return detectedExt === 'md' ? 'html' : detectedExt === 'html' ? 'md' : 'html';
    default:
      return 'base64';
  }
}

export function getExtensionForTarget(target: TargetFormat): string {
  switch (target) {
    case 'webp':
      return 'webp';
    case 'jpeg':
      return 'jpg';
    case 'png':
      return 'png';
    case 'ico':
      return 'ico';
    case 'svg':
      return 'svg';
    case 'video-gif':
      return 'gif';
    case 'pdf':
    case 'pdf-compress':
    case 'pdf-strip':
    case 'pdf-watermark':
      return 'pdf';
    case 'icon-pack':
    case 'gif-frames':
    case 'video-frames':
    case 'pdf-images-png':
    case 'pdf-images-jpeg':
    case 'pdf-images-webp':
      return 'zip';
    case 'pdf-text':
    case 'txt':
    case 'base64':
      return 'txt';
    case 'pdf-markdown':
    case 'md':
    case 'md-table':
      return 'md';
    case 'mp3':
    case 'video-mp3':
      return 'mp3';
    case 'wav':
    case 'video-wav':
      return 'wav';
    case 'webm':
      return 'webm';
    case 'csv':
      return 'csv';
    case 'tsv':
      return 'tsv';
    case 'json':
    case 'json-min':
      return 'json';
    case 'html':
    case 'html-table':
      return 'html';
  }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 o';
  if (bytes < 1024) return `${Math.round(bytes)} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10240 ? 1 : 0)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
}

export function computeOutputFilename(
  originalName: string,
  target: TargetFormat,
  rename: BatchRenameConfig,
  indexInBatch: number,
): string {
  const dotIdx = originalName.lastIndexOf('.');
  let stem = dotIdx > 0 ? originalName.slice(0, dotIdx) : originalName;
  const outExt = getExtensionForTarget(target);

  if (rename.enabled) {
    if (rename.findText) {
      stem = stem.split(rename.findText).join(rename.replaceText);
    }
    if (rename.slugify) {
      stem =
        stem
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '') || 'fichier';
    }
    const numStr = rename.numbering
      ? `-${String(rename.startNumber + indexInBatch).padStart(Math.max(1, rename.padLength), '0')}`
      : '';
    stem = `${rename.prefix}${stem}${rename.suffix}${numStr}`;
  } else if (target === 'pdf-compress') {
    stem = `${stem}-compresse`;
  } else if (target === 'pdf-strip') {
    stem = `${stem}-nettoye`;
  } else if (target === 'pdf-watermark') {
    stem = `${stem}-filigrane`;
  } else if (target === 'icon-pack') {
    stem = `${stem}-icones`;
  } else if (target === 'gif-frames' || target === 'video-frames') {
    stem = `${stem}-images`;
  } else if (target === 'base64') {
    stem = `${stem}-base64`;
  }

  return `${stem || 'fichier'}.${outExt}`;
}
