import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Bookmark,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Columns2,
  Copy,
  Download,
  FilePlus2,
  FileText,
  Heading1,
  Heading2,
  Heading3,
  ImagePlus,
  Info,
  LayoutTemplate,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  Maximize2,
  Minimize2,
  Minus,
  MousePointerClick,
  Plus,
  Quote,
  Scale,
  Smile,
  Star,
  Table2,
  Trash2,
  Type,
  X,
  Zap,
} from 'lucide-react';
import {
  compressImageFile,
  CoverBanner,
  CoverPicker,
  EMOJI_CATEGORIES,
  PageIconDisplay,
  PageIconPicker,
  resolvePageCover,
} from './covers';
import {
  AutomationBlockCard,
  BookmarkBlockCard,
  ButtonBlockCard,
  ColumnsBlockCard,
  FloatingFormatToolbar,
  hasRichSyntax,
  ProsConsBlockCard,
  RichFormattedText,
  TableBlockCard,
} from './RichTextAndBlocks';
import {
  countPageWords,
  extractWikiLinks,
  markdownToBlocks,
  pageToMarkdown,
  uid,
} from './storage';
import {
  BLOCK_TYPE_LABELS,
  type AutomationBlockData,
  type Block,
  type BlockType,
  type CalloutTone,
  type KarnetoDatabase,
  type KarnetoPage,
  type KarnetoPageTemplate,
} from './types';

interface BlockEditorProps {
  page: KarnetoPage;
  allActivePages: KarnetoPage[];
  allDatabases: KarnetoDatabase[];
  customTemplates: KarnetoPageTemplate[];
  focusMode: boolean;
  onToggleFocusMode: () => void;
  onUpdatePage: (pageId: string, updater: (prev: KarnetoPage) => KarnetoPage) => void;
  onSelectPage: (pageId: string) => void;
  onOpenDatabase: (dbId: string) => void;
  onCreateChildPage: (parentId: string, presetTitle?: string) => void;
  onCreateChildFromTemplate: (parentId: string, templateId: string) => void;
  onAddDatabaseRow: (dbId: string, title: string) => void;
  onSaveAsTemplate: (page: KarnetoPage) => void;
  onTrashPage: (pageId: string) => void;
  onNotify: (msg: string) => void;
}

interface SlashItem {
  type: BlockType;
  label: string;
  hint: string;
  keywords: string;
  icon: typeof Type;
  group: 'Texte' | 'Mise en page' | 'Interactif';
}

const SLASH_ITEMS: SlashItem[] = [
  { type: 'paragraph', label: 'Paragraphe', hint: 'Texte simple', keywords: 'texte p paragraphe', icon: Type, group: 'Texte' },
  { type: 'h1', label: 'Titre 1', hint: 'Grande section', keywords: 'h1 titre grand', icon: Heading1, group: 'Texte' },
  { type: 'h2', label: 'Titre 2', hint: 'Sous-section', keywords: 'h2 titre moyen', icon: Heading2, group: 'Texte' },
  { type: 'h3', label: 'Titre 3', hint: 'Petit titre', keywords: 'h3 titre petit', icon: Heading3, group: 'Texte' },
  { type: 'bullet', label: 'Liste à puces', hint: 'Points clés', keywords: 'liste puce bullet -', icon: List, group: 'Texte' },
  { type: 'numbered', label: 'Liste numérotée', hint: 'Étapes 1, 2, 3', keywords: 'liste numero 1 ordonnee', icon: ListOrdered, group: 'Texte' },
  { type: 'todo', label: 'Case à cocher', hint: 'Tâche à suivre', keywords: 'todo tache check case', icon: ListChecks, group: 'Texte' },
  { type: 'quote', label: 'Citation', hint: 'Extrait ou pensée', keywords: 'quote citation extrait', icon: Quote, group: 'Texte' },
  { type: 'callout', label: 'Encadré info', hint: 'Mettre un point en valeur', keywords: 'callout encadre note info', icon: Info, group: 'Mise en page' },
  { type: 'columns', label: 'Colonnes (2 ou 3)', hint: 'Disposer côte à côte', keywords: 'colonnes layout grille side', icon: Columns2, group: 'Mise en page' },
  { type: 'table', label: 'Tableau simple', hint: 'Lignes et colonnes éditables', keywords: 'tableau table grille', icon: Table2, group: 'Mise en page' },
  { type: 'proscons', label: 'Bloc Pour / Contre', hint: 'Comparer avantages et limites', keywords: 'pour contre pros cons comparaison decision', icon: Scale, group: 'Mise en page' },
  { type: 'bookmark', label: 'Carte favori / lien', hint: 'Lien web avec miniature', keywords: 'favori bookmark lien url carte', icon: Bookmark, group: 'Mise en page' },
  { type: 'toggle', label: 'Section dépliable', hint: 'Afficher / masquer du détail', keywords: 'toggle depliable accordeon cache', icon: ChevronRight, group: 'Mise en page' },
  { type: 'image', label: 'Image locale', hint: 'Importer depuis ton appareil', keywords: 'image photo media', icon: ImagePlus, group: 'Mise en page' },
  { type: 'code', label: 'Bloc de code', hint: 'Monospace / extrait technique', keywords: 'code snippet markdown', icon: Code2, group: 'Mise en page' },
  { type: 'divider', label: 'Séparateur', hint: 'Ligne discrète', keywords: 'separateur ligne hr divider', icon: Minus, group: 'Mise en page' },
  { type: 'button', label: 'Bouton d’action', hint: 'Ouvrir une page, base ou lien', keywords: 'bouton action lien navigation', icon: MousePointerClick, group: 'Interactif' },
  { type: 'automation', label: 'Bouton d’automatisation', hint: 'Insérer des blocs ou lancer une action', keywords: 'automatisation bouton macro workflow', icon: Zap, group: 'Interactif' },
];

const CALLOUT_STYLES: Record<CalloutTone, string> = {
  pine: 'bg-[#176B5E]/[0.08] border-[#176B5E]/25 text-[var(--sk-ink)]',
  amber: 'bg-amber-500/[0.09] border-amber-500/28 text-[var(--sk-ink)]',
  slate: 'bg-[#F4F1EA] dark:bg-[var(--sk-surface-muted)]/80 border-[#E2DDD2] dark:border-[var(--sk-border-strong)] text-[var(--sk-ink)]',
  terracotta: 'bg-[#C2593F]/[0.08] border-[#C2593F]/25 text-[var(--sk-ink)]',
};

function createDefaultBlockData(
  type: BlockType,
  pages: KarnetoPage[],
  databases: KarnetoDatabase[],
): Partial<Block> {
  switch (type) {
    case 'callout':
      return { calloutTone: 'pine' };
    case 'toggle':
      return { open: true, details: '' };
    case 'todo':
      return { checked: false };
    case 'columns':
      return {
        columns: [
          { id: uid('col'), title: 'Colonne 1', content: '' },
          { id: uid('col'), title: 'Colonne 2', content: '' },
        ],
      };
    case 'table':
      return {
        table: {
          headers: ['Élément', 'Détail', 'Statut'],
          rows: [
            ['', '', ''],
            ['', '', ''],
          ],
        },
      };
    case 'bookmark':
      return {
        bookmark: { url: '', title: '', description: '' },
      };
    case 'proscons':
      return {
        proscons: {
          prosTitle: 'Pour',
          consTitle: 'Contre',
          pros: [''],
          cons: [''],
        },
      };
    case 'button':
      return {
        button: {
          label: 'Ouvrir une page',
          emoji: '✨',
          style: 'solid',
          actionType: pages.length > 0 ? 'page' : 'url',
          targetId: pages[0]?.id,
        },
      };
    case 'automation':
      return {
        automation: {
          label: 'Ajouter un point du jour',
          emoji: '⚡',
          actionType: 'insert_blocks',
          targetDbId: databases[0]?.id,
          presetBlocks: [
            { type: 'h3', content: 'Point du {{date}}' },
            { type: 'todo', content: 'Action prioritaire' },
            { type: 'paragraph', content: '' },
          ],
        },
      };
    default:
      return {};
  }
}

function AutoTextarea({
  value,
  onChange,
  onKeyDown,
  onPaste,
  onFocus,
  onBlur,
  onSelect,
  placeholder,
  className,
  textareaRef,
}: {
  value: string;
  onChange: (val: string) => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  onPaste?: (e: React.ClipboardEvent<HTMLTextAreaElement>) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  onSelect?: (e: React.SyntheticEvent<HTMLTextAreaElement>) => void;
  placeholder?: string;
  className?: string;
  textareaRef?: (el: HTMLTextAreaElement | null) => void;
}) {
  const localRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const el = localRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(el.scrollHeight, 24)}px`;
  }, [value]);

  return (
    <textarea
      ref={(el) => {
        localRef.current = el;
        textareaRef?.(el);
      }}
      rows={1}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={onKeyDown}
      onPaste={onPaste}
      onFocus={onFocus}
      onBlur={onBlur}
      onSelect={onSelect}
      placeholder={placeholder}
      className={`w-full resize-none overflow-hidden bg-transparent focus:outline-none ${className ?? ''}`}
    />
  );
}

export function BlockEditor({
  page,
  allActivePages,
  allDatabases,
  customTemplates,
  focusMode,
  onToggleFocusMode,
  onUpdatePage,
  onSelectPage,
  onOpenDatabase,
  onCreateChildPage,
  onCreateChildFromTemplate,
  onAddDatabaseRow,
  onSaveAsTemplate,
  onTrashPage,
  onNotify,
}: BlockEditorProps) {
  const [focusedBlockId, setFocusedBlockId] = useState<string | null>(null);
  const [selectionBlockId, setSelectionBlockId] = useState<string | null>(null);
  const [slashMenu, setSlashMenu] = useState<{ blockId: string; query: string; index: number } | null>(null);
  const [wikiMenu, setWikiMenu] = useState<{ blockId: string; query: string; index: number } | null>(null);
  const [coverPickerOpen, setCoverPickerOpen] = useState(false);
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const [emojiMenuOpen, setEmojiMenuOpen] = useState(false);
  const [tagInput, setTagInput] = useState('');
  const [addingTag, setAddingTag] = useState(false);

  const blockRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const imageUploadRef = useRef<HTMLInputElement | null>(null);
  const pendingImageBlockId = useRef<string | null>(null);

  const resolvedCover = useMemo(() => resolvePageCover(page), [page]);

  useEffect(() => {
    setSlashMenu(null);
    setWikiMenu(null);
    setCoverPickerOpen(false);
    setIconPickerOpen(false);
    setEmojiMenuOpen(false);
    setAddingTag(false);
    setSelectionBlockId(null);
  }, [page.id]);

  // Escape exits Focus Mode cleanly
  useEffect(() => {
    if (!focusMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !slashMenu && !wikiMenu && !coverPickerOpen && !iconPickerOpen) {
        onToggleFocusMode();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focusMode, slashMenu, wikiMenu, coverPickerOpen, iconPickerOpen, onToggleFocusMode]);

  const breadcrumbs = useMemo(() => {
    const chain: KarnetoPage[] = [];
    const seen = new Set<string>();
    let cur: KarnetoPage | undefined = page;
    while (cur && !seen.has(cur.id)) {
      chain.unshift(cur);
      seen.add(cur.id);
      cur = cur.parentId ? allActivePages.find((p) => p.id === cur?.parentId) : undefined;
    }
    return chain;
  }, [page, allActivePages]);

  const childPages = useMemo(
    () => allActivePages.filter((p) => p.parentId === page.id),
    [allActivePages, page.id],
  );

  const outgoingLinks = useMemo(() => {
    const titles = extractWikiLinks(page);
    return titles.map((t) => {
      const target = allActivePages.find(
        (p) => p.title.trim().toLowerCase() === t.trim().toLowerCase(),
      );
      return { rawTitle: t, target: target ?? null };
    });
  }, [page, allActivePages]);

  const backlinks = useMemo(() => {
    const myTitle = page.title.trim().toLowerCase();
    if (!myTitle) return [];
    return allActivePages.filter(
      (other) =>
        other.id !== page.id &&
        extractWikiLinks(other).some((l) => l.trim().toLowerCase() === myTitle),
    );
  }, [page, allActivePages]);

  const wordCount = useMemo(() => countPageWords(page), [page]);

  const mutateBlocks = (fn: (blocks: Block[]) => Block[]) => {
    onUpdatePage(page.id, (prev) => ({
      ...prev,
      blocks: fn(prev.blocks),
      updatedAt: Date.now(),
    }));
  };

  const focusBlock = (blockId: string) => {
    setFocusedBlockId(blockId);
    window.setTimeout(() => {
      const el = blockRefs.current[blockId];
      if (el) {
        el.focus();
        const len = el.value.length;
        el.setSelectionRange(len, len);
      }
    }, 20);
  };

  const updateBlock = (blockId: string, patch: Partial<Block>) => {
    mutateBlocks((blocks) => blocks.map((b) => (b.id === blockId ? { ...b, ...patch } : b)));
  };

  const insertBlockAfter = (afterId: string | null, type: BlockType = 'paragraph', content = '') => {
    const created: Block = {
      id: uid('blk'),
      type,
      content,
      ...createDefaultBlockData(type, allActivePages, allDatabases),
    };
    mutateBlocks((blocks) => {
      if (!afterId) return [...blocks, created];
      const idx = blocks.findIndex((b) => b.id === afterId);
      if (idx === -1) return [...blocks, created];
      const next = [...blocks];
      next.splice(idx + 1, 0, created);
      return next;
    });
    if (
      type !== 'divider' &&
      type !== 'image' &&
      type !== 'columns' &&
      type !== 'table' &&
      type !== 'bookmark' &&
      type !== 'proscons' &&
      type !== 'button' &&
      type !== 'automation'
    ) {
      focusBlock(created.id);
    }
    if (type === 'image') {
      pendingImageBlockId.current = created.id;
      window.setTimeout(() => imageUploadRef.current?.click(), 30);
    }
    return created.id;
  };

  const deleteBlock = (blockId: string) => {
    mutateBlocks((blocks) => {
      const idx = blocks.findIndex((b) => b.id === blockId);
      const filtered = blocks.filter((b) => b.id !== blockId);
      if (filtered.length === 0) {
        const fresh: Block = { id: uid('blk'), type: 'paragraph', content: '' };
        focusBlock(fresh.id);
        return [fresh];
      }
      const prevTarget = filtered[Math.max(0, idx - 1)];
      if (prevTarget) focusBlock(prevTarget.id);
      return filtered;
    });
  };

  const moveBlock = (blockId: string, dir: -1 | 1) => {
    mutateBlocks((blocks) => {
      const idx = blocks.findIndex((b) => b.id === blockId);
      const target = idx + dir;
      if (idx === -1 || target < 0 || target >= blocks.length) return blocks;
      const next = [...blocks];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const applySlashChoice = (blockId: string, type: BlockType) => {
    const defaults = createDefaultBlockData(type, allActivePages, allDatabases);
    updateBlock(blockId, { type, content: '', ...defaults });
    setSlashMenu(null);
    if (type === 'image') {
      pendingImageBlockId.current = blockId;
      window.setTimeout(() => imageUploadRef.current?.click(), 30);
    } else if (
      type !== 'divider' &&
      type !== 'columns' &&
      type !== 'table' &&
      type !== 'bookmark' &&
      type !== 'proscons' &&
      type !== 'button' &&
      type !== 'automation'
    ) {
      focusBlock(blockId);
    }
  };

  const filteredSlashItems = useMemo(() => {
    if (!slashMenu) return [];
    const q = slashMenu.query.trim().toLowerCase();
    if (!q) return SLASH_ITEMS;
    return SLASH_ITEMS.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.keywords.includes(q) ||
        item.hint.toLowerCase().includes(q),
    );
  }, [slashMenu]);

  const filteredWikiPages = useMemo(() => {
    if (!wikiMenu) return [];
    const q = wikiMenu.query.trim().toLowerCase();
    return allActivePages
      .filter((p) => p.id !== page.id && (!q || p.title.toLowerCase().includes(q)))
      .slice(0, 6);
  }, [wikiMenu, allActivePages, page.id]);

  const applyWikiChoice = (block: Block, targetTitle: string) => {
    const idx = block.content.lastIndexOf('[[');
    if (idx === -1) return;
    const nextContent = `${block.content.slice(0, idx)}[[${targetTitle}]] `;
    updateBlock(block.id, { content: nextContent });
    setWikiMenu(null);
    focusBlock(block.id);
  };

  const handleTextChange = (block: Block, val: string) => {
    // Live markdown shortcuts at start of empty paragraph
    if (block.type === 'paragraph') {
      if (val === '# ') {
        updateBlock(block.id, { type: 'h1', content: '' });
        return;
      }
      if (val === '## ') {
        updateBlock(block.id, { type: 'h2', content: '' });
        return;
      }
      if (val === '### ') {
        updateBlock(block.id, { type: 'h3', content: '' });
        return;
      }
      if (val === '- ' || val === '* ') {
        updateBlock(block.id, { type: 'bullet', content: '' });
        return;
      }
      if (val === '1. ') {
        updateBlock(block.id, { type: 'numbered', content: '' });
        return;
      }
      if (val === '[] ' || val === '[ ] ') {
        updateBlock(block.id, { type: 'todo', content: '', checked: false });
        return;
      }
      if (val === '> ') {
        updateBlock(block.id, { type: 'quote', content: '' });
        return;
      }
      if (val === '---') {
        updateBlock(block.id, { type: 'divider', content: '' });
        insertBlockAfter(block.id, 'paragraph', '');
        return;
      }
    }

    updateBlock(block.id, { content: val });

    if (val.startsWith('/') && !val.includes(' ')) {
      setSlashMenu({ blockId: block.id, query: val.slice(1), index: 0 });
      setWikiMenu(null);
      return;
    }
    if (slashMenu?.blockId === block.id) setSlashMenu(null);

    const lastOpen = val.lastIndexOf('[[');
    const lastClose = val.lastIndexOf(']]');
    if (lastOpen !== -1 && lastOpen > lastClose) {
      setWikiMenu({ blockId: block.id, query: val.slice(lastOpen + 2), index: 0 });
    } else if (wikiMenu?.blockId === block.id) {
      setWikiMenu(null);
    }
  };

  const handleBlockKeyDown = (block: Block, e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (slashMenu && slashMenu.blockId === block.id && filteredSlashItems.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSlashMenu((s) => (s ? { ...s, index: (s.index + 1) % filteredSlashItems.length } : null));
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSlashMenu((s) =>
          s
            ? { ...s, index: (s.index - 1 + filteredSlashItems.length) % filteredSlashItems.length }
            : null,
        );
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        applySlashChoice(block.id, filteredSlashItems[slashMenu.index]?.type ?? 'paragraph');
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setSlashMenu(null);
        return;
      }
    }

    if (wikiMenu && wikiMenu.blockId === block.id && filteredWikiPages.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setWikiMenu((w) => (w ? { ...w, index: (w.index + 1) % filteredWikiPages.length } : null));
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setWikiMenu((w) =>
          w
            ? { ...w, index: (w.index - 1 + filteredWikiPages.length) % filteredWikiPages.length }
            : null,
        );
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        const chosen = filteredWikiPages[wikiMenu.index];
        if (chosen) applyWikiChoice(block, chosen.title);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setWikiMenu(null);
        return;
      }
    }

    if (e.key === 'Enter' && !e.shiftKey && block.type !== 'code') {
      e.preventDefault();
      if ((block.type === 'bullet' || block.type === 'numbered' || block.type === 'todo') && !block.content.trim()) {
        updateBlock(block.id, { type: 'paragraph', content: '' });
        return;
      }
      const nextType: BlockType =
        block.type === 'bullet' || block.type === 'numbered' || block.type === 'todo'
          ? block.type
          : 'paragraph';
      insertBlockAfter(block.id, nextType, '');
      return;
    }

    if (e.key === 'Backspace' && block.content === '' && page.blocks.length > 1) {
      e.preventDefault();
      if (block.type !== 'paragraph') {
        updateBlock(block.id, { type: 'paragraph' });
      } else {
        deleteBlock(block.id);
      }
    }
  };

  const handleBlockPaste = (block: Block, e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    // Support pasting image directly from clipboard!
    const items = e.clipboardData?.items;
    if (items) {
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            void compressImageFile(file, 1200).then((dataUrl) => {
              const newId = uid('blk');
              mutateBlocks((blocks) => {
                const idx = blocks.findIndex((b) => b.id === block.id);
                const next = [...blocks];
                next.splice(idx + 1, 0, {
                  id: newId,
                  type: 'image',
                  content: '',
                  imageUrl: dataUrl,
                  caption: 'Image collée',
                });
                return next;
              });
              onNotify('Image collée et sauvegardée en local (hors ligne).');
            });
            return;
          }
        }
      }
    }

    const pasted = e.clipboardData.getData('text/plain');
    if (!pasted || !pasted.includes('\n')) return;
    const looksStructured = /^(#{1,3} |[-*+] |\d+\. |> |- \[[ xX]\] |```)/m.test(pasted);
    if (!looksStructured) return;

    e.preventDefault();
    const parsed = markdownToBlocks(pasted);
    if (parsed.length === 0) return;

    mutateBlocks((blocks) => {
      const idx = blocks.findIndex((b) => b.id === block.id);
      if (idx === -1) return [...blocks, ...parsed];
      const next = [...blocks];
      if (!block.content.trim()) {
        next.splice(idx, 1, ...parsed);
      } else {
        next.splice(idx + 1, 0, ...parsed);
      }
      return next;
    });
    onNotify(`${parsed.length} blocs collés depuis le Markdown.`);
  };

  const handleApplyInlineFormat = (block: Block, prefix: string, suffix: string) => {
    const el = blockRefs.current[block.id];
    if (!el) return;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    if (end <= start) return;

    const selected = block.content.slice(start, end);
    const nextContent =
      block.content.slice(0, start) + prefix + selected + suffix + block.content.slice(end);
    updateBlock(block.id, { content: nextContent });
    setSelectionBlockId(null);

    window.setTimeout(() => {
      el.focus();
      const cursorPos = start + prefix.length + selected.length + suffix.length;
      el.setSelectionRange(cursorPos, cursorPos);
    }, 15);
  };

  const handleInsertEmojiInBlock = (blockId: string, emoji: string) => {
    const block = page.blocks.find((b) => b.id === blockId);
    if (!block) return;
    const el = blockRefs.current[blockId];
    const start = el?.selectionStart ?? block.content.length;
    const end = el?.selectionEnd ?? block.content.length;
    const nextContent =
      block.content.slice(0, start) + emoji + block.content.slice(end);
    updateBlock(blockId, { content: nextContent });
    setSelectionBlockId(null);
    window.setTimeout(() => {
      if (el) {
        el.focus();
        const pos = start + emoji.length;
        el.setSelectionRange(pos, pos);
      }
    }, 15);
  };

  const handleRunAutomation = (blockId: string, auto: AutomationBlockData) => {
    const todayFr = new Intl.DateTimeFormat('fr-FR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date());

    if (auto.actionType === 'insert_blocks') {
      const presets = auto.presetBlocks ?? [];
      if (presets.length === 0) {
        onNotify('Ajoute au moins un bloc à générer dans « Configurer ».');
        return;
      }
      const created: Block[] = presets.map((p) => ({
        id: uid('blk'),
        type: p.type,
        content: p.content.replace(/\{\{date\}\}/gi, todayFr),
        checked: p.type === 'todo' ? false : undefined,
        calloutTone: p.type === 'callout' ? 'pine' : undefined,
      }));
      mutateBlocks((blocks) => {
        const idx = blocks.findIndex((b) => b.id === blockId);
        const next = [...blocks];
        next.splice(idx === -1 ? next.length : idx + 1, 0, ...created);
        return next;
      });
      onNotify(`${created.length} bloc(s) généré(s) automatiquement.`);
      return;
    }

    if (auto.actionType === 'create_subpage') {
      onCreateChildFromTemplate(page.id, auto.templateId || 'tpl-reunion');
      return;
    }

    if (auto.actionType === 'add_db_row') {
      const targetDbId = auto.targetDbId || allDatabases[0]?.id;
      if (!targetDbId) {
        onNotify('Aucune base active trouvée.');
        return;
      }
      const title = (auto.rowTitle || `Entrée du ${todayFr}`).replace(/\{\{date\}\}/gi, todayFr);
      onAddDatabaseRow(targetDbId, title);
      return;
    }

    if (auto.actionType === 'reset_todos') {
      mutateBlocks((blocks) =>
        blocks.map((b) => (b.type === 'todo' ? { ...b, checked: false } : b)),
      );
      onNotify('Toutes les cases à cocher de la page ont été réinitialisées.');
      return;
    }

    if (auto.actionType === 'check_all_todos') {
      mutateBlocks((blocks) =>
        blocks.map((b) => (b.type === 'todo' ? { ...b, checked: true } : b)),
      );
      onNotify('Toutes les cases à cocher de la page sont marquées terminées.');
    }
  };

  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetBlockId = pendingImageBlockId.current;
    if (!file || !targetBlockId) return;
    try {
      const dataUrl = await compressImageFile(file, 1200);
      updateBlock(targetBlockId, {
        type: 'image',
        imageUrl: dataUrl,
        caption: file.name.replace(/\.[^.]+$/, ''),
      });
      onNotify('Image ajoutée localement.');
    } catch {
      onNotify('Impossible de charger cette image.');
    }
    e.target.value = '';
    pendingImageBlockId.current = null;
  };

  const handleExportMarkdown = () => {
    const md = pageToMarkdown(page);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(page.title || 'note').toLowerCase().replace(/[^a-z0-9àâéèêëîïôùûüç-]+/gi, '-')}.md`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Page exportée en Markdown (.md).');
  };

  const handleCopyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(pageToMarkdown(page));
      onNotify('Contenu Markdown copié.');
    } catch {
      onNotify('Copie impossible dans ce navigateur.');
    }
  };

  const handleAddTag = () => {
    const clean = tagInput.trim().replace(/^#/, '');
    if (!clean) {
      setAddingTag(false);
      return;
    }
    if (!page.tags.includes(clean)) {
      onUpdatePage(page.id, (prev) => ({
        ...prev,
        tags: [...prev.tags, clean],
        updatedAt: Date.now(),
      }));
    }
    setTagInput('');
    setAddingTag(false);
  };

  let numberedCounter = 0;

  return (
    <div
      className={`mx-auto transition-all duration-200 ${
        focusMode ? 'max-w-3xl py-4' : 'max-w-4xl'
      }`}
    >
      <input
        ref={imageUploadRef}
        type="file"
        accept="image/*"
        onChange={handleImageFileChange}
        className="hidden"
      />

      {/* Craft Elevated Paper Document Card */}
      <article className="rounded-3xl border border-[#E7E2D8] dark:border-[var(--sk-border)] bg-white dark:bg-[var(--sk-surface)] shadow-[0_4px_24px_rgba(23,107,94,0.06)] overflow-visible">
        {/* Top Utility & Breadcrumbs Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 sm:px-8 pt-4 pb-3 border-b border-[#F2EFE8] dark:border-[var(--sk-border)]">
          <nav className="flex items-center gap-1 text-xs text-[var(--sk-muted)] min-w-0">
            {breadcrumbs.map((crumb, idx) => (
              <span key={crumb.id} className="inline-flex items-center gap-1 min-w-0">
                {idx > 0 && <ChevronRight className="w-3 h-3 shrink-0 opacity-60" />}
                <button
                  type="button"
                  onClick={() => onSelectPage(crumb.id)}
                  className={`truncate max-w-[160px] hover:text-[#176B5E] cursor-pointer ${
                    crumb.id === page.id ? 'text-[var(--sk-ink)] font-medium' : ''
                  }`}
                >
                  {crumb.title || 'Sans titre'}
                </button>
              </span>
            ))}
          </nav>

          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() =>
                onUpdatePage(page.id, (prev) => ({
                  ...prev,
                  favorite: !prev.favorite,
                  updatedAt: Date.now(),
                }))
              }
              title={page.favorite ? 'Retirer des favoris' : 'Épingler dans les favoris'}
              className={`p-1.5 rounded-xl transition-colors cursor-pointer ${
                page.favorite
                  ? 'text-[#C88A2E] bg-[#C88A2E]/12'
                  : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[#F4F1EA] dark:hover:bg-[var(--sk-surface-muted)]'
              }`}
            >
              <Star className={`w-4 h-4 ${page.favorite ? 'fill-[#C88A2E]' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => setCoverPickerOpen((v) => !v)}
              title="Personnaliser la couverture"
              className={`px-2.5 py-1.5 rounded-xl text-xs transition-colors cursor-pointer ${
                coverPickerOpen
                  ? 'bg-[#176B5E]/12 text-[#176B5E] font-medium'
                  : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[#F4F1EA] dark:hover:bg-[var(--sk-surface-muted)]'
              }`}
            >
              Couverture
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setEmojiMenuOpen((v) => !v)}
                title="Insérer une émoticône dans le texte"
                className="p-1.5 rounded-xl text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[#F4F1EA] dark:hover:bg-[var(--sk-surface-muted)] cursor-pointer"
              >
                <Smile className="w-4 h-4" />
              </button>
              {emojiMenuOpen && (
                <div className="absolute right-0 top-full mt-1.5 z-40 w-64 rounded-2xl border border-[#E2DDD2] dark:border-[var(--sk-border-strong)] bg-white dark:bg-[var(--sk-surface)] shadow-xl p-3 space-y-2 max-h-64 overflow-y-auto">
                  {EMOJI_CATEGORIES.map((cat) => (
                    <div key={cat.label}>
                      <p className="text-[10px] font-semibold uppercase text-[var(--sk-muted)] mb-1">
                        {cat.label}
                      </p>
                      <div className="grid grid-cols-8 gap-0.5">
                        {cat.items.map((em) => (
                          <button
                            key={em}
                            type="button"
                            onClick={() => {
                              const targetId = focusedBlockId ?? page.blocks[0]?.id;
                              if (targetId) handleInsertEmojiInBlock(targetId, em);
                              setEmojiMenuOpen(false);
                            }}
                            className="h-7 w-7 rounded-lg hover:bg-[#F4F1EA] dark:hover:bg-[var(--sk-surface-muted)] flex items-center justify-center text-base cursor-pointer"
                          >
                            {em}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => onSaveAsTemplate(page)}
              title="Enregistrer cette page comme modèle personnel"
              className="p-1.5 rounded-xl text-[var(--sk-muted)] hover:text-[#176B5E] hover:bg-[#F4F1EA] dark:hover:bg-[var(--sk-surface-muted)] cursor-pointer"
            >
              <LayoutTemplate className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onToggleFocusMode}
              title={focusMode ? 'Quitter le mode Focus (Échap)' : 'Mode Focus (écriture zen)'}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs transition-colors cursor-pointer ${
                focusMode
                  ? 'bg-[#176B5E] text-white font-medium'
                  : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[#F4F1EA] dark:hover:bg-[var(--sk-surface-muted)]'
              }`}
            >
              {focusMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{focusMode ? 'Quitter Focus' : 'Focus'}</span>
            </button>

            <button
              type="button"
              onClick={handleCopyMarkdown}
              title="Copier en Markdown"
              className="p-1.5 rounded-xl text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[#F4F1EA] dark:hover:bg-[var(--sk-surface-muted)] cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={handleExportMarkdown}
              title="Exporter en .md"
              className="p-1.5 rounded-xl text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[#F4F1EA] dark:hover:bg-[var(--sk-surface-muted)] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => onTrashPage(page.id)}
              title="Mettre à la corbeille"
              className="p-1.5 rounded-xl text-[var(--sk-muted)] hover:text-red-600 hover:bg-red-500/10 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Cover Picker Popover */}
        {coverPickerOpen && (
          <div className="px-5 sm:px-8 pt-4">
            <CoverPicker
              current={resolvedCover}
              onChange={(nextCover) =>
                onUpdatePage(page.id, (prev) => ({
                  ...prev,
                  cover: nextCover,
                  coverTone: 'none',
                  coverUrl: undefined,
                  updatedAt: Date.now(),
                }))
              }
              onClose={() => setCoverPickerOpen(false)}
              onNotify={onNotify}
            />
          </div>
        )}

        {/* Craft Rounded Cover Banner */}
        <div className="px-5 sm:px-8 pt-5">
          {resolvedCover.kind !== 'none' && (
            <div className="group relative h-40 sm:h-48 w-full rounded-2xl overflow-hidden shadow-xs">
              <CoverBanner cover={resolvedCover} className="w-full h-full" />
              <button
                type="button"
                onClick={() => setCoverPickerOpen((v) => !v)}
                className="opacity-0 group-hover:opacity-100 absolute top-3 right-3 px-3 py-1.5 rounded-xl bg-black/55 hover:bg-black/75 text-white text-xs font-medium transition-opacity cursor-pointer"
              >
                Changer la couverture
              </button>
            </div>
          )}

          {/* Overlapping Elevated Page Icon Tile */}
          <div className={`relative flex items-end gap-3 ${resolvedCover.kind !== 'none' ? '-mt-8 ml-4 mb-3' : 'mb-3'}`}>
            <div className="relative">
              <button
                type="button"
                onClick={() => setIconPickerOpen((v) => !v)}
                title="Choisir ou modifier l’icône de la page"
                className={`w-14 h-14 rounded-2xl border border-[#E7E2D8] dark:border-[var(--sk-border-strong)] bg-white dark:bg-[var(--sk-surface)] shadow-md hover:shadow-lg hover:border-[#176B5E]/50 flex items-center justify-center transition-all cursor-pointer ${
                  !page.icon ? 'text-[var(--sk-muted)] hover:text-[#176B5E]' : ''
                }`}
              >
                {page.icon ? (
                  <PageIconDisplay icon={page.icon} size="lg" />
                ) : (
                  <Smile className="w-6 h-6" />
                )}
              </button>

              {iconPickerOpen && (
                <div className="absolute left-0 top-full mt-2 z-40">
                  <PageIconPicker
                    current={page.icon}
                    onSelect={(nextIcon) =>
                      onUpdatePage(page.id, (prev) => ({
                        ...prev,
                        icon: nextIcon,
                        updatedAt: Date.now(),
                      }))
                    }
                    onClose={() => setIconPickerOpen(false)}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Editorial Craft Title & Subtitle */}
          <div className="space-y-1.5">
            <input
              type="text"
              value={page.title}
              onChange={(e) =>
                onUpdatePage(page.id, (prev) => ({
                  ...prev,
                  title: e.target.value,
                  updatedAt: Date.now(),
                }))
              }
              placeholder="Titre de la page…"
              className="w-full bg-transparent font-serif text-3xl sm:text-4xl font-semibold tracking-tight text-[#174A41] dark:text-[var(--sk-ink)] placeholder:text-[var(--sk-muted)]/50 focus:outline-none"
            />
            <input
              type="text"
              value={page.subtitle ?? ''}
              onChange={(e) =>
                onUpdatePage(page.id, (prev) => ({
                  ...prev,
                  subtitle: e.target.value,
                  updatedAt: Date.now(),
                }))
              }
              placeholder="Ajouter un sous-titre ou résumé…"
              className="w-full bg-transparent text-sm text-[var(--sk-muted)] placeholder:text-[var(--sk-muted)]/50 focus:outline-none"
            />

            {/* Inline Tags + Word Count */}
            <div className="flex flex-wrap items-center gap-2 pt-1.5 text-xs text-[var(--sk-muted)]">
              <span className="tabular-nums">{wordCount} mots</span>
              <span>·</span>
              {page.tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 text-[#176B5E] dark:text-[#6fd4c3] font-medium"
                >
                  #{tag}
                  <button
                    type="button"
                    onClick={() =>
                      onUpdatePage(page.id, (prev) => ({
                        ...prev,
                        tags: prev.tags.filter((t) => t !== tag),
                        updatedAt: Date.now(),
                      }))
                    }
                    className="opacity-50 hover:opacity-100 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
              {addingTag ? (
                <input
                  type="text"
                  autoFocus
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onBlur={handleAddTag}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAddTag();
                    if (e.key === 'Escape') setAddingTag(false);
                  }}
                  placeholder="tag…"
                  className="w-24 px-2 py-0.5 rounded-lg border border-[#176B5E] bg-transparent text-xs text-[var(--sk-ink)] focus:outline-none"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setAddingTag(true)}
                  className="hover:text-[#176B5E] cursor-pointer"
                >
                  + tag
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Blocks Canvas */}
        <div className="px-5 sm:px-8 py-6 space-y-2.5">
          {page.blocks.map((block, bIdx) => {
            if (block.type === 'numbered') numberedCounter += 1;
            else numberedCounter = 0;

            const isFocused = focusedBlockId === block.id;
            const showSelectionBar = selectionBlockId === block.id && isFocused;
            const isStructuredBlock =
              block.type === 'divider' ||
              block.type === 'image' ||
              block.type === 'columns' ||
              block.type === 'table' ||
              block.type === 'bookmark' ||
              block.type === 'proscons' ||
              block.type === 'button' ||
              block.type === 'automation';

            const showRenderedPreview =
              !isFocused &&
              !isStructuredBlock &&
              block.type !== 'code' &&
              block.content.trim().length > 0 &&
              hasRichSyntax(block.content);

            const textStyleClass =
              block.type === 'h1'
                ? 'font-serif text-2xl font-semibold text-[#174A41] dark:text-[var(--sk-ink)] pt-3'
                : block.type === 'h2'
                  ? 'font-serif text-xl font-semibold text-[var(--sk-ink)] pt-2'
                  : block.type === 'h3'
                    ? 'text-base font-semibold text-[var(--sk-ink)] pt-1'
                    : block.type === 'quote'
                      ? 'italic text-[15px] text-[var(--sk-muted)]'
                      : block.type === 'todo' && block.checked
                        ? 'line-through text-[var(--sk-muted)] text-[15px]'
                        : 'text-[15px] leading-relaxed text-[var(--sk-ink)]';

            return (
              <div key={block.id} className="group relative flex items-start gap-1.5">
                {/* Subtle Craft Block Controls */}
                <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 flex items-center gap-0.5 pt-1 shrink-0 transition-opacity">
                  <button
                    type="button"
                    onClick={() => insertBlockAfter(block.id, 'paragraph', '')}
                    title="Ajouter un bloc en dessous"
                    className="p-1 rounded-lg text-[var(--sk-muted)] hover:text-[#176B5E] hover:bg-[#F4F1EA] dark:hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={bIdx === 0}
                    onClick={() => moveBlock(block.id, -1)}
                    title="Monter"
                    className="p-1 rounded-lg text-[var(--sk-muted)] hover:text-[var(--sk-ink)] disabled:opacity-25 cursor-pointer"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    disabled={bIdx === page.blocks.length - 1}
                    onClick={() => moveBlock(block.id, 1)}
                    title="Descendre"
                    className="p-1 rounded-lg text-[var(--sk-muted)] hover:text-[var(--sk-ink)] disabled:opacity-25 cursor-pointer"
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteBlock(block.id)}
                    title="Supprimer le bloc"
                    className="p-1 rounded-lg text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>

                {/* Block Content Body */}
                <div className="flex-1 min-w-0 relative">
                  {/* Floating Text Selection Toolbar */}
                  {showSelectionBar && (
                    <div className="mb-1.5">
                      <FloatingFormatToolbar
                        onApplyWrap={(pre, suf) => handleApplyInlineFormat(block, pre, suf)}
                        onInsertEmoji={(em) => handleInsertEmojiInBlock(block.id, em)}
                      />
                    </div>
                  )}

                  {block.type === 'divider' ? (
                    <hr className="my-3 border-t border-[#E7E2D8] dark:border-[var(--sk-border)]" />
                  ) : block.type === 'columns' ? (
                    <ColumnsBlockCard
                      columns={block.columns ?? []}
                      onChange={(columns) => updateBlock(block.id, { columns })}
                    />
                  ) : block.type === 'table' ? (
                    <TableBlockCard
                      table={block.table ?? { headers: ['Colonne 1', 'Colonne 2'], rows: [['', '']] }}
                      onChange={(table) => updateBlock(block.id, { table })}
                    />
                  ) : block.type === 'bookmark' ? (
                    <BookmarkBlockCard
                      bookmark={block.bookmark ?? { url: '', title: '' }}
                      onChange={(bookmark) => updateBlock(block.id, { bookmark })}
                    />
                  ) : block.type === 'proscons' ? (
                    <ProsConsBlockCard
                      data={
                        block.proscons ?? {
                          prosTitle: 'Pour',
                          consTitle: 'Contre',
                          pros: [''],
                          cons: [''],
                        }
                      }
                      onChange={(proscons) => updateBlock(block.id, { proscons })}
                    />
                  ) : block.type === 'button' ? (
                    <ButtonBlockCard
                      data={
                        block.button ?? {
                          label: 'Ouvrir',
                          emoji: '✨',
                          style: 'solid',
                          actionType: 'page',
                          targetId: allActivePages[0]?.id,
                        }
                      }
                      pages={allActivePages}
                      databases={allDatabases}
                      onChange={(button) => updateBlock(block.id, { button })}
                      onOpenPage={onSelectPage}
                      onOpenDatabase={onOpenDatabase}
                    />
                  ) : block.type === 'automation' ? (
                    <AutomationBlockCard
                      data={
                        block.automation ?? {
                          label: 'Ajouter un point du jour',
                          emoji: '⚡',
                          actionType: 'insert_blocks',
                        }
                      }
                      databases={allDatabases}
                      customTemplates={customTemplates}
                      onChange={(automation) => updateBlock(block.id, { automation })}
                      onRun={(auto) => handleRunAutomation(block.id, auto)}
                    />
                  ) : block.type === 'image' ? (
                    <div className="rounded-2xl border border-[#EAE4D9] dark:border-[var(--sk-border)] bg-[#FAF8F4] dark:bg-[var(--sk-bg)]/50 p-3 space-y-2">
                      {block.imageUrl ? (
                        <img
                          src={block.imageUrl}
                          alt={block.caption || 'Image locale'}
                          referrerPolicy="no-referrer"
                          className="max-h-96 w-full object-contain rounded-xl"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            pendingImageBlockId.current = block.id;
                            imageUploadRef.current?.click();
                          }}
                          className="w-full py-8 rounded-xl border border-dashed border-[#DCD6C9] hover:border-[#176B5E] text-xs text-[var(--sk-muted)] flex flex-col items-center gap-1.5 cursor-pointer"
                        >
                          <ImagePlus className="w-5 h-5 text-[#176B5E]" />
                          <span>Choisir une image locale</span>
                        </button>
                      )}
                      <input
                        type="text"
                        value={block.caption ?? ''}
                        onChange={(e) => updateBlock(block.id, { caption: e.target.value })}
                        placeholder="Légende de l’image…"
                        className="w-full bg-transparent text-xs text-center text-[var(--sk-muted)] focus:outline-none"
                      />
                    </div>
                  ) : block.type === 'callout' ? (
                    <div
                      className={`rounded-2xl border px-4 py-3 flex items-start gap-3 ${
                        CALLOUT_STYLES[block.calloutTone ?? 'pine']
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          const order: CalloutTone[] = ['pine', 'amber', 'slate', 'terracotta'];
                          const nextTone =
                            order[(order.indexOf(block.calloutTone ?? 'pine') + 1) % order.length];
                          updateBlock(block.id, { calloutTone: nextTone });
                        }}
                        title="Changer la teinte de l’encadré"
                        className="mt-0.5 p-1 rounded-lg hover:bg-black/5 cursor-pointer shrink-0"
                      >
                        <Info className="w-4 h-4 text-[#176B5E]" />
                      </button>
                      <div className="flex-1 min-w-0">
                        {showRenderedPreview ? (
                          <div
                            onClick={() => focusBlock(block.id)}
                            className="text-sm leading-relaxed cursor-text"
                          >
                            <RichFormattedText
                              text={block.content}
                              allPages={allActivePages}
                              onOpenPage={onSelectPage}
                              onCreateLinkedPage={(t) => onCreateChildPage(page.id, t)}
                            />
                          </div>
                        ) : (
                          <AutoTextarea
                            value={block.content}
                            onChange={(v) => handleTextChange(block, v)}
                            onKeyDown={(e) => handleBlockKeyDown(block, e)}
                            onPaste={(e) => handleBlockPaste(block, e)}
                            onFocus={() => setFocusedBlockId(block.id)}
                            onBlur={() => {
                              setFocusedBlockId((cur) => (cur === block.id ? null : cur));
                              setSelectionBlockId((cur) => (cur === block.id ? null : cur));
                            }}
                            onSelect={(e) => {
                              const el = e.currentTarget;
                              setSelectionBlockId(
                                el.selectionEnd > el.selectionStart ? block.id : null,
                              );
                            }}
                            textareaRef={(el) => {
                              blockRefs.current[block.id] = el;
                            }}
                            placeholder="Note mise en valeur…"
                            className="text-sm leading-relaxed"
                          />
                        )}
                      </div>
                    </div>
                  ) : block.type === 'toggle' ? (
                    <div className="rounded-2xl border border-[#EAE4D9] dark:border-[var(--sk-border)] bg-[#FAF8F4]/70 dark:bg-[var(--sk-bg)]/40 px-3.5 py-2.5 space-y-2">
                      <div className="flex items-start gap-2">
                        <button
                          type="button"
                          onClick={() => updateBlock(block.id, { open: !block.open })}
                          className="mt-1 p-0.5 rounded text-[var(--sk-muted)] hover:text-[#176B5E] cursor-pointer"
                        >
                          {block.open ? (
                            <ChevronDown className="w-4 h-4" />
                          ) : (
                            <ChevronRight className="w-4 h-4" />
                          )}
                        </button>
                        <AutoTextarea
                          value={block.content}
                          onChange={(v) => handleTextChange(block, v)}
                          onKeyDown={(e) => handleBlockKeyDown(block, e)}
                          onFocus={() => setFocusedBlockId(block.id)}
                          textareaRef={(el) => {
                            blockRefs.current[block.id] = el;
                          }}
                          placeholder="Titre de la section dépliable…"
                          className="text-sm font-medium text-[var(--sk-ink)]"
                        />
                      </div>
                      {block.open && (
                        <div className="pl-6">
                          <AutoTextarea
                            value={block.details ?? ''}
                            onChange={(v) => updateBlock(block.id, { details: v })}
                            placeholder="Détails masquables…"
                            className="text-sm text-[var(--sk-muted)] leading-relaxed"
                          />
                        </div>
                      )}
                    </div>
                  ) : block.type === 'code' ? (
                    <div className="rounded-2xl border border-[#2C3532] bg-[#1E2422] text-[#E6F0EC] p-4 font-mono text-xs space-y-2">
                      <input
                        type="text"
                        value={block.language ?? ''}
                        onChange={(e) => updateBlock(block.id, { language: e.target.value })}
                        placeholder="langage (ex. markdown, sql, js…)"
                        className="bg-transparent text-[11px] text-[#7FCBB9] placeholder:text-white/35 focus:outline-none"
                      />
                      <AutoTextarea
                        value={block.content}
                        onChange={(v) => updateBlock(block.id, { content: v })}
                        onFocus={() => setFocusedBlockId(block.id)}
                        textareaRef={(el) => {
                          blockRefs.current[block.id] = el;
                        }}
                        placeholder="// Code…"
                        className="text-xs leading-relaxed text-[#E6F0EC]"
                      />
                    </div>
                  ) : (
                    /* Standard text-based blocks: paragraph, h1-h3, bullet, numbered, todo, quote */
                    <div
                      className={`flex items-start gap-2.5 ${
                        block.type === 'quote'
                          ? 'pl-4 py-1 bg-[#FAF8F4] dark:bg-[var(--sk-bg)]/45 rounded-xl pr-3'
                          : ''
                      }`}
                    >
                      {block.type === 'bullet' && (
                        <span className="mt-2.5 w-1.5 h-1.5 rounded-full bg-[#176B5E] shrink-0" />
                      )}
                      {block.type === 'numbered' && (
                        <span className="mt-0.5 text-xs font-semibold tabular-nums text-[#176B5E] shrink-0 min-w-[1.25rem]">
                          {numberedCounter}.
                        </span>
                      )}
                      {block.type === 'todo' && (
                        <button
                          type="button"
                          onClick={() => updateBlock(block.id, { checked: !block.checked })}
                          className={`mt-1 w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                            block.checked
                              ? 'bg-[#176B5E] border-[#176B5E] text-white'
                              : 'border-[#C9C2B5] dark:border-[var(--sk-border-strong)] hover:border-[#176B5E]'
                          }`}
                        >
                          {block.checked && <Check className="w-3 h-3" />}
                        </button>
                      )}

                      <div className="flex-1 min-w-0">
                        {showRenderedPreview ? (
                          <div
                            onClick={() => focusBlock(block.id)}
                            className={`cursor-text ${textStyleClass}`}
                          >
                            <RichFormattedText
                              text={block.content}
                              allPages={allActivePages}
                              onOpenPage={onSelectPage}
                              onCreateLinkedPage={(t) => onCreateChildPage(page.id, t)}
                            />
                          </div>
                        ) : (
                          <AutoTextarea
                            value={block.content}
                            onChange={(v) => handleTextChange(block, v)}
                            onKeyDown={(e) => handleBlockKeyDown(block, e)}
                            onPaste={(e) => handleBlockPaste(block, e)}
                            onFocus={() => setFocusedBlockId(block.id)}
                            onBlur={() => {
                              setFocusedBlockId((cur) => (cur === block.id ? null : cur));
                              setSelectionBlockId((cur) => (cur === block.id ? null : cur));
                            }}
                            onSelect={(e) => {
                              const el = e.currentTarget;
                              setSelectionBlockId(
                                el.selectionEnd > el.selectionStart ? block.id : null,
                              );
                            }}
                            textareaRef={(el) => {
                              blockRefs.current[block.id] = el;
                            }}
                            placeholder={
                              block.type === 'paragraph'
                                ? 'Écris ici, tape « / » pour un bloc ou « [[ » pour lier une page…'
                                : BLOCK_TYPE_LABELS[block.type]
                            }
                            className={textStyleClass}
                          />
                        )}
                      </div>
                    </div>
                  )}

                  {/* Slash Command Palette */}
                  {slashMenu?.blockId === block.id && (
                    <div className="absolute left-0 top-full mt-1.5 z-40 w-80 max-h-80 overflow-y-auto rounded-2xl border border-[#E2DDD2] dark:border-[var(--sk-border-strong)] bg-white dark:bg-[var(--sk-surface)] shadow-2xl p-2 space-y-2">
                      {filteredSlashItems.length === 0 ? (
                        <p className="px-3 py-2 text-xs text-[var(--sk-muted)]">
                          Aucun bloc correspondant.
                        </p>
                      ) : (
                        (['Texte', 'Mise en page', 'Interactif'] as const).map((grp) => {
                          const items = filteredSlashItems.filter((i) => i.group === grp);
                          if (items.length === 0) return null;
                          return (
                            <div key={grp}>
                              <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--sk-muted)]">
                                {grp}
                              </p>
                              {items.map((item) => {
                                const flatIdx = filteredSlashItems.indexOf(item);
                                const Icon = item.icon;
                                return (
                                  <button
                                    key={item.type}
                                    type="button"
                                    onMouseDown={(e) => {
                                      e.preventDefault();
                                      applySlashChoice(block.id, item.type);
                                    }}
                                    className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-left transition-colors cursor-pointer ${
                                      flatIdx === slashMenu.index
                                        ? 'bg-[#176B5E]/12 text-[#115248] dark:text-[#6fd4c3]'
                                        : 'text-[var(--sk-ink)] hover:bg-[#F8F6F1] dark:hover:bg-[var(--sk-surface-muted)]'
                                    }`}
                                  >
                                    <Icon className="w-4 h-4 text-[#176B5E] shrink-0" />
                                    <div className="min-w-0">
                                      <p className="text-xs font-medium leading-tight">
                                        {item.label}
                                      </p>
                                      <p className="text-[11px] text-[var(--sk-muted)] truncate">
                                        {item.hint}
                                      </p>
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}

                  {/* Wiki-link [[ Autocomplete */}
                  {wikiMenu?.blockId === block.id && (
                    <div className="absolute left-0 top-full mt-1.5 z-40 w-72 rounded-2xl border border-[#E2DDD2] dark:border-[var(--sk-border-strong)] bg-white dark:bg-[var(--sk-surface)] shadow-xl p-1.5">
                      <p className="px-2.5 py-1 text-[10px] font-semibold uppercase text-[var(--sk-muted)]">
                        Relier une page existante
                      </p>
                      {filteredWikiPages.length === 0 ? (
                        <p className="px-2.5 py-2 text-xs text-[var(--sk-muted)]">
                          Termine par ]] pour créer le lien « {wikiMenu.query || '…'} »
                        </p>
                      ) : (
                        filteredWikiPages.map((p, idx) => (
                          <button
                            key={p.id}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              applyWikiChoice(block, p.title);
                            }}
                            className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-xs text-left cursor-pointer ${
                              idx === wikiMenu.index
                                ? 'bg-[#176B5E]/12 text-[#115248] dark:text-[#6fd4c3] font-medium'
                                : 'text-[var(--sk-ink)] hover:bg-[#F8F6F1] dark:hover:bg-[var(--sk-surface-muted)]'
                            }`}
                          >
                            {p.icon ? (
                              <PageIconDisplay icon={p.icon} size="xs" />
                            ) : (
                              <FileText className="w-3.5 h-3.5 text-[var(--sk-muted)]" />
                            )}
                            <span className="truncate">{p.title}</span>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {/* Quick Add Block Strip (Craft Tactile Pills) */}
          <div className="pt-4 mt-2 border-t border-[#F2EFE8] dark:border-[var(--sk-border)] flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-[11px] text-[var(--sk-muted)] mr-1">Insérer :</span>
            {(
              [
                { type: 'paragraph', label: 'Texte', icon: Plus },
                { type: 'columns', label: 'Colonnes', icon: Columns2 },
                { type: 'table', label: 'Tableau', icon: Table2 },
                { type: 'proscons', label: 'Pour / Contre', icon: Scale },
                { type: 'bookmark', label: 'Carte favori', icon: Bookmark },
                { type: 'button', label: 'Bouton', icon: MousePointerClick },
                { type: 'automation', label: 'Automatisation', icon: Zap },
              ] as const
            ).map((btn) => {
              const Icon = btn.icon;
              return (
                <button
                  key={btn.type}
                  type="button"
                  onClick={() =>
                    insertBlockAfter(page.blocks[page.blocks.length - 1]?.id ?? null, btn.type, '')
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[#EAE4D9] dark:border-[var(--sk-border)] bg-[#FAF8F4] dark:bg-[var(--sk-bg)]/50 hover:border-[#176B5E] hover:text-[#176B5E] text-[var(--sk-ink)] transition-colors cursor-pointer"
                >
                  <Icon className="w-3.5 h-3.5 text-[#176B5E]" />
                  <span>{btn.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Sub-pages & Links Footer */}
        <div className="px-5 sm:px-8 pb-6 pt-4 border-t border-[#F2EFE8] dark:border-[var(--sk-border)] space-y-4">
          {/* Sub-pages */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-[var(--sk-ink)]">
                Sous-pages ({childPages.length})
              </p>
              <button
                type="button"
                onClick={() => onCreateChildPage(page.id)}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#176B5E] hover:underline cursor-pointer"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                <span>Ajouter une sous-page</span>
              </button>
            </div>
            {childPages.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {childPages.map((child) => (
                  <button
                    key={child.id}
                    type="button"
                    onClick={() => onSelectPage(child.id)}
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl border border-[#EAE4D9] dark:border-[var(--sk-border)] bg-[#FAF8F4] dark:bg-[var(--sk-bg)]/50 hover:border-[#176B5E] text-left transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {child.icon ? (
                        <PageIconDisplay icon={child.icon} size="sm" />
                      ) : (
                        <FileText className="w-4 h-4 text-[#176B5E] shrink-0" />
                      )}
                      <span className="text-xs font-medium text-[var(--sk-ink)] truncate">
                        {child.title || 'Sans titre'}
                      </span>
                    </div>
                    <ArrowUpRight className="w-3.5 h-3.5 text-[var(--sk-muted)] shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Outgoing & Incoming links */}
          {(outgoingLinks.length > 0 || backlinks.length > 0) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#F2EFE8] dark:border-[var(--sk-border)] text-xs">
              <div>
                <p className="font-semibold text-[var(--sk-ink)] flex items-center gap-1.5 mb-1.5">
                  <Link2 className="w-3.5 h-3.5 text-[#176B5E]" />
                  <span>Liens sortants ({outgoingLinks.length})</span>
                </p>
                {outgoingLinks.length === 0 ? (
                  <p className="text-[var(--sk-muted)]">Aucun</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {outgoingLinks.map((item) => (
                      <button
                        key={item.rawTitle}
                        type="button"
                        onClick={() =>
                          item.target
                            ? onSelectPage(item.target.id)
                            : onCreateChildPage(page.id, item.rawTitle)
                        }
                        className="px-2.5 py-1 rounded-xl bg-[#176B5E]/10 text-[#115248] dark:text-[#6fd4c3] hover:bg-[#176B5E]/18 cursor-pointer"
                      >
                        {item.target ? item.target.title : `+ Créer « ${item.rawTitle} »`}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <p className="font-semibold text-[var(--sk-ink)] flex items-center gap-1.5 mb-1.5">
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#176B5E]" />
                  <span>Liens entrants ({backlinks.length})</span>
                </p>
                {backlinks.length === 0 ? (
                  <p className="text-[var(--sk-muted)]">Aucune page ne cite celle-ci</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {backlinks.map((src) => (
                      <button
                        key={src.id}
                        type="button"
                        onClick={() => onSelectPage(src.id)}
                        className="px-2.5 py-1 rounded-xl border border-[#EAE4D9] dark:border-[var(--sk-border)] hover:border-[#176B5E] text-[var(--sk-ink)] cursor-pointer"
                      >
                        {src.title}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </article>
    </div>
  );
}
