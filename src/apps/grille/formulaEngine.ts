import type { CellData, CellFormat, EvaluatedCell, Sheet } from './types';

/** Converts 0-based column index to Excel letter(s): 0 -> A, 25 -> Z, 26 -> AA */
export function colIndexToLetter(index: number): string {
  let n = index + 1;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

/** Converts Excel column letters to 0-based index: A -> 0, AA -> 26 */
export function letterToColIndex(letters: string): number {
  const up = letters.toUpperCase();
  let acc = 0;
  for (let i = 0; i < up.length; i += 1) {
    acc = acc * 26 + (up.charCodeAt(i) - 64);
  }
  return acc - 1;
}

/** Formats 0-based (row, col) to cell key e.g. (0, 0) -> "A1" */
export function coordToKey(row: number, col: number): string {
  return `${colIndexToLetter(col)}${row + 1}`;
}

/** Parses cell key like "B12" into 0-based { row, col } */
export function keyToCoord(key: string): { row: number; col: number } | null {
  const m = /^\$?([A-Za-z]+)\$?(\d+)$/.exec(key.trim());
  if (!m) return null;
  const col = letterToColIndex(m[1]);
  const row = parseInt(m[2], 10) - 1;
  if (row < 0 || col < 0) return null;
  return { row, col };
}

/** Expands a range like "A1:B3" into an array of cell keys */
export function expandRangeKeys(startKey: string, endKey: string): string[] {
  const a = keyToCoord(startKey);
  const b = keyToCoord(endKey);
  if (!a || !b) return [];
  const rMin = Math.min(a.row, b.row);
  const rMax = Math.max(a.row, b.row);
  const cMin = Math.min(a.col, b.col);
  const cMax = Math.max(a.col, b.col);
  const keys: string[] = [];
  for (let r = rMin; r <= rMax; r += 1) {
    for (let c = cMin; c <= cMax; c += 1) {
      keys.push(coordToKey(r, c));
    }
  }
  return keys;
}

/** Attempts to parse a raw string (including French decimal comma or € / %) into a number */
export function parseLooseNumber(raw: string): { value: number; detectedFormat?: CellFormat } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^(true|false|vrai|faux)$/i.test(trimmed)) return null;

  let detectedFormat: CellFormat | undefined;
  let cleaned = trimmed.replace(/\u00A0|\u202F/g, ' ');

  if (cleaned.includes('€')) {
    detectedFormat = 'currency';
    cleaned = cleaned.replace(/€/g, '').trim();
  } else if (cleaned.endsWith('%')) {
    detectedFormat = 'percent';
    cleaned = cleaned.slice(0, -1).trim();
  }

  // Remove spaces used as thousands separators
  cleaned = cleaned.replace(/\s+/g, '');

  // Handle French decimal comma (e.g. 12,50 or 1.250,50)
  if (cleaned.includes(',') && !cleaned.includes('.')) {
    cleaned = cleaned.replace(',', '.');
  } else if (cleaned.includes(',') && cleaned.includes('.')) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  }

  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(cleaned)) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num)) return null;
  if (detectedFormat === 'percent') {
    return { value: num / 100, detectedFormat: 'percent' };
  }
  return { value: num, detectedFormat };
}

export function isTruthyBooleanRaw(raw: string): boolean {
  const t = raw.trim().toLowerCase();
  return t === 'true' || t === 'vrai' || t === '1' || t === 'oui';
}

/** Formats an evaluated primitive value according to CellFormat */
export function formatCellValue(
  value: string | number | boolean | null,
  format: CellFormat = 'auto',
): string {
  if (value === null || value === undefined) return '';
  if (format === 'checkbox') {
    if (typeof value === 'boolean') return value ? 'Oui' : 'Non';
    return isTruthyBooleanRaw(String(value)) ? 'Oui' : 'Non';
  }
  if (typeof value === 'boolean') {
    return value ? 'VRAI' : 'FAUX';
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return '#ERR!';
    if (format === 'currency') {
      return new Intl.NumberFormat('fr-FR', {
        style: 'currency',
        currency: 'EUR',
        maximumFractionDigits: 2,
      }).format(value);
    }
    if (format === 'percent') {
      return new Intl.NumberFormat('fr-FR', {
        style: 'percent',
        maximumFractionDigits: 1,
      }).format(value);
    }
    if (format === 'number') {
      return new Intl.NumberFormat('fr-FR', {
        maximumFractionDigits: 2,
      }).format(value);
    }
    // auto format for numbers
    return new Intl.NumberFormat('fr-FR', {
      maximumFractionDigits: 4,
    }).format(value);
  }
  if (format === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    const d = new Date(`${value.trim()}T12:00:00`);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleDateString('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
    }
  }
  return String(value);
}

// ---------- Formula Tokenizer & Recursive-Descent Parser ----------

type TokenType =
  | 'NUMBER'
  | 'STRING'
  | 'IDENT'
  | 'OP'
  | 'LPAREN'
  | 'RPAREN'
  | 'SEP'
  | 'COLON'
  | 'EOF';

interface Token {
  type: TokenType;
  value: string;
}

function tokenizeFormula(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const len = expr.length;

  while (i < len) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    // String literal
    if (ch === '"') {
      let s = '';
      i += 1;
      while (i < len && expr[i] !== '"') {
        if (expr[i] === '\\' && i + 1 < len) {
          s += expr[i + 1];
          i += 2;
        } else {
          s += expr[i];
          i += 1;
        }
      }
      if (i < len && expr[i] === '"') i += 1;
      tokens.push({ type: 'STRING', value: s });
      continue;
    }
    // Number (supports decimal dot)
    if (/\d/.test(ch) || (ch === '.' && i + 1 < len && /\d/.test(expr[i + 1]))) {
      let numStr = '';
      while (i < len && /[\d.]/.test(expr[i])) {
        numStr += expr[i];
        i += 1;
      }
      tokens.push({ type: 'NUMBER', value: numStr });
      continue;
    }
    // Identifiers: functions (incl. dots like NB.SI, SOMME.SI) or cell refs ($A$1)
    if (/[A-Za-zÀ-ÿ_$]/.test(ch)) {
      let id = '';
      while (i < len && /[A-Za-zÀ-ÿ0-9_.$]/.test(expr[i])) {
        id += expr[i];
        i += 1;
      }
      tokens.push({ type: 'IDENT', value: id });
      continue;
    }
    // Two-char comparison operators
    const two = expr.slice(i, i + 2);
    if (two === '<=' || two === '>=' || two === '<>' || two === '!=') {
      tokens.push({ type: 'OP', value: two });
      i += 2;
      continue;
    }
    if ('+-*/^=<>'.includes(ch)) {
      tokens.push({ type: 'OP', value: ch });
      i += 1;
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'LPAREN', value: '(' });
      i += 1;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'RPAREN', value: ')' });
      i += 1;
      continue;
    }
    if (ch === ';' || ch === ',') {
      tokens.push({ type: 'SEP', value: ch });
      i += 1;
      continue;
    }
    if (ch === ':') {
      tokens.push({ type: 'COLON', value: ':' });
      i += 1;
      continue;
    }
    throw new Error(`Caractère inattendu : ${ch}`);
  }
  tokens.push({ type: 'EOF', value: '' });
  return tokens;
}

type EvalScalar = string | number | boolean | null;
type EvalArg = EvalScalar | EvalScalar[];

function toNumber(v: EvalScalar): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (v === null || v === '') return 0;
  const parsed = parseLooseNumber(String(v));
  return parsed ? parsed.value : 0;
}

function isNumericScalar(v: EvalScalar): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function flattenArgs(args: EvalArg[]): EvalScalar[] {
  const out: EvalScalar[] = [];
  for (const a of args) {
    if (Array.isArray(a)) out.push(...a);
    else out.push(a);
  }
  return out;
}

function matchesCriterion(val: EvalScalar, criterion: EvalScalar): boolean {
  if (criterion === null) return val === null || val === '';
  if (typeof criterion === 'boolean') {
    if (typeof val === 'boolean') return val === criterion;
    return isTruthyBooleanRaw(String(val ?? '')) === criterion;
  }
  if (typeof criterion === 'number') {
    return typeof val === 'number' && Math.abs(val - criterion) < 1e-9;
  }
  const critStr = String(criterion).trim();
  const opMatch = /^(<=|>=|<>|!=|<|>|=)(.*)$/.exec(critStr);
  if (opMatch) {
    const op = opMatch[1];
    const rhsRaw = opMatch[2].trim();
    const rhsNum = parseLooseNumber(rhsRaw);
    const lhsNum =
      typeof val === 'number'
        ? val
        : val !== null && val !== ''
          ? parseLooseNumber(String(val))?.value ?? null
          : null;

    if (rhsNum && lhsNum !== null) {
      if (op === '>') return lhsNum > rhsNum.value;
      if (op === '>=') return lhsNum >= rhsNum.value;
      if (op === '<') return lhsNum < rhsNum.value;
      if (op === '<=') return lhsNum <= rhsNum.value;
      if (op === '=') return Math.abs(lhsNum - rhsNum.value) < 1e-9;
      if (op === '<>' || op === '!=') return Math.abs(lhsNum - rhsNum.value) >= 1e-9;
    }
    const lhsText = String(val ?? '').trim().toLowerCase();
    const rhsText = rhsRaw.toLowerCase();
    if (op === '=') return lhsText === rhsText;
    if (op === '<>' || op === '!=') return lhsText !== rhsText;
    return false;
  }

  // Exact match (case-insensitive, supports French VRAI/FAUX/Oui/Non)
  const lowerCrit = critStr.toLowerCase();
  if (lowerCrit === 'vrai' || lowerCrit === 'true' || lowerCrit === 'oui') {
    return val === true || isTruthyBooleanRaw(String(val ?? ''));
  }
  if (lowerCrit === 'faux' || lowerCrit === 'false' || lowerCrit === 'non') {
    return val === false || (!isTruthyBooleanRaw(String(val ?? '')) && val !== null && val !== '');
  }
  return String(val ?? '').trim().toLowerCase() === lowerCrit;
}

function callSheetFunction(rawName: string, args: EvalArg[]): EvalScalar {
  const fn = rawName.toUpperCase();

  if (fn === 'SOMME' || fn === 'SUM') {
    const vals = flattenArgs(args);
    let total = 0;
    for (const v of vals) {
      if (isNumericScalar(v)) total += v;
    }
    return total;
  }

  if (fn === 'MOYENNE' || fn === 'AVERAGE' || fn === 'AVG') {
    const vals = flattenArgs(args).filter(isNumericScalar);
    if (vals.length === 0) return 0;
    return vals.reduce((a, b) => a + b, 0) / vals.length;
  }

  if (fn === 'MIN') {
    const vals = flattenArgs(args).filter(isNumericScalar);
    return vals.length === 0 ? 0 : Math.min(...vals);
  }

  if (fn === 'MAX') {
    const vals = flattenArgs(args).filter(isNumericScalar);
    return vals.length === 0 ? 0 : Math.max(...vals);
  }

  if (fn === 'NB' || fn === 'COUNT') {
    return flattenArgs(args).filter(isNumericScalar).length;
  }

  if (fn === 'NBVAL' || fn === 'COUNTA') {
    return flattenArgs(args).filter((v) => v !== null && String(v).trim() !== '').length;
  }

  if (fn === 'NB.SI' || fn === 'COUNTIF') {
    const rangeVals = Array.isArray(args[0]) ? args[0] : [args[0] ?? null];
    const crit = Array.isArray(args[1]) ? (args[1][0] ?? null) : (args[1] ?? null);
    return rangeVals.filter((v) => matchesCriterion(v, crit)).length;
  }

  if (fn === 'SOMME.SI' || fn === 'SUMIF') {
    const rangeVals = Array.isArray(args[0]) ? args[0] : [args[0] ?? null];
    const crit = Array.isArray(args[1]) ? (args[1][0] ?? null) : (args[1] ?? null);
    const sumVals =
      args.length >= 3
        ? Array.isArray(args[2])
          ? args[2]
          : [args[2] ?? null]
        : rangeVals;
    let sum = 0;
    for (let i = 0; i < rangeVals.length; i += 1) {
      if (matchesCriterion(rangeVals[i], crit)) {
        const candidate = sumVals[i];
        if (isNumericScalar(candidate)) sum += candidate;
      }
    }
    return sum;
  }

  if (fn === 'SI' || fn === 'IF') {
    const condRaw = Array.isArray(args[0]) ? (args[0][0] ?? false) : (args[0] ?? false);
    const truthy =
      typeof condRaw === 'boolean'
        ? condRaw
        : typeof condRaw === 'number'
          ? condRaw !== 0
          : Boolean(condRaw && String(condRaw).toLowerCase() !== 'faux' && String(condRaw).toLowerCase() !== 'false');
    const chosen = truthy ? args[1] : args[2];
    if (Array.isArray(chosen)) return chosen[0] ?? '';
    return chosen ?? '';
  }

  if (fn === 'ARRONDI' || fn === 'ROUND') {
    const val = toNumber(Array.isArray(args[0]) ? (args[0][0] ?? 0) : (args[0] ?? 0));
    const digits = Math.round(
      toNumber(Array.isArray(args[1]) ? (args[1][0] ?? 0) : (args[1] ?? 0)),
    );
    const factor = 10 ** Math.max(-6, Math.min(8, digits));
    return Math.round(val * factor) / factor;
  }

  if (fn === 'ABS') {
    const val = toNumber(Array.isArray(args[0]) ? (args[0][0] ?? 0) : (args[0] ?? 0));
    return Math.abs(val);
  }

  if (fn === 'RACINE' || fn === 'SQRT') {
    const val = toNumber(Array.isArray(args[0]) ? (args[0][0] ?? 0) : (args[0] ?? 0));
    if (val < 0) throw new Error('#NUM!');
    return Math.sqrt(val);
  }

  if (fn === 'ENT' || fn === 'INT') {
    const val = toNumber(Array.isArray(args[0]) ? (args[0][0] ?? 0) : (args[0] ?? 0));
    return Math.floor(val);
  }

  if (fn === 'CONCAT' || fn === 'CONCATENER') {
    return flattenArgs(args)
      .map((v) => (v === null ? '' : String(v)))
      .join('');
  }

  throw new Error(`#NOM? (${rawName})`);
}

class FormulaParser {
  private tokens: Token[];
  private pos = 0;
  private resolveCell: (key: string) => EvalScalar;

  constructor(tokens: Token[], resolveCell: (key: string) => EvalScalar) {
    this.tokens = tokens;
    this.resolveCell = resolveCell;
  }

  private peek(): Token {
    return this.tokens[this.pos] ?? { type: 'EOF', value: '' };
  }

  private consume(): Token {
    const tok = this.peek();
    this.pos += 1;
    return tok;
  }

  parse(): EvalScalar {
    const res = this.parseComparison();
    if (Array.isArray(res)) return res[0] ?? null;
    return res;
  }

  private parseComparison(): EvalArg {
    let left = this.parseAdditive();
    while (
      this.peek().type === 'OP' &&
      ['=', '<>', '!=', '<', '<=', '>', '>='].includes(this.peek().value)
    ) {
      const op = this.consume().value;
      const right = this.parseAdditive();
      const l = Array.isArray(left) ? (left[0] ?? null) : left;
      const r = Array.isArray(right) ? (right[0] ?? null) : right;
      if (typeof l === 'number' && typeof r === 'number') {
        if (op === '=') left = Math.abs(l - r) < 1e-9;
        else if (op === '<>' || op === '!=') left = Math.abs(l - r) >= 1e-9;
        else if (op === '<') left = l < r;
        else if (op === '<=') left = l <= r;
        else if (op === '>') left = l > r;
        else if (op === '>=') left = l >= r;
      } else {
        const ls = String(l ?? '').toLowerCase();
        const rs = String(r ?? '').toLowerCase();
        if (op === '=') left = ls === rs;
        else if (op === '<>' || op === '!=') left = ls !== rs;
        else if (op === '<') left = ls < rs;
        else if (op === '<=') left = ls <= rs;
        else if (op === '>') left = ls > rs;
        else if (op === '>=') left = ls >= rs;
      }
    }
    return left;
  }

  private parseAdditive(): EvalArg {
    let left = this.parseMultiplicative();
    while (this.peek().type === 'OP' && (this.peek().value === '+' || this.peek().value === '-')) {
      const op = this.consume().value;
      const right = this.parseMultiplicative();
      const ln = toNumber(Array.isArray(left) ? (left[0] ?? 0) : left);
      const rn = toNumber(Array.isArray(right) ? (right[0] ?? 0) : right);
      left = op === '+' ? ln + rn : ln - rn;
    }
    return left;
  }

  private parseMultiplicative(): EvalArg {
    let left = this.parsePower();
    while (this.peek().type === 'OP' && (this.peek().value === '*' || this.peek().value === '/')) {
      const op = this.consume().value;
      const right = this.parsePower();
      const ln = toNumber(Array.isArray(left) ? (left[0] ?? 0) : left);
      const rn = toNumber(Array.isArray(right) ? (right[0] ?? 0) : right);
      if (op === '/') {
        if (Math.abs(rn) < 1e-12) throw new Error('#DIV/0!');
        left = ln / rn;
      } else {
        left = ln * rn;
      }
    }
    return left;
  }

  private parsePower(): EvalArg {
    let base = this.parseUnary();
    while (this.peek().type === 'OP' && this.peek().value === '^') {
      this.consume();
      const exp = this.parseUnary();
      const bn = toNumber(Array.isArray(base) ? (base[0] ?? 0) : base);
      const en = toNumber(Array.isArray(exp) ? (exp[0] ?? 0) : exp);
      base = bn ** en;
    }
    return base;
  }

  private parseUnary(): EvalArg {
    if (this.peek().type === 'OP' && (this.peek().value === '+' || this.peek().value === '-')) {
      const op = this.consume().value;
      const operand = this.parseUnary();
      const n = toNumber(Array.isArray(operand) ? (operand[0] ?? 0) : operand);
      return op === '-' ? -n : n;
    }
    return this.parsePrimary();
  }

  private parsePrimary(): EvalArg {
    const tok = this.peek();
    if (tok.type === 'NUMBER') {
      this.consume();
      return Number(tok.value);
    }
    if (tok.type === 'STRING') {
      this.consume();
      return tok.value;
    }
    if (tok.type === 'LPAREN') {
      this.consume();
      const inner = this.parseComparison();
      if (this.peek().type === 'RPAREN') this.consume();
      return inner;
    }
    if (tok.type === 'IDENT') {
      this.consume();
      const upper = tok.value.toUpperCase();

      // Function call: IDENT(...)
      if (this.peek().type === 'LPAREN') {
        this.consume();
        const args: EvalArg[] = [];
        if (this.peek().type !== 'RPAREN') {
          args.push(this.parseComparison());
          while (this.peek().type === 'SEP') {
            this.consume();
            args.push(this.parseComparison());
          }
        }
        if (this.peek().type === 'RPAREN') this.consume();
        return callSheetFunction(upper, args);
      }

      // Boolean constants
      if (upper === 'VRAI' || upper === 'TRUE') return true;
      if (upper === 'FAUX' || upper === 'FALSE') return false;

      // Range: A1:B10
      if (this.peek().type === 'COLON') {
        this.consume();
        const endTok = this.consume();
        if (endTok.type !== 'IDENT') throw new Error('#REF!');
        const keys = expandRangeKeys(tok.value.replace(/\$/g, ''), endTok.value.replace(/\$/g, ''));
        return keys.map((k) => this.resolveCell(k));
      }

      // Single cell ref: A1
      const cleanKey = tok.value.replace(/\$/g, '').toUpperCase();
      if (keyToCoord(cleanKey)) {
        return this.resolveCell(cleanKey);
      }

      throw new Error(`#NOM? (${tok.value})`);
    }
    return null;
  }
}

/** Evaluates every cell in a sheet with memoization and cycle protection */
export function evaluateSheet(sheet: Sheet): Map<string, EvaluatedCell> {
  const cache = new Map<string, EvaluatedCell>();
  const visiting = new Set<string>();

  const evalKey = (key: string): EvaluatedCell => {
    const normKey = key.toUpperCase();
    const cached = cache.get(normKey);
    if (cached) return cached;

    const cell: CellData | undefined = sheet.cells[normKey];
    if (!cell || cell.raw === '') {
      const empty: EvaluatedCell = { value: null, display: '', numericValue: null };
      cache.set(normKey, empty);
      return empty;
    }

    const raw = cell.raw;
    const format: CellFormat = cell.format ?? 'auto';

    if (format === 'checkbox') {
      const boolVal = isTruthyBooleanRaw(raw);
      const res: EvaluatedCell = {
        value: boolVal,
        display: boolVal ? 'Oui' : 'Non',
        numericValue: null,
      };
      cache.set(normKey, res);
      return res;
    }

    if (format === 'text') {
      const res: EvaluatedCell = { value: raw, display: raw, numericValue: null };
      cache.set(normKey, res);
      return res;
    }

    if (raw.trim().startsWith('=')) {
      if (visiting.has(normKey)) {
        return { value: null, error: '#CYCLE!', display: '#CYCLE!', numericValue: null };
      }
      visiting.add(normKey);
      try {
        const expr = raw.trim().slice(1);
        const tokens = tokenizeFormula(expr);
        const parser = new FormulaParser(tokens, (refKey) => {
          const refEval = evalKey(refKey);
          if (refEval.error) throw new Error(refEval.error);
          return refEval.value;
        });
        const val = parser.parse();
        const res: EvaluatedCell = {
          value: val,
          display: formatCellValue(val, format),
          numericValue: typeof val === 'number' && Number.isFinite(val) ? val : null,
        };
        cache.set(normKey, res);
        visiting.delete(normKey);
        return res;
      } catch (err) {
        visiting.delete(normKey);
        const msg = err instanceof Error ? err.message : '#ERR!';
        const shortErr = msg.startsWith('#') ? msg : '#ERR!';
        const res: EvaluatedCell = {
          value: null,
          error: shortErr,
          display: shortErr,
          numericValue: null,
        };
        cache.set(normKey, res);
        return res;
      }
    }

    // Plain literal
    const parsedNum = parseLooseNumber(raw);
    if (parsedNum) {
      const effectiveFmt: CellFormat =
        format === 'auto' ? (parsedNum.detectedFormat ?? 'auto') : format;
      const res: EvaluatedCell = {
        value: parsedNum.value,
        display: formatCellValue(parsedNum.value, effectiveFmt),
        numericValue: parsedNum.value,
      };
      cache.set(normKey, res);
      return res;
    }

    const res: EvaluatedCell = {
      value: raw,
      display: formatCellValue(raw, format),
      numericValue: null,
    };
    cache.set(normKey, res);
    return res;
  };

  for (const key of Object.keys(sheet.cells)) {
    evalKey(key);
  }

  return cache;
}
