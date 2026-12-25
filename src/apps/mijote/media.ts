import type { GestureId, IngredientArtId, PhotoId, Recipe } from './types';

// 4 Warm-Gouache Ingredients Flat-Lays (for Slide 1 « Les ingrédients »)
import gIngSavory from '../../assets/images/mijote_g_ing_savory_1798144023606.jpg';
import gIngFresh from '../../assets/images/mijote_g_ing_fresh_1798144024684.jpg';
import gIngSpice from '../../assets/images/mijote_g_ing_spice_1798144024558.jpg';
import gIngSweet from '../../assets/images/mijote_g_ing_sweet_1798144028054.jpg';

// 17 Detailed, 100% Gender-Neutral Gouache Action Illustrations (strictly 2 hands)
import gChop from '../../assets/images/mijote_g_chop_1798142288254.jpg';
import gChopFresh from '../../assets/images/mijote_g_chop_fresh_v2_1798144052455.jpg';
import gChopFruits from '../../assets/images/mijote_g_chop_fruits_1798144026009.jpg';
import gBoil from '../../assets/images/mijote_g_boil_1798144026532.jpg';
import gWhisk from '../../assets/images/mijote_g_whisk_1798142287822.jpg';
import gWhip from '../../assets/images/mijote_g_whip_1798144054587.jpg';
import gPour from '../../assets/images/mijote_g_pour_1798142290021.jpg';
import gSaute from '../../assets/images/mijote_g_saute_1798142290430.jpg';
import gWok from '../../assets/images/mijote_g_wok_1798144052024.jpg';
import gPanFlat from '../../assets/images/mijote_g_pan_flat_1798144052592.jpg';
import gSimmer from '../../assets/images/mijote_g_simmer_1798142292355.jpg';
import gBlend from '../../assets/images/mijote_g_blend_1798144053408.jpg';
import gOven from '../../assets/images/mijote_g_oven_1798142290781.jpg';
import gOvenSweet from '../../assets/images/mijote_g_oven_sweet_1798144055979.jpg';
import gBowl from '../../assets/images/mijote_g_bowl_v2_1798142310902.jpg';
import gTartine from '../../assets/images/mijote_g_tartine_1798144054511.jpg';
import gDessert from '../../assets/images/mijote_g_dessert_1798142293940.jpg';

// 31 Unique Natural-Light Editorial Food Photographs (1-to-1 per built-in recipe, ZERO duplicates)
import pGratin from '../../assets/images/mijote_p_gratin_1798142312404.jpg';
import pPasta from '../../assets/images/mijote_p_pasta_1798142313513.jpg';
import pPesto from '../../assets/images/mijote_p_pesto_1798142315500.jpg';
import pCurry from '../../assets/images/mijote_p_curry_1798142314926.jpg';
import pSoup from '../../assets/images/mijote_p_soup_1798142314376.jpg';
import pBowl from '../../assets/images/mijote_p_bowl_1798142315268.jpg';
import pSalad from '../../assets/images/mijote_p_salad_1798142315306.jpg';
import pOmelette from '../../assets/images/mijote_p_omelette_1798142334325.jpg';
import pTartine from '../../assets/images/mijote_p_tartine_1798142335539.jpg';
import pRice from '../../assets/images/mijote_p_rice_1798142335724.jpg';
import pCroque from '../../assets/images/mijote_p_croque_1798142337299.jpg';
import pChoco from '../../assets/images/mijote_p_choco_1798142339011.jpg';
import pCrumble from '../../assets/images/mijote_p_crumble_1798142337138.jpg';
import pCrepes from '../../assets/images/mijote_p_crepes_1798142338705.jpg';
import pChili from '../../assets/images/mijote_p_chili_1798143936778.jpg';
import pPastaTuna from '../../assets/images/mijote_p_pasta_tuna_1798143937129.jpg';
import pWrap from '../../assets/images/mijote_p_wrap_1798143939013.jpg';
import pTofuCourgette from '../../assets/images/mijote_p_tofu_courgette_1798143939279.jpg';
import pGalette from '../../assets/images/mijote_p_galette_1798143938656.jpg';
import pShakshuka from '../../assets/images/mijote_p_shakshuka_1798143940719.jpg';
import pPotatoFeta from '../../assets/images/mijote_p_potato_feta_1798143941630.jpg';
import pTaboule from '../../assets/images/mijote_p_taboule_1798143939691.jpg';
import pCarottes from '../../assets/images/mijote_p_carottes_1798143941981.jpg';
import pBruschetta from '../../assets/images/mijote_p_bruschetta_1798143984653.jpg';
import pSoupCourgette from '../../assets/images/mijote_p_soup_courgette_1798143985988.jpg';
import pSaladePc from '../../assets/images/mijote_p_salade_pc_1798143987802.jpg';
import pVerrine from '../../assets/images/mijote_p_verrine_1798143988284.jpg';
import pCompote from '../../assets/images/mijote_p_compote_1798143986963.jpg';
import pMugcake from '../../assets/images/mijote_p_mugcake_1798143988613.jpg';
import pCrepesFines from '../../assets/images/mijote_p_crepes_fines_1798143989734.jpg';
import pMousseVegan from '../../assets/images/mijote_p_mousse_vegan_1798143989450.jpg';

export const INGREDIENT_ART_IMAGES: Record<IngredientArtId, string> = {
  ing_savory: gIngSavory,
  ing_fresh: gIngFresh,
  ing_spice: gIngSpice,
  ing_sweet: gIngSweet,
};

export const GESTURE_IMAGES: Record<GestureId, string> = {
  chop: gChop,
  chop_fresh: gChopFresh,
  chop_fruits: gChopFruits,
  boil: gBoil,
  whisk: gWhisk,
  whip: gWhip,
  pour: gPour,
  saute: gSaute,
  wok: gWok,
  pan_flat: gPanFlat,
  simmer: gSimmer,
  blend: gBlend,
  oven: gOven,
  oven_sweet: gOvenSweet,
  bowl: gBowl,
  tartine: gTartine,
  dessert: gDessert,
};

export const GESTURE_LABELS: Record<GestureId, string> = {
  chop: 'Tailler légumes & aromates',
  chop_fresh: 'Couper crudités & herbes',
  chop_fruits: 'Préparer les fruits',
  boil: 'Cuire à l’eau frémissante',
  whisk: 'Infuser & fouetter une sauce',
  whip: 'Monter & fouetter au bol',
  pour: 'Napper & dresser au plat',
  saute: 'Poêler pâtes & légumes',
  wok: 'Sauter à feu vif (poêlée / wok)',
  pan_flat: 'Cuire à la poêle (omelette / crêpes)',
  simmer: 'Mijoter doucement',
  blend: 'Mixer & servir le velouté',
  oven: 'Gratiner au four',
  oven_sweet: 'Cuire au four (sucré)',
  bowl: 'Assembler & assaisonner au bol',
  tartine: 'Garnir tartines & wraps',
  dessert: 'Incorporer & mélanger (sucré)',
};

export const PHOTO_IMAGES: Record<PhotoId, string> = {
  gratin: pGratin,
  pasta: pPasta,
  pesto: pPesto,
  curry: pCurry,
  soup: pSoup,
  bowl: pBowl,
  salad: pSalad,
  omelette: pOmelette,
  tartine: pTartine,
  rice: pRice,
  croque: pCroque,
  choco: pChoco,
  crumble: pCrumble,
  crepes: pCrepes,
  chili: pChili,
  pasta_tuna: pPastaTuna,
  wrap: pWrap,
  tofu_courgette: pTofuCourgette,
  galette: pGalette,
  shakshuka: pShakshuka,
  potato_feta: pPotatoFeta,
  taboule: pTaboule,
  carottes: pCarottes,
  bruschetta: pBruschetta,
  soup_courgette: pSoupCourgette,
  salade_pc: pSaladePc,
  verrine: pVerrine,
  compote: pCompote,
  mugcake: pMugcake,
  crepes_fines: pCrepesFines,
  mousse_vegan: pMousseVegan,
};

export const PHOTO_LABELS: Record<PhotoId, string> = {
  gratin: 'Gratin dauphinois',
  pasta: 'Spaghetti citron & parmesan',
  pesto: 'Gnocchis au pesto',
  curry: 'Dhal lentilles corail',
  soup: 'Velouté de potimarron',
  bowl: 'Bowl quinoa & avocat',
  salad: 'Salade tomates & burrata',
  omelette: 'Omelette aux champignons',
  tartine: 'Tartine avocat & œuf',
  rice: 'Riz sauté express',
  croque: 'Croque-monsieur bistro',
  choco: 'Mousse au chocolat noir',
  crumble: 'Crumble pommes & avoine',
  crepes: 'Pancakes banane & avoine',
  chili: 'Chili végétal',
  pasta_tuna: 'Pâtes tomate & thon',
  wrap: 'Wrap houmous & crudités',
  tofu_courgette: 'Poêlée courgettes & tofu',
  galette: 'Galette sarrasin complète',
  shakshuka: 'Shakshuka aux œufs',
  potato_feta: 'Poêlée pommes de terre & feta',
  taboule: 'Taboulé menthe & citron',
  carottes: 'Carottes râpées au sésame',
  bruschetta: 'Bruschettas tomates & ail',
  soup_courgette: 'Velouté de courgettes',
  salade_pc: 'Salade pois chiches & feta',
  verrine: 'Bol yaourt & fruits rouges',
  compote: 'Compote pommes & cannelle',
  mugcake: 'Fondant chocolat en tasse',
  crepes_fines: 'Crêpes fines dorées',
  mousse_vegan: 'Mousse chocolat végane',
};

export function getRecipePhoto(recipe: Recipe): string {
  return recipe.customPhotoUrl || PHOTO_IMAGES[recipe.photoId] || pGratin;
}

export function getRecipeIngredientsArt(recipe: Recipe): string {
  if (recipe.ingredientsArt && INGREDIENT_ART_IMAGES[recipe.ingredientsArt]) {
    return INGREDIENT_ART_IMAGES[recipe.ingredientsArt];
  }
  if (recipe.course === 'dessert') return gIngSweet;
  if (recipe.course === 'entree') return gIngFresh;
  return gIngSavory;
}
