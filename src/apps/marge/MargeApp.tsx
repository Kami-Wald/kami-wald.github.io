import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppShell } from '../../components/AppShell';
import { useSuite } from '../../components/SuiteContext';
import { consumeInboxItem } from '../../core/bus';
import { getAppById } from '../../core/registry';
import { formatBytes } from '../../core/storage';
import { ImagesToPdfModal } from './ImagesToPdfModal';
import { LibraryView } from './LibraryView';
import { PageOrganizerModal } from './PageOrganizerModal';
import {
  createSamplePdfBlob,
  disposePdf,
  loadPdfFromBlob,
  mergePdfBlobs,
  renderPageThumbnailDataUrl,
  type LoadedPdf,
} from './pdfEngine';
import { PdfToolkitModal, type PdfToolkitTab } from './PdfToolkitModal';
import { ReaderView } from './ReaderView';
import { SignatureModal } from './SignatureModal';
import {
  deleteMargeDocument,
  deleteMargeFolder,
  deleteSignatureSlot,
  loadDocAnnotations,
  loadMargeLibrary,
  loadMargePdfBlob,
  saveDocAnnotations,
  saveMargeDocument,
  saveMargeFolder,
  saveMargePdfBlob,
  saveSignatureSlot,
} from './storage';
import type {
  MargeAnnotation,
  MargeDocument,
  MargeFolder,
  MargeSignatureSlot,
} from './types';

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export default function MargeApp() {
  const app = getAppById('marge');
  const {
    activeSectionId,
    setActiveSectionId,
    openApp,
    recordRecent,
    dismissRecent,
    getInboxForApp,
    notify,
    pendingLaunchMeta,
    clearPendingLaunchMeta,
  } = useSuite();

  const [loadingLibrary, setLoadingLibrary] = useState(true);
  const [busy, setBusy] = useState(false);
  const [documents, setDocuments] = useState<MargeDocument[]>([]);
  const [folders, setFolders] = useState<MargeFolder[]>([]);
  const [signatures, setSignatures] = useState<MargeSignatureSlot[]>([]);
  const [activeFolderId, setActiveFolderId] = useState<string | 'all' | 'unfiled'>('all');

  // Active reader state
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [activePdf, setActivePdf] = useState<LoadedPdf | null>(null);
  const [activeBlob, setActiveBlob] = useState<Blob | null>(null);
  const [annotations, setAnnotations] = useState<MargeAnnotation[]>([]);
  const [readerVersion, setReaderVersion] = useState(0);
  const [readerInitialPanel, setReaderInitialPanel] = useState<'carnet' | null>(null);

  // Modals
  const [organizerOpen, setOrganizerOpen] = useState(false);
  const [signatureOpen, setSignatureOpen] = useState(false);
  const [imagesToPdfOpen, setImagesToPdfOpen] = useState(false);
  const [toolkitOpen, setToolkitOpen] = useState(false);
  const [toolkitTab, setToolkitTab] = useState<PdfToolkitTab>('watermark');

  const importInputRef = useRef<HTMLInputElement | null>(null);
  const activePdfRef = useRef<LoadedPdf | null>(null);
  const activePageRef = useRef<number>(1);
  const ingestingInboxRef = useRef(false);

  const activeDoc = useMemo(
    () => documents.find((d) => d.id === activeDocId) ?? null,
    [documents, activeDocId],
  );

  // Keep ref synchronized for clean unmount destruction
  useEffect(() => {
    activePdfRef.current = activePdf;
  }, [activePdf]);

  useEffect(() => {
    return () => {
      if (activePdfRef.current) {
        void disposePdf(activePdfRef.current);
      }
    };
  }, []);

  const refreshLibrary = useCallback(async () => {
    const data = await loadMargeLibrary();
    setDocuments(data.documents);
    setFolders(data.folders);
    setSignatures(data.signatures);
    return data;
  }, []);

  useEffect(() => {
    void refreshLibrary().finally(() => setLoadingLibrary(false));
  }, [refreshLibrary]);

  const closeReader = useCallback(() => {
    if (activePdfRef.current) {
      void disposePdf(activePdfRef.current);
      activePdfRef.current = null;
    }
    setActivePdf(null);
    setActiveBlob(null);
    setActiveDocId(null);
    setAnnotations([]);
    setReaderInitialPanel(null);
  }, []);

  const openDocument = useCallback(
    async (
      doc: MargeDocument,
      options?: { initialPanel?: 'carnet' | null; overridePage?: number },
    ) => {
      setBusy(true);
      try {
        const blob = await loadMargePdfBlob(doc.blobId);
        if (!blob) {
          notify(
            `Le fichier local de « ${doc.title} » est introuvable. Il a peut-être été supprimé.`,
            'error',
          );
          await dismissRecent(`marge-${doc.id}`);
          return;
        }

        const loaded = await loadPdfFromBlob(blob);
        const docAnns = await loadDocAnnotations(doc.id);

        if (activePdfRef.current) {
          void disposePdf(activePdfRef.current);
        }

        const targetPage = Math.min(
          Math.max(1, options?.overridePage ?? doc.lastPage),
          loaded.numPages,
        );
        activePageRef.current = targetPage;

        setActivePdf(loaded);
        setActiveBlob(blob);
        setActiveDocId(doc.id);
        setAnnotations(docAnns);
        setReaderInitialPanel(options?.initialPanel ?? null);
        setReaderVersion((v) => v + 1);

        await recordRecent({
          id: `marge-${doc.id}`,
          appId: 'marge',
          title: doc.title,
          subtitle: `Page ${targetPage} / ${loaded.numPages}`,
          meta: { docId: doc.id, page: targetPage },
        });
      } catch {
        notify(`Impossible d’ouvrir « ${doc.title} ». Le fichier PDF semble invalide.`, 'error');
      } finally {
        setBusy(false);
      }
    },
    [dismissRecent, notify, recordRecent],
  );

  const ingestPdfBlob = useCallback(
    async (
      blob: Blob,
      rawTitle: string,
      folderId: string | null,
    ): Promise<MargeDocument | null> => {
      try {
        const loaded = await loadPdfFromBlob(blob);
        const pageCount = loaded.numPages;
        const thumbnailDataUrl = await renderPageThumbnailDataUrl(loaded, 1, 260);
        await disposePdf(loaded);

        const now = Date.now();
        const docId = makeId('doc');
        const blobId = makeId('pdf');
        const cleanTitle = rawTitle.replace(/\.pdf$/i, '').trim() || 'Document PDF';

        await saveMargePdfBlob(blobId, blob, `${cleanTitle}.pdf`);

        const doc: MargeDocument = {
          id: docId,
          blobId,
          title: cleanTitle,
          folderId,
          pageCount,
          size: blob.size,
          thumbnailDataUrl,
          lastPage: 1,
          readingNote: '',
          createdAt: now,
          updatedAt: now,
        };
        await saveMargeDocument(doc);
        return doc;
      } catch {
        return null;
      }
    },
    [],
  );

  // Resume exact document if launched from Launcher's "Reprendre" strip
  useEffect(() => {
    if (loadingLibrary || !pendingLaunchMeta) return;
    const targetDocId = typeof pendingLaunchMeta.docId === 'string' ? pendingLaunchMeta.docId : null;
    const targetPage = typeof pendingLaunchMeta.page === 'number' ? pendingLaunchMeta.page : undefined;
    clearPendingLaunchMeta();

    if (!targetDocId) return;
    const found = documents.find((d) => d.id === targetDocId);
    if (found) {
      void openDocument(found, { overridePage: targetPage });
    } else {
      notify('Ce PDF n’existe plus dans votre bibliothèque locale.', 'info');
      void dismissRecent(`marge-${targetDocId}`);
    }
  }, [
    clearPendingLaunchMeta,
    dismissRecent,
    documents,
    loadingLibrary,
    notify,
    openDocument,
    pendingLaunchMeta,
  ]);

  // Automatically ingest PDFs routed to Marge via Universal Drop-to-Route / Exchange Bus
  const inboxItems = getInboxForApp('marge');
  useEffect(() => {
    if (loadingLibrary || inboxItems.length === 0 || ingestingInboxRef.current) return;
    const pdfItems = inboxItems.filter(
      (item) =>
        item.mimeType === 'application/pdf' || item.name.toLowerCase().endsWith('.pdf'),
    );
    if (pdfItems.length === 0) return;

    ingestingInboxRef.current = true;
    void (async () => {
      setBusy(true);
      let firstCreated: MargeDocument | null = null;
      try {
        for (const item of pdfItems) {
          const consumed = consumeInboxItem('marge', item.id);
          if (!consumed) continue;
          const created = await ingestPdfBlob(consumed.blob, consumed.name, null);
          if (created && !firstCreated) {
            firstCreated = created;
          }
        }
        await refreshLibrary();
        if (firstCreated) {
          await openDocument(firstCreated);
        }
      } finally {
        setBusy(false);
        ingestingInboxRef.current = false;
      }
    })();
  }, [inboxItems, ingestPdfBlob, loadingLibrary, openDocument, refreshLibrary]);

  // React to AppShell sidebar / mobile bottom tab selections
  useEffect(() => {
    if (!activeSectionId) return;
    if (activeSectionId === 'library' || activeSectionId === 'folders') {
      if (activeDocId) {
        closeReader();
      }
    } else if (activeSectionId === 'reader') {
      if (!activeDocId && documents.length > 0) {
        void openDocument(documents[0]);
      }
    } else if (activeSectionId === 'annotations') {
      if (activeDocId) {
        setReaderInitialPanel('carnet');
        setReaderVersion((v) => v + 1);
      } else if (documents.length > 0) {
        void openDocument(documents[0], { initialPanel: 'carnet' });
      } else {
        notify('Importez ou ouvrez un PDF pour consulter son Carnet de Marge.', 'info');
      }
    } else if (activeSectionId === 'pages') {
      if (activeDocId && activePdf) {
        setOrganizerOpen(true);
      } else {
        notify('Ouvrez d’abord un PDF pour réorganiser, pivoter ou extraire ses pages.', 'info');
        setActiveSectionId('library');
      }
    }
  }, [activeSectionId]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleImportFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'),
    );
    if (files.length === 0) {
      notify('Sélectionnez au moins un fichier au format PDF.', 'error');
      return;
    }

    setBusy(true);
    const targetFolder =
      activeFolderId !== 'all' && activeFolderId !== 'unfiled' ? activeFolderId : null;
    let importedCount = 0;
    let lastImported: MargeDocument | null = null;
    try {
      for (const file of files) {
        const created = await ingestPdfBlob(file, file.name, targetFolder);
        if (created) {
          importedCount += 1;
          lastImported = created;
        }
      }
      await refreshLibrary();
      if (importedCount === 0) {
        notify('Aucun fichier PDF valide n’a pu être importé.', 'error');
      } else {
        notify(
          importedCount === 1
            ? `« ${lastImported?.title} » ajouté à votre bibliothèque.`
            : `${importedCount} PDF ajoutés à votre bibliothèque.`,
          'success',
        );
        if (importedCount === 1 && lastImported) {
          await openDocument(lastImported);
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCreateDemoPdf = async () => {
    setBusy(true);
    try {
      const demoBlob = await createSamplePdfBlob();
      const created = await ingestPdfBlob(
        demoBlob,
        'Convention & Guide Marge (Démo)',
        activeFolderId !== 'all' && activeFolderId !== 'unfiled' ? activeFolderId : null,
      );
      await refreshLibrary();
      if (created) {
        notify('Document de démonstration (3 pages) chargé localement.', 'success');
        await openDocument(created);
      }
    } catch {
      notify('Impossible de créer le document de démonstration.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateFolder = async (name: string) => {
    const folder: MargeFolder = {
      id: makeId('fld'),
      name,
      createdAt: Date.now(),
    };
    await saveMargeFolder(folder);
    await refreshLibrary();
    setActiveFolderId(folder.id);
  };

  const handleDeleteFolder = async (folderId: string) => {
    const docsInFolder = documents.filter((d) => d.folderId === folderId);
    for (const d of docsInFolder) {
      await saveMargeDocument({ ...d, folderId: null, updatedAt: Date.now() });
    }
    await deleteMargeFolder(folderId);
    await refreshLibrary();
    if (activeFolderId === folderId) {
      setActiveFolderId('all');
    }
    notify('Dossier supprimé (les PDF ont été conservés dans « Sans dossier »).', 'info');
  };

  const handleRenameDocument = async (doc: MargeDocument, nextTitle: string) => {
    await saveMargeDocument({ ...doc, title: nextTitle, updatedAt: Date.now() });
    await refreshLibrary();
  };

  const handleMoveDocument = async (doc: MargeDocument, folderId: string | null) => {
    await saveMargeDocument({ ...doc, folderId, updatedAt: Date.now() });
    await refreshLibrary();
  };

  const handleDuplicateDocument = async (doc: MargeDocument) => {
    setBusy(true);
    try {
      const blob = await loadMargePdfBlob(doc.blobId);
      if (!blob) {
        notify('Impossible de dupliquer : fichier PDF introuvable.', 'error');
        return;
      }
      const created = await ingestPdfBlob(blob, `${doc.title} (copie)`, doc.folderId);
      if (created) {
        const anns = await loadDocAnnotations(doc.id);
        if (anns.length > 0) {
          await saveDocAnnotations(created.id, anns);
        }
        await refreshLibrary();
        notify(`Copie « ${created.title} » créée.`, 'success');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteDocument = async (doc: MargeDocument) => {
    await deleteMargeDocument(doc);
    await dismissRecent(`marge-${doc.id}`);
    if (activeDocId === doc.id) {
      closeReader();
    }
    await refreshLibrary();
    notify(`« ${doc.title} » supprimé de la bibliothèque locale.`, 'info');
  };

  const handleMergeDocuments = async (selectedDocs: MargeDocument[]) => {
    setBusy(true);
    try {
      const blobs: Blob[] = [];
      for (const doc of selectedDocs) {
        const b = await loadMargePdfBlob(doc.blobId);
        if (b) blobs.push(b);
      }
      if (blobs.length < 2) {
        notify('Impossible de lire au moins 2 PDF pour la fusion.', 'error');
        return;
      }
      const merged = await mergePdfBlobs(blobs);
      const mergedTitle = `Fusion — ${selectedDocs[0].title} (+${selectedDocs.length - 1})`;
      const created = await ingestPdfBlob(merged.blob, mergedTitle, null);
      await refreshLibrary();
      if (created) {
        notify(
          `Fusion réussie (${merged.pageCount} pages) — les originaux sont conservés.`,
          'success',
        );
        await openDocument(created);
      }
    } catch {
      notify('Échec de la fusion des PDF sélectionnés.', 'error');
    } finally {
      setBusy(false);
    }
  };

  // Reader callbacks
  const handleChangePage = useCallback(
    (nextPage: number) => {
      activePageRef.current = nextPage;
      if (!activeDoc) return;
      const updated: MargeDocument = {
        ...activeDoc,
        lastPage: nextPage,
        updatedAt: Date.now(),
      };
      setDocuments((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
      void saveMargeDocument(updated);
      void recordRecent({
        id: `marge-${updated.id}`,
        appId: 'marge',
        title: updated.title,
        subtitle: `Page ${nextPage} / ${updated.pageCount}`,
        meta: { docId: updated.id, page: nextPage },
      });
    },
    [activeDoc, recordRecent],
  );

  const handleChangeAnnotations = useCallback(
    (next: MargeAnnotation[]) => {
      setAnnotations(next);
      if (activeDocId) {
        void saveDocAnnotations(activeDocId, next);
      }
    },
    [activeDocId],
  );

  const handleChangeReadingNote = useCallback(
    (note: string) => {
      if (!activeDoc) return;
      const updated: MargeDocument = {
        ...activeDoc,
        readingNote: note,
        updatedAt: Date.now(),
      };
      setDocuments((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
      void saveMargeDocument(updated);
    },
    [activeDoc],
  );

  const handleSaveSignatureSlot = async (slot: MargeSignatureSlot) => {
    await saveSignatureSlot(slot);
    await refreshLibrary();
    notify(`${slot.label} enregistrée localement.`, 'success');
  };

  const handleDeleteSignatureSlot = async (slotId: 'signature' | 'initials') => {
    await deleteSignatureSlot(slotId);
    await refreshLibrary();
    notify('Tracé supprimé.', 'info');
  };

  const handlePlaceSignatureFromModal = (slot: MargeSignatureSlot) => {
    if (!activeDocId) return;
    const ann: MargeAnnotation = {
      id: makeId('ann'),
      page: activePageRef.current,
      type: 'signature',
      x: 0.14,
      y: 0.68,
      w: slot.id === 'initials' ? 0.15 : 0.28,
      h: slot.id === 'initials' ? 0.075 : 0.1,
      dataUrl: slot.dataUrl,
      label: slot.label,
      createdAt: Date.now(),
    };
    handleChangeAnnotations([...annotations, ann]);
    notify(`${slot.label} posée sur la page ${activePageRef.current}.`, 'success');
  };

  const handleOrganizerSaveResult = async (
    result: { blob: Blob; pageCount: number },
    mode: 'copy' | 'replace' | 'extract',
  ) => {
    if (!activeDoc) return;
    setBusy(true);
    try {
      if (mode === 'copy' || mode === 'extract') {
        const suffix = mode === 'extract' ? ' (extrait)' : ' (réorganisé)';
        const created = await ingestPdfBlob(
          result.blob,
          `${activeDoc.title}${suffix}`,
          activeDoc.folderId,
        );
        await refreshLibrary();
        if (created) {
          notify(
            `Nouveau PDF « ${created.title} » créé (${result.pageCount} page${
              result.pageCount > 1 ? 's' : ''
            }).`,
            'success',
          );
          await openDocument(created);
        }
      } else {
        // Replace current PDF cleanly
        const loaded = await loadPdfFromBlob(result.blob);
        const thumb = await renderPageThumbnailDataUrl(loaded, 1, 260);
        const newBlobId = makeId('pdf');
        await saveMargePdfBlob(newBlobId, result.blob, `${activeDoc.title}.pdf`);

        const updated: MargeDocument = {
          ...activeDoc,
          blobId: newBlobId,
          pageCount: loaded.numPages,
          size: result.blob.size,
          thumbnailDataUrl: thumb,
          lastPage: Math.min(activeDoc.lastPage, loaded.numPages),
          updatedAt: Date.now(),
        };
        await saveMargeDocument(updated);
        await refreshLibrary();

        if (activePdfRef.current) {
          void disposePdf(activePdfRef.current);
        }
        setActivePdf(loaded);
        setActiveBlob(result.blob);
        setReaderVersion((v) => v + 1);
        notify(`Pages de « ${updated.title} » mises à jour.`, 'success');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCreatedFromImages = async (blob: Blob, title: string) => {
    setBusy(true);
    try {
      const targetFolder =
        activeFolderId !== 'all' && activeFolderId !== 'unfiled' ? activeFolderId : null;
      const created = await ingestPdfBlob(blob, title, targetFolder);
      await refreshLibrary();
      if (created) {
        notify(
          `PDF « ${created.title} » créé (${created.pageCount} page${
            created.pageCount > 1 ? 's' : ''
          }).`,
          'success',
        );
        await openDocument(created);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleToolkitSingleResult = async (
    result: { blob: Blob; pageCount: number },
    mode: 'copy' | 'replace',
    suffix: string,
  ) => {
    if (!activeDoc) return;
    setBusy(true);
    try {
      if (mode === 'copy') {
        const created = await ingestPdfBlob(
          result.blob,
          `${activeDoc.title}${suffix}`,
          activeDoc.folderId,
        );
        await refreshLibrary();
        if (created) {
          notify(`Copie « ${created.title} » créée et ouverte.`, 'success');
          await openDocument(created);
        }
      } else {
        const loaded = await loadPdfFromBlob(result.blob);
        const thumb = await renderPageThumbnailDataUrl(loaded, 1, 260);
        const newBlobId = makeId('pdf');
        await saveMargePdfBlob(newBlobId, result.blob, `${activeDoc.title}.pdf`);

        const updated: MargeDocument = {
          ...activeDoc,
          blobId: newBlobId,
          pageCount: loaded.numPages,
          size: result.blob.size,
          thumbnailDataUrl: thumb,
          lastPage: Math.min(activeDoc.lastPage, loaded.numPages),
          updatedAt: Date.now(),
        };
        await saveMargeDocument(updated);
        await refreshLibrary();

        if (activePdfRef.current) {
          void disposePdf(activePdfRef.current);
        }
        setActivePdf(loaded);
        setActiveBlob(result.blob);
        setReaderVersion((v) => v + 1);
        notify(`Document « ${updated.title} » mis à jour.`, 'success');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleAddSplitResults = async (
    parts: Array<{ label: string; blob: Blob; pageCount: number }>,
  ) => {
    if (!activeDoc) return;
    setBusy(true);
    try {
      let added = 0;
      for (const part of parts) {
        const created = await ingestPdfBlob(
          part.blob,
          `${activeDoc.title} — ${part.label}`,
          activeDoc.folderId,
        );
        if (created) added += 1;
      }
      await refreshLibrary();
      notify(
        `${added} PDF découpé${added > 1 ? 's' : ''} ajouté${added > 1 ? 's' : ''} à votre bibliothèque.`,
        'success',
      );
    } finally {
      setBusy(false);
    }
  };

  const totalLibrarySize = useMemo(
    () => documents.reduce((acc, d) => acc + d.size, 0),
    [documents],
  );

  const statusLine = activeDoc ? (
    <>
      <span className="truncate">
        {activeDoc.title} · {activeDoc.pageCount} page{activeDoc.pageCount > 1 ? 's' : ''} ·{' '}
        {annotations.length} annotation{annotations.length > 1 ? 's' : ''}
      </span>
      <span>Stockage local · {formatBytes(activeDoc.size)}</span>
    </>
  ) : (
    <>
      <span>
        {documents.length} PDF · {folders.length} dossier{folders.length > 1 ? 's' : ''}
      </span>
      <span>Stockage local · {formatBytes(totalLibrarySize)}</span>
    </>
  );

  return (
    <AppShell
      app={app}
      contextTitle={activeDoc ? `Marge · ${activeDoc.title}` : undefined}
      onNewAction={() => void handleCreateDemoPdf()}
      newLabel="PDF de démo (3 p.)"
      onImportAction={() => importInputRef.current?.click()}
      importLabel="Importer des PDF"
      statusLine={statusLine}
    >
      <input
        ref={importInputRef}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void handleImportFiles(e.target.files);
          }
          e.target.value = '';
        }}
      />

      {loadingLibrary ? (
        <div className="py-20 text-center text-xs text-[var(--sk-muted)]">
          Chargement de votre bibliothèque PDF locale…
        </div>
      ) : activeDoc && activePdf && activeBlob ? (
        <ReaderView
          key={`${activeDoc.id}-${readerVersion}`}
          doc={activeDoc}
          pdf={activePdf}
          originalBlob={activeBlob}
          annotations={annotations}
          signatures={signatures}
          onBackToLibrary={() => {
            closeReader();
            setActiveSectionId('library');
          }}
          onChangePage={handleChangePage}
          onChangeAnnotations={handleChangeAnnotations}
          onChangeReadingNote={handleChangeReadingNote}
          onOpenOrganizer={() => setOrganizerOpen(true)}
          onOpenToolkit={(initial) => {
            setToolkitTab(initial);
            setToolkitOpen(true);
          }}
          onOpenSignatureModal={() => setSignatureOpen(true)}
          onNotify={notify}
          onJumpToKarneto={() => openApp('karneto', '__inbox')}
          initialPanel={readerInitialPanel}
        />
      ) : (
        <LibraryView
          documents={documents}
          folders={folders}
          activeFolderId={activeFolderId}
          onSelectFolder={setActiveFolderId}
          onCreateFolder={handleCreateFolder}
          onDeleteFolder={handleDeleteFolder}
          onImportFiles={handleImportFiles}
          onOpenImagesToPdf={() => setImagesToPdfOpen(true)}
          onCreateDemoPdf={handleCreateDemoPdf}
          onOpenDocument={(doc) => void openDocument(doc)}
          onRenameDocument={handleRenameDocument}
          onMoveDocument={handleMoveDocument}
          onDuplicateDocument={handleDuplicateDocument}
          onDeleteDocument={handleDeleteDocument}
          onMergeDocuments={handleMergeDocuments}
          busy={busy}
        />
      )}

      <PageOrganizerModal
        open={organizerOpen}
        pdf={activePdf}
        originalBlob={activeBlob}
        docTitle={activeDoc?.title ?? ''}
        onClose={() => {
          setOrganizerOpen(false);
          if (activeSectionId === 'pages') {
            setActiveSectionId('library');
          }
        }}
        onSaveResult={handleOrganizerSaveResult}
      />

      <SignatureModal
        open={signatureOpen}
        signatures={signatures}
        onClose={() => setSignatureOpen(false)}
        onSaveSlot={handleSaveSignatureSlot}
        onDeleteSlot={handleDeleteSignatureSlot}
        onPlaceSignature={handlePlaceSignatureFromModal}
      />

      <ImagesToPdfModal
        open={imagesToPdfOpen}
        onClose={() => setImagesToPdfOpen(false)}
        onCreatedPdf={handleCreatedFromImages}
      />

      <PdfToolkitModal
        open={toolkitOpen}
        initialTab={toolkitTab}
        originalBlob={activeBlob}
        docTitle={activeDoc?.title ?? ''}
        pageCount={activePdf?.numPages ?? activeDoc?.pageCount ?? 1}
        onClose={() => setToolkitOpen(false)}
        onSaveSingleResult={handleToolkitSingleResult}
        onAddSplitResultsToLibrary={handleAddSplitResults}
        onNotify={notify}
      />
    </AppShell>
  );
}
