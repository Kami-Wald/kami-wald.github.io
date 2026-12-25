import { getRecordsByApp, putRecord } from '../../core/storage';
import type { Block, KarnetoData, KarnetoDatabase, KarnetoPage } from './types';

const STORE_KEY = 'workspace';

export function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/** Extract all [[Page Title]] references across all blocks of a page */
export function extractWikiLinks(page: KarnetoPage): string[] {
  const found = new Set<string>();
  const regex = /\[\[([^[\]]+)\]\]/g;
  for (const block of page.blocks) {
    const texts: string[] = [block.content, block.details ?? ''];
    if (block.columns) {
      for (const col of block.columns) {
        texts.push(col.title, col.content);
      }
    }
    if (block.proscons) {
      texts.push(...block.proscons.pros, ...block.proscons.cons);
    }
    for (const txt of texts) {
      let match: RegExpExecArray | null = regex.exec(txt);
      while (match !== null) {
        const target = match[1].trim();
        if (target) found.add(target);
        match = regex.exec(txt);
      }
      regex.lastIndex = 0;
    }
  }
  return Array.from(found);
}

/** Count words across title, subtitle and blocks */
export function countPageWords(page: KarnetoPage): number {
  const parts: string[] = [page.title, page.subtitle ?? ''];
  for (const b of page.blocks) {
    parts.push(b.content, b.details ?? '');
    if (b.columns) {
      for (const c of b.columns) parts.push(c.title, c.content);
    }
    if (b.table) {
      parts.push(...b.table.headers, ...b.table.rows.flat());
    }
    if (b.proscons) {
      parts.push(...b.proscons.pros, ...b.proscons.cons);
    }
    if (b.bookmark) {
      parts.push(b.bookmark.title, b.bookmark.description ?? '');
    }
  }
  const text = parts.join(' ').trim();
  if (!text) return 0;
  return text.split(/\s+/).filter(Boolean).length;
}

/** Parse Markdown text into structured Karneto blocks */
export function markdownToBlocks(md: string): Block[] {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];
  let inCode = false;
  let codeLines: string[] = [];
  let codeLang = '';

  for (const rawLine of lines) {
    if (rawLine.trim().startsWith('```')) {
      if (!inCode) {
        inCode = true;
        codeLang = rawLine.trim().slice(3).trim();
        codeLines = [];
      } else {
        blocks.push({
          id: uid('blk'),
          type: 'code',
          content: codeLines.join('\n'),
          language: codeLang || undefined,
        });
        inCode = false;
        codeLines = [];
        codeLang = '';
      }
      continue;
    }

    if (inCode) {
      codeLines.push(rawLine);
      continue;
    }

    const line = rawLine.trimEnd();
    if (!line.trim()) continue;

    if (/^---+$/.test(line.trim()) || /^\*\*\*+$/.test(line.trim())) {
      blocks.push({ id: uid('blk'), type: 'divider', content: '' });
    } else if (line.startsWith('### ')) {
      blocks.push({ id: uid('blk'), type: 'h3', content: line.slice(4).trim() });
    } else if (line.startsWith('## ')) {
      blocks.push({ id: uid('blk'), type: 'h2', content: line.slice(3).trim() });
    } else if (line.startsWith('# ')) {
      blocks.push({ id: uid('blk'), type: 'h1', content: line.slice(2).trim() });
    } else if (/^- \[( |x|X)\] /.test(line)) {
      const checked = line[3].toLowerCase() === 'x';
      blocks.push({ id: uid('blk'), type: 'todo', content: line.slice(6).trim(), checked });
    } else if (/^[-*+] /.test(line)) {
      blocks.push({ id: uid('blk'), type: 'bullet', content: line.slice(2).trim() });
    } else if (/^\d+\.\s+/.test(line)) {
      blocks.push({
        id: uid('blk'),
        type: 'numbered',
        content: line.replace(/^\d+\.\s+/, '').trim(),
      });
    } else if (line.startsWith('> ')) {
      blocks.push({ id: uid('blk'), type: 'quote', content: line.slice(2).trim() });
    } else {
      blocks.push({ id: uid('blk'), type: 'paragraph', content: line.trim() });
    }
  }

  if (inCode && codeLines.length > 0) {
    blocks.push({
      id: uid('blk'),
      type: 'code',
      content: codeLines.join('\n'),
      language: codeLang || undefined,
    });
  }

  if (blocks.length === 0) {
    blocks.push({ id: uid('blk'), type: 'paragraph', content: '' });
  }
  return blocks;
}

/** Serialize a KarnetoPage to clean portable Markdown */
export function pageToMarkdown(page: KarnetoPage): string {
  const out: string[] = [`# ${page.title}`];
  if (page.subtitle) out.push('', `_${page.subtitle}_`);
  if (page.tags.length > 0) out.push('', `Tags : ${page.tags.join(', ')}`);
  out.push('');

  let numberedIndex = 0;
  for (const b of page.blocks) {
    if (b.type !== 'numbered') numberedIndex = 0;
    switch (b.type) {
      case 'h1':
        out.push(`# ${b.content}`, '');
        break;
      case 'h2':
        out.push(`## ${b.content}`, '');
        break;
      case 'h3':
        out.push(`### ${b.content}`, '');
        break;
      case 'bullet':
        out.push(`- ${b.content}`);
        break;
      case 'numbered':
        numberedIndex += 1;
        out.push(`${numberedIndex}. ${b.content}`);
        break;
      case 'todo':
        out.push(`- [${b.checked ? 'x' : ' '}] ${b.content}`);
        break;
      case 'quote':
        out.push(`> ${b.content}`, '');
        break;
      case 'callout':
        out.push(`> **Note :** ${b.content}`, '');
        break;
      case 'toggle':
        out.push(`### ${b.content}`, b.details ?? '', '');
        break;
      case 'code':
        out.push(`\`\`\`${b.language ?? ''}`, b.content, '```', '');
        break;
      case 'divider':
        out.push('---', '');
        break;
      case 'image':
        out.push(`![${b.caption || 'Image'}](image-locale)`, '');
        break;
      case 'columns':
        for (const col of b.columns ?? []) {
          if (col.title) out.push(`### ${col.title}`);
          if (col.content) out.push(col.content);
          out.push('');
        }
        break;
      case 'table':
        if (b.table) {
          out.push(`| ${b.table.headers.join(' | ')} |`);
          out.push(`| ${b.table.headers.map(() => '---').join(' | ')} |`);
          for (const row of b.table.rows) {
            out.push(`| ${row.join(' | ')} |`);
          }
          out.push('');
        }
        break;
      case 'bookmark':
        if (b.bookmark) {
          out.push(`[${b.bookmark.title || b.bookmark.url}](${b.bookmark.url})`, '');
        }
        break;
      case 'proscons':
        if (b.proscons) {
          out.push(`### ${b.proscons.prosTitle}`);
          for (const p of b.proscons.pros) out.push(`- + ${p}`);
          out.push('', `### ${b.proscons.consTitle}`);
          for (const c of b.proscons.cons) out.push(`- - ${c}`);
          out.push('');
        }
        break;
      case 'button':
        if (b.button) out.push(`[Bouton : ${b.button.label}]`, '');
        break;
      case 'automation':
        if (b.automation) out.push(`[Automatisation : ${b.automation.label}]`, '');
        break;
      default:
        out.push(b.content, '');
        break;
    }
  }
  return out.join('\n').trim() + '\n';
}

function isoDateOffset(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function createStarterData(): KarnetoData {
  const now = Date.now();
  const pages: KarnetoPage[] = [
    {
      id: 'page-accueil',
      parentId: null,
      title: 'Bienvenue dans Karneto',
      subtitle: 'Ton espace chaleureux de notes, pages imbriquées, modèles et bases 100 % locales.',
      icon: { kind: 'emoji', value: '🌿' },
      cover: { kind: 'pattern', patternId: 'topo', paletteId: 'sage' },
      coverTone: 'pine',
      favorite: true,
      tags: ['guide', 'organisation'],
      createdAt: now - 3600_000 * 12,
      updatedAt: now - 3600_000 * 1,
      blocks: [
        {
          id: 'b-acc-1',
          type: 'callout',
          calloutTone: 'pine',
          content:
            'Tape **/** pour insérer un bloc (Colonnes, Tableau, Pour/Contre, Carte favori, Bouton ou Automatisation). Sélectionne un mot pour ouvrir la barre de style, ou tape **[[** pour relier une autre page.',
        },
        {
          id: 'b-acc-cols',
          type: 'columns',
          content: '',
          columns: [
            {
              id: 'col-acc-1',
              title: 'Pages & Modèles',
              content:
                'Consulte [[Carnet de projets]] et sa sous-page [[Refonte de l’atelier]], ou crée une fiche depuis la galerie de **10 modèles**.',
            },
            {
              id: 'col-acc-2',
              title: 'Bases multi-vues',
              content:
                'Pilote tes chantiers en **Table** (avec ligne de calcul), **Kanban**, **Calendrier**, **Chronologie**, **Liste** ou **Galerie**.',
            },
          ],
        },
        { id: 'b-acc-6', type: 'h2', content: 'Premiers réflexes à essayer' },
        { id: 'b-acc-7', type: 'todo', content: 'Personnaliser la couverture (galerie, motifs ou couleur) et l’icône de cette page', checked: false },
        { id: 'b-acc-8', type: 'todo', content: 'Sélectionner un mot pour tester ==mint:le surlignage== ou le **gras**', checked: false },
        { id: 'b-acc-9', type: 'todo', content: 'Cliquer sur le bouton d’automatisation ci-dessous', checked: false },
        {
          id: 'b-acc-auto',
          type: 'automation',
          content: '',
          automation: {
            label: 'Ajouter un point du jour',
            emoji: '⚡',
            actionType: 'insert_blocks',
            presetBlocks: [
              { type: 'h3', content: 'Point du {{date}}' },
              { type: 'todo', content: 'Action prioritaire du jour' },
              { type: 'paragraph', content: 'Idée ou remarque à garder :' },
            ],
          },
        },
      ],
    },
    {
      id: 'page-projets',
      parentId: null,
      title: 'Carnet de projets',
      subtitle: 'Point d’entrée pour structurer les chantiers personnels et professionnels.',
      icon: { kind: 'emoji', value: '🧭' },
      cover: { kind: 'gallery', galleryId: 'photo-desk' },
      coverTone: 'slate',
      favorite: true,
      tags: ['projets', 'planning'],
      createdAt: now - 3600_000 * 10,
      updatedAt: now - 3600_000 * 2,
      blocks: [
        {
          id: 'b-pr-1',
          type: 'paragraph',
          content:
            'Chaque chantier dispose de sa propre sous-page et est suivi globalement dans la base **Suivi de projets** (avec calendrier et chronologie).',
        },
        {
          id: 'b-pr-btn',
          type: 'button',
          content: '',
          button: {
            label: 'Ouvrir la base Suivi de projets',
            emoji: '📊',
            style: 'solid',
            actionType: 'database',
            targetId: 'db-projets',
          },
        },
        { id: 'b-pr-2', type: 'h2', content: 'Chantiers actifs' },
        {
          id: 'b-pr-3',
          type: 'bullet',
          content: '[[Refonte de l’atelier]] — rangement, éclairage et établi modulable.',
        },
        {
          id: 'b-pr-4',
          type: 'bullet',
          content: '[[Notes de lecture]] — synthèse des ouvrages clés du trimestre.',
        },
        {
          id: 'b-pr-6',
          type: 'quote',
          content: 'Un bon carnet n’a pas besoin d’être complexe : il doit donner envie de le rouvrir demain matin.',
        },
      ],
    },
    {
      id: 'page-atelier',
      parentId: 'page-projets',
      title: 'Refonte de l’atelier',
      subtitle: 'Sous-page de Carnet de projets : arbitrages, budget et plan d’aménagement.',
      icon: { kind: 'emoji', value: '🎨' },
      cover: { kind: 'pattern', patternId: 'botanical', paletteId: 'sand' },
      coverTone: 'sand',
      favorite: true,
      tags: ['projets', 'atelier'],
      createdAt: now - 3600_000 * 8,
      updatedAt: now - 3600_000 * 1,
      blocks: [
        {
          id: 'b-at-pc',
          type: 'proscons',
          content: '',
          proscons: {
            prosTitle: 'Pour — Plateau en hêtre massif',
            consTitle: 'Contre — Points de vigilance',
            pros: ['Très durable et agréable au toucher', 'Facile à poncer et huiler soi-même'],
            cons: ['Plus lourd à poser seul', 'Prévoir un temps de séchage de l’huile'],
          },
        },
        { id: 'b-at-1', type: 'h2', content: 'Budget & fournitures' },
        {
          id: 'b-at-tbl',
          type: 'table',
          content: '',
          table: {
            headers: ['Poste', 'Fournisseur', 'Estimation'],
            rows: [
              ['Plateau hêtre 180×70', 'Scierie locale', '165 €'],
              ['Lampe orientable 4000K', 'Atelier lumière', '75 €'],
              ['Panneau perforé + bacs', 'Quincaillerie', '80 €'],
            ],
          },
        },
        { id: 'b-at-2', type: 'todo', content: 'Libérer tout le mur nord pour installer le panneau perforé', checked: true },
        { id: 'b-at-3', type: 'todo', content: 'Installer la lampe orientable lumière neutre (4000K)', checked: false },
        {
          id: 'b-at-bm',
          type: 'bookmark',
          content: '',
          bookmark: {
            url: 'https://www.craft.do',
            title: 'Inspiration aménagement & rangement d’atelier',
            description: 'Références d’éclairage doux, établis modulables et bacs étiquetés.',
          },
        },
      ],
    },
    {
      id: 'page-lectures',
      parentId: null,
      title: 'Notes de lecture',
      subtitle: 'Extraits marquants et idées à réutiliser au fil des lectures.',
      icon: { kind: 'emoji', value: '📚' },
      cover: { kind: 'gallery', galleryId: 'photo-library' },
      coverTone: 'indigo',
      favorite: false,
      tags: ['lectures', 'savoir'],
      createdAt: now - 3600_000 * 6,
      updatedAt: now - 3600_000 * 3,
      blocks: [
        {
          id: 'b-lec-1',
          type: 'paragraph',
          content:
            'Chaque fiche résume une idée avec mes propres mots plutôt que de copier des chapitres entiers. Relié à [[Carnet de projets]].',
        },
        { id: 'b-lec-2', type: 'h2', content: 'Principes retenus' },
        {
          id: 'b-lec-3',
          type: 'numbered',
          content: 'Capturer vite pendant la lecture, puis reformuler en 3 phrases claires.',
        },
        {
          id: 'b-lec-4',
          type: 'numbered',
          content: 'Relier systématiquement la nouvelle note à au moins une page existante.',
        },
        {
          id: 'b-lec-5',
          type: 'quote',
          content: 'Écrire, c’est vérifier ce que l’on a vraiment compris.',
        },
      ],
    },
    {
      id: 'page-bretagne',
      parentId: null,
      title: 'Escapade en Bretagne',
      subtitle: 'Idées d’étapes côtières, adresses et préparatifs.',
      icon: { kind: 'emoji', value: '🌊' },
      cover: { kind: 'gallery', galleryId: 'photo-coast' },
      coverTone: 'pine',
      favorite: false,
      tags: ['voyage', 'personnel'],
      createdAt: now - 3600_000 * 4,
      updatedAt: now - 3600_000 * 4,
      blocks: [
        {
          id: 'b-br-1',
          type: 'paragraph',
          content: 'Un week-end au calme entre criques de granit rose, sentier côtier et bonnes crêperies.',
        },
        { id: 'b-br-2', type: 'todo', content: 'Vérifier les horaires des marées', checked: false },
        { id: 'b-br-3', type: 'todo', content: 'Glisser le coupe-vent et l’appareil photo', checked: true },
      ],
    },
  ];

  const databases: KarnetoDatabase[] = [
    {
      id: 'db-projets',
      name: 'Suivi de projets',
      description: 'Pilote tes chantiers en Table, Kanban, Calendrier, Chronologie, Liste ou Galerie.',
      defaultView: 'table',
      createdAt: now - 3600_000 * 10,
      updatedAt: now - 3600_000 * 1,
      calculations: {
        'col-budget': 'sum',
        'col-progress': 'avg',
        'col-pret': 'checked_pct',
      },
      columns: [
        {
          id: 'col-statut',
          name: 'Statut',
          type: 'select',
          options: [
            { id: 'opt-idee', label: 'À cadrer', color: 'slate' },
            { id: 'opt-cours', label: 'En cours', color: 'amber' },
            { id: 'opt-revue', label: 'En revue', color: 'indigo' },
            { id: 'opt-fait', label: 'Terminé', color: 'pine' },
          ],
        },
        {
          id: 'col-tags',
          name: 'Étiquettes',
          type: 'multiselect',
          options: [
            { id: 'tag-maison', label: 'Maison', color: 'pine' },
            { id: 'tag-crea', label: 'Création', color: 'terracotta' },
            { id: 'tag-orga', label: 'Organisation', color: 'indigo' },
            { id: 'tag-perso', label: 'Perso', color: 'amber' },
          ],
        },
        { id: 'col-debut', name: 'Début', type: 'date' },
        { id: 'col-echeance', name: 'Échéance', type: 'date' },
        { id: 'col-progress', name: 'Avancement', type: 'progress' },
        { id: 'col-budget', name: 'Budget (€)', type: 'number' },
        { id: 'col-lien', name: 'Lien utile', type: 'url' },
        { id: 'col-pret', name: 'Validé', type: 'checkbox' },
      ],
      rows: [
        {
          id: 'row-1',
          title: 'Refonte de l’atelier',
          coverTone: 'sand',
          linkedPageId: 'page-atelier',
          notes: 'Rangement mural, éclairage 4000K et nouvel établi en hêtre.',
          values: {
            'col-statut': 'opt-cours',
            'col-tags': ['tag-maison', 'tag-crea'],
            'col-debut': isoDateOffset(-3),
            'col-echeance': isoDateOffset(5),
            'col-progress': 65,
            'col-budget': 320,
            'col-lien': 'https://www.craft.do',
            'col-pret': false,
          },
          createdAt: now - 3600_000 * 9,
          updatedAt: now - 3600_000 * 2,
        },
        {
          id: 'row-2',
          title: 'Tri des archives familiales',
          coverTone: 'pine',
          notes: 'Numériser les albums photos importants et ranger les dossiers papier.',
          values: {
            'col-statut': 'opt-idee',
            'col-tags': ['tag-perso', 'tag-orga'],
            'col-debut': isoDateOffset(2),
            'col-echeance': isoDateOffset(12),
            'col-progress': 20,
            'col-budget': 40,
            'col-lien': '',
            'col-pret': false,
          },
          createdAt: now - 3600_000 * 8,
          updatedAt: now - 3600_000 * 2,
        },
        {
          id: 'row-3',
          title: 'Synthèse lectures du trimestre',
          coverTone: 'indigo',
          linkedPageId: 'page-lectures',
          notes: 'Rassembler les citations clés et idées à mettre en pratique.',
          values: {
            'col-statut': 'opt-revue',
            'col-tags': ['tag-orga'],
            'col-debut': isoDateOffset(-6),
            'col-echeance': isoDateOffset(2),
            'col-progress': 85,
            'col-budget': 0,
            'col-lien': 'https://fr.wikipedia.org',
            'col-pret': true,
          },
          createdAt: now - 3600_000 * 7,
          updatedAt: now - 3600_000 * 1,
        },
        {
          id: 'row-4',
          title: 'Préparer l’escapade en Bretagne',
          coverTone: 'terracotta',
          linkedPageId: 'page-bretagne',
          notes: 'Itinéraire côtier, marées et bonnes adresses.',
          values: {
            'col-statut': 'opt-fait',
            'col-tags': ['tag-perso'],
            'col-debut': isoDateOffset(-10),
            'col-echeance': isoDateOffset(8),
            'col-progress': 100,
            'col-budget': 190,
            'col-lien': '',
            'col-pret': true,
          },
          createdAt: now - 3600_000 * 6,
          updatedAt: now - 3600_000 * 1,
        },
      ],
    },
    {
      id: 'db-veille',
      name: 'Bibliothèque & Veille',
      description: 'Livres, articles longs et ressources de référence à conserver.',
      defaultView: 'gallery',
      createdAt: now - 3600_000 * 5,
      updatedAt: now - 3600_000 * 1,
      calculations: {
        'col-note': 'avg',
        'col-lu': 'checked_pct',
      },
      columns: [
        {
          id: 'col-cat',
          name: 'Format',
          type: 'select',
          options: [
            { id: 'fmt-livre', label: 'Livre', color: 'pine' },
            { id: 'fmt-art', label: 'Article', color: 'indigo' },
            { id: 'fmt-doc', label: 'Documentaire', color: 'amber' },
          ],
        },
        { id: 'col-auteur', name: 'Auteur / Source', type: 'text' },
        { id: 'col-lien', name: 'Lien', type: 'url' },
        { id: 'col-note', name: 'Appréciation', type: 'rating' },
        { id: 'col-lu', name: 'Terminé', type: 'checkbox' },
      ],
      rows: [
        {
          id: 'v-1',
          title: 'How to Take Smart Notes',
          coverTone: 'indigo',
          linkedPageId: 'page-lectures',
          notes: 'Référence claire sur la prise de notes atomiques et la pensée structurée.',
          values: {
            'col-cat': 'fmt-livre',
            'col-auteur': 'Sönke Ahrens',
            'col-lien': '',
            'col-note': 5,
            'col-lu': true,
          },
          createdAt: now - 3600_000 * 4,
          updatedAt: now - 3600_000 * 1,
        },
        {
          id: 'v-2',
          title: 'Local-First Software',
          coverTone: 'pine',
          notes: 'Essai fondateur sur la propriété des données et les logiciels hors ligne.',
          values: {
            'col-cat': 'fmt-art',
            'col-auteur': 'Ink & Switch',
            'col-lien': 'https://www.inkandswitch.com/local-first/',
            'col-note': 5,
            'col-lu': true,
          },
          createdAt: now - 3600_000 * 3,
          updatedAt: now - 3600_000 * 1,
        },
        {
          id: 'v-3',
          title: 'L’art de la simplicité volontaire',
          coverTone: 'sand',
          notes: 'À lire pendant le prochain week-end calme.',
          values: {
            'col-cat': 'fmt-livre',
            'col-auteur': 'Dominique Loreau',
            'col-lien': '',
            'col-note': 4,
            'col-lu': false,
          },
          createdAt: now - 3600_000 * 2,
          updatedAt: now - 3600_000 * 1,
        },
      ],
    },
  ];

  return {
    pages,
    databases,
    activePageId: pages[0].id,
    activeDbId: databases[0].id,
    scratchpad:
      'Idées en vrac :\n- Penser à mesurer la largeur du mur nord avant samedi\n- Tester un nouveau modèle de fiche de lecture\n- Garder le week-end prochain pour la côte',
    customTemplates: [],
  };
}

export async function loadKarnetoData(): Promise<KarnetoData> {
  try {
    const records = await getRecordsByApp('karneto');
    const found = records.find((r) => r.collection === 'state' && r.id === STORE_KEY);
    if (found?.data && typeof found.data === 'object') {
      const saved = found.data as Partial<KarnetoData>;
      if (Array.isArray(saved.pages) && Array.isArray(saved.databases)) {
        return {
          pages: saved.pages,
          databases: saved.databases,
          activePageId: saved.activePageId ?? saved.pages.find((p) => !p.trashedAt)?.id ?? null,
          activeDbId: saved.activeDbId ?? saved.databases.find((d) => !d.trashedAt)?.id ?? null,
          scratchpad: typeof saved.scratchpad === 'string' ? saved.scratchpad : '',
          customTemplates: Array.isArray(saved.customTemplates) ? saved.customTemplates : [],
        };
      }
    }
  } catch {
    // Fall back to starter workspace cleanly
  }
  return createStarterData();
}

export async function saveKarnetoData(data: KarnetoData): Promise<void> {
  await putRecord('karneto', 'state', STORE_KEY, data);
}
