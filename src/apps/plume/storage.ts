import {
  deleteRecord,
  getRecordsByApp,
  putRecord,
} from '../../core/storage';
import {
  DEFAULT_LAYOUT,
  type PlumeDocument,
  type PlumeNovel,
  type PlumeSessionPrefs,
} from './types';

const COL_DOCS = 'documents';
const COL_NOVELS = 'novels';
const COL_PREFS = 'prefs';

export type TemplateCategory = 'courrier' | 'travail' | 'ecriture';

export interface DocumentTemplate {
  id: string;
  category: TemplateCategory;
  name: string;
  description: string;
  defaultTitle: string;
  html: string;
}

const TODAY_FR = new Date().toLocaleDateString('fr-FR');

export const DOCUMENT_TEMPLATES: DocumentTemplate[] = [
  {
    id: 'blank',
    category: 'travail',
    name: 'Page vierge',
    description: 'Feuille blanche prête pour écrire immédiatement.',
    defaultTitle: 'Document sans titre',
    html: '<p></p>',
  },
  {
    id: 'lease-cancel',
    category: 'courrier',
    name: 'Résiliation de bail (logement)',
    description: 'Congé locataire avec mention du préavis (1 ou 3 mois) et état des lieux.',
    defaultTitle: 'Résiliation de bail',
    html: `<p><strong>[Prénom Nom]</strong><br>[Votre adresse actuelle]<br>[Code postal — Ville]<br>[Téléphone] · [E-mail]</p>
<p style="text-align:right">À [Ville], le ${TODAY_FR}</p>
<p><strong>[Nom du bailleur ou de l’agence]</strong><br>[Adresse du bailleur]<br>[Code postal — Ville]</p>
<p><em>Lettre recommandée avec accusé de réception</em></p>
<p><strong>Objet :</strong> Congé et résiliation du bail du logement situé au [adresse du logement]</p>
<p>Madame, Monsieur,</p>
<p>Par la présente, je vous informe de ma décision de résilier le contrat de location signé le [date de signature] concernant le logement situé au [adresse complète].</p>
<p>Conformément à la loi du 6 juillet 1989, je respecterai un délai de préavis de <strong>[1 mois — zone tendue / motif légitime OU 3 mois]</strong> à compter de la réception de ce courrier. Mon départ effectif interviendra donc le <strong>[date de sortie souhaitée]</strong>.</p>
<p>Je me tiens à votre disposition afin de convenir d’une date pour l’état des lieux de sortie et la remise des clés.</p>
<p>Je vous prie d’agréer, Madame, Monsieur, l’expression de mes salutations distinguées.</p>
<p><strong>[Prénom Nom]</strong></p>`,
  },
  {
    id: 'sub-cancel',
    category: 'courrier',
    name: 'Résiliation d’abonnement / assurance',
    description: 'Courrier prêt à l’emploi pour opérateur, salle de sport, mutuelle ou assurance.',
    defaultTitle: 'Résiliation de contrat',
    html: `<p><strong>[Prénom Nom]</strong><br>[Adresse postale]<br>[Code postal — Ville]<br>N° client / contrat : <strong>[Référence]</strong></p>
<p style="text-align:right">À [Ville], le ${TODAY_FR}</p>
<p><strong>[Nom de l’organisme / Service Résiliation]</strong><br>[Adresse]</p>
<p><strong>Objet :</strong> Demande de résiliation du contrat n° [Référence]</p>
<p>Madame, Monsieur,</p>
<p>Je vous informe par la présente de ma volonté de résilier mon contrat <strong>[nom de l’offre / assurance]</strong> référencé sous le numéro [Référence], à compter de la prochaine échéance légale (ou dès réception selon les conditions applicables).</p>
<p>Je vous remercie de bien vouloir cesser tout prélèvement automatique dès la prise d’effet de cette résiliation et de m’adresser une confirmation écrite précisant la date de clôture définitive.</p>
<p>Veuillez agréer, Madame, Monsieur, l’expression de mes salutations distinguées.</p>
<p><strong>[Prénom Nom]</strong></p>`,
  },
  {
    id: 'hosting-cert',
    category: 'courrier',
    name: 'Attestation d’hébergement',
    description: 'Attestation sur l’honneur complète pour démarches administratives.',
    defaultTitle: 'Attestation d’hébergement',
    html: `<h1>Attestation d’hébergement sur l’honneur</h1>
<p>Je soussigné(e), <strong>[Prénom Nom de l’hébergeant]</strong>, né(e) le [date de naissance] à [lieu de naissance], résidant au <strong>[adresse complète]</strong>,</p>
<p>certifie sur l’honneur héberger à mon domicile, à titre gratuit :</p>
<ul><li><strong>Identité :</strong> [Prénom Nom de la personne hébergée]</li><li><strong>Né(e) le :</strong> [date] à [lieu]</li><li><strong>Depuis le :</strong> [date d’entrée dans le logement]</li></ul>
<p>Cette attestation est établie pour faire valoir ce que de droit. Je joins à la présente une copie de ma pièce d’identité ainsi qu’un justificatif de domicile de moins de trois mois.</p>
<p style="text-align:right">Fait à [Ville], le ${TODAY_FR}</p>
<p style="text-align:right"><strong>Signature de l’hébergeant :</strong></p>`,
  },
  {
    id: 'cover-letter',
    category: 'courrier',
    name: 'Lettre de motivation',
    description: 'Structure claire en 3 temps : entreprise, parcours, proposition de rencontre.',
    defaultTitle: 'Lettre de motivation',
    html: `<p><strong>[Prénom Nom]</strong><br>[Ville] · [Téléphone] · [E-mail]</p>
<p style="text-align:right">À [Ville], le ${TODAY_FR}</p>
<p><strong>[Entreprise / Destinataire]</strong><br>À l’attention de [Service Recrutement / Prénom Nom]</p>
<p><strong>Objet :</strong> Candidature au poste de [Intitulé du poste]</p>
<p>Madame, Monsieur,</p>
<p>Votre annonce pour le poste de <strong>[Intitulé du poste]</strong> a particulièrement retenu mon attention en raison de [ce qui vous attire concrètement chez cette entreprise ou dans ce projet].</p>
<p>Au cours de mon expérience en tant que [dernier poste ou formation], j’ai développé des compétences solides en [compétence 1], [compétence 2] et [compétence 3]. J’ai notamment mené à bien [exemple concret avec résultat].</p>
<p>Rejoindre votre équipe serait l’occasion de mettre cette énergie et ma rigueur au service de vos projets à venir. Je serais ravi(e) d’échanger avec vous lors d’un entretien à votre convenance.</p>
<p>Je vous prie d’agréer, Madame, Monsieur, mes salutations respectueuses.</p>
<p><strong>[Prénom Nom]</strong></p>`,
  },
  {
    id: 'resignation',
    category: 'courrier',
    name: 'Lettre de démission',
    description: 'Courrier formel précisant le poste, la durée du préavis et les documents de fin de contrat.',
    defaultTitle: 'Lettre de démission',
    html: `<p><strong>[Prénom Nom]</strong><br>[Adresse]<br>[Poste occupé]</p>
<p style="text-align:right">À [Ville], le ${TODAY_FR}</p>
<p><strong>[Nom de l’entreprise]</strong><br>À l’attention de [Direction / RH]</p>
<p><em>Remise en main propre contre décharge / Lettre recommandée avec AR</em></p>
<p><strong>Objet :</strong> Démission du poste de [Intitulé du poste]</p>
<p>Madame, Monsieur,</p>
<p>Par la présente, je vous informe de ma décision de démissionner du poste de <strong>[Intitulé du poste]</strong> que j’occupe au sein de votre entreprise depuis le [date d’embauche].</p>
<p>Conformément à mon contrat de travail et à la convention collective applicable, j’effectuerai mon préavis d’une durée de [durée du préavis]. Mon contrat prendra donc fin le <strong>[date de départ]</strong>.</p>
<p>À l’issue de cette période, je vous remercie de bien vouloir tenir à ma disposition mon certificat de travail, mon reçu pour solde de tout compte ainsi que mon attestation France Travail.</p>
<p>Je vous prie d’agréer, Madame, Monsieur, l’expression de mes salutations distinguées.</p>
<p><strong>[Prénom Nom]</strong></p>`,
  },
  {
    id: 'claim',
    category: 'courrier',
    name: 'Réclamation / Demande de remboursement',
    description: 'Rappel chronologique des faits, justificatifs et délai de réponse attendu.',
    defaultTitle: 'Réclamation amiable',
    html: `<p><strong>[Prénom Nom]</strong><br>[Adresse] · [E-mail] · [Téléphone]<br>Commande / Dossier n° <strong>[Référence]</strong></p>
<p style="text-align:right">À [Ville], le ${TODAY_FR}</p>
<p><strong>[Service Client / Entreprise]</strong><br>[Adresse]</p>
<p><strong>Objet :</strong> Réclamation et demande de [remboursement / régularisation] — Réf. [Référence]</p>
<p>Madame, Monsieur,</p>
<p>Le [date], j’ai souscrit / commandé auprès de vos services [description du produit ou service] pour un montant de [montant €].</p>
<p>Or, j’ai constaté l’anomalie suivante : [description factuelle et précise du problème, dates des échanges précédents].</p>
<p>En conséquence, je vous demande de bien vouloir procéder au <strong>[remboursement de X € / remplacement / régularisation]</strong> sous un délai de 15 jours à compter de la réception de ce courrier. Vous trouverez en pièce jointe les justificatifs correspondants.</p>
<p>Dans l’attente de votre retour rapide, je vous prie d’agréer, Madame, Monsieur, mes salutations distinguées.</p>
<p><strong>[Prénom Nom]</strong></p>`,
  },
  {
    id: 'meeting',
    category: 'travail',
    name: 'Compte-rendu de réunion',
    description: 'Participants, ordre du jour, décisions et tableau d’actions.',
    defaultTitle: `Compte-rendu — ${TODAY_FR}`,
    html: `<h1>Compte-rendu de réunion</h1>
<p><strong>Date :</strong> ${TODAY_FR} · <strong>Participants :</strong> [Prénom A, Prénom B] · <strong>Excusés :</strong> [—]</p>
<h2>1. Points abordés</h2>
<ul><li>Point principal et contexte du jour</li><li>Avancement des chantiers en cours</li></ul>
<h2>2. Décisions actées</h2>
<ul><li>Décision validée ensemble</li></ul>
<h2>3. Plan d’actions</h2>
<table><thead><tr><th>Action</th><th>Responsable</th><th>Échéance</th></tr></thead><tbody><tr><td>Finaliser le document</td><td>[Nom]</td><td>[Date]</td></tr><tr><td>Valider le budget</td><td>[Nom]</td><td>[Date]</td></tr></tbody></table>`,
  },
  {
    id: 'brief',
    category: 'travail',
    name: 'Note de synthèse structurée',
    description: 'Synthèse claire avec encadré résumé, contexte, analyse et conclusion.',
    defaultTitle: 'Note de synthèse',
    html: `<h1>Titre de la synthèse</h1>
<blockquote>Résumé en deux phrases de l’essentiel à retenir de ce document.</blockquote>
<h2>Contexte &amp; Enjeux</h2>
<p>Décrivez ici la situation initiale et les objectifs poursuivis.</p>
<h2>Analyse et propositions</h2>
<p>Développez vos arguments principaux de manière claire et structurée.</p>
<h2>Recommandation finale</h2>
<p>Formulez la décision proposée et les prochaines étapes.</p>`,
  },
  {
    id: 'project-sheet',
    category: 'travail',
    name: 'Fiche de projet / Cahier léger',
    description: 'Objectifs, périmètre, étapes clés et points de vigilance.',
    defaultTitle: 'Fiche projet',
    html: `<h1>Projet : [Nom du projet]</h1>
<p><strong>Porteur :</strong> [Nom] · <strong>Date de lancement :</strong> ${TODAY_FR} · <strong>Statut :</strong> En préparation</p>
<h2>Objectif principal</h2>
<p>Quel problème ce projet résout-il et pour qui ?</p>
<h2>Ce qui est inclus / exclu</h2>
<ul><li><strong>Inclus :</strong> [livrable 1, livrable 2]</li><li><strong>Hors périmètre :</strong> [ce qu’on remet à plus tard]</li></ul>
<h2>Jalons clés</h2>
<table><thead><tr><th>Étape</th><th>Livrable attendu</th><th>Date cible</th></tr></thead><tbody><tr><td>Phase 1</td><td>Cadrage validé</td><td>[Date]</td></tr><tr><td>Phase 2</td><td>Première version</td><td>[Date]</td></tr></tbody></table>`,
  },
  {
    id: 'article',
    category: 'ecriture',
    name: 'Article / Billet structuré',
    description: 'Chapeau d’accroche, intertitres clairs et conclusion ouverte.',
    defaultTitle: 'Nouvel article',
    html: `<h1>Titre accrocheur de l’article</h1>
<blockquote>Chapeau : en 2 ou 3 lignes, présentez l’angle de l’article et donnez envie de lire la suite.</blockquote>
<h2>Introduction</h2>
<p>Posez le décor, une anecdote ou une question concrète qui parle au lecteur.</p>
<h2>Premier axe de réflexion</h2>
<p>Développez votre première idée avec un exemple parlant.</p>
<h2>Deuxième axe et nuance</h2>
<p>Apportez du relief, une comparaison ou un contre-exemple.</p>
<h2>Conclusion</h2>
<p>Résumez l’idée forte à retenir et terminez sur une ouverture.</p>`,
  },
  {
    id: 'interview',
    category: 'ecriture',
    name: 'Entretien / Questions-Réponses',
    description: 'Présentation de l’invité et trame d’entretien prête à compléter.',
    defaultTitle: 'Entretien',
    html: `<h1>Entretien avec [Prénom Nom]</h1>
<p><em>Présentation courte de la personne interrogée, de son parcours et du sujet de l’échange.</em></p>
<hr>
<h3>Pouvez-vous vous présenter en quelques mots ?</h3>
<p>Réponse…</p>
<h3>Quel a été le déclic de ce projet ?</h3>
<p>Réponse…</p>
<h3>Un conseil pour celles et ceux qui débutent ?</h3>
<p>Réponse…</p>`,
  },
];

export function makePlumeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createDocumentFromTemplate(templateId: string): PlumeDocument {
  const tpl =
    DOCUMENT_TEMPLATES.find((t) => t.id === templateId) ?? DOCUMENT_TEMPLATES[0];
  const now = Date.now();
  return {
    id: makePlumeId('pdoc'),
    title: tpl.defaultTitle,
    html: tpl.html,
    templateId: tpl.id,
    layout: { ...DEFAULT_LAYOUT },
    snapshots: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function createStarterNovel(title = 'Nouveau manuscrit'): PlumeNovel {
  const now = Date.now();
  return {
    id: makePlumeId('pnov'),
    title,
    subtitle: '',
    author: '',
    synopsis: '',
    targetWords: 40000,
    layout: { ...DEFAULT_LAYOUT, fontFamily: 'serif', lineHeight: 1.75 },
    chapters: [
      {
        id: makePlumeId('pch'),
        title: 'Chapitre 1 — Ouverture',
        partTitle: 'Partie I',
        status: 'draft',
        summary: 'Mise en place du décor et de l’élément déclencheur.',
        html: '<p>La pluie venait de cesser sur les ardoises lorsque la lettre glissa sous la porte.</p><p></p>',
        snapshots: [],
        updatedAt: now,
      },
    ],
    lore: [
      {
        id: makePlumeId('plor'),
        category: 'character',
        name: 'Personnage principal',
        role: 'Protagoniste',
        summary: 'Objectif principal, caractère et lien avec l’intrigue.',
        traits: 'Curieux, tenace, discret',
        notes: '',
        updatedAt: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };
}

export async function loadPlumeWorkspace(): Promise<{
  documents: PlumeDocument[];
  novels: PlumeNovel[];
  prefs: PlumeSessionPrefs;
}> {
  const records = await getRecordsByApp('plume');
  const documents: PlumeDocument[] = [];
  const novels: PlumeNovel[] = [];
  let prefs: PlumeSessionPrefs = { sessionWordGoal: 500, lastMode: 'document' };

  for (const rec of records) {
    if (rec.collection === COL_DOCS) {
      documents.push(rec.data as PlumeDocument);
    } else if (rec.collection === COL_NOVELS) {
      novels.push(rec.data as PlumeNovel);
    } else if (rec.collection === COL_PREFS && rec.id === 'session') {
      prefs = { ...prefs, ...(rec.data as Partial<PlumeSessionPrefs>) };
    }
  }

  documents.sort((a, b) => b.updatedAt - a.updatedAt);
  novels.sort((a, b) => b.updatedAt - a.updatedAt);
  return { documents, novels, prefs };
}

export async function savePlumeDocument(doc: PlumeDocument): Promise<void> {
  await putRecord('plume', COL_DOCS, doc.id, doc, 1);
}

export async function deletePlumeDocument(docId: string): Promise<void> {
  await deleteRecord('plume', COL_DOCS, docId);
}

export async function savePlumeNovel(novel: PlumeNovel): Promise<void> {
  await putRecord('plume', COL_NOVELS, novel.id, novel, 1);
}

export async function deletePlumeNovel(novelId: string): Promise<void> {
  await deleteRecord('plume', COL_NOVELS, novelId);
}

export async function savePlumePrefs(prefs: PlumeSessionPrefs): Promise<void> {
  await putRecord('plume', COL_PREFS, 'session', prefs, 1);
}
