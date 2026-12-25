import type { CookingIngredientId, UnitCategoryId } from './types';

export interface UnitDefinition {
  id: string;
  label: string;
  symbol: string;
  /** Factor to convert to the category's base unit (for linear units) */
  toBase?: number;
  /** For cooking category: distinguishes weight (grams) vs volume (mL) */
  cookingMeasure?: 'mass' | 'volume';
}

export interface UnitCategory {
  id: UnitCategoryId;
  label: string;
  defaultFrom: string;
  defaultTo: string;
  units: UnitDefinition[];
}

export interface CookingIngredient {
  id: CookingIngredientId;
  label: string;
  /** Density in grams per milliliter (g/mL) */
  gramsPerMl: number;
}

export const COOKING_INGREDIENTS: CookingIngredient[] = [
  { id: 'water', label: 'Eau / Bouillon', gramsPerMl: 1.0 },
  { id: 'flour', label: 'Farine de blé (T55)', gramsPerMl: 0.55 },
  { id: 'sugar', label: 'Sucre en poudre', gramsPerMl: 0.85 },
  { id: 'icing-sugar', label: 'Sucre glace', gramsPerMl: 0.56 },
  { id: 'butter', label: 'Beurre', gramsPerMl: 0.91 },
  { id: 'milk', label: 'Lait', gramsPerMl: 1.03 },
  { id: 'oil', label: 'Huile végétale', gramsPerMl: 0.92 },
  { id: 'cream', label: 'Crème liquide', gramsPerMl: 1.01 },
  { id: 'rice', label: 'Riz cru', gramsPerMl: 0.82 },
  { id: 'honey', label: 'Miel / Sirop', gramsPerMl: 1.42 },
];

export const UNIT_CATEGORIES: UnitCategory[] = [
  {
    id: 'length',
    label: 'Distance',
    defaultFrom: 'cm',
    defaultTo: 'm',
    units: [
      { id: 'mm', label: 'Millimètre', symbol: 'mm', toBase: 0.001 },
      { id: 'cm', label: 'Centimètre', symbol: 'cm', toBase: 0.01 },
      { id: 'm', label: 'Mètre', symbol: 'm', toBase: 1 },
      { id: 'km', label: 'Kilomètre', symbol: 'km', toBase: 1000 },
      { id: 'in', label: 'Pouce (inch)', symbol: 'po', toBase: 0.0254 },
      { id: 'ft', label: 'Pied (foot)', symbol: 'pi', toBase: 0.3048 },
      { id: 'yd', label: 'Yard', symbol: 'yd', toBase: 0.9144 },
      { id: 'mi', label: 'Mile terrestre', symbol: 'mi', toBase: 1609.344 },
      { id: 'nmi', label: 'Mille marin', symbol: 'NM', toBase: 1852 },
    ],
  },
  {
    id: 'mass',
    label: 'Masse',
    defaultFrom: 'g',
    defaultTo: 'kg',
    units: [
      { id: 'mg', label: 'Milligramme', symbol: 'mg', toBase: 0.001 },
      { id: 'g', label: 'Gramme', symbol: 'g', toBase: 1 },
      { id: 'kg', label: 'Kilogramme', symbol: 'kg', toBase: 1000 },
      { id: 't', label: 'Tonne', symbol: 't', toBase: 1_000_000 },
      { id: 'oz', label: 'Once (oz)', symbol: 'oz', toBase: 28.349523125 },
      { id: 'lb', label: 'Livre (lb)', symbol: 'lb', toBase: 453.59237 },
    ],
  },
  {
    id: 'cooking',
    label: 'Cuisine',
    defaultFrom: 'cup',
    defaultTo: 'g',
    units: [
      { id: 'g', label: 'Grammes', symbol: 'g', toBase: 1, cookingMeasure: 'mass' },
      { id: 'kg', label: 'Kilogrammes', symbol: 'kg', toBase: 1000, cookingMeasure: 'mass' },
      { id: 'oz', label: 'Onces (US)', symbol: 'oz', toBase: 28.349523125, cookingMeasure: 'mass' },
      { id: 'ml', label: 'Millilitres', symbol: 'mL', toBase: 1, cookingMeasure: 'volume' },
      { id: 'cl', label: 'Centilitres', symbol: 'cL', toBase: 10, cookingMeasure: 'volume' },
      { id: 'l', label: 'Litres', symbol: 'L', toBase: 1000, cookingMeasure: 'volume' },
      { id: 'tsp', label: 'Cuillère à café (5 mL)', symbol: 'càc', toBase: 5, cookingMeasure: 'volume' },
      { id: 'tbsp', label: 'Cuillère à soupe (15 mL)', symbol: 'càs', toBase: 15, cookingMeasure: 'volume' },
      { id: 'glass', label: 'Verre courant (150 mL)', symbol: 'verre', toBase: 150, cookingMeasure: 'volume' },
      { id: 'cup', label: 'Tasse US (240 mL)', symbol: 'cup', toBase: 240, cookingMeasure: 'volume' },
      { id: 'bowl', label: 'Bol (350 mL)', symbol: 'bol', toBase: 350, cookingMeasure: 'volume' },
    ],
  },
  {
    id: 'volume',
    label: 'Volume',
    defaultFrom: 'cl',
    defaultTo: 'l',
    units: [
      { id: 'ml', label: 'Millilitre', symbol: 'mL', toBase: 0.001 },
      { id: 'cl', label: 'Centilitre', symbol: 'cL', toBase: 0.01 },
      { id: 'dl', label: 'Décilitre', symbol: 'dL', toBase: 0.1 },
      { id: 'l', label: 'Litre', symbol: 'L', toBase: 1 },
      { id: 'm3', label: 'Mètre cube', symbol: 'm³', toBase: 1000 },
      { id: 'floz', label: 'Once liquide US', symbol: 'fl oz', toBase: 0.0295735295625 },
      { id: 'pt', label: 'Pinte US', symbol: 'pt', toBase: 0.473176473 },
      { id: 'gal', label: 'Gallon US', symbol: 'gal', toBase: 3.785411784 },
    ],
  },
  {
    id: 'temperature',
    label: 'Température',
    defaultFrom: 'c',
    defaultTo: 'f',
    units: [
      { id: 'c', label: 'Celsius', symbol: '°C' },
      { id: 'f', label: 'Fahrenheit', symbol: '°F' },
      { id: 'k', label: 'Kelvin', symbol: 'K' },
    ],
  },
  {
    id: 'area',
    label: 'Surface',
    defaultFrom: 'm2',
    defaultTo: 'ha',
    units: [
      { id: 'cm2', label: 'Centimètre carré', symbol: 'cm²', toBase: 0.0001 },
      { id: 'm2', label: 'Mètre carré', symbol: 'm²', toBase: 1 },
      { id: 'a', label: 'Are', symbol: 'a', toBase: 100 },
      { id: 'ha', label: 'Hectare', symbol: 'ha', toBase: 10_000 },
      { id: 'km2', label: 'Kilomètre carré', symbol: 'km²', toBase: 1_000_000 },
      { id: 'ft2', label: 'Pied carré (sq ft)', symbol: 'pi²', toBase: 0.09290304 },
      { id: 'acre', label: 'Acre', symbol: 'acre', toBase: 4046.8564224 },
    ],
  },
  {
    id: 'speed',
    label: 'Vitesse',
    defaultFrom: 'kmh',
    defaultTo: 'mph',
    units: [
      { id: 'kmh', label: 'Kilomètres / heure', symbol: 'km/h', toBase: 1 / 3.6 },
      { id: 'ms', label: 'Mètres / seconde', symbol: 'm/s', toBase: 1 },
      { id: 'mph', label: 'Miles / heure', symbol: 'mph', toBase: 0.44704 },
      { id: 'kt', label: 'Nœuds (marins)', symbol: 'kt', toBase: 1852 / 3600 },
      { id: 'minkm', label: 'Allure course (min/km)', symbol: 'min/km' },
    ],
  },
  {
    id: 'time',
    label: 'Durée',
    defaultFrom: 'min',
    defaultTo: 'h',
    units: [
      { id: 'ms', label: 'Milliseconde', symbol: 'ms', toBase: 0.001 },
      { id: 's', label: 'Seconde', symbol: 's', toBase: 1 },
      { id: 'min', label: 'Minute', symbol: 'min', toBase: 60 },
      { id: 'h', label: 'Heure', symbol: 'h', toBase: 3600 },
      { id: 'd', label: 'Jour (24 h)', symbol: 'j', toBase: 86_400 },
      { id: 'wk', label: 'Semaine', symbol: 'sem', toBase: 604_800 },
      { id: 'mo', label: 'Mois moyen', symbol: 'mois', toBase: 2_629_800 },
      { id: 'yr', label: 'Année (365,25 j)', symbol: 'an', toBase: 31_557_600 },
    ],
  },
  {
    id: 'data',
    label: 'Données',
    defaultFrom: 'mb',
    defaultTo: 'gb',
    units: [
      { id: 'bit', label: 'Bit', symbol: 'b', toBase: 0.125 },
      { id: 'b', label: 'Octet (Byte)', symbol: 'o', toBase: 1 },
      { id: 'kb', label: 'Kilooctet (1000 o)', symbol: 'Ko', toBase: 1_000 },
      { id: 'mb', label: 'Mégaoctet', symbol: 'Mo', toBase: 1_000_000 },
      { id: 'gb', label: 'Gigaoctet', symbol: 'Go', toBase: 1_000_000_000 },
      { id: 'tb', label: 'Téraoctet', symbol: 'To', toBase: 1_000_000_000_000 },
      { id: 'kib', label: 'Kibioctet (1024 o)', symbol: 'Kio', toBase: 1024 },
      { id: 'mib', label: 'Mébioctet', symbol: 'Mio', toBase: 1024 ** 2 },
      { id: 'gib', label: 'Gibioctet', symbol: 'Gio', toBase: 1024 ** 3 },
    ],
  },
];

export function getUnitCategory(id: UnitCategoryId): UnitCategory {
  return UNIT_CATEGORIES.find((c) => c.id === id) ?? UNIT_CATEGORIES[0];
}

export function getCookingIngredient(id: CookingIngredientId): CookingIngredient {
  return COOKING_INGREDIENTS.find((ing) => ing.id === id) ?? COOKING_INGREDIENTS[0];
}

export function convertUnitValue(
  value: number,
  categoryId: UnitCategoryId,
  fromUnitId: string,
  toUnitId: string,
  ingredientId: CookingIngredientId = 'water',
): number {
  if (!Number.isFinite(value)) return Number.NaN;
  if (fromUnitId === toUnitId) return value;

  // Special case 1: Temperature (affine)
  if (categoryId === 'temperature') {
    let celsius = value;
    if (fromUnitId === 'f') celsius = ((value - 32) * 5) / 9;
    else if (fromUnitId === 'k') celsius = value - 273.15;

    if (toUnitId === 'c') return celsius;
    if (toUnitId === 'f') return (celsius * 9) / 5 + 32;
    if (toUnitId === 'k') return celsius + 273.15;
    return celsius;
  }

  // Special case 2: Cooking (mass <-> volume via ingredient density)
  if (categoryId === 'cooking') {
    const cat = getUnitCategory('cooking');
    const fromDef = cat.units.find((u) => u.id === fromUnitId);
    const toDef = cat.units.find((u) => u.id === toUnitId);
    if (!fromDef || !toDef || !fromDef.toBase || !toDef.toBase) return Number.NaN;

    const density = getCookingIngredient(ingredientId).gramsPerMl;
    // Convert source to mL
    const ml =
      fromDef.cookingMeasure === 'mass'
        ? (value * fromDef.toBase) / density
        : value * fromDef.toBase;

    // Convert mL to target
    return toDef.cookingMeasure === 'mass' ? (ml * density) / toDef.toBase : ml / toDef.toBase;
  }

  // Special case 3: Speed with running pace (min/km)
  if (categoryId === 'speed') {
    const cat = getUnitCategory('speed');
    const fromDef = cat.units.find((u) => u.id === fromUnitId);
    const toDef = cat.units.find((u) => u.id === toUnitId);
    if (!fromDef || !toDef) return Number.NaN;

    let metersPerSec: number;
    if (fromUnitId === 'minkm') {
      if (value <= 0) return Number.NaN;
      metersPerSec = 1000 / (value * 60);
    } else {
      metersPerSec = value * (fromDef.toBase ?? 1);
    }

    if (toUnitId === 'minkm') {
      if (metersPerSec <= 0) return Number.NaN;
      return 1000 / (metersPerSec * 60);
    }
    return metersPerSec / (toDef.toBase ?? 1);
  }

  // General linear conversion via base unit
  const cat = getUnitCategory(categoryId);
  const fromDef = cat.units.find((u) => u.id === fromUnitId);
  const toDef = cat.units.find((u) => u.id === toUnitId);
  if (!fromDef?.toBase || !toDef?.toBase) return Number.NaN;

  return (value * fromDef.toBase) / toDef.toBase;
}

export function convertToAllCategoryUnits(
  value: number,
  categoryId: UnitCategoryId,
  fromUnitId: string,
  ingredientId: CookingIngredientId = 'water',
): Array<{ unit: UnitDefinition; value: number }> {
  const cat = getUnitCategory(categoryId);
  return cat.units.map((unit) => ({
    unit,
    value: convertUnitValue(value, categoryId, fromUnitId, unit.id, ingredientId),
  }));
}
