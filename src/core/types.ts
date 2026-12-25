export type AppId =
  | 'marge'
  | 'plume'
  | 'karneto'
  | 'cockpit'
  | 'grille'
  | 'fichorama'
  | 'calibre'
  | 'presse'
  | 'balise'
  | 'focale'
  | 'esquisse'
  | 'onde'
  | 'racine'
  | 'suricate'
  | 'portee'
  | 'recre'
  | 'mijote';

export type AppDomain =
  | 'ecrire'
  | 'organiser'
  | 'utilitaires'
  | 'creer'
  | 'quotidien';

export type ThemeMode = 'system' | 'light' | 'dark';
export type AccentPreset = 'sapin' | 'vermillon';
export type LogoVariant = 'square-s' | 'place-allees' | 'jardin';
export type LauncherView = 'tiles' | 'list';

export interface AppNavSection {
  id: string;
  label: string;
  icon: string;
}

export interface AppQuickAction {
  id: string;
  label: string;
  hint?: string;
  sectionId?: string;
}

export interface AppManifest {
  id: AppId;
  name: string;
  legacyName?: string;
  tagline: string;
  lightweightAlternativeTo?: string;
  domain: AppDomain;
  accent: string;
  icon: string;
  status: 'pilot-next' | 'planned' | 'ready';
  sensitiveSuggested?: boolean;
  acceptedExtensions: string[];
  acceptedMimePrefixes: string[];
  sidebarSections: AppNavSection[];
  mobileTabs: AppNavSection[];
  quickActions: AppQuickAction[];
  plannedScope: string[];
}

export interface SkouarSettings {
  theme: ThemeMode;
  accent: AccentPreset;
  logoVariant: LogoVariant;
  sidebarWidth: number;
  launcherView: LauncherView;
  appOrder: AppId[];
  pinnedApps: AppId[];
}

export interface StoredRecord<T = unknown> {
  key: string;
  appId: AppId;
  collection: string;
  id: string;
  data: T;
  schemaVersion: number;
  updatedAt: number;
}

export interface StoredBlobMeta {
  key: string;
  appId: AppId;
  blobId: string;
  name: string;
  mimeType: string;
  size: number;
  storageBackend: 'opfs' | 'idb';
  createdAt: number;
}

export interface RecentItem {
  id: string;
  appId: AppId;
  title: string;
  subtitle: string;
  meta?: Record<string, string | number>;
  openedAt: number;
}

export interface ExchangeItem {
  id: string;
  sourceAppId: AppId | 'launcher';
  targetAppId: AppId;
  name: string;
  mimeType: string;
  size: number;
  blob: Blob;
  note?: string;
  createdAt: number;
}

export interface BackupManifest {
  format: 'skouar-backup';
  version: number;
  createdAt: string;
  scope: 'suite' | AppId;
  appIds: AppId[];
  recordCount: number;
  blobCount: number;
  includesSettings: boolean;
  encrypted: boolean;
}

export interface BackupImpactPreview {
  manifest: BackupManifest;
  perAppCounts: Record<string, { records: number; blobs: number }>;
  existingAffectedRecords: number;
  warnings: string[];
}

export interface SafetyBackupSummary {
  id: string;
  createdAt: number;
  reason: string;
  scope: 'suite' | AppId;
  size: number;
}

export interface DiagnosticCheck {
  id: string;
  category: 'stockage' | 'environnement' | 'capacites' | 'securite';
  label: string;
  status: 'ok' | 'limite' | 'indisponible';
  detail: string;
}
