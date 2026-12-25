import { isWebCryptoAvailable } from './crypto';
import { formatBytes, getStorageQuota, isOpfsAvailable } from './storage';
import type { DiagnosticCheck } from './types';

export async function runLocalDiagnostics(): Promise<DiagnosticCheck[]> {
  const checks: DiagnosticCheck[] = [];

  // 1. IndexedDB
  const hasIdb = typeof indexedDB !== 'undefined';
  checks.push({
    id: 'idb',
    category: 'stockage',
    label: 'Base locale IndexedDB',
    status: hasIdb ? 'ok' : 'indisponible',
    detail: hasIdb
      ? 'Opérationnelle pour les documents, réglages et sauvegardes.'
      : 'IndexedDB indisponible dans ce contexte.',
  });

  // 2. OPFS
  const opfs = await isOpfsAvailable();
  checks.push({
    id: 'opfs',
    category: 'stockage',
    label: 'Stockage fichiers rapides (OPFS)',
    status: opfs ? 'ok' : 'limite',
    detail: opfs
      ? 'Actif pour les médias et PDF volumineux.'
      : 'Non disponible ici — repli automatique transparent sur IndexedDB.',
  });

  // 3. Storage quota
  const quota = await getStorageQuota();
  checks.push({
    id: 'quota',
    category: 'stockage',
    label: 'Espace disque local',
    status: quota.quota !== null ? 'ok' : 'limite',
    detail:
      quota.usage !== null && quota.quota !== null
        ? `${formatBytes(quota.usage)} utilisés sur ${formatBytes(quota.quota)} estimés.`
        : 'Estimation de quota non communiquée par le navigateur.',
  });

  // 4. Offline / Network
  const online = typeof navigator !== 'undefined' ? navigator.onLine : true;
  checks.push({
    id: 'network',
    category: 'environnement',
    label: 'État réseau',
    status: 'ok',
    detail: online
      ? 'Connecté (toutes les opérations Skouar restent locales).'
      : 'Hors ligne — mode autonome actif.',
  });

  // 5. WebCrypto
  const cryptoOk = isWebCryptoAvailable();
  checks.push({
    id: 'crypto',
    category: 'securite',
    label: 'Chiffrement local (WebCrypto AES-GCM)',
    status: cryptoOk ? 'ok' : 'indisponible',
    detail: cryptoOk
      ? 'Disponible pour le chiffrement optionnel des archives ZIP de sauvegarde.'
      : 'Indisponible hors contexte sécurisé (HTTPS / localhost).',
  });

  // 6. Clipboard
  const clipboardOk = typeof navigator !== 'undefined' && Boolean(navigator.clipboard);
  checks.push({
    id: 'clipboard',
    category: 'capacites',
    label: 'Presse-papiers',
    status: clipboardOk ? 'ok' : 'limite',
    detail: clipboardOk
      ? 'Copie rapide prise en charge.'
      : 'Accès presse-papiers restreint, copie manuelle disponible.',
  });

  // 7. Reduced motion preference
  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  checks.push({
    id: 'motion',
    category: 'environnement',
    label: 'Préférence d’animation système',
    status: 'ok',
    detail: reducedMotion
      ? 'Mouvement réduit détecté et respecté.'
      : 'Animations douces standard actives.',
  });

  return checks;
}

export function formatAnonymizedDiagnosticReport(checks: DiagnosticCheck[]): string {
  const lines = [
    'Rapport de diagnostic Skouar (ponctuel, sans données personnelles)',
    `Date : ${new Date().toISOString()}`,
    `Largeur fenêtre : ${window.innerWidth} x ${window.innerHeight} px`,
    '',
    ...checks.map((c) => `[${c.status.toUpperCase()}] ${c.label} — ${c.detail}`),
  ];
  return lines.join('\n');
}
