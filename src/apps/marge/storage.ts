import {
  deleteRecord,
  getBlob,
  getRecordsByApp,
  putBlob,
  putRecord,
} from '../../core/storage';
import type {
  MargeAnnotation,
  MargeDocument,
  MargeFolder,
  MargeSignatureSlot,
} from './types';

const COL_DOCS = 'documents';
const COL_FOLDERS = 'folders';
const COL_ANNOTATIONS = 'annotations';
const COL_SIGNATURES = 'signatures';

export async function loadMargeLibrary(): Promise<{
  documents: MargeDocument[];
  folders: MargeFolder[];
  signatures: MargeSignatureSlot[];
}> {
  const records = await getRecordsByApp('marge');
  const documents: MargeDocument[] = [];
  const folders: MargeFolder[] = [];
  const signatures: MargeSignatureSlot[] = [];

  for (const rec of records) {
    if (rec.collection === COL_DOCS) {
      documents.push(rec.data as MargeDocument);
    } else if (rec.collection === COL_FOLDERS) {
      folders.push(rec.data as MargeFolder);
    } else if (rec.collection === COL_SIGNATURES) {
      signatures.push(rec.data as MargeSignatureSlot);
    }
  }

  documents.sort((a, b) => b.updatedAt - a.updatedAt);
  folders.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  return { documents, folders, signatures };
}

export async function saveMargeDocument(doc: MargeDocument): Promise<void> {
  await putRecord('marge', COL_DOCS, doc.id, doc, 1);
}

export async function saveMargePdfBlob(blobId: string, blob: Blob, filename: string): Promise<void> {
  await putBlob('marge', blobId, blob, filename);
}

export async function loadMargePdfBlob(blobId: string): Promise<Blob | null> {
  const result = await getBlob('marge', blobId);
  return result?.blob ?? null;
}

export async function deleteMargeDocument(doc: MargeDocument): Promise<void> {
  await deleteRecord('marge', COL_DOCS, doc.id);
  await deleteRecord('marge', COL_ANNOTATIONS, doc.id);
}

export async function saveMargeFolder(folder: MargeFolder): Promise<void> {
  await putRecord('marge', COL_FOLDERS, folder.id, folder, 1);
}

export async function deleteMargeFolder(folderId: string): Promise<void> {
  await deleteRecord('marge', COL_FOLDERS, folderId);
}

export async function loadDocAnnotations(docId: string): Promise<MargeAnnotation[]> {
  const records = await getRecordsByApp('marge');
  const match = records.find((r) => r.collection === COL_ANNOTATIONS && r.id === docId);
  if (!match || !Array.isArray(match.data)) return [];
  return match.data as MargeAnnotation[];
}

export async function saveDocAnnotations(
  docId: string,
  annotations: MargeAnnotation[],
): Promise<void> {
  await putRecord('marge', COL_ANNOTATIONS, docId, annotations, 1);
}

export async function saveSignatureSlot(slot: MargeSignatureSlot): Promise<void> {
  await putRecord('marge', COL_SIGNATURES, slot.id, slot, 1);
}

export async function deleteSignatureSlot(slotId: 'signature' | 'initials'): Promise<void> {
  await deleteRecord('marge', COL_SIGNATURES, slotId);
}
