import type { AppId, ExchangeItem } from './types';

type BusListener = () => void;

const inboxByApp = new Map<AppId, ExchangeItem[]>();
const listeners = new Set<BusListener>();

function emit(): void {
  listeners.forEach((fn) => fn());
}

export function subscribeExchangeBus(listener: BusListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function sendToAppInbox(params: {
  sourceAppId: AppId | 'launcher';
  targetAppId: AppId;
  file: File | Blob;
  name?: string;
  note?: string;
}): ExchangeItem {
  const resolvedName =
    params.name ?? (params.file instanceof File ? params.file.name : 'fichier-transfere');
  const item: ExchangeItem = {
    id: `xchg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    sourceAppId: params.sourceAppId,
    targetAppId: params.targetAppId,
    name: resolvedName,
    mimeType: params.file.type || 'application/octet-stream',
    size: params.file.size,
    blob: params.file,
    note: params.note,
    createdAt: Date.now(),
  };

  const existing = inboxByApp.get(params.targetAppId) ?? [];
  inboxByApp.set(params.targetAppId, [item, ...existing]);
  emit();
  return item;
}

export function getAppInbox(appId: AppId): ExchangeItem[] {
  return inboxByApp.get(appId) ?? [];
}

export function getTotalInboxCount(): number {
  let total = 0;
  inboxByApp.forEach((items) => {
    total += items.length;
  });
  return total;
}

export function consumeInboxItem(appId: AppId, itemId: string): ExchangeItem | null {
  const existing = inboxByApp.get(appId) ?? [];
  const found = existing.find((item) => item.id === itemId) ?? null;
  if (!found) return null;
  inboxByApp.set(
    appId,
    existing.filter((item) => item.id !== itemId),
  );
  emit();
  return found;
}

export function clearAppInbox(appId: AppId): void {
  inboxByApp.delete(appId);
  emit();
}
