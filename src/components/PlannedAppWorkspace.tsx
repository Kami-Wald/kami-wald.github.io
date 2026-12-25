import { useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Download,
  Inbox,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import { triggerBlobDownload } from '../core/backup';
import { consumeInboxItem, sendToAppInbox } from '../core/bus';
import { APP_REGISTRY, DOMAIN_LABELS } from '../core/registry';
import { formatBytes, putRecord } from '../core/storage';
import type { AppId, AppManifest } from '../core/types';
import { AppIcon } from './AppIcon';
import { AppShell } from './AppShell';
import { useSuite } from './SuiteContext';

export default function PlannedAppWorkspace({ app }: { app: AppManifest }) {
  const {
    activeSectionId,
    setActiveSectionId,
    getInboxForApp,
    recordRecent,
    openApp,
    openBackupModal,
    notify,
  } = useSuite();

  const [forwardTarget, setForwardTarget] = useState<AppId>(
    app.id === 'presse' ? 'marge' : 'presse',
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const inboxItems = getInboxForApp(app.id);
  const showingInbox = activeSectionId === '__inbox';

  const handleTestPersistence = async () => {
    const id = `note-test-${Date.now()}`;
    await putRecord(app.id, 'foundation_check', id, {
      title: `Essai local ${app.name}`,
      createdAt: new Date().toISOString(),
    });
    await recordRecent({
      id: `${app.id}-recent`,
      appId: app.id,
      title: `Espace ${app.name}`,
      subtitle: 'Reprise locale vérifiée',
    });
    notify(
      `Écriture IndexedDB confirmée pour ${app.name} et ajoutée au bandeau « Reprendre ».`,
      'success',
    );
  };

  const handleImportIntoInbox = (file: File | undefined) => {
    if (!file) return;
    sendToAppInbox({
      sourceAppId: app.id,
      targetAppId: app.id,
      file,
      name: file.name,
      note: 'Import manuel',
    });
    setActiveSectionId('__inbox');
    notify(`« ${file.name} » déposé dans la boîte de réception de ${app.name}.`, 'success');
  };

  return (
    <AppShell
      app={app}
      onNewAction={() => void handleTestPersistence()}
      newLabel={`Tester persistance ${app.name}`}
      onImportAction={() => fileInputRef.current?.click()}
      importLabel="Déposer un fichier test"
      statusLine={
        <>
          <span>
            Socle actif · {DOMAIN_LABELS[app.domain]} · Stockage isolé ({app.id})
          </span>
          <span>
            {inboxItems.length > 0
              ? `${inboxItems.length} fichier(s) en réception`
              : 'Prêt pour développement'}
          </span>
        </>
      }
    >
      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        onChange={(e) => {
          handleImportIntoInbox(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      <div className="max-w-4xl mx-auto space-y-8">
        {/* Inter-App Exchange Inbox View */}
        {(showingInbox || inboxItems.length > 0) && (
          <section className="rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[var(--sk-border)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Inbox className="w-4 h-4 text-[var(--sk-accent)]" />
                <span>Boîte de réception inter-apps ({inboxItems.length})</span>
              </div>
              <span className="text-xs text-[var(--sk-muted)]">Bus d’échange Skouar</span>
            </div>

            {inboxItems.length === 0 ? (
              <div className="p-6 text-center text-xs text-[var(--sk-muted)]">
                Aucun fichier en attente dans la boîte de réception de {app.name}.
              </div>
            ) : (
              <div className="divide-y divide-[var(--sk-border)]">
                {inboxItems.map((item) => (
                  <div
                    key={item.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{item.name}</p>
                      <p className="text-xs text-[var(--sk-muted)] font-mono-tabular">
                        {item.mimeType} · {formatBytes(item.size)} · reçu depuis{' '}
                        {item.sourceAppId === 'launcher' ? 'le lanceur' : item.sourceAppId}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => triggerBlobDownload(item.blob, item.name)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Télécharger</span>
                      </button>

                      <div className="inline-flex items-center gap-1">
                        <select
                          aria-label="Application destinataire"
                          value={forwardTarget}
                          onChange={(e) => setForwardTarget(e.target.value as AppId)}
                          className="h-8 px-2 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                        >
                          {APP_REGISTRY.filter((a) => a.id !== app.id).map((target) => (
                            <option key={target.id} value={target.id}>
                              {target.name}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            const popped = consumeInboxItem(app.id, item.id);
                            if (!popped) return;
                            sendToAppInbox({
                              sourceAppId: app.id,
                              targetAppId: forwardTarget,
                              file: popped.blob,
                              name: popped.name,
                            });
                            openApp(forwardTarget, '__inbox');
                            notify(
                              `« ${popped.name} » transféré de ${app.name} vers ${forwardTarget}.`,
                              'success',
                            );
                          }}
                          className="inline-flex items-center gap-1 px-2.5 h-8 text-xs font-medium rounded-lg bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Transférer</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => consumeInboxItem(app.id, item.id)}
                        aria-label={`Retirer ${item.name}`}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* App Overview Card inside Real Shell */}
        <section className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-6 md:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div
                className="w-12 h-12 rounded-xl flex items-center justify-center text-white shrink-0"
                style={{ backgroundColor: app.accent }}
              >
                <AppIcon name={app.icon} className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs text-[var(--sk-muted)]">
                  {DOMAIN_LABELS[app.domain]}
                  {app.legacyName ? ` · ex-${app.legacyName}` : ''}
                  {app.status === 'pilot-next' ? ' · Prochaine app pilote à cadrer' : ''}
                </p>
                <h2 className="font-display text-2xl font-semibold tracking-tight">{app.name}</h2>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleTestPersistence()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] hover:bg-[var(--sk-accent-hover)] transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Tester l’enregistrement local</span>
              </button>
              <button
                type="button"
                onClick={() => openBackupModal(app.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] transition-colors cursor-pointer"
              >
                <span>Sauvegarder {app.name}</span>
              </button>
            </div>
          </div>

          <p className="text-sm text-[var(--sk-muted)] leading-relaxed">{app.tagline}</p>

          <div className="pt-5 border-t border-[var(--sk-border)] space-y-3">
            <h3 className="text-xs font-semibold text-[var(--sk-muted)]">
              Périmètre prévu à valider ensemble avant développement
            </h3>
            <ul className="space-y-2.5 text-sm">
              {app.plannedScope.map((item) => (
                <li key={item} className="flex items-start gap-2.5 leading-relaxed">
                  <ArrowRight className="w-4 h-4 text-[var(--sk-accent)] shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="pt-5 border-t border-[var(--sk-border)] flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--sk-muted)]">
            <span>
              Cette application est chargée à la demande (lazy loading) et partage déjà la coque,
              Ctrl+K, le stockage isolé et le bus d’échange.
            </span>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 font-medium text-[var(--sk-ink)] hover:text-[var(--sk-accent)] cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Tester un transfert fichier</span>
            </button>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
