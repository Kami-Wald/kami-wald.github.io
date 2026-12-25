import { getRecordsByApp, putRecord } from '../../core/storage';
import type { PresseProfile } from './types';

export const BUILTIN_PROFILES: PresseProfile[] = [
  {
    id: 'builtin-admin-2mo',
    name: 'Dossier administratif (< 2 Mo)',
    description: 'Compresse vos PDF et justificatifs pour passer sous la limite des portails publics, métadonnées retirées.',
    builtIn: true,
    tag: 'PDF & Scans',
    imageTarget: 'jpeg',
    pdfTarget: 'pdf-compress',
    audioTarget: 'mp3',
    videoTarget: 'video-mp3',
    dataTarget: 'csv',
    textTarget: 'txt',
    options: {
      quality: 0.78,
      targetSizeKb: 450,
      scaleMode: 'max-dim',
      maxDimension: 1800,
      stripMetadata: true,
      watermarkEnabled: false,
      pdfDpi: 144,
      pdfQuality: 0.68,
      pdfTargetKb: 1900,
    },
  },
  {
    id: 'builtin-locatif-watermark',
    name: 'Justificatifs filigranés (Sécurité)',
    description: 'Appose un filigrane répété anti-usurpation + date du jour sur tout un lot de PDF et photos, sans métadonnées.',
    builtIn: true,
    tag: 'Filigrane en lot',
    imageTarget: 'jpeg',
    pdfTarget: 'pdf-watermark',
    audioTarget: 'mp3',
    videoTarget: 'video-mp3',
    dataTarget: 'csv',
    textTarget: 'txt',
    options: {
      quality: 0.84,
      targetSizeKb: 600,
      scaleMode: 'max-dim',
      maxDimension: 1800,
      stripMetadata: true,
      watermarkEnabled: true,
      watermarkText: 'COPIE DESTINÉE UNIQUEMENT AU DOSSIER',
      watermarkStyle: 'tiled',
      watermarkOpacity: 0.24,
      watermarkIncludeDate: true,
    },
  },
  {
    id: 'builtin-zero-trace',
    name: 'Partage privé (Zéro trace)',
    description: 'Supprime EXIF, GPS, auteur PDF, prompts et en-têtes IA (C2PA / XMP / PNG) avant partage.',
    builtIn: true,
    tag: 'Vie privée',
    imageTarget: 'png',
    pdfTarget: 'pdf-strip',
    audioTarget: 'mp3',
    videoTarget: 'video-mp3',
    dataTarget: 'json',
    textTarget: 'txt',
    options: {
      quality: 0.92,
      targetSizeKb: null,
      scaleMode: 'original',
      stripMetadata: true,
      watermarkEnabled: false,
    },
  },
  {
    id: 'builtin-upscale-hd',
    name: 'Agrandir HD (×2 net)',
    description: 'Double la résolution des visuels ou logos avec lissage haute précision et accentuation douce.',
    builtIn: true,
    tag: 'Agrandissement',
    imageTarget: 'png',
    pdfTarget: 'pdf-images-png',
    audioTarget: 'wav',
    videoTarget: 'video-frames',
    dataTarget: 'json',
    textTarget: 'html',
    options: {
      quality: 0.94,
      targetSizeKb: null,
      scaleMode: 'upscale',
      upscaleFactor: 2,
      sharpenOnUpscale: true,
      stripMetadata: true,
      watermarkEnabled: false,
      pdfDpi: 200,
    },
  },
  {
    id: 'builtin-web-pack',
    name: 'Pack Web optimisé',
    description: 'Convertit images & HEIC en WebP léger, nettoie les noms de fichiers (minuscules, sans accents).',
    builtIn: true,
    tag: 'Web',
    imageTarget: 'webp',
    pdfTarget: 'pdf-images-webp',
    audioTarget: 'mp3',
    videoTarget: 'video-gif',
    dataTarget: 'json-min',
    textTarget: 'html',
    options: {
      quality: 0.82,
      targetSizeKb: 250,
      scaleMode: 'max-dim',
      maxDimension: 1920,
      stripMetadata: true,
      watermarkEnabled: false,
      audioBitrateKbps: 128,
    },
    rename: {
      enabled: true,
      slugify: true,
    },
  },
  {
    id: 'builtin-voice-mp3',
    name: 'Audio & Vidéo → MP3 léger',
    description: 'Convertit vos WAV, M4A ou vidéos MP4/MOV en MP3 Mono 96 kbps normalisé — ultra compact.',
    builtIn: true,
    tag: 'Audio MP3',
    imageTarget: 'webp',
    pdfTarget: 'pdf-compress',
    audioTarget: 'mp3',
    videoTarget: 'video-mp3',
    dataTarget: 'csv',
    textTarget: 'txt',
    options: {
      audioBitrateKbps: 96,
      audioChannels: 'mono',
      audioSampleRate: 22050,
      audioNormalize: true,
    },
  },
];

const PROFILES_KEY = 'saved-profiles';

export async function loadCustomProfiles(): Promise<PresseProfile[]> {
  try {
    const records = await getRecordsByApp('presse');
    const found = records.find((r) => r.collection === 'state' && r.id === PROFILES_KEY);
    return Array.isArray(found?.data) ? (found.data as PresseProfile[]) : [];
  } catch {
    return [];
  }
}

export async function saveCustomProfiles(profiles: PresseProfile[]): Promise<void> {
  await putRecord('presse', 'state', PROFILES_KEY, profiles);
}
