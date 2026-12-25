export interface RepetitionHit {
  word: string;
  count: number;
  snippet: string;
}

export interface LongSentenceHit {
  wordCount: number;
  snippet: string;
}

export interface WordOccurrenceHit {
  word: string;
  count: number;
}

export interface StyleAnalysisReport {
  words: number;
  characters: number;
  paragraphs: number;
  readingMinutes: number;
  repetitions: RepetitionHit[];
  longSentences: LongSentenceHit[];
  adverbs: WordOccurrenceHit[];
  fillers: WordOccurrenceHit[];
}

const FRENCH_STOP_WORDS = new Set([
  'alors', 'ainsi', 'apres', 'après', 'assez', 'aucun', 'aucune', 'aussi', 'autre', 'autres',
  'avant', 'avec', 'avoir', 'beaucoup', 'bien', 'car', 'ceci', 'cela', 'celle', 'celles',
  'celui', 'cependant', 'certain', 'certaine', 'certains', 'cette', 'ceux', 'chaque', 'chez',
  'comme', 'comment', 'contre', 'dans', 'depuis', 'dessous', 'dessus', 'deux', 'devant',
  'devoir', 'donc', 'dont', 'elle', 'elles', 'encore', 'enfin', 'entre', 'envers', 'etait',
  'était', 'etaient', 'étaient', 'etant', 'étant', 'etre', 'être', 'faire', 'fait', 'faite',
  'faites', 'faits', 'faut', 'furent', 'grace', 'grâce', 'hors', 'jamais', 'jusqu', 'jusque',
  'laquelle', 'lequel', 'lesquels', 'lesquelles', 'leur', 'leurs', 'lors', 'lorsque', 'mais',
  'malgre', 'malgré', 'meme', 'même', 'memes', 'mêmes', 'merci', 'moins', 'notre', 'nous',
  'parce', 'parmi', 'pendant', 'personne', 'peut', 'peuvent', 'plus', 'plusieurs', 'pour',
  'pourquoi', 'pouvoir', 'pres', 'près', 'puis', 'puisque', 'quand', 'quant', 'quel', 'quelle',
  'quelles', 'quelque', 'quelques', 'quels', 'quoi', 'sans', 'sauf', 'selon', 'sera', 'serait',
  'seront', 'sien', 'sienne', 'sont', 'sous', 'souvent', 'suis', 'suivant', 'telle', 'telles',
  'tels', 'toujours', 'tous', 'tout', 'toute', 'toutes', 'trois', 'trop', 'vers', 'voici',
  'voila', 'voilà', 'votre', 'vous', 'avait', 'avaient', 'avons', 'avez', 'etais', 'étais',
  'etions', 'étions', 'etiez', 'étiez', 'serez', 'serons', 'cest', 'nest', 'quil', 'quelle',
  'dans', 'avec', 'pour', 'tout', 'plus', 'sans', 'très', 'tres', 'cette', 'mais',
]);

// French nouns ending in -ment that are NOT adverbs
const NON_ADVERB_MENT_WORDS = new Set([
  'moment', 'moments', 'document', 'documents', 'élément', 'éléments', 'element', 'elements',
  'bâtiment', 'bâtiments', 'appartement', 'appartements', 'sentiment', 'sentiments',
  'mouvement', 'mouvements', 'événement', 'événements', 'évènement', 'jugement', 'jugements',
  'logement', 'logements', 'vêtement', 'vêtements', 'aliment', 'aliments', 'instrument',
  'instruments', 'gouvernement', 'gouvernements', 'département', 'départements', 'médicament',
  'médicaments', 'monument', 'monuments', 'compliment', 'compliments', 'testament', 'fondement',
  'règlement', 'règlements', 'fragment', 'fragments', 'segment', 'segments', 'argument',
  'arguments', 'serment', 'tourment', 'pigment', 'ciment', 'piment', 'traitement', 'traitements',
  'changement', 'changements', 'équipement', 'équipements', 'comportement', 'développement',
  'environnement', 'investissement', 'fonctionnement', 'financement', 'recrutement', 'paiement',
  'classement', 'placement', 'déplacement', 'remplacement', 'établissement', 'avertissement',
  'investissement', 'abonnement', 'entraînement', 'enseignement', 'renseignement', 'commandement',
]);

const FRENCH_FILLER_EXPRESSIONS = [
  'vraiment',
  'très',
  'un peu',
  'en fait',
  'du coup',
  'plutôt',
  'tout à fait',
  'quelque sorte',
  'en quelque sorte',
  'effectivement',
  'basiquement',
  'littéralement',
  'chose',
  'truc',
];

export function htmlToPlainText(html: string): string {
  if (!html) return '';
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const blocks = doc.body.querySelectorAll('p, div, h1, h2, h3, h4, li, blockquote, tr');
    blocks.forEach((el) => {
      el.appendChild(doc.createTextNode('\n'));
    });
    return (doc.body.textContent ?? '')
      .replace(/\u00A0/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

export function countWordsFromText(text: string): number {
  const matches = text.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu);
  return matches ? matches.length : 0;
}

export function countWordsFromHtml(html: string): number {
  return countWordsFromText(htmlToPlainText(html));
}

export function estimateReadingMinutes(wordCount: number): number {
  if (wordCount <= 0) return 0;
  return Math.max(1, Math.round(wordCount / 220));
}

export function analyzeFrenchStyle(html: string): StyleAnalysisReport {
  const plain = htmlToPlainText(html);
  const wordsArr = plain.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu) ?? [];
  const words = wordsArr.length;
  const characters = plain.replace(/\n/g, '').length;
  const paragraphs = plain
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean).length;

  // 1. Detect nearby repetitions (same significant word appearing >= 2 times within 45 words)
  const positions = new Map<string, number[]>();
  wordsArr.forEach((raw, idx) => {
    const norm = raw.toLowerCase();
    if (norm.length < 4 || FRENCH_STOP_WORDS.has(norm) || /^\d+$/.test(norm)) return;
    if (!positions.has(norm)) positions.set(norm, []);
    positions.get(norm)!.push(idx);
  });

  const repetitions: RepetitionHit[] = [];
  positions.forEach((indices, word) => {
    if (indices.length < 2) return;
    let closePairs = 0;
    let firstCloseIdx = -1;
    for (let i = 1; i < indices.length; i += 1) {
      if (indices[i] - indices[i - 1] <= 45) {
        closePairs += 1;
        if (firstCloseIdx === -1) firstCloseIdx = indices[i - 1];
      }
    }
    if (closePairs > 0) {
      const start = Math.max(0, firstCloseIdx - 4);
      const end = Math.min(wordsArr.length, firstCloseIdx + 14);
      const snippet = `${start > 0 ? '…' : ''}${wordsArr.slice(start, end).join(' ')}${
        end < wordsArr.length ? '…' : ''
      }`;
      repetitions.push({ word, count: closePairs + 1, snippet });
    }
  });
  repetitions.sort((a, b) => b.count - a.count);

  // 2. Detect long sentences (> 35 words)
  const sentences = plain
    .split(/(?<=[.!?…])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  const longSentences: LongSentenceHit[] = [];
  for (const s of sentences) {
    const wc = countWordsFromText(s);
    if (wc > 35) {
      longSentences.push({
        wordCount: wc,
        snippet: s.length > 115 ? `${s.slice(0, 115).trim()}…` : s,
      });
    }
  }
  longSentences.sort((a, b) => b.wordCount - a.wordCount);

  // 3. Detect French -ment adverbs
  const adverbCounts = new Map<string, number>();
  for (const raw of wordsArr) {
    const norm = raw.toLowerCase();
    if (norm.length >= 6 && norm.endsWith('ment') && !NON_ADVERB_MENT_WORDS.has(norm)) {
      adverbCounts.set(norm, (adverbCounts.get(norm) ?? 0) + 1);
    }
  }
  const adverbs: WordOccurrenceHit[] = Array.from(adverbCounts.entries())
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count);

  // 4. Detect filler / crutch words
  const lowerPlain = plain.toLowerCase();
  const fillers: WordOccurrenceHit[] = [];
  for (const expr of FRENCH_FILLER_EXPRESSIONS) {
    const escaped = expr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(?<![\\p{L}])${escaped}(?![\\p{L}])`, 'gu');
    const found = lowerPlain.match(regex);
    if (found && found.length > 0) {
      fillers.push({ word: expr, count: found.length });
    }
  }
  fillers.sort((a, b) => b.count - a.count);

  return {
    words,
    characters,
    paragraphs,
    readingMinutes: estimateReadingMinutes(words),
    repetitions: repetitions.slice(0, 18),
    longSentences: longSentences.slice(0, 12),
    adverbs: adverbs.slice(0, 18),
    fillers: fillers.slice(0, 12),
  };
}
