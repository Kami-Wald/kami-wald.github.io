export type BaliseSectionId = 'notes' | 'daily' | 'postits' | 'archive';

export type NoteColor = 'paper' | 'yellow' | 'sage' | 'sky' | 'peach' | 'lavender';

export type NoteStatus = 'active' | 'archived' | 'trashed';

export interface NoteChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface NoteVoiceMemo {
  id: string;
  /** Key stored via Skouar putBlob('balise', blobId, ...) so ZIP backups include all voice clips */
  blobId: string;
  name: string;
  durationSec: number;
  mimeType: string;
  createdAt: number;
}

export interface NoteImageAttachment {
  id: string;
  dataUrl: string;
  name: string;
  createdAt: number;
}

export interface NoteVersionSnapshot {
  id: string;
  savedAt: number;
  title: string;
  content: string;
}

export interface BaliseNotebook {
  id: string;
  name: string;
  color: string;
  createdAt: number;
}

export interface BaliseNote {
  id: string;
  title: string;
  content: string;
  checklist: NoteChecklistItem[];
  notebookId: string;
  tags: string[];
  color: NoteColor;
  pinned: boolean;
  /** Discreet / blurred mode: hides preview & content until clicked to reveal */
  discreet: boolean;
  /** Ephemeral mode: auto-archives 7 days after creation */
  ephemeral: boolean;
  /** True for Logseq-style Daily Notes */
  isDaily: boolean;
  dailyDate?: string; // YYYY-MM-DD
  voiceMemos: NoteVoiceMemo[];
  images: NoteImageAttachment[];
  versions: NoteVersionSnapshot[];
  status: NoteStatus;
  createdAt: number;
  updatedAt: number;
}

export const NOTE_COLOR_META: Record<
  NoteColor,
  {
    label: string;
    swatch: string;
    cardClass: string;
    editorTintClass: string;
  }
> = {
  paper: {
    label: 'Papier',
    swatch: '#F7F6F2',
    cardClass: 'bg-[var(--sk-surface)] border-[var(--sk-border)]',
    editorTintClass: 'bg-[var(--sk-surface)]',
  },
  yellow: {
    label: 'Post-it soleil',
    swatch: '#F8E9A1',
    cardClass:
      'bg-[#FEF9DC] dark:bg-[#3A331C] border-[#E8D57A] dark:border-[#625529]',
    editorTintClass: 'bg-[#FEFCE8]/60 dark:bg-[#2F2A18]/60',
  },
  sage: {
    label: 'Sauge',
    swatch: '#D4E8DC',
    cardClass:
      'bg-[#ECF6F0] dark:bg-[#1C3328] border-[#B6D9C4] dark:border-[#305A45]',
    editorTintClass: 'bg-[#F0F9F3]/60 dark:bg-[#182B22]/60',
  },
  sky: {
    label: 'Ciel',
    swatch: '#D3E5F5',
    cardClass:
      'bg-[#EDF5FC] dark:bg-[#1B2C3B] border-[#B4D1EB] dark:border-[#2F4E69]',
    editorTintClass: 'bg-[#F0F7FD]/60 dark:bg-[#172533]/60',
  },
  peach: {
    label: 'Pêche',
    swatch: '#F9DAC8',
    cardClass:
      'bg-[#FDF1EA] dark:bg-[#3B261E] border-[#EAC0AA] dark:border-[#664133]',
    editorTintClass: 'bg-[#FEF4EE]/60 dark:bg-[#31201A]/60',
  },
  lavender: {
    label: 'Lavande',
    swatch: '#E4DCF5',
    cardClass:
      'bg-[#F4F0FC] dark:bg-[#2B233B] border-[#CBBCE8] dark:border-[#4D3D6B]',
    editorTintClass: 'bg-[#F6F2FD]/60 dark:bg-[#241E32]/60',
  },
};

export const NOTE_COLOR_ORDER: NoteColor[] = [
  'paper',
  'yellow',
  'sage',
  'sky',
  'peach',
  'lavender',
];
