import type { AngleUnit } from './types';

type TokenType = 'number' | 'ident' | 'op' | 'lparen' | 'rparen' | 'percent' | 'bang' | 'comma';

interface Token {
  type: TokenType;
  value: string;
}

export interface EvalOptions {
  angleUnit?: AngleUnit;
  vars?: Record<string, number>;
}

export interface EvalResult {
  ok: true;
  value: number;
  formatted: string;
}

export interface EvalError {
  ok: false;
  error: string;
}

export type MathEvalOutcome = EvalResult | EvalError;

export function normalizeVarName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function cleanPrecision(value: number): number {
  if (!Number.isFinite(value)) return value;
  if (Math.abs(value) < 1e-13) return 0;
  return Number(value.toPrecision(12));
}

export function formatFrenchNumber(value: number, maxDecimals = 8): string {
  if (!Number.isFinite(value)) return 'Erreur';
  const cleaned = cleanPrecision(value);
  if (Math.abs(cleaned) >= 1e12 || (cleaned !== 0 && Math.abs(cleaned) < 1e-7)) {
    return cleaned.toExponential(6).replace('.', ',');
  }
  return new Intl.NumberFormat('fr-FR', {
    maximumFractionDigits: maxDecimals,
  }).format(cleaned);
}

export function formatCurrencyFr(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('fr-FR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cleanPrecision(value));
}

function preprocessExpression(raw: string): string {
  let s = raw
    .replace(/×|·/g, '*')
    .replace(/÷/g, '/')
    .replace(/−|–/g, '-')
    .replace(/π/gi, 'pi')
    .replace(/√\s*\(/g, 'sqrt(')
    .replace(/√\s*([0-9]+(?:[.,][0-9]+)?)/g, 'sqrt($1)')
    .replace(/\*\*/g, '^')
    .replace(/€/g, '')
    .trim();

  // Support French natural phrasing: "20% de 150" or "20 % of 150"
  s = s.replace(/(\d+(?:[.,]\d+)?)\s*%\s+(?:de|d'|of)\s+/gi, '($1 / 100) * ');

  // Convert French decimal commas (only between digits) to dots, preserving function commas
  s = s.replace(/(\d),(\d)/g, '$1.$2');
  return s;
}

function tokenize(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    // Number (including scientific notation like 1e-5)
    if (/[0-9.]/.test(ch)) {
      let num = '';
      let hasDot = false;
      while (i < expr.length && (/[0-9]/.test(expr[i]) || (expr[i] === '.' && !hasDot))) {
        if (expr[i] === '.') hasDot = true;
        num += expr[i];
        i += 1;
      }
      if (i < expr.length && (expr[i] === 'e' || expr[i] === 'E')) {
        const next = expr[i + 1];
        const next2 = expr[i + 2];
        if (
          (next && /[0-9]/.test(next)) ||
          ((next === '+' || next === '-') && next2 && /[0-9]/.test(next2))
        ) {
          num += expr[i];
          i += 1;
          if (expr[i] === '+' || expr[i] === '-') {
            num += expr[i];
            i += 1;
          }
          while (i < expr.length && /[0-9]/.test(expr[i])) {
            num += expr[i];
            i += 1;
          }
        }
      }
      tokens.push({ type: 'number', value: num });
      continue;
    }

    // Identifier (function name or variable, supports French accents)
    if (/[a-zA-ZÀ-ÿ_]/.test(ch)) {
      let ident = '';
      while (i < expr.length && /[a-zA-ZÀ-ÿ0-9_]/.test(expr[i])) {
        ident += expr[i];
        i += 1;
      }
      tokens.push({ type: 'ident', value: ident });
      continue;
    }

    if ('+-*/^'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i += 1;
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'lparen', value: ch });
      i += 1;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen', value: ch });
      i += 1;
      continue;
    }
    if (ch === '%') {
      tokens.push({ type: 'percent', value: ch });
      i += 1;
      continue;
    }
    if (ch === '!') {
      tokens.push({ type: 'bang', value: ch });
      i += 1;
      continue;
    }
    if (ch === ',' || ch === ';') {
      tokens.push({ type: 'comma', value: ch });
      i += 1;
      continue;
    }

    throw new Error(`Caractère non reconnu : « ${ch} »`);
  }

  // Insert implicit multiplication tokens where natural: 2(3), (2)(3), 2pi, )pi
  const withImplicit: Token[] = [];
  for (let idx = 0; idx < tokens.length; idx += 1) {
    const cur = tokens[idx];
    const prev = withImplicit[withImplicit.length - 1];
    if (prev) {
      const prevEndsValue =
        prev.type === 'number' ||
        prev.type === 'rparen' ||
        prev.type === 'percent' ||
        prev.type === 'bang';
      const curStartsFactor = cur.type === 'lparen' || cur.type === 'ident';
      if (prevEndsValue && curStartsFactor) {
        withImplicit.push({ type: 'op', value: '*' });
      }
    }
    withImplicit.push(cur);
  }

  return withImplicit;
}

function factorial(n: number): number {
  if (n < 0 || !Number.isInteger(n)) {
    throw new Error('Factorielle définie uniquement pour les entiers positifs.');
  }
  if (n > 170) throw new Error('Valeur trop grande pour la factorielle.');
  let acc = 1;
  for (let i = 2; i <= n; i += 1) acc *= i;
  return acc;
}

export function evaluateMathExpression(
  rawExpression: string,
  options: EvalOptions = {},
): MathEvalOutcome {
  const angleUnit = options.angleUnit ?? 'deg';
  const normalizedVars: Record<string, number> = {};
  if (options.vars) {
    for (const [k, v] of Object.entries(options.vars)) {
      normalizedVars[normalizeVarName(k)] = v;
    }
  }

  const prepared = preprocessExpression(rawExpression);
  if (!prepared) {
    return { ok: false, error: 'Expression vide.' };
  }

  let tokens: Token[];
  try {
    tokens = tokenize(prepared);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Erreur de syntaxe.' };
  }

  let pos = 0;

  const peek = (): Token | undefined => tokens[pos];
  const consume = (): Token => tokens[pos++];

  const toRad = (v: number) => (angleUnit === 'deg' ? (v * Math.PI) / 180 : v);
  const fromRad = (v: number) => (angleUnit === 'deg' ? (v * 180) / Math.PI : v);

  const callFunction = (rawName: string, args: number[]): number => {
    const name = normalizeVarName(rawName);
    const a = args[0];
    if (args.length === 0) throw new Error(`Fonction ${rawName}() sans argument.`);
    switch (name) {
      case 'sin':
        return Math.sin(toRad(a));
      case 'cos':
        return Math.cos(toRad(a));
      case 'tan':
        return Math.tan(toRad(a));
      case 'asin':
        return fromRad(Math.asin(a));
      case 'acos':
        return fromRad(Math.acos(a));
      case 'atan':
        return fromRad(Math.atan(a));
      case 'sqrt':
      case 'racine':
        if (a < 0) throw new Error('Racine carrée d’un nombre négatif.');
        return Math.sqrt(a);
      case 'cbrt':
        return Math.cbrt(a);
      case 'ln':
        if (a <= 0) throw new Error('Logarithme défini pour les nombres > 0.');
        return Math.log(a);
      case 'log':
      case 'log10':
        if (a <= 0) throw new Error('Logarithme défini pour les nombres > 0.');
        return Math.log10(a);
      case 'exp':
        return Math.exp(a);
      case 'abs':
        return Math.abs(a);
      case 'round':
      case 'arrondi':
        return args.length > 1 ? Number(a.toFixed(args[1])) : Math.round(a);
      case 'floor':
        return Math.floor(a);
      case 'ceil':
        return Math.ceil(a);
      case 'min':
        return Math.min(...args);
      case 'max':
        return Math.max(...args);
      case 'pow':
        return Math.pow(a, args[1] ?? 2);
      case 'moyenne':
      case 'avg':
        return args.reduce((acc, x) => acc + x, 0) / args.length;
      default:
        throw new Error(`Fonction inconnue : ${rawName}`);
    }
  };

  // Recursive descent grammar:
  // expr       := term (('+' | '-') term)*       [with smart "+ 20%" / "- 30%"]
  // term       := power (('*' | '/') power)*
  // power      := unary ('^' power)?
  // unary      := ('+' | '-') unary | postfix
  // postfix    := primary ('!' | '%')*
  // primary    := NUMBER | IDENT '(' args ')' | IDENT | '(' expr ')'

  function parseExpr(): number {
    let left = parseTerm();
    while (peek()?.type === 'op' && (peek()?.value === '+' || peek()?.value === '-')) {
      const op = consume().value;
      // Check if right-hand term is a percentage like "+ 15%" or "- 30%"
      const startPos = pos;
      const rightInfo = parseTermWithPercentFlag();
      let delta = rightInfo.value;
      if (rightInfo.isDirectPercent && startPos < pos) {
        delta = left * rightInfo.value;
      }
      left = op === '+' ? left + delta : left - delta;
    }
    return left;
  }

  function parseTermWithPercentFlag(): { value: number; isDirectPercent: boolean } {
    const startIdx = pos;
    let val = parsePower();
    let isSingleTerm = true;
    while (peek()?.type === 'op' && (peek()?.value === '*' || peek()?.value === '/')) {
      isSingleTerm = false;
      const op = consume().value;
      const right = parsePower();
      if (op === '*') {
        val *= right;
      } else {
        if (right === 0) throw new Error('Division par zéro.');
        val /= right;
      }
    }
    const endedWithPercent = isSingleTerm && tokens[pos - 1]?.type === 'percent' && pos > startIdx;
    return { value: val, isDirectPercent: endedWithPercent };
  }

  function parseTerm(): number {
    return parseTermWithPercentFlag().value;
  }

  function parsePower(): number {
    const base = parseUnary();
    if (peek()?.type === 'op' && peek()?.value === '^') {
      consume();
      const exponent = parsePower();
      return Math.pow(base, exponent);
    }
    return base;
  }

  function parseUnary(): number {
    if (peek()?.type === 'op' && (peek()?.value === '+' || peek()?.value === '-')) {
      const op = consume().value;
      const inner = parseUnary();
      return op === '-' ? -inner : inner;
    }
    return parsePostfix();
  }

  function parsePostfix(): number {
    let val = parsePrimary();
    while (peek()?.type === 'bang' || peek()?.type === 'percent') {
      const t = consume();
      if (t.type === 'bang') {
        val = factorial(val);
      } else if (t.type === 'percent') {
        val = val / 100;
      }
    }
    return val;
  }

  function parsePrimary(): number {
    const tok = peek();
    if (!tok) throw new Error('Expression incomplète.');

    if (tok.type === 'number') {
      consume();
      const n = Number(tok.value);
      if (Number.isNaN(n)) throw new Error(`Nombre invalide : ${tok.value}`);
      return n;
    }

    if (tok.type === 'ident') {
      consume();
      if (peek()?.type === 'lparen') {
        consume();
        const args: number[] = [];
        if (peek()?.type !== 'rparen') {
          args.push(parseExpr());
          while (peek()?.type === 'comma') {
            consume();
            args.push(parseExpr());
          }
        }
        if (peek()?.type !== 'rparen') {
          throw new Error('Parenthèse fermante manquante.');
        }
        consume();
        return callFunction(tok.value, args);
      }

      const key = normalizeVarName(tok.value);
      if (key === 'pi') return Math.PI;
      if (key === 'e') return Math.E;
      if (key in normalizedVars) return normalizedVars[key];
      throw new Error(`Variable inconnue : « ${tok.value} »`);
    }

    if (tok.type === 'lparen') {
      consume();
      const val = parseExpr();
      if (peek()?.type !== 'rparen') {
        throw new Error('Parenthèse fermante manquante.');
      }
      consume();
      return val;
    }

    throw new Error(`Élément inattendu : « ${tok.value} »`);
  }

  try {
    const value = parseExpr();
    if (pos < tokens.length) {
      throw new Error(`Fin d’expression inattendue près de « ${tokens[pos].value} »`);
    }
    if (!Number.isFinite(value)) {
      throw new Error('Résultat hors limite.');
    }
    const cleaned = cleanPrecision(value);
    return {
      ok: true,
      value: cleaned,
      formatted: formatFrenchNumber(cleaned),
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Calcul impossible.',
    };
  }
}

export interface ScratchpadLineResult {
  lineNumber: number;
  raw: string;
  label: string | null;
  value: number | null;
  formatted: string;
  isComment: boolean;
  isBlank: boolean;
  error: string | null;
}

export interface ScratchpadEvaluation {
  lines: ScratchpadLineResult[];
  numericCount: number;
  grandTotal: number;
  variables: Record<string, number>;
}

/**
 * Evaluates a freeform multi-line math scratchpad (Soulver/Numi-inspired):
 * - Comments: "# Titre" or "// note"
 * - Explicit assignments: "Loyer = 780", "Total : Loyer + Courses"
 * - Natural labeled lines: "Billets train 45 * 2" (binds variable "billets_train")
 * - Special variables: "prev" / "ans" (previous numeric line), "somme" / "sous_total" (sum of section)
 */
export function evaluateScratchpad(
  content: string,
  angleUnit: AngleUnit = 'deg',
): ScratchpadEvaluation {
  const rawLines = content.split(/\r?\n/);
  const vars: Record<string, number> = {};
  const results: ScratchpadLineResult[] = [];

  let lastValue: number | null = null;
  let sectionSum = 0;
  let grandTotal = 0;
  let numericCount = 0;

  for (let i = 0; i < rawLines.length; i += 1) {
    const raw = rawLines[i];
    const trimmed = raw.trim();

    if (!trimmed) {
      sectionSum = 0;
      results.push({
        lineNumber: i + 1,
        raw,
        label: null,
        value: null,
        formatted: '',
        isComment: false,
        isBlank: true,
        error: null,
      });
      continue;
    }

    if (trimmed.startsWith('#') || trimmed.startsWith('//')) {
      sectionSum = 0;
      results.push({
        lineNumber: i + 1,
        raw,
        label: null,
        value: null,
        formatted: '',
        isComment: true,
        isBlank: false,
        error: null,
      });
      continue;
    }

    let label: string | null = null;
    let expr = trimmed;

    // 1. Explicit assignment: "Variable = expression" or "Label : expression"
    const explicitMatch = trimmed.match(/^([a-zA-ZÀ-ÿ][a-zA-ZÀ-ÿ0-9_\s'-]{0,36}?)\s*[:=]\s*(.+)$/);
    if (explicitMatch) {
      label = explicitMatch[1].trim();
      expr = explicitMatch[2].trim();
    } else {
      // 2. Natural label + trailing expression: e.g. "Courses 340 + 25" or "Essence 65"
      // Only split if the line does NOT already evaluate directly as a valid expression
      const directAttempt = evaluateMathExpression(trimmed, {
        angleUnit,
        vars: {
          ...vars,
          ...(lastValue !== null ? { prev: lastValue, ans: lastValue } : {}),
          somme: sectionSum,
          sous_total: sectionSum,
        },
      });
      if (!directAttempt.ok) {
        const naturalMatch = trimmed.match(
          /^([a-zA-ZÀ-ÿ][a-zA-ZÀ-ÿ\s'-]{1,30}?)\s+([-+(]?\d[\d\s.,+\-*/×÷^()%€]*)$/,
        );
        if (naturalMatch) {
          label = naturalMatch[1].trim();
          expr = naturalMatch[2].trim();
        }
      }
    }

    const activeVars: Record<string, number> = {
      ...vars,
      ...(lastValue !== null ? { prev: lastValue, ans: lastValue } : {}),
      somme: sectionSum,
      sous_total: sectionSum,
    };

    const outcome = evaluateMathExpression(expr, { angleUnit, vars: activeVars });
    if (outcome.ok) {
      lastValue = outcome.value;
      sectionSum = cleanPrecision(sectionSum + outcome.value);
      grandTotal = cleanPrecision(grandTotal + outcome.value);
      numericCount += 1;

      if (label) {
        const key = normalizeVarName(label);
        if (key) vars[key] = outcome.value;
      }

      results.push({
        lineNumber: i + 1,
        raw,
        label,
        value: outcome.value,
        formatted: outcome.formatted,
        isComment: false,
        isBlank: false,
        error: null,
      });
    } else {
      // Pure text note line (no digits or operators) -> treat silently as note instead of noisy error
      const looksLikeMath = /[0-9=+\-*/×÷^%()]/.test(trimmed);
      results.push({
        lineNumber: i + 1,
        raw,
        label,
        value: null,
        formatted: '',
        isComment: !looksLikeMath,
        isBlank: false,
        error: looksLikeMath ? outcome.error : null,
      });
    }
  }

  return {
    lines: results,
    numericCount,
    grandTotal,
    variables: vars,
  };
}
