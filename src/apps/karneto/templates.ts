import { uid } from './storage';
import type { KarnetoPage, KarnetoPageTemplate } from './types';

export const BUILTIN_TEMPLATES: KarnetoPageTemplate[] = [
  {
    id: 'tpl-reunion',
    name: 'Compte-rendu de réunion',
    category: 'Organisation',
    description: 'Participants, ordre du jour en tableau, décisions clés et bouton « + Nouveau point ».',
    icon: { kind: 'emoji', value: '📋' },
    cover: { kind: 'pattern', patternId: 'grid', paletteId: 'slate' },
    tags: ['réunion', 'suivi'],
    subtitle: 'Date, participants et actions décidées en séance.',
    blocks: [
      {
        type: 'columns',
        content: '',
        columns: [
          { id: 'c1', title: 'Participants', content: '- Prénom 1\n- Prénom 2\n- Prénom 3' },
          { id: 'c2', title: 'Objectif de la séance', content: 'Aligner les prochaines étapes et trancher les points en suspens.' },
        ],
      },
      { type: 'h2', content: 'Ordre du jour & échanges' },
      {
        type: 'table',
        content: '',
        table: {
          headers: ['Sujet', 'Décision', 'Responsable'],
          rows: [
            ['Point d’avancement', 'Calendrier validé', 'À préciser'],
            ['Budget / Ressources', 'En attente de devis', 'À préciser'],
          ],
        },
      },
      { type: 'h2', content: 'Actions à suivre' },
      { type: 'todo', content: 'Partager le compte-rendu synthétique', checked: false },
      { type: 'todo', content: 'Planifier le prochain point de contrôle', checked: false },
      {
        type: 'automation',
        content: '',
        automation: {
          label: 'Ajouter un point de suivi daté',
          emoji: '⚡',
          actionType: 'insert_blocks',
          presetBlocks: [
            { type: 'h3', content: 'Point de suivi du {{date}}' },
            { type: 'bullet', content: 'Ce qui a avancé :' },
            { type: 'todo', content: 'Prochaine action prioritaire' },
          ],
        },
      },
    ],
  },
  {
    id: 'tpl-projet',
    name: 'Fiche projet complète',
    category: 'Projets',
    description: 'Vision, colonnes Contexte/Livrables, Pour/Contre, jalons et bouton d’avancement.',
    icon: { kind: 'emoji', value: '🧭' },
    cover: { kind: 'gallery', galleryId: 'photo-desk' },
    tags: ['projet', 'planning'],
    subtitle: 'Cadre global, décisions et prochaines étapes du projet.',
    blocks: [
      {
        type: 'callout',
        calloutTone: 'pine',
        content: 'Objectif principal : résume ici en une phrase claire ce que ce projet doit accomplir.',
      },
      {
        type: 'columns',
        content: '',
        columns: [
          { id: 'c1', title: 'Contexte & Pourquoi', content: 'Pourquoi lancer ce chantier maintenant ? Quel problème résout-il ?' },
          { id: 'c2', title: 'Livrables attendus', content: '- Livrable 1\n- Livrable 2\n- Critère de réussite' },
        ],
      },
      { type: 'h2', content: 'Arbitrages clés' },
      {
        type: 'proscons',
        content: '',
        proscons: {
          prosTitle: 'Points forts / Opportunités',
          consTitle: 'Risques / Points de vigilance',
          pros: ['Impact rapide et concret', 'Faisable en autonomie'],
          cons: ['Temps limité cette semaine', 'Dépendance à un prestataire'],
        },
      },
      { type: 'h2', content: 'Jalons' },
      {
        type: 'table',
        content: '',
        table: {
          headers: ['Étape', 'Échéance', 'Statut'],
          rows: [
            ['Cadrage', 'Semaine 1', 'En cours'],
            ['Réalisation', 'Semaine 2–3', 'À venir'],
            ['Bilan', 'Semaine 4', 'À venir'],
          ],
        },
      },
      {
        type: 'automation',
        content: '',
        automation: {
          label: 'Insérer un journal d’avancement',
          emoji: '✨',
          actionType: 'insert_blocks',
          presetBlocks: [
            { type: 'h3', content: 'Journal du {{date}}' },
            { type: 'paragraph', content: 'Avancement du jour :' },
            { type: 'todo', content: 'Action suivante' },
          ],
        },
      },
    ],
  },
  {
    id: 'tpl-decision',
    name: 'Prise de décision (Pour / Contre)',
    category: 'Réflexion',
    description: 'Clarifier un choix important avec Pour/Contre, critères comparés et verdict final.',
    icon: { kind: 'emoji', value: '⚖️' },
    cover: { kind: 'pattern', patternId: 'topo', paletteId: 'sand' },
    tags: ['décision', 'réflexion'],
    subtitle: 'Mettre à plat les options sereinement avant de trancher.',
    blocks: [
      { type: 'h2', content: 'La question à trancher' },
      { type: 'paragraph', content: 'Décris ici la décision à prendre et l’horizon de temps concerné.' },
      {
        type: 'proscons',
        content: '',
        proscons: {
          prosTitle: 'Arguments Pour',
          consTitle: 'Arguments Contre',
          pros: ['Premier avantage majeur', 'Gain de temps ou de sérénité'],
          cons: ['Coût ou effort initial', 'Incertitude à lever'],
        },
      },
      { type: 'h2', content: 'Comparaison rapide des options' },
      {
        type: 'table',
        content: '',
        table: {
          headers: ['Critère', 'Option A', 'Option B'],
          rows: [
            ['Coût', 'Moyen', 'Faible'],
            ['Temps requis', 'Rapide', 'Plus long'],
            ['Ressenti global', 'Bon', 'À voir'],
          ],
        },
      },
      {
        type: 'callout',
        calloutTone: 'amber',
        content: 'Verdict final : … (à compléter une fois le recul pris).',
      },
    ],
  },
  {
    id: 'tpl-lecture',
    name: 'Fiche de lecture',
    category: 'Réflexion',
    description: 'Auteur, citations marquantes, idées à retenir et lien vers la ressource.',
    icon: { kind: 'emoji', value: '📚' },
    cover: { kind: 'gallery', galleryId: 'photo-library' },
    tags: ['lecture', 'savoir'],
    subtitle: 'Synthèse personnelle et extraits à retrouver facilement.',
    blocks: [
      {
        type: 'columns',
        content: '',
        columns: [
          { id: 'c1', title: 'Ouvrage & Auteur', content: 'Auteur :\nAnnée :\nThème :' },
          { id: 'c2', title: 'En une phrase', content: 'L’idée centrale que je veux retenir dans 6 mois.' },
        ],
      },
      { type: 'h2', content: 'Extraits marquants' },
      { type: 'quote', content: '« Recopie ici un passage qui t’a particulièrement marqué. »' },
      { type: 'h2', content: 'Ce que j’en applique' },
      { type: 'bullet', content: 'Idée clé #1 reliée à [[Notes de lecture]]' },
      { type: 'bullet', content: 'Idée clé #2' },
      {
        type: 'bookmark',
        content: '',
        bookmark: {
          url: 'https://fr.wikipedia.org',
          title: 'Fiche ou lien de référence',
          description: 'Ajoute ici un lien vers un article, une interview ou une ressource liée au livre.',
        },
      },
    ],
  },
  {
    id: 'tpl-semaine',
    name: 'Plan de semaine & Routine',
    category: 'Organisation',
    description: '3 priorités de la semaine, colonnes Matin/Soir et bouton « Réinitialiser les cases ».',
    icon: { kind: 'emoji', value: '🌿' },
    cover: { kind: 'gallery', galleryId: 'photo-botanical' },
    tags: ['semaine', 'routine'],
    subtitle: 'Un rituel calme pour garder le cap sans se surcharger.',
    blocks: [
      { type: 'h2', content: 'Mes 3 priorités de la semaine' },
      { type: 'todo', content: 'Priorité n° 1 — la plus importante', checked: false },
      { type: 'todo', content: 'Priorité n° 2', checked: false },
      { type: 'todo', content: 'Priorité n° 3', checked: false },
      {
        type: 'columns',
        content: '',
        columns: [
          { id: 'c1', title: 'Routine calme (Matin)', content: '- 10 min de lecture\n- Planifier la journée\n- Hydratation' },
          { id: 'c2', title: 'Fermeture (Soir)', content: '- Ranger le bureau\n- Noter 1 satisfaction\n- Préparer demain' },
        ],
      },
      { type: 'h2', content: 'Rituels à cocher' },
      { type: 'todo', content: 'Trier mes notes rapides', checked: false },
      { type: 'todo', content: 'Faire le point sur le budget & les courses', checked: false },
      { type: 'todo', content: 'Prévoir un vrai moment de pause hors écran', checked: false },
      {
        type: 'automation',
        content: '',
        automation: {
          label: 'Nouvelle semaine : décocher toutes les cases',
          emoji: '🔄',
          actionType: 'reset_todos',
        },
      },
    ],
  },
  {
    id: 'tpl-voyage',
    name: 'Carnet de voyage',
    category: 'Personnel',
    description: 'Itinéraire jour par jour, colonnes Valise/Adresses, liens utiles et checklist départ.',
    icon: { kind: 'emoji', value: '🗺️' },
    cover: { kind: 'gallery', galleryId: 'photo-coast' },
    tags: ['voyage', 'carnet'],
    subtitle: 'Itinéraire, bonnes adresses et préparatifs hors ligne.',
    blocks: [
      { type: 'h2', content: 'Itinéraire' },
      {
        type: 'table',
        content: '',
        table: {
          headers: ['Jour', 'Étape / Lieu', 'Hébergement / Note'],
          rows: [
            ['Jour 1', 'Arrivée & balade côtière', 'Check-in 15h'],
            ['Jour 2', 'Randonnée & marché local', 'Réserver le soir'],
          ],
        },
      },
      {
        type: 'columns',
        content: '',
        columns: [
          { id: 'c1', title: 'Bonnes adresses', content: '- Café du port\n- Librairie indépendante\n- Crêperie du phare' },
          { id: 'c2', title: 'À ne pas oublier', content: '- Pièce d’identité\n- Chargeur & gourde\n- Coupe-vent' },
        ],
      },
      { type: 'h2', content: 'Checklist avant départ' },
      { type: 'todo', content: 'Télécharger les billets hors ligne', checked: false },
      { type: 'todo', content: 'Vérifier la météo et les marées', checked: false },
      {
        type: 'automation',
        content: '',
        automation: {
          label: 'Réinitialiser la checklist valise',
          emoji: '🧳',
          actionType: 'reset_todos',
        },
      },
    ],
  },
  {
    id: 'tpl-journal',
    name: 'Journal quotidien',
    category: 'Personnel',
    description: 'Intention du matin, 3 gratitudes, pensées libres et bilan doux du soir.',
    icon: { kind: 'emoji', value: '☀️' },
    cover: { kind: 'gallery', galleryId: 'photo-terracotta' },
    tags: ['journal', 'quotidien'],
    subtitle: 'Prendre 5 minutes pour clarifier ses pensées.',
    blocks: [
      {
        type: 'columns',
        content: '',
        columns: [
          { id: 'c1', title: 'Intention du jour', content: 'Ce qui rendrait cette journée vraiment chouette :' },
          { id: 'c2', title: 'Gratitudes', content: '1. \n2. \n3. ' },
        ],
      },
      { type: 'h2', content: 'Notes libres' },
      { type: 'paragraph', content: 'Écris sans filtre ce que tu as en tête…' },
      {
        type: 'automation',
        content: '',
        automation: {
          label: 'Ajouter une nouvelle entrée datée',
          emoji: '📝',
          actionType: 'insert_blocks',
          presetBlocks: [
            { type: 'divider', content: '' },
            { type: 'h2', content: 'Entrée du {{date}}' },
            { type: 'paragraph', content: 'Humeur & moments marquants :' },
          ],
        },
      },
    ],
  },
  {
    id: 'tpl-brief',
    name: 'Brief créatif & Moodboard',
    category: 'Création',
    description: 'Concept, inspirations en cartes favoris, palettes et tableau des livrables.',
    icon: { kind: 'emoji', value: '🎨' },
    cover: { kind: 'gallery', galleryId: 'art-bauhaus' },
    tags: ['création', 'design'],
    subtitle: 'Structurer une idée créative, visuelle ou éditoriale.',
    blocks: [
      {
        type: 'callout',
        calloutTone: 'slate',
        content: 'Pitch en 2 phrases : quelle ambiance, quel message, pour qui ?',
      },
      {
        type: 'columns',
        content: '',
        columns: [
          { id: 'c1', title: 'Mots-clés & Ambiance', content: 'Chaleureux, artisanal, lisible, intemporel.' },
          { id: 'c2', title: 'À éviter', content: 'Trop chargé, générique, froid.' },
          { id: 'c3', title: 'Format final', content: 'Affiche / Carnet / Série de visuels.' },
        ],
      },
      { type: 'h2', content: 'Références & Inspirations' },
      {
        type: 'bookmark',
        content: '',
        bookmark: {
          url: 'https://www.craft.do',
          title: 'Inspiration typographie & papier',
          description: 'Exemple de référence visuelle à garder sous la main.',
        },
      },
    ],
  },
  {
    id: 'tpl-veille',
    name: 'Veille & Ressources',
    category: 'Réflexion',
    description: 'Centraliser articles, outils découverts et tableau comparatif.',
    icon: { kind: 'emoji', value: '✨' },
    cover: { kind: 'pattern', patternId: 'artdeco', paletteId: 'indigo' },
    tags: ['veille', 'ressources'],
    subtitle: 'Une page vivante pour tes liens précieux et découvertes.',
    blocks: [
      {
        type: 'bookmark',
        content: '',
        bookmark: {
          url: 'https://www.inkandswitch.com/local-first/',
          title: 'Local-First Software — Ink & Switch',
          description: 'L’essai de référence sur les logiciels qui respectent tes données en local.',
        },
      },
      { type: 'h2', content: 'Comparatif des outils testés' },
      {
        type: 'table',
        content: '',
        table: {
          headers: ['Outil / Lien', 'Points forts', 'Note'],
          rows: [
            ['Ressource 1', 'Simple et rapide', '5/5'],
            ['Ressource 2', 'Très complet', '4/5'],
          ],
        },
      },
    ],
  },
  {
    id: 'tpl-atelier',
    name: 'Fiche pratique / DIY',
    category: 'Création',
    description: 'Matériel & fournitures en colonnes, étapes numérotées et astuces.',
    icon: { kind: 'emoji', value: '🛠️' },
    cover: { kind: 'pattern', patternId: 'botanical', paletteId: 'moss' },
    tags: ['pratique', 'atelier'],
    subtitle: 'Guide pas-à-pas réutilisable et liste de matériel.',
    blocks: [
      {
        type: 'columns',
        content: '',
        columns: [
          { id: 'c1', title: 'Matériel nécessaire', content: '- Outil 1\n- Outil 2\n- Fournitures' },
          { id: 'c2', title: 'Temps & Budget', content: 'Durée estimée : 2h\nBudget approx. : 35 €' },
        ],
      },
      { type: 'h2', content: 'Étapes' },
      { type: 'numbered', content: 'Préparer la surface et prendre les mesures.' },
      { type: 'numbered', content: 'Assembler à blanc avant de fixer.' },
      { type: 'numbered', content: 'Finitions et nettoyage.' },
      {
        type: 'callout',
        calloutTone: 'pine',
        content: 'Astuce à retenir pour la prochaine fois :',
      },
    ],
  },
];

export function instantiateTemplate(
  template: KarnetoPageTemplate,
  parentId: string | null = null,
): KarnetoPage {
  const now = Date.now();
  return {
    id: uid('page'),
    parentId,
    title: template.name,
    subtitle: template.subtitle ?? '',
    icon: template.icon,
    cover: template.cover,
    coverTone: 'none',
    favorite: false,
    tags: [...template.tags],
    blocks: template.blocks.map((b) => ({
      ...b,
      id: uid('blk'),
      columns: b.columns?.map((c) => ({ ...c, id: uid('col') })),
      table: b.table
        ? { headers: [...b.table.headers], rows: b.table.rows.map((r) => [...r]) }
        : undefined,
      bookmark: b.bookmark ? { ...b.bookmark } : undefined,
      proscons: b.proscons
        ? {
            ...b.proscons,
            pros: [...b.proscons.pros],
            cons: [...b.proscons.cons],
          }
        : undefined,
      button: b.button ? { ...b.button } : undefined,
      automation: b.automation
        ? {
            ...b.automation,
            presetBlocks: b.automation.presetBlocks?.map((pb) => ({ ...pb })),
          }
        : undefined,
    })),
    createdAt: now,
    updatedAt: now,
  };
}
