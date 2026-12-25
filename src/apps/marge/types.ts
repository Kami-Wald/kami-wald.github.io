export interface MargeFolder {
  id: string;
  name: string;
  createdAt: number;
}

export interface MargeDocument {
  id: string;
  blobId: string;
  title: string;
  folderId: string | null;
  pageCount: number;
  size: number;
  thumbnailDataUrl?: string;
  lastPage: number;
  readingNote: string;
  createdAt: number;
  updatedAt: number;
}

export type AnnotationTool =
  | 'select'
  | 'highlight'
  | 'redact'
  | 'text'
  | 'note'
  | 'draw'
  | 'stamp'
  | 'signature';

export type StampVariant = 'check' | 'date' | 'approved' | 'agreed';

export interface BaseAnnotation {
  id: string;
  page: number; // 1-indexed
  createdAt: number;
}

export interface HighlightAnnotation extends BaseAnnotation {
  type: 'highlight';
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  note?: string;
}

export interface RedactAnnotation extends BaseAnnotation {
  type: 'redact';
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TextAnnotation extends BaseAnnotation {
  type: 'text';
  x: number;
  y: number;
  text: string;
  color: string;
  fontSize: number; // normalized relative to page height (e.g. 0.018)
}

export interface NoteAnnotation extends BaseAnnotation {
  type: 'note';
  x: number;
  y: number;
  text: string;
  color: string;
}

export interface DrawAnnotation extends BaseAnnotation {
  type: 'draw';
  points: Array<{ x: number; y: number }>;
  color: string;
  strokeWidth: number;
}

export interface StampAnnotation extends BaseAnnotation {
  type: 'stamp';
  x: number;
  y: number;
  w: number;
  h: number;
  variant: StampVariant;
  label: string;
  color: string;
}

export interface SignatureAnnotation extends BaseAnnotation {
  type: 'signature';
  x: number;
  y: number;
  w: number;
  h: number;
  dataUrl: string;
  label: string;
}

export type MargeAnnotation =
  | HighlightAnnotation
  | RedactAnnotation
  | TextAnnotation
  | NoteAnnotation
  | DrawAnnotation
  | StampAnnotation
  | SignatureAnnotation;

export interface MargeSignatureSlot {
  id: 'signature' | 'initials';
  label: string;
  dataUrl: string;
  updatedAt: number;
}

export interface PdfSearchHit {
  page: number;
  snippet: string;
  count: number;
}

export interface PageDescriptor {
  id: string;
  source: 'original' | 'inserted';
  insertedIndex?: number;
  sourcePageIndex: number; // 0-indexed
  rotation: number; // 0 | 90 | 180 | 270
}
