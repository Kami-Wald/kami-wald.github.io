export type CourseCategory = 'entree' | 'plat' | 'dessert';

export type RecipeTag =
  | 'express'
  | 'sans_cuisson'
  | 'vegetarien'
  | 'vegan'
  | 'sans_gluten'
  | 'sans_lactose'
  | 'budget'
  | 'comfort';

export type IngredientArtId =
  | 'ing_savory'
  | 'ing_fresh'
  | 'ing_spice'
  | 'ing_sweet';

export type GestureId =
  | 'chop'
  | 'chop_fresh'
  | 'chop_fruits'
  | 'boil'
  | 'whisk'
  | 'whip'
  | 'pour'
  | 'saute'
  | 'wok'
  | 'pan_flat'
  | 'simmer'
  | 'blend'
  | 'oven'
  | 'oven_sweet'
  | 'bowl'
  | 'tartine'
  | 'dessert';

export type PhotoId =
  | 'gratin'
  | 'pasta'
  | 'pesto'
  | 'curry'
  | 'soup'
  | 'bowl'
  | 'salad'
  | 'omelette'
  | 'tartine'
  | 'rice'
  | 'croque'
  | 'choco'
  | 'crumble'
  | 'crepes'
  | 'chili'
  | 'pasta_tuna'
  | 'wrap'
  | 'tofu_courgette'
  | 'galette'
  | 'shakshuka'
  | 'potato_feta'
  | 'taboule'
  | 'carottes'
  | 'bruschetta'
  | 'soup_courgette'
  | 'salade_pc'
  | 'verrine'
  | 'compote'
  | 'mugcake'
  | 'crepes_fines'
  | 'mousse_vegan';

export type AisleId =
  | 'fruits_legumes'
  | 'frais'
  | 'epicerie'
  | 'boulangerie'
  | 'epices'
  | 'autres';

export interface Ingredient {
  id: string;
  name: string;
  quantity: number | null;
  unit: string;
  aisle: AisleId;
  pantryKey?: string;
  /** True ONLY for basic salt, pepper, or plain tap water assumed at home. */
  isBasic?: boolean;
}

export interface RecipeStep {
  id: string;
  title: string;
  instruction: string;
  durationMin?: number;
  gesture: GestureId;
  ingredientIds?: string[];
}

export interface NutritionInfo {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  balanceTip: string;
}

export interface Recipe {
  id: string;
  title: string;
  subtitle: string;
  course: CourseCategory;
  prepMin: number;
  cookMin: number;
  defaultServings: number;
  difficulty: 'Très facile' | 'Facile';
  tags: RecipeTag[];
  photoId: PhotoId;
  ingredientsArt?: IngredientArtId;
  customPhotoUrl?: string;
  customVideoUrl?: string;
  isCustom?: boolean;
  ingredients: Ingredient[];
  steps: RecipeStep[];
  nutrition: NutritionInfo;
  createdAt?: string;
}

export interface ShoppingItem {
  id: string;
  name: string;
  quantity: number | null;
  unit: string;
  aisle: AisleId;
  checked: boolean;
  sourceRecipeTitle?: string;
}

export type DayId = 'lun' | 'mar' | 'mer' | 'jeu' | 'ven' | 'sam' | 'dim';
export type MealPeriod = 'midi' | 'soir';

export interface PlannedMeal {
  recipeId: string;
  servings: number;
}

export type WeekPlan = Record<DayId, Partial<Record<MealPeriod, PlannedMeal>>>;

export interface ActiveTimer {
  id: string;
  label: string;
  totalSec: number;
  remainingSec: number;
  running: boolean;
  finished: boolean;
}

export interface MijoteData {
  customRecipes: Recipe[];
  favoriteIds: string[];
  recipeNotes: Record<string, string>;
  shoppingList: ShoppingItem[];
  weekPlan: WeekPlan;
  fridgeKeys: string[];
}

export const COURSE_LABELS: Record<CourseCategory, string> = {
  entree: 'Entrée',
  plat: 'Plat',
  dessert: 'Dessert',
};

export const TAG_LABELS: Record<RecipeTag, string> = {
  express: 'Express 10–15 min',
  sans_cuisson: 'Sans cuisson',
  vegetarien: 'Végétarien',
  vegan: 'Végan',
  sans_gluten: 'Sans gluten',
  sans_lactose: 'Sans lactose',
  budget: 'Budget mini',
  comfort: 'Comfort food',
};

export const AISLE_LABELS: Record<AisleId, string> = {
  fruits_legumes: 'Fruits & Légumes',
  frais: 'Frais, Œufs & Crémerie',
  epicerie: 'Épicerie & Conserves',
  boulangerie: 'Pain & Céréales',
  epices: 'Huiles, Épices & Herbes',
  autres: 'Autres',
};

export const DAYS_LIST: Array<{ id: DayId; label: string; short: string }> = [
  { id: 'lun', label: 'Lundi', short: 'Lun' },
  { id: 'mar', label: 'Mardi', short: 'Mar' },
  { id: 'mer', label: 'Mercredi', short: 'Mer' },
  { id: 'jeu', label: 'Jeudi', short: 'Jeu' },
  { id: 'ven', label: 'Vendredi', short: 'Ven' },
  { id: 'sam', label: 'Samedi', short: 'Sam' },
  { id: 'dim', label: 'Dimanche', short: 'Dim' },
];
