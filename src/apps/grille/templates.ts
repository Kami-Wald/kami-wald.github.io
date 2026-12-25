import { coordToKey } from './formulaEngine';
import type { CellData, ConditionalRule, Sheet, SheetChart, Workbook } from './types';

export interface SpreadsheetTemplate {
  id: string;
  name: string;
  category: string;
  description: string;
  build: () => Workbook;
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

interface SheetSpec {
  name: string;
  colWidths?: Record<number, number>;
  rows: (CellData | string | number)[][];
  charts?: SheetChart[];
  conditionalRules?: ConditionalRule[];
  minRows?: number;
  minCols?: number;
}

function buildSheetFromSpec(spec: SheetSpec): Sheet {
  const cells: Record<string, CellData> = {};
  const maxRow = Math.max(spec.minRows ?? 22, spec.rows.length + 6);
  let maxCol = spec.minCols ?? 8;

  spec.rows.forEach((rowArr, r) => {
    maxCol = Math.max(maxCol, rowArr.length + 2);
    rowArr.forEach((entry, c) => {
      const key = coordToKey(r, c);
      if (typeof entry === 'string' || typeof entry === 'number') {
        const isHeader = r === 0;
        cells[key] = {
          raw: String(entry),
          bold: isHeader,
          bg: isHeader ? 'sand' : 'none',
        };
      } else {
        cells[key] = entry;
      }
    });
  });

  return {
    id: makeId('sheet'),
    name: spec.name,
    rowCount: maxRow,
    colCount: maxCol,
    colWidths: spec.colWidths ?? {},
    frozenHeader: true,
    cells,
    charts: spec.charts ?? [],
    conditionalRules: spec.conditionalRules ?? [],
  };
}

function wrapWorkbook(name: string, description: string, sheets: Sheet[]): Workbook {
  const now = Date.now();
  return {
    id: makeId('wb'),
    name,
    description,
    sheets,
    activeSheetId: sheets[0].id,
    createdAt: now,
    updatedAt: now,
  };
}

const H = (text: string, align?: 'left' | 'center' | 'right'): CellData => ({
  raw: text,
  bold: true,
  bg: 'sand',
  align,
});

const EUR = (raw: string | number, opts?: Partial<CellData>): CellData => ({
  raw: String(raw),
  format: 'currency',
  align: 'right',
  ...opts,
});

const PCT = (raw: string | number, opts?: Partial<CellData>): CellData => ({
  raw: String(raw),
  format: 'percent',
  align: 'right',
  ...opts,
});

const NUM = (raw: string | number, opts?: Partial<CellData>): CellData => ({
  raw: String(raw),
  format: 'number',
  align: 'right',
  ...opts,
});

const CHK = (checked: boolean): CellData => ({
  raw: checked ? 'TRUE' : 'FALSE',
  format: 'checkbox',
  align: 'center',
});

export const SPREADSHEET_TEMPLATES: SpreadsheetTemplate[] = [
  {
    id: 'budget-mensuel',
    name: 'Budget mensuel',
    category: 'Finances',
    description: 'Suivez vos postes prévus vs réels, l’écart automatique et les paiements effectués.',
    build: () => {
      const sheet = buildSheetFromSpec({
        name: 'Budget du mois',
        colWidths: { 0: 190, 1: 120, 2: 115, 3: 115, 4: 115, 5: 85 },
        rows: [
          [H('Poste'), H('Catégorie'), H('Prévu', 'right'), H('Réel', 'right'), H('Écart', 'right'), H('Payé', 'center')],
          ['Loyer / Crédit', 'Logement', EUR(850), EUR(850, { dataBar: true }), EUR('=C2-D2'), CHK(true)],
          ['Électricité & Internet', 'Logement', EUR(135), EUR(128, { dataBar: true }), EUR('=C3-D3'), CHK(true)],
          ['Courses alimentaires', 'Vie courante', EUR(420), EUR(395, { dataBar: true }), EUR('=C4-D4'), CHK(true)],
          ['Transports & carburant', 'Mobilité', EUR(140), EUR(162, { dataBar: true }), EUR('=C5-D5'), CHK(false)],
          ['Sorties & restaurants', 'Loisirs', EUR(150), EUR(118, { dataBar: true }), EUR('=C6-D6'), CHK(false)],
          ['Santé & mutuelle', 'Santé', EUR(80), EUR(74, { dataBar: true }), EUR('=C7-D7'), CHK(true)],
          ['Épargne mensuelle', 'Épargne', EUR(250), EUR(250, { dataBar: true }), EUR('=C8-D8'), CHK(true)],
          [
            { raw: 'TOTAL', bold: true, bg: 'sage' },
            { raw: '=NB.SI(F2:F8;"VRAI")', bold: true, bg: 'sage', align: 'center' },
            EUR('=SOMME(C2:C8)', { bold: true, bg: 'sage' }),
            EUR('=SOMME(D2:D8)', { bold: true, bg: 'sage' }),
            EUR('=SOMME(E2:E8)', { bold: true, bg: 'sage' }),
            { raw: '', bg: 'sage' },
          ],
        ],
        conditionalRules: [{ id: 'rule-ecart', colIndex: 4, type: 'sign' }],
        charts: [
          {
            id: 'chart-budget',
            title: 'Dépenses réelles par poste',
            type: 'bar',
            labelCol: 0,
            valueCols: [3],
          },
        ],
      });
      return wrapWorkbook('Budget mensuel', 'Prévu vs réel avec écart automatique', [sheet]);
    },
  },
  {
    id: 'abonnements',
    name: 'Suivi d’abonnements',
    category: 'Finances',
    description: 'Calculez le vrai coût annuel de vos abonnements actifs en un coup d’œil.',
    build: () => {
      const sheet = buildSheetFromSpec({
        name: 'Abonnements',
        colWidths: { 0: 170, 1: 120, 2: 115, 3: 115, 4: 85, 5: 130 },
        rows: [
          [H('Service'), H('Catégorie'), H('Mensuel', 'right'), H('Annuel', 'right'), H('Actif', 'center'), H('Renouvellement')],
          ['Fibre & Mobile', 'Télécom', EUR(44.99), EUR('=C2*12', { dataBar: true }), CHK(true), 'Le 05 du mois'],
          ['Musique streaming', 'Loisirs', EUR(10.99), EUR('=C3*12', { dataBar: true }), CHK(true), 'Le 12 du mois'],
          ['Salle de sport', 'Sport', EUR(34.9), EUR('=C4*12', { dataBar: true }), CHK(true), 'Le 01 du mois'],
          ['Plateforme vidéo', 'Loisirs', EUR(13.49), EUR('=C5*12', { dataBar: true }), CHK(false), 'En pause'],
          ['Stockage cloud', 'Outils', EUR(2.99), EUR('=C6*12', { dataBar: true }), CHK(true), 'Le 18 du mois'],
          ['Presse locale', 'Lecture', EUR(9.9), EUR('=C7*12', { dataBar: true }), CHK(true), 'Le 22 du mois'],
          [
            { raw: 'TOTAL ACTIFS', bold: true, bg: 'plum' },
            { raw: '=NB.SI(E2:E7;"VRAI")', bold: true, bg: 'plum', align: 'center' },
            EUR('=SOMME.SI(E2:E7;"VRAI";C2:C7)', { bold: true, bg: 'plum' }),
            EUR('=SOMME.SI(E2:E7;"VRAI";D2:D7)', { bold: true, bg: 'plum' }),
            { raw: '', bg: 'plum' },
            { raw: '', bg: 'plum' },
          ],
        ],
        charts: [
          {
            id: 'chart-abo',
            title: 'Coût annuel par abonnement',
            type: 'donut',
            labelCol: 0,
            valueCols: [3],
          },
        ],
      });
      return wrapWorkbook('Suivi d’abonnements', 'Mensuel & annuel actifs', [sheet]);
    },
  },
  {
    id: 'partage-frais',
    name: 'Partage de frais',
    category: 'Quotidien',
    description: 'Vacances, week-end ou colocation : suivez qui a payé quoi et la part de chacun.',
    build: () => {
      const sheet = buildSheetFromSpec({
        name: 'Frais communs',
        colWidths: { 0: 190, 1: 110, 2: 110, 3: 110, 4: 95 },
        rows: [
          [H('Dépense'), H('Payé par'), H('Montant', 'right'), H('Part / 3', 'right'), H('Soldé', 'center')],
          ['Location gîte week-end', 'Camille', EUR(360), EUR('=C2/3'), CHK(true)],
          ['Courses supermarché', 'Léo', EUR(142.5), EUR('=C3/3'), CHK(true)],
          ['Essence & péages', 'Sam', EUR(94), EUR('=C4/3'), CHK(false)],
          ['Restaurant samedi soir', 'Camille', EUR(126), EUR('=C5/3'), CHK(false)],
          ['Boulangerie & café', 'Léo', EUR(28.5), EUR('=C6/3'), CHK(true)],
          [
            { raw: 'TOTAL SÉJOUR', bold: true, bg: 'sky' },
            { raw: '3 pers.', bold: true, bg: 'sky' },
            EUR('=SOMME(C2:C6)', { bold: true, bg: 'sky' }),
            EUR('=SOMME(D2:D6)', { bold: true, bg: 'sky' }),
            { raw: '', bg: 'sky' },
          ],
          ['', '', '', '', ''],
          [H('Bilan par personne'), H('Avancé', 'right'), H('Part due', 'right'), H('Solde (+/-)', 'right'), H('Statut')],
          ['Camille', EUR('=SOMME.SI(B2:B6;"Camille";C2:C6)'), EUR('=D7'), EUR('=B10-C10'), { raw: '=SI(D10>=0;"À recevoir";"À rembourser")' }],
          ['Léo', EUR('=SOMME.SI(B2:B6;"Léo";C2:C6)'), EUR('=D7'), EUR('=B11-C11'), { raw: '=SI(D11>=0;"À recevoir";"À rembourser")' }],
          ['Sam', EUR('=SOMME.SI(B2:B6;"Sam";C2:C6)'), EUR('=D7'), EUR('=B12-C12'), { raw: '=SI(D12>=0;"À recevoir";"À rembourser")' }],
        ],
        conditionalRules: [{ id: 'rule-solde', colIndex: 3, type: 'sign' }],
        charts: [
          {
            id: 'chart-frais',
            title: 'Répartition des dépenses',
            type: 'bar',
            labelCol: 0,
            valueCols: [2],
          },
        ],
      });
      return wrapWorkbook('Partage de frais', 'Suivi commun et soldes automatiques', [sheet]);
    },
  },
  {
    id: 'comparateur-achats',
    name: 'Comparateur d’achats',
    category: 'Décision',
    description: 'Comparez plusieurs produits par prix, note, garantie et rapport qualité/prix.',
    build: () => {
      const sheet = buildSheetFromSpec({
        name: 'Comparatif',
        colWidths: { 0: 190, 1: 105, 2: 100, 3: 105, 4: 135, 5: 90 },
        rows: [
          [H('Modèle / Produit'), H('Prix', 'right'), H('Note /10', 'right'), H('Garantie', 'right'), H('Indice Q/P', 'right'), H('Favori', 'center')],
          ['Modèle Essentiel A', EUR(249), NUM(7.5), NUM(2), NUM('=ARRONDI(C2/B2*1000;1)', { dataBar: true }), CHK(false)],
          ['Modèle Confort B', EUR(329), NUM(8.8), NUM(3), NUM('=ARRONDI(C3/B3*1000;1)', { dataBar: true }), CHK(true)],
          ['Modèle Pro C', EUR(489), NUM(9.3), NUM(5), NUM('=ARRONDI(C4/B4*1000;1)', { dataBar: true }), CHK(false)],
          ['Occasion reconditionné D', EUR(215), NUM(8.0), NUM(1), NUM('=ARRONDI(C5/B5*1000;1)', { dataBar: true }), CHK(false)],
          [
            { raw: 'MOYENNE / MEILLEUR', bold: true, bg: 'amber' },
            EUR('=MOYENNE(B2:B5)', { bold: true, bg: 'amber' }),
            NUM('=MAX(C2:C5)', { bold: true, bg: 'amber' }),
            NUM('=MAX(D2:D5)', { bold: true, bg: 'amber' }),
            NUM('=MAX(E2:E5)', { bold: true, bg: 'amber' }),
            { raw: '', bg: 'amber' },
          ],
        ],
        charts: [
          {
            id: 'chart-comp',
            title: 'Indice qualité / prix par modèle',
            type: 'bar',
            labelCol: 0,
            valueCols: [4],
          },
        ],
      });
      return wrapWorkbook('Comparateur d’achats', 'Aide au choix objectif', [sheet]);
    },
  },
  {
    id: 'suivi-travaux',
    name: 'Suivi de travaux / maison',
    category: 'Projets',
    description: 'Pilotez vos devis, dépenses réelles, reste à payer et avancement par poste.',
    build: () => {
      const sheet = buildSheetFromSpec({
        name: 'Chantier',
        colWidths: { 0: 195, 1: 115, 2: 115, 3: 115, 4: 115, 5: 85 },
        rows: [
          [H('Poste de travaux'), H('Devis', 'right'), H('Dépensé', 'right'), H('Reste', 'right'), H('Avancement', 'right'), H('Fini', 'center')],
          ['Peinture & enduits', EUR(650), EUR(620), EUR('=B2-C2'), PCT('=C2/B2', { dataBar: true }), CHK(true)],
          ['Parquet salon', EUR(1850), EUR(1850), EUR('=B3-C3'), PCT('=C3/B3', { dataBar: true }), CHK(true)],
          ['Électricité & prises', EUR(920), EUR(460), EUR('=B4-C4'), PCT('=C4/B4', { dataBar: true }), CHK(false)],
          ['Meubles & rangements', EUR(1200), EUR(340), EUR('=B5-C5'), PCT('=C5/B5', { dataBar: true }), CHK(false)],
          ['Luminaires & finitions', EUR(380), EUR(0), EUR('=B6-C6'), PCT('=C6/B6', { dataBar: true }), CHK(false)],
          [
            { raw: 'TOTAL CHANTIER', bold: true, bg: 'sage' },
            EUR('=SOMME(B2:B6)', { bold: true, bg: 'sage' }),
            EUR('=SOMME(C2:C6)', { bold: true, bg: 'sage' }),
            EUR('=SOMME(D2:D6)', { bold: true, bg: 'sage' }),
            PCT('=C7/B7', { bold: true, bg: 'sage' }),
            { raw: '=NB.SI(F2:F6;"VRAI")', bold: true, bg: 'sage', align: 'center' },
          ],
        ],
        conditionalRules: [{ id: 'rule-travaux', colIndex: 3, type: 'sign' }],
        charts: [
          {
            id: 'chart-travaux',
            title: 'Devis vs Dépensé',
            type: 'bar',
            labelCol: 0,
            valueCols: [1, 2],
          },
        ],
      });
      return wrapWorkbook('Suivi de travaux', 'Devis, dépenses et reste à engager', [sheet]);
    },
  },
  {
    id: 'epargne-objectifs',
    name: 'Épargne & objectifs',
    category: 'Finances',
    description: 'Visualisez votre progression vers chaque projet avec barres de remplissage.',
    build: () => {
      const sheet = buildSheetFromSpec({
        name: 'Objectifs',
        colWidths: { 0: 195, 1: 115, 2: 115, 3: 115, 4: 120 },
        rows: [
          [H('Projet / Objectif'), H('Cible', 'right'), H('Épargné', 'right'), H('Reste', 'right'), H('Atteint', 'right')],
          ['Fonds de sécurité', EUR(5000), EUR(3600), EUR('=B2-C2'), PCT('=C2/B2', { dataBar: true })],
          ['Voyage d’été', EUR(1800), EUR(1150), EUR('=B3-C3'), PCT('=C3/B3', { dataBar: true })],
          ['Nouveau vélo', EUR(950), EUR(820), EUR('=B4-C4'), PCT('=C4/B4', { dataBar: true })],
          ['Entretien maison', EUR(1500), EUR(600), EUR('=B5-C5'), PCT('=C5/B5', { dataBar: true })],
          [
            { raw: 'TOTAL ÉPARGNE', bold: true, bg: 'sky' },
            EUR('=SOMME(B2:B5)', { bold: true, bg: 'sky' }),
            EUR('=SOMME(C2:C5)', { bold: true, bg: 'sky' }),
            EUR('=SOMME(D2:D5)', { bold: true, bg: 'sky' }),
            PCT('=C6/B6', { bold: true, bg: 'sky' }),
          ],
        ],
        charts: [
          {
            id: 'chart-epargne',
            title: 'Répartition de l’épargne actuelle',
            type: 'donut',
            labelCol: 0,
            valueCols: [2],
          },
        ],
      });
      return wrapWorkbook('Épargne & objectifs', 'Suivi de progression par projet', [sheet]);
    },
  },
  {
    id: 'suivi-voiture',
    name: 'Suivi carburant & voiture',
    category: 'Mobilité',
    description: 'Calculez automatiquement votre consommation L/100 km et votre coût au kilomètre.',
    build: () => {
      const sheet = buildSheetFromSpec({
        name: 'Pleins',
        colWidths: { 0: 115, 1: 110, 2: 100, 3: 110, 4: 115, 5: 115 },
        rows: [
          [H('Date'), H('Km trajet', 'right'), H('Litres', 'right'), H('Montant', 'right'), H('L / 100 km', 'right'), H('€ / 100 km', 'right')],
          [{ raw: '2026-09-04', format: 'date' }, NUM(640), NUM(38.4), EUR(69.5), NUM('=ARRONDI(C2/B2*100;2)'), EUR('=D2/B2*100')],
          [{ raw: '2026-09-21', format: 'date' }, NUM(595), NUM(36.8), EUR(65.9), NUM('=ARRONDI(C3/B3*100;2)'), EUR('=D3/B3*100')],
          [{ raw: '2026-10-10', format: 'date' }, NUM(710), NUM(41.2), EUR(73.8), NUM('=ARRONDI(C4/B4*100;2)'), EUR('=D4/B4*100')],
          [{ raw: '2026-10-29', format: 'date' }, NUM(620), NUM(38.9), EUR(70.2), NUM('=ARRONDI(C5/B5*100;2)'), EUR('=D5/B5*100')],
          [
            { raw: 'BILAN', bold: true, bg: 'sand' },
            NUM('=SOMME(B2:B5)', { bold: true, bg: 'sand' }),
            NUM('=SOMME(C2:C5)', { bold: true, bg: 'sand' }),
            EUR('=SOMME(D2:D5)', { bold: true, bg: 'sand' }),
            NUM('=ARRONDI(MOYENNE(E2:E5);2)', { bold: true, bg: 'sand' }),
            EUR('=MOYENNE(F2:F5)', { bold: true, bg: 'sand' }),
          ],
        ],
        charts: [
          {
            id: 'chart-conso',
            title: 'Consommation (L / 100 km)',
            type: 'line',
            labelCol: 0,
            valueCols: [4],
          },
        ],
      });
      return wrapWorkbook('Suivi carburant & voiture', 'Consommation et budget auto', [sheet]);
    },
  },
  {
    id: 'inventaire-maison',
    name: 'Inventaire maison & assurance',
    category: 'Quotidien',
    description: 'Recensez vos biens importants, pièces, dates d’achat et valeur assurée totale.',
    build: () => {
      const sheet = buildSheetFromSpec({
        name: 'Inventaire',
        colWidths: { 0: 195, 1: 115, 2: 110, 3: 120, 4: 100 },
        rows: [
          [H('Bien / Équipement'), H('Pièce'), H('Date achat'), H('Valeur neuve', 'right'), H('Facture', 'center')],
          ['Ordinateur portable', 'Bureau', { raw: '2025-03-14', format: 'date' }, EUR(1190, { dataBar: true }), CHK(true)],
          ['Appareil photo hybride', 'Bureau', { raw: '2024-07-02', format: 'date' }, EUR(890, { dataBar: true }), CHK(true)],
          ['Vélo de ville', 'Garage', { raw: '2024-05-19', format: 'date' }, EUR(740, { dataBar: true }), CHK(true)],
          ['Machine à laver', 'Buanderie', { raw: '2023-11-08', format: 'date' }, EUR(520, { dataBar: true }), CHK(false)],
          ['Téléviseur 55"', 'Salon', { raw: '2024-12-01', format: 'date' }, EUR(680, { dataBar: true }), CHK(true)],
          [
            { raw: 'VALEUR TOTALE', bold: true, bg: 'sage' },
            { raw: '=NBVAL(A2:A6)', bold: true, bg: 'sage', align: 'center' },
            { raw: 'biens', bg: 'sage' },
            EUR('=SOMME(D2:D6)', { bold: true, bg: 'sage' }),
            { raw: '=NB.SI(E2:E6;"VRAI")', bold: true, bg: 'sage', align: 'center' },
          ],
        ],
        charts: [
          {
            id: 'chart-inv',
            title: 'Valeur par bien',
            type: 'bar',
            labelCol: 0,
            valueCols: [3],
          },
        ],
      });
      return wrapWorkbook('Inventaire maison', 'Estimation pour assurance habitation', [sheet]);
    },
  },
  {
    id: 'courses-hebdo',
    name: 'Budget courses hebdo',
    category: 'Quotidien',
    description: 'Suivez vos tickets de courses semaine par semaine et votre moyenne mensuelle.',
    build: () => {
      const sheet = buildSheetFromSpec({
        name: 'Courses',
        colWidths: { 0: 130, 1: 150, 2: 115, 3: 115, 4: 115 },
        rows: [
          [H('Semaine'), H('Magasin / Marché'), H('Budget', 'right'), H('Dépensé', 'right'), H('Reste', 'right')],
          ['Semaine 1', 'Marché + Supermarché', EUR(105), EUR(98.4, { dataBar: true }), EUR('=C2-D2')],
          ['Semaine 2', 'Biocoop + Boulangerie', EUR(105), EUR(112.2, { dataBar: true }), EUR('=C3-D3')],
          ['Semaine 3', 'Supermarché local', EUR(105), EUR(91.8, { dataBar: true }), EUR('=C4-D4')],
          ['Semaine 4', 'Marché + Primeur', EUR(105), EUR(96.5, { dataBar: true }), EUR('=C5-D5')],
          [
            { raw: 'TOTAL MOIS', bold: true, bg: 'amber' },
            { raw: 'Moy. hebdo :', bold: true, bg: 'amber', align: 'right' },
            EUR('=SOMME(C2:C5)', { bold: true, bg: 'amber' }),
            EUR('=SOMME(D2:D5)', { bold: true, bg: 'amber' }),
            EUR('=SOMME(E2:E5)', { bold: true, bg: 'amber' }),
          ],
          ['Moyenne / sem.', '', EUR('=MOYENNE(C2:C5)'), EUR('=MOYENNE(D2:D5)'), EUR('=MOYENNE(E2:E5)')],
        ],
        conditionalRules: [{ id: 'rule-courses', colIndex: 4, type: 'sign' }],
        charts: [
          {
            id: 'chart-courses',
            title: 'Évolution hebdomadaire des courses',
            type: 'line',
            labelCol: 0,
            valueCols: [3],
          },
        ],
      });
      return wrapWorkbook('Budget courses hebdo', 'Suivi des paniers et moyenne par semaine', [sheet]);
    },
  },
  {
    id: 'suivi-activite',
    name: 'Missions & facturation légère',
    category: 'Activité',
    description: 'Suivez vos prestations HT, TVA 20 %, TTC et le total déjà encaissé.',
    build: () => {
      const sheet = buildSheetFromSpec({
        name: 'Factures',
        colWidths: { 0: 150, 1: 170, 2: 110, 3: 105, 4: 110, 5: 90 },
        rows: [
          [H('Client'), H('Prestation'), H('Montant HT', 'right'), H('TVA 20 %', 'right'), H('Total TTC', 'right'), H('Encaissé', 'center')],
          ['Atelier Nord', 'Identité visuelle', EUR(1200), EUR('=C2*0.2'), EUR('=C2+D2', { dataBar: true }), CHK(true)],
          ['Librairie du Port', 'Refonte plaquette', EUR(650), EUR('=C3*0.2'), EUR('=C3+D3', { dataBar: true }), CHK(true)],
          ['Maison Kergoat', 'Photos produits', EUR(890), EUR('=C4*0.2'), EUR('=C4+D4', { dataBar: true }), CHK(false)],
          ['Studio Ligne', 'Conseil éditorial', EUR(480), EUR('=C5*0.2'), EUR('=C5+D5', { dataBar: true }), CHK(true)],
          [
            { raw: 'TOTAL FACTURÉ', bold: true, bg: 'plum' },
            { raw: '', bg: 'plum' },
            EUR('=SOMME(C2:C5)', { bold: true, bg: 'plum' }),
            EUR('=SOMME(D2:D5)', { bold: true, bg: 'plum' }),
            EUR('=SOMME(E2:E5)', { bold: true, bg: 'plum' }),
            { raw: '', bg: 'plum' },
          ],
          [
            { raw: 'DÉJÀ ENCAISSÉ', bold: true, bg: 'sage' },
            { raw: '=NB.SI(F2:F5;"VRAI")', bold: true, bg: 'sage', align: 'center' },
            EUR('=SOMME.SI(F2:F5;"VRAI";C2:C5)', { bold: true, bg: 'sage' }),
            EUR('=SOMME.SI(F2:F5;"VRAI";D2:D5)', { bold: true, bg: 'sage' }),
            EUR('=SOMME.SI(F2:F5;"VRAI";E2:E5)', { bold: true, bg: 'sage' }),
            { raw: '', bg: 'sage' },
          ],
        ],
        charts: [
          {
            id: 'chart-factures',
            title: 'Montant TTC par client',
            type: 'bar',
            labelCol: 0,
            valueCols: [4],
          },
        ],
      });
      return wrapWorkbook('Missions & facturation', 'HT, TVA, TTC et encaissements', [sheet]);
    },
  },
];
