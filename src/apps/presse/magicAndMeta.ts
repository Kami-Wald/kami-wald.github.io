import { PDFDocument } from 'pdf-lib';
import type { FileCategory, MetadataEntry, MetadataReport } from './types';

export interface MagicDetection {
  format: string;
  ext: string;
  category: FileCategory;
  extensionMismatch: boolean;
}

function bytesMatch(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) return false;
  for (let i = 0; i < signature.length; i += 1) {
    if (bytes[offset + i] !== signature[i]) return false;
  }
  return true;
}

function asciiAt(bytes: Uint8Array, offset: number, length: number): string {
  if (bytes.length < offset + length) return '';
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += String.fromCharCode(bytes[offset + i]);
  }
  return out;
}

function getFileExtension(name: string): string {
  const idx = name.lastIndexOf('.');
  if (idx === -1) return '';
  return name.slice(idx + 1).toLowerCase();
}

function normalizeExt(ext: string): string {
  if (ext === 'jpeg') return 'jpg';
  if (ext === 'heif') return 'heic';
  if (ext === 'htm') return 'html';
  if (ext === 'markdown') return 'md';
  return ext;
}

export async function detectMagicFormat(file: File): Promise<MagicDetection> {
  const rawExt = getFileExtension(file.name);
  const normExt = normalizeExt(rawExt);
  const headBuf = await file.slice(0, 4096).arrayBuffer();
  const bytes = new Uint8Array(headBuf);

  let format = '';
  let ext = '';
  let category: FileCategory = 'other';

  // Binary magic signatures
  if (bytesMatch(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    format = 'PNG';
    ext = 'png';
    category = 'image';
  } else if (bytesMatch(bytes, [0xff, 0xd8, 0xff])) {
    format = 'JPEG';
    ext = 'jpg';
    category = 'image';
  } else if (asciiAt(bytes, 0, 4) === 'RIFF' && asciiAt(bytes, 8, 4) === 'WEBP') {
    format = 'WebP';
    ext = 'webp';
    category = 'image';
  } else if (asciiAt(bytes, 0, 6) === 'GIF87a' || asciiAt(bytes, 0, 6) === 'GIF89a') {
    format = 'GIF';
    ext = 'gif';
    category = 'image';
  } else if (bytesMatch(bytes, [0x42, 0x4d])) {
    format = 'BMP';
    ext = 'bmp';
    category = 'image';
  } else if (bytesMatch(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
    format = 'PDF';
    ext = 'pdf';
    category = 'pdf';
  } else if (bytesMatch(bytes, [0x50, 0x4b, 0x03, 0x04]) || bytesMatch(bytes, [0x50, 0x4b, 0x05, 0x06])) {
    // Distinguish Office OpenXML archives (.docx / .xlsx) from standard .zip
    if (normExt === 'docx') {
      format = 'DOCX (Word)';
      ext = 'docx';
      category = 'text';
    } else if (normExt === 'xlsx') {
      format = 'XLSX (Excel)';
      ext = 'xlsx';
      category = 'data';
    } else {
      format = 'ZIP';
      ext = 'zip';
      category = 'zip';
    }
  } else if (asciiAt(bytes, 0, 4) === 'RIFF' && asciiAt(bytes, 8, 4) === 'WAVE') {
    format = 'WAV';
    ext = 'wav';
    category = 'audio';
  } else if (
    asciiAt(bytes, 0, 3) === 'ID3' ||
    (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)
  ) {
    format = 'MP3';
    ext = 'mp3';
    category = 'audio';
  } else if (asciiAt(bytes, 0, 4) === 'OggS') {
    format = normExt === 'ogv' ? 'OGV' : 'OGG';
    ext = normExt === 'ogv' ? 'ogv' : 'ogg';
    category = normExt === 'ogv' || file.type.startsWith('video/') ? 'video' : 'audio';
  } else if (asciiAt(bytes, 0, 4) === 'fLaC') {
    format = 'FLAC';
    ext = 'flac';
    category = 'audio';
  } else if (bytesMatch(bytes, [0x1a, 0x45, 0xdf, 0xa3])) {
    const isVideo =
      file.type.startsWith('video/') || normExt === 'mkv' || (normExt === 'webm' && !file.type.startsWith('audio/'));
    format = normExt === 'mkv' ? 'MKV' : 'WebM';
    ext = normExt === 'mkv' ? 'mkv' : 'webm';
    category = isVideo ? 'video' : 'audio';
  } else if (asciiAt(bytes, 4, 4) === 'ftyp') {
    const brand = asciiAt(bytes, 8, 4).trim().toLowerCase();
    const compat = asciiAt(bytes, 8, 24).toLowerCase();
    if (
      brand === 'heic' ||
      brand === 'heix' ||
      brand === 'hevc' ||
      brand === 'mif1' ||
      brand === 'msf1' ||
      compat.includes('heic') ||
      normExt === 'heic'
    ) {
      format = 'HEIC (iPhone)';
      ext = 'heic';
      category = 'image';
    } else if (brand.startsWith('avif')) {
      format = 'AVIF';
      ext = 'avif';
      category = 'image';
    } else if (brand.startsWith('m4a') || normExt === 'm4a' || file.type.startsWith('audio/')) {
      format = 'M4A';
      ext = 'm4a';
      category = 'audio';
    } else if (brand.startsWith('qt') || normExt === 'mov') {
      format = 'MOV (Vidéo)';
      ext = 'mov';
      category = 'video';
    } else {
      format = 'MP4 (Vidéo)';
      ext = normExt === 'm4v' ? 'm4v' : 'mp4';
      category = 'video';
    }
  } else if (normExt === 'heic') {
    format = 'HEIC (iPhone)';
    ext = 'heic';
    category = 'image';
  } else if (file.type.startsWith('video/') || ['mp4', 'mov', 'mkv', 'm4v', 'avi'].includes(normExt)) {
    format = normExt ? normExt.toUpperCase() : 'VIDÉO';
    ext = normExt || 'mp4';
    category = 'video';
  } else {
    // Text-based signature inspection
    const textSample = new TextDecoder('utf-8', { fatal: false }).decode(bytes).trim();
    const lowerSample = textSample.toLowerCase();

    if (
      lowerSample.startsWith('<svg') ||
      (lowerSample.startsWith('<?xml') && lowerSample.includes('<svg'))
    ) {
      format = 'SVG';
      ext = 'svg';
      category = 'image';
    } else if (
      lowerSample.startsWith('<!doctype html') ||
      lowerSample.startsWith('<html') ||
      normExt === 'html'
    ) {
      format = 'HTML';
      ext = 'html';
      category = 'text';
    } else if (
      (textSample.startsWith('{') || textSample.startsWith('[')) &&
      (normExt === 'json' || file.type === 'application/json' || looksLikeJson(textSample))
    ) {
      format = 'JSON';
      ext = 'json';
      category = 'data';
    } else if (normExt === 'csv' || normExt === 'tsv' || file.type === 'text/csv') {
      format = normExt === 'tsv' ? 'TSV' : 'CSV';
      ext = normExt === 'tsv' ? 'tsv' : 'csv';
      category = 'data';
    } else if (normExt === 'md') {
      format = 'Markdown';
      ext = 'md';
      category = 'text';
    } else if (normExt === 'txt' || file.type.startsWith('text/')) {
      format = 'TXT';
      ext = 'txt';
      category = 'text';
    } else if (file.type.startsWith('image/')) {
      format = normExt.toUpperCase() || 'IMAGE';
      ext = normExt || 'png';
      category = 'image';
    } else if (file.type.startsWith('audio/')) {
      format = normExt.toUpperCase() || 'AUDIO';
      ext = normExt || 'mp3';
      category = 'audio';
    } else {
      format = normExt ? normExt.toUpperCase() : 'BINAIRE';
      ext = normExt || 'bin';
      category = 'other';
    }
  }

  const mismatch = Boolean(
    normExt && ext && normExt !== ext && category !== 'other' && category !== 'video',
  );
  return { format, ext, category, extensionMismatch: mismatch };
}

function looksLikeJson(sample: string): boolean {
  try {
    JSON.parse(sample);
    return true;
  } catch {
    return /^[\[{]\s*"[^"]+"\s*:/.test(sample);
  }
}

// ---------------------------------------------------------------------------
// Real Binary Metadata Inspector (EXIF, GPS, XMP, IPTC, AI Chunks, C2PA, PDF)
// ---------------------------------------------------------------------------

const AI_KEYWORDS = [
  'midjourney',
  'stable diffusion',
  'dall-e',
  'dalle',
  'comfyui',
  'automatic1111',
  'invokeai',
  'firefly',
  'generative ai',
  'trainedalgorithmicmedia',
  'digitalsourcetype',
  'c2pa',
  'jumbf',
  'content credentials',
  'synthid',
  'gemini',
  'imagen',
  'chatgpt',
  'openai',
  'flux',
  'negative prompt',
  'cfg scale',
  'steps:',
  'sampler:',
];

function containsAiSignature(text: string): string | null {
  const lower = text.toLowerCase();
  for (const kw of AI_KEYWORDS) {
    if (lower.includes(kw)) return kw;
  }
  return null;
}

function truncateMeta(value: string, maxLen = 140): string {
  const clean = value.replace(/\0/g, '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen)}…`;
}

function inspectPngMetadata(bytes: Uint8Array): MetadataEntry[] {
  const entries: MetadataEntry[] = [];
  if (bytes.length < 16) return entries;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 8;

  while (offset + 12 <= bytes.length) {
    const chunkLen = view.getUint32(offset, false);
    const chunkType = asciiAt(bytes, offset + 4, 4);
    const dataStart = offset + 8;
    const dataEnd = dataStart + chunkLen;
    if (dataEnd > bytes.length || chunkType === 'IEND') break;

    if (chunkType === 'tEXt' || chunkType === 'iTXt' || chunkType === 'zTXt') {
      const slice = bytes.subarray(dataStart, Math.min(dataEnd, dataStart + 4096));
      const rawText = new TextDecoder('utf-8', { fatal: false }).decode(slice);
      const nulIdx = rawText.indexOf('\0');
      const key = nulIdx > 0 ? rawText.slice(0, nulIdx).trim() : chunkType;
      const val = nulIdx > 0 ? rawText.slice(nulIdx + 1) : rawText;

      const aiHit = containsAiSignature(`${key} ${val}`);
      const isXmp = key.toLowerCase().includes('xmp');
      const isParams =
        key.toLowerCase() === 'parameters' ||
        key.toLowerCase() === 'prompt' ||
        key.toLowerCase() === 'workflow';

      if (aiHit || isParams) {
        entries.push({
          group: 'ai',
          label: isParams ? `Prompt / Paramètres IA (${key})` : `Marqueur IA (${key})`,
          value: truncateMeta(val || aiHit || 'Métadonnée générative'),
          sensitive: true,
        });
      } else if (isXmp) {
        const xmpEntries = parseXmpFragment(val);
        if (xmpEntries.length > 0) entries.push(...xmpEntries);
        else entries.push({ group: 'software', label: 'Bloc XMP intégré', value: truncateMeta(val) });
      } else {
        entries.push({
          group:
            key.toLowerCase().includes('author') || key.toLowerCase().includes('copyright')
              ? 'author'
              : 'software',
          label: `Champ PNG · ${key}`,
          value: truncateMeta(val || '(compressé)'),
        });
      }
    } else if (chunkType === 'eXIf') {
      entries.push({
        group: 'camera',
        label: 'Bloc EXIF intégré',
        value: `${chunkLen} octets (appareil, date ou réglages)`,
        sensitive: true,
      });
    } else if (chunkType === 'caBX' || chunkType === 'jumb') {
      entries.push({
        group: 'ai',
        label: 'Manifeste C2PA / Content Credentials',
        value: `Bloc ${chunkType} (${chunkLen} octets) identifiant la provenance`,
        sensitive: true,
      });
    }

    offset = dataEnd + 4;
  }

  return entries;
}

function parseXmpFragment(xml: string): MetadataEntry[] {
  const entries: MetadataEntry[] = [];
  const patterns: Array<{ regex: RegExp; group: MetadataEntry['group']; label: string; sensitive?: boolean }> = [
    { regex: /<xmp:CreatorTool>([^<]+)<\/xmp:CreatorTool>/i, group: 'software', label: 'Logiciel créateur' },
    { regex: /xmp:CreatorTool="([^"]+)"/i, group: 'software', label: 'Logiciel créateur' },
    { regex: /<tiff:Make>([^<]+)<\/tiff:Make>/i, group: 'camera', label: 'Marque appareil' },
    { regex: /<tiff:Model>([^<]+)<\/tiff:Model>/i, group: 'camera', label: 'Modèle appareil' },
    { regex: /<dc:creator>[\s\S]*?<rdf:li[^>]*>([^<]+)<\/rdf:li>/i, group: 'author', label: 'Auteur (XMP)', sensitive: true },
    { regex: /<iptcExt:DigitalSourceType>([^<]+)<\/iptcExt:DigitalSourceType>/i, group: 'ai', label: 'Source numérique (IPTC)', sensitive: true },
    { regex: /DigitalSourceType="([^"]+)"/i, group: 'ai', label: 'Source numérique (IPTC)', sensitive: true },
    { regex: /<photoshop:Credit>([^<]+)<\/photoshop:Credit>/i, group: 'author', label: 'Crédit' },
  ];

  for (const p of patterns) {
    const match = p.regex.exec(xml);
    if (match?.[1]) {
      entries.push({
        group: p.group,
        label: p.label,
        value: truncateMeta(match[1]),
        sensitive: p.sensitive,
      });
    }
  }

  const aiHit = containsAiSignature(xml);
  if (aiHit && !entries.some((e) => e.group === 'ai')) {
    entries.push({
      group: 'ai',
      label: 'Marqueur IA / Provenance (XMP)',
      value: `Mot-clé détecté : « ${aiHit} »`,
      sensitive: true,
    });
  }

  return entries;
}

function parseExifTiff(bytes: Uint8Array, tiffStart: number): MetadataEntry[] {
  const entries: MetadataEntry[] = [];
  if (tiffStart + 8 > bytes.length) return entries;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const endian = asciiAt(bytes, tiffStart, 2);
  const little = endian === 'II';
  if (!little && endian !== 'MM') return entries;

  const ifdOffset = view.getUint32(tiffStart + 4, little);
  const ifdStart = tiffStart + ifdOffset;
  if (ifdStart + 2 > bytes.length) return entries;

  const tagCount = view.getUint16(ifdStart, little);
  const readAsciiTag = (count: number, valueOffset: number): string => {
    const start = count <= 4 ? valueOffset : tiffStart + view.getUint32(valueOffset, little);
    if (start < 0 || start + count > bytes.length) return '';
    return new TextDecoder('utf-8', { fatal: false })
      .decode(bytes.subarray(start, start + count))
      .replace(/\0/g, '')
      .trim();
  };

  for (let i = 0; i < Math.min(tagCount, 64); i += 1) {
    const entryOffset = ifdStart + 2 + i * 12;
    if (entryOffset + 12 > bytes.length) break;
    const tag = view.getUint16(entryOffset, little);
    const type = view.getUint16(entryOffset + 2, little);
    const count = view.getUint32(entryOffset + 4, little);
    const valOff = entryOffset + 8;

    if (tag === 0x010f && type === 2) {
      const make = readAsciiTag(count, valOff);
      if (make) entries.push({ group: 'camera', label: 'Fabricant (EXIF)', value: truncateMeta(make) });
    } else if (tag === 0x0110 && type === 2) {
      const model = readAsciiTag(count, valOff);
      if (model) entries.push({ group: 'camera', label: 'Modèle appareil (EXIF)', value: truncateMeta(model) });
    } else if (tag === 0x0131 && type === 2) {
      const sw = readAsciiTag(count, valOff);
      if (sw) {
        const aiHit = containsAiSignature(sw);
        entries.push({
          group: aiHit ? 'ai' : 'software',
          label: aiHit ? 'Logiciel / Générateur IA (EXIF)' : 'Logiciel (EXIF)',
          value: truncateMeta(sw),
          sensitive: Boolean(aiHit),
        });
      }
    } else if (tag === 0x0132 && type === 2) {
      const dt = readAsciiTag(count, valOff);
      if (dt) entries.push({ group: 'camera', label: 'Date de prise de vue', value: truncateMeta(dt) });
    } else if (tag === 0x013b && type === 2) {
      const artist = readAsciiTag(count, valOff);
      if (artist) entries.push({ group: 'author', label: 'Auteur / Artiste (EXIF)', value: truncateMeta(artist), sensitive: true });
    } else if (tag === 0x010e && type === 2) {
      const desc = readAsciiTag(count, valOff);
      if (desc) {
        const aiHit = containsAiSignature(desc);
        entries.push({
          group: aiHit ? 'ai' : 'other',
          label: aiHit ? 'Description / Prompt IA' : 'Description (EXIF)',
          value: truncateMeta(desc),
          sensitive: Boolean(aiHit),
        });
      }
    } else if (tag === 0x8825) {
      entries.push({
        group: 'gps',
        label: 'Coordonnées GPS détectées',
        value: 'Position géographique enregistrée dans l’en-tête EXIF',
        sensitive: true,
      });
    }
  }

  return entries;
}

function inspectJpegMetadata(bytes: Uint8Array): MetadataEntry[] {
  const entries: MetadataEntry[] = [];
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return entries;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 2;

  while (offset + 4 < bytes.length) {
    if (bytes[offset] !== 0xff) break;
    const marker = bytes[offset + 1];
    if (marker === 0xda || marker === 0xd9) break;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }

    const segLen = view.getUint16(offset + 2, false);
    if (segLen < 2 || offset + 2 + segLen > bytes.length) break;
    const payloadStart = offset + 4;
    const payloadEnd = offset + 2 + segLen;

    if (marker === 0xe1) {
      const header = asciiAt(bytes, payloadStart, 6);
      if (header === 'Exif\0\0') {
        const exifEntries = parseExifTiff(bytes, payloadStart + 6);
        if (exifEntries.length > 0) entries.push(...exifEntries);
        else entries.push({ group: 'camera', label: 'En-tête EXIF', value: `Segment APP1 (${segLen} octets)` });
      } else {
        const xmpText = new TextDecoder('utf-8', { fatal: false }).decode(
          bytes.subarray(payloadStart, Math.min(payloadEnd, payloadStart + 16384)),
        );
        if (xmpText.includes('http://ns.adobe.com/xap/') || xmpText.includes('<x:xmpmeta')) {
          const xmpParsed = parseXmpFragment(xmpText);
          if (xmpParsed.length > 0) entries.push(...xmpParsed);
          else entries.push({ group: 'software', label: 'Métadonnées XMP', value: `Bloc XMP (${segLen} octets)` });
        }
      }
    } else if (marker === 0xeb) {
      const text = new TextDecoder('utf-8', { fatal: false }).decode(
        bytes.subarray(payloadStart, Math.min(payloadEnd, payloadStart + 4096)),
      );
      if (text.toLowerCase().includes('c2pa') || text.toLowerCase().includes('jumb')) {
        entries.push({
          group: 'ai',
          label: 'Content Credentials (C2PA / JUMBF)',
          value: 'Certificat de provenance IA / édition intégré (segment APP11)',
          sensitive: true,
        });
      }
    } else if (marker === 0xed) {
      entries.push({
        group: 'author',
        label: 'Bloc IPTC / Photoshop',
        value: `Segment APP13 (${segLen} octets)`,
      });
    } else if (marker === 0xfe) {
      const comment = new TextDecoder('utf-8', { fatal: false }).decode(
        bytes.subarray(payloadStart, Math.min(payloadEnd, payloadStart + 1024)),
      );
      if (comment.trim()) {
        const aiHit = containsAiSignature(comment);
        entries.push({
          group: aiHit ? 'ai' : 'other',
          label: aiHit ? 'Commentaire IA (JPEG)' : 'Commentaire JPEG',
          value: truncateMeta(comment),
          sensitive: Boolean(aiHit),
        });
      }
    }

    offset = payloadEnd;
  }

  return entries;
}

function inspectWebpMetadata(bytes: Uint8Array): MetadataEntry[] {
  const entries: MetadataEntry[] = [];
  if (bytes.length < 16) return entries;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 12;

  while (offset + 8 <= bytes.length) {
    const fourCC = asciiAt(bytes, offset, 4);
    const size = view.getUint32(offset + 4, true);
    const dataStart = offset + 8;
    const dataEnd = Math.min(bytes.length, dataStart + size);

    if (fourCC === 'EXIF') {
      const exifOffset = asciiAt(bytes, dataStart, 6) === 'Exif\0\0' ? dataStart + 6 : dataStart;
      const parsed = parseExifTiff(bytes, exifOffset);
      if (parsed.length > 0) entries.push(...parsed);
      else entries.push({ group: 'camera', label: 'Bloc EXIF (WebP)', value: `${size} octets` });
    } else if (fourCC === 'XMP ') {
      const xmpText = new TextDecoder('utf-8', { fatal: false }).decode(
        bytes.subarray(dataStart, Math.min(dataEnd, dataStart + 16384)),
      );
      const parsed = parseXmpFragment(xmpText);
      if (parsed.length > 0) entries.push(...parsed);
      else entries.push({ group: 'software', label: 'Bloc XMP (WebP)', value: `${size} octets` });
    } else if (fourCC === 'C2PA') {
      entries.push({
        group: 'ai',
        label: 'Certificat C2PA (WebP)',
        value: `Manifeste Content Credentials (${size} octets)`,
        sensitive: true,
      });
    }

    offset = dataStart + size + (size % 2);
  }

  return entries;
}

async function inspectPdfMetadata(file: File): Promise<{ entries: MetadataEntry[]; pageCount?: number }> {
  const entries: MetadataEntry[] = [];
  try {
    const buf = await file.arrayBuffer();
    const doc = await PDFDocument.load(buf, { ignoreEncryption: true });
    const pageCount = doc.getPageCount();
    const title = doc.getTitle();
    const author = doc.getAuthor();
    const creator = doc.getCreator();
    const producer = doc.getProducer();
    const subject = doc.getSubject();
    const keywords = doc.getKeywords();

    if (author) entries.push({ group: 'author', label: 'Auteur PDF', value: truncateMeta(author), sensitive: true });
    if (title) entries.push({ group: 'other', label: 'Titre interne', value: truncateMeta(title) });
    if (creator) entries.push({ group: 'software', label: 'Application source', value: truncateMeta(creator) });
    if (producer) entries.push({ group: 'software', label: 'Moteur PDF', value: truncateMeta(producer) });
    if (subject) entries.push({ group: 'other', label: 'Sujet', value: truncateMeta(subject) });
    if (keywords) entries.push({ group: 'other', label: 'Mots-clés', value: truncateMeta(keywords) });

    return { entries, pageCount };
  } catch {
    return { entries: [] };
  }
}

export async function inspectFileMetadata(
  file: File,
  detection: MagicDetection,
): Promise<{ report: MetadataReport; pageCount?: number }> {
  let entries: MetadataEntry[] = [];
  let pageCount: number | undefined;

  try {
    if (detection.category === 'image' && (detection.ext === 'jpg' || detection.ext === 'png' || detection.ext === 'webp')) {
      const headSlice = await file.slice(0, Math.min(file.size, 262144)).arrayBuffer();
      const bytes = new Uint8Array(headSlice);
      if (detection.ext === 'png') entries = inspectPngMetadata(bytes);
      else if (detection.ext === 'jpg') entries = inspectJpegMetadata(bytes);
      else if (detection.ext === 'webp') entries = inspectWebpMetadata(bytes);
    } else if (detection.category === 'pdf') {
      const res = await inspectPdfMetadata(file);
      entries = res.entries;
      pageCount = res.pageCount;
    }
  } catch {
    entries = [];
  }

  const seen = new Set<string>();
  const unique = entries.filter((e) => {
    const k = `${e.label}:${e.value}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  const hasAiMarkers = unique.some((e) => e.group === 'ai');
  const hasGps = unique.some((e) => e.group === 'gps');

  let summary = 'Aucune métadonnée sensible détectée';
  if (unique.length > 0) {
    const flags: string[] = [];
    if (hasAiMarkers) flags.push('marqueurs IA / C2PA');
    if (hasGps) flags.push('GPS');
    const restCount = unique.length;
    summary =
      flags.length > 0
        ? `${restCount} métadonnée${restCount > 1 ? 's' : ''} (${flags.join(', ')})`
        : `${restCount} métadonnée${restCount > 1 ? 's' : ''} intégrée${restCount > 1 ? 's' : ''}`;
  }

  return {
    report: {
      scanned: true,
      entries: unique,
      hasAiMarkers,
      hasGps,
      summary,
    },
    pageCount,
  };
}
