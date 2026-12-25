import { useMemo, useState } from 'react';
import {
  Check,
  ChefHat,
  Copy,
  Dices,
  Droplets,
  Flame,
  Leaf,
  Plus,
  Scale,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import { getRecipePhoto } from './media';
import { FRIDGE_CATALOG } from './recipesData';
import { formatQuantity } from './storage';
import {
  AISLE_LABELS,
  COURSE_LABELS,
  DAYS_LIST,
  type AisleId,
  type DayId,
  type Ingredient,
  type MealPeriod,
  type Recipe,
  type ShoppingItem,
  type WeekPlan,
} from './types';

/* ============================================================================
   1. VIDE-FRIGO VIEW (« Dans mon frigo »)
   Strict rule: assume ONLY salt, pepper, and tap water at home.
   Show ONLY recipes with 0 missing OR 1 missing ingredient maximum.
   ============================================================================ */
interface FridgeViewProps {
  recipes: Recipe[];
  selectedKeys: string[];
  onToggleKey: (key: string) => void;
  onClearKeys: () => void;
  onSelectRecipe: (recipe: Recipe) => void;
  onAddMissingToShopping: (
    items: Array<{ ingredient: Ingredient; scaledQty: number | null }>,
    recipeTitle: string,
  ) => void;
}

const ALL_CATALOG_LABELS: Record<string, string> = Object.fromEntries(
  FRIDGE_CATALOG.flatMap((g) => g.items.map((i) => [i.key, i.label])),
);

export function FridgeView({
  recipes,
  selectedKeys,
  onToggleKey,
  onClearKeys,
  onSelectRecipe,
  onAddMissingToShopping,
}: FridgeViewProps) {
  const [ingSearch, setIngSearch] = useState('');

  const filteredCatalog = useMemo(() => {
    const q = ingSearch.trim().toLowerCase();
    if (!q) return FRIDGE_CATALOG;
    return FRIDGE_CATALOG.map((group) => ({
      ...group,
      items: group.items.filter((item) => item.label.toLowerCase().includes(q)),
    })).filter((g) => g.items.length > 0);
  }, [ingSearch]);

  const { exactMatches, oneMissingMatches, unlockSuggestions } = useMemo(() => {
    const keySet = new Set(selectedKeys);

    const evaluated = recipes.map((recipe) => {
      // ONLY salt, pepper, and plain water (isBasic: true) are assumed at home
      const required = recipe.ingredients.filter((i) => !i.isBasic);
      const matched = required.filter((i) => Boolean(i.pantryKey && keySet.has(i.pantryKey)));
      const missing = required.filter((i) => !(i.pantryKey && keySet.has(i.pantryKey)));
      return { recipe, required, matched, missing };
    });

    // STRICT: Only recipes with 0 or 1 missing ingredient (and at least 1 required ingredient matched)
    const exact = evaluated
      .filter((m) => m.required.length > 0 && m.missing.length === 0)
      .sort((a, b) => a.recipe.prepMin + a.recipe.cookMin - (b.recipe.prepMin + b.recipe.cookMin));

    const oneMissing = evaluated
      .filter((m) => m.missing.length === 1 && m.matched.length > 0)
      .sort((a, b) => b.matched.length - a.matched.length);

    // Helpful unlock hints when user has selected items but few/no strict matches yet
    const unlockCounts: Record<string, number> = {};
    evaluated.forEach((m) => {
      if (m.missing.length >= 1 && m.missing.length <= 2 && m.matched.length >= 1) {
        m.missing.forEach((ing) => {
          if (ing.pantryKey && !keySet.has(ing.pantryKey)) {
            unlockCounts[ing.pantryKey] = (unlockCounts[ing.pantryKey] ?? 0) + 1;
          }
        });
      }
    });
    const topUnlocks = Object.entries(unlockCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([key, count]) => ({
        key,
        label: ALL_CATALOG_LABELS[key] ?? key,
        count,
      }));

    return {
      exactMatches: exact,
      oneMissingMatches: oneMissing,
      unlockSuggestions: topUnlocks,
    };
  }, [recipes, selectedKeys]);

  const totalStrictCount = exactMatches.length + oneMissingMatches.length;

  const renderCard = (
    item: {
      recipe: Recipe;
      matched: Ingredient[];
      missing: Ingredient[];
    },
    isExact: boolean,
  ) => {
    const { recipe, matched, missing } = item;
    return (
      <article
        key={recipe.id}
        className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] overflow-hidden flex flex-col hover:border-[var(--sk-border-strong)] transition-colors"
      >
        <button
          type="button"
          onClick={() => onSelectRecipe(recipe)}
          className="text-left group cursor-pointer"
        >
          <div className="aspect-[16/10] overflow-hidden bg-[var(--sk-surface-muted)] relative">
            <img
              src={getRecipePhoto(recipe)}
              alt={recipe.title}
              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
            />
            <span
              className={`absolute top-2.5 left-2.5 px-2.5 py-1 rounded-md text-[11px] font-semibold shadow-xs ${
                isExact
                  ? 'bg-[#5E8A45] text-white'
                  : 'bg-[#C2593F] text-white'
              }`}
            >
              {isExact ? 'Tous les ingrédients réunis' : '1 ingrédient manquant'}
            </span>
          </div>

          <div className="p-4 space-y-1.5">
            <p className="text-[11px] text-[var(--sk-muted)] font-mono-tabular">
              {COURSE_LABELS[recipe.course]} · {recipe.prepMin + recipe.cookMin} min ·{' '}
              {recipe.nutrition.kcal} kcal
            </p>
            <h4 className="text-sm font-semibold group-hover:text-[#C2593F] transition-colors">
              {recipe.title}
            </h4>
            <p className="text-xs text-[#5E8A45] leading-snug">
              Vous avez : {matched.map((i) => i.name.split('(')[0].trim()).join(', ')}
            </p>
            {missing.length === 1 && (
              <p className="text-xs text-[#C2593F] font-medium leading-snug">
                Il manque seulement : {missing[0].name.split('(')[0].trim()}
              </p>
            )}
          </div>
        </button>

        {missing.length === 1 && (
          <div className="mt-auto px-4 pb-3.5 pt-2 border-t border-[var(--sk-border)]/70">
            <button
              type="button"
              onClick={() =>
                onAddMissingToShopping(
                  [{ ingredient: missing[0], scaledQty: missing[0].quantity }],
                  recipe.title,
                )
              }
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C2593F] hover:underline cursor-pointer"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Ajouter « {missing[0].name.split('(')[0].trim()} » aux courses</span>
            </button>
          </div>
        )}
      </article>
    );
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h2 className="font-display text-2xl font-semibold tracking-tight">
            Qu’est-ce qu’il reste dans mon frigo et mes placards ?
          </h2>
          <p className="text-xs text-[var(--sk-muted)] max-w-2xl leading-relaxed">
            On suppose que vous n’avez que <strong>sel, poivre et eau</strong> chez vous : cochez
            tout le reste (y compris huile, beurre, ail, épices…). Seules les recettes avec{' '}
            <strong>0 ou 1 ingrédient manquant maximum</strong> s’affichent.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative w-56">
            <Search className="w-3.5 h-3.5 text-[var(--sk-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={ingSearch}
              onChange={(e) => setIngSearch(e.target.value)}
              placeholder="Filtrer un ingrédient…"
              className="w-full h-9 pl-8 pr-3 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)]"
            />
          </div>
          {selectedKeys.length > 0 && (
            <button
              type="button"
              onClick={onClearKeys}
              className="h-9 px-3 rounded-lg border border-[var(--sk-border)] text-xs font-medium text-[var(--sk-muted)] hover:text-[#C2593F] cursor-pointer shrink-0"
            >
              Tout décocher ({selectedKeys.length})
            </button>
          )}
        </div>
      </div>

      {/* Categorized Complete Pantry/Fridge Matrix */}
      <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-4">
        {filteredCatalog.length === 0 ? (
          <p className="text-xs text-[var(--sk-muted)] text-center py-4">
            Aucun ingrédient trouvé pour « {ingSearch} ».
          </p>
        ) : (
          filteredCatalog.map((group) => (
            <div key={group.id} className="space-y-2">
              <h3 className="text-xs font-semibold text-[var(--sk-muted)]">{group.label}</h3>
              <div className="flex flex-wrap gap-1.5">
                {group.items.map((item) => {
                  const active = selectedKeys.includes(item.key);
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => onToggleKey(item.key)}
                      aria-pressed={active}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'border-[#5E8A45] bg-[#5E8A45] text-white'
                          : 'border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)] hover:border-[var(--sk-border-strong)]'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Strict Matching Results (0 or 1 missing ONLY) */}
      <div className="space-y-5">
        {selectedKeys.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--sk-border-strong)] bg-[var(--sk-surface)] p-8 text-center space-y-2">
            <p className="text-sm font-medium">
              Cochez les ingrédients présents chez vous pour voir ce que vous pouvez cuisiner.
            </p>
            <p className="text-xs text-[var(--sk-muted)] max-w-lg mx-auto">
              Pensez à cocher aussi vos essentiels de placard (huile d’olive, beurre, ail, oignon,
              farine, sucre…) : Mijote ne suppose que sel, poivre et eau.
            </p>
          </div>
        ) : totalStrictCount === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--sk-border-strong)] bg-[var(--sk-surface)] p-8 text-center space-y-3">
            <p className="text-sm font-medium">
              Aucune recette n’a tous ses ingrédients (ou un seul manquant) pour l’instant.
            </p>
            <p className="text-xs text-[var(--sk-muted)] max-w-lg mx-auto">
              Ajoutez 1 ou 2 ingrédients que vous avez peut-être dans vos placards pour débloquer des
              recettes immédiates :
            </p>
            {unlockSuggestions.length > 0 && (
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {unlockSuggestions.map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => onToggleKey(s.key)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#5E8A45]/45 bg-[#5E8A45]/10 text-[#476c32] dark:text-[#96c47b] hover:bg-[#5E8A45] hover:text-white text-xs font-medium transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{s.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <>
            {exactMatches.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#476c32] dark:text-[#96c47b]">
                    Prêt tout de suite — 0 ingrédient manquant ({exactMatches.length})
                  </h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {exactMatches.map((m) => renderCard(m, true))}
                </div>
              </section>
            )}

            {oneMissingMatches.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#C2593F]">
                    Presque prêt — 1 seul ingrédient manquant ({oneMissingMatches.length})
                  </h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {oneMissingMatches.map((m) => renderCard(m, false))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/* ============================================================================
   2. MINI-SEMAINIER VIEW
   ============================================================================ */
interface PlannerViewProps {
  recipes: Recipe[];
  weekPlan: WeekPlan;
  onSetMeal: (day: DayId, period: MealPeriod, recipeId: string | null, servings?: number) => void;
  onOpenRecipe: (recipe: Recipe) => void;
  onSendWeekToShopping: () => void;
  onClearWeek: () => void;
}

export function PlannerView({
  recipes,
  weekPlan,
  onSetMeal,
  onOpenRecipe,
  onSendWeekToShopping,
  onClearWeek,
}: PlannerViewProps) {
  const [pickingSlot, setPickingSlot] = useState<{ day: DayId; period: MealPeriod } | null>(null);
  const [pickQuery, setPickQuery] = useState('');

  const plannedCount = DAYS_LIST.reduce((acc, d) => {
    const slot = weekPlan[d.id];
    return acc + (slot?.midi ? 1 : 0) + (slot?.soir ? 1 : 0);
  }, 0);

  const surpriseFill = (day: DayId, period: MealPeriod) => {
    const mains = recipes.filter((r) => r.course === 'plat');
    const pool = mains.length > 0 ? mains : recipes;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (pick) onSetMeal(day, period, pick.id, pick.defaultServings);
  };

  const filteredPickRecipes = useMemo(() => {
    const q = pickQuery.trim().toLowerCase();
    if (!q) return recipes;
    return recipes.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        COURSE_LABELS[r.course].toLowerCase().includes(q),
    );
  }, [recipes, pickQuery]);

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h2 className="font-display text-2xl font-semibold tracking-tight">Mini-semainier</h2>
          <p className="text-xs text-[var(--sk-muted)]">
            Planifiez simplement quelques repas de la semaine (sans pression) et générez toute votre
            liste de courses en un clic.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {plannedCount > 0 && (
            <>
              <button
                type="button"
                onClick={onSendWeekToShopping}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#5E8A45] hover:bg-[#4e7438] text-white text-xs font-semibold cursor-pointer"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>Envoyer les {plannedCount} repas aux courses</span>
              </button>
              <button
                type="button"
                onClick={onClearWeek}
                className="px-3 py-2 rounded-lg border border-[var(--sk-border)] text-xs text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
              >
                Vider
              </button>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-7 gap-3">
        {DAYS_LIST.map((day) => {
          const daySlot = weekPlan[day.id] ?? {};
          const midiRec = daySlot.midi ? recipes.find((r) => r.id === daySlot.midi?.recipeId) : null;
          const soirRec = daySlot.soir ? recipes.find((r) => r.id === daySlot.soir?.recipeId) : null;
          const dayKcal = (midiRec?.nutrition.kcal ?? 0) + (soirRec?.nutrition.kcal ?? 0);

          return (
            <div
              key={day.id}
              className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-3 flex flex-col gap-3"
            >
              <div className="flex items-baseline justify-between border-b border-[var(--sk-border)] pb-2">
                <span className="text-sm font-semibold">{day.label}</span>
                {dayKcal > 0 && (
                  <span className="text-[10px] font-mono-tabular text-[var(--sk-muted)]">
                    ~{dayKcal} kcal
                  </span>
                )}
              </div>

              {(['midi', 'soir'] as MealPeriod[]).map((period) => {
                const entry = daySlot[period];
                const rec = entry ? recipes.find((r) => r.id === entry.recipeId) : null;
                return (
                  <div key={period} className="space-y-1.5">
                    <span className="text-[11px] font-medium text-[var(--sk-muted)] capitalize block">
                      {period}
                    </span>

                    {rec ? (
                      <div className="rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]/70 overflow-hidden group">
                        <button
                          type="button"
                          onClick={() => onOpenRecipe(rec)}
                          className="w-full text-left cursor-pointer"
                        >
                          <img
                            src={getRecipePhoto(rec)}
                            alt={rec.title}
                            className="w-full h-16 object-cover"
                          />
                          <div className="p-2 space-y-0.5">
                            <p className="text-xs font-semibold leading-snug line-clamp-2 group-hover:text-[#C2593F]">
                              {rec.title}
                            </p>
                            <p className="text-[10px] font-mono-tabular text-[var(--sk-muted)]">
                              {entry?.servings ?? rec.defaultServings} pers. · {rec.prepMin + rec.cookMin} min
                            </p>
                          </div>
                        </button>
                        <div className="px-2 pb-1.5 flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => onSetMeal(day.id, period, null)}
                            aria-label="Retirer ce repas"
                            className="text-[10px] text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
                          >
                            Retirer
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setPickQuery('');
                            setPickingSlot({ day: day.id, period });
                          }}
                          className="flex-1 py-2.5 px-2 rounded-lg border border-dashed border-[var(--sk-border-strong)] hover:border-[#5E8A45] hover:text-[#5E8A45] text-[11px] font-medium text-[var(--sk-muted)] flex items-center justify-center gap-1 cursor-pointer transition-colors"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Choisir</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => surpriseFill(day.id, period)}
                          title="Idée surprise"
                          aria-label={`Idée surprise pour ${day.label} ${period}`}
                          className="w-8 h-[38px] rounded-lg border border-dashed border-[var(--sk-border-strong)] hover:border-[#C2593F] hover:text-[#C2593F] text-[var(--sk-muted)] flex items-center justify-center cursor-pointer transition-colors"
                        >
                          <Dices className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      {/* Picker Modal */}
      {pickingSlot && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setPickingSlot(null)}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-lg w-full max-h-[80vh] rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-[var(--sk-border)] flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">
                Choisir un repas ·{' '}
                {DAYS_LIST.find((d) => d.id === pickingSlot.day)?.label} ({pickingSlot.period})
              </h3>
              <button
                type="button"
                onClick={() => setPickingSlot(null)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 border-b border-[var(--sk-border)]">
              <input
                type="search"
                value={pickQuery}
                onChange={(e) => setPickQuery(e.target.value)}
                placeholder="Rechercher une recette…"
                className="w-full h-9 px-3 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-[var(--sk-border)]">
              {filteredPickRecipes.map((rec) => (
                <button
                  key={rec.id}
                  type="button"
                  onClick={() => {
                    onSetMeal(pickingSlot.day, pickingSlot.period, rec.id, rec.defaultServings);
                    setPickingSlot(null);
                  }}
                  className="w-full px-4 py-2.5 flex items-center gap-3 hover:bg-[var(--sk-surface-muted)]/60 text-left cursor-pointer"
                >
                  <img
                    src={getRecipePhoto(rec)}
                    alt={rec.title}
                    className="w-12 h-9 rounded-md object-cover shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold truncate">{rec.title}</p>
                    <p className="text-[11px] text-[var(--sk-muted)] font-mono-tabular">
                      {COURSE_LABELS[rec.course]} · {rec.prepMin + rec.cookMin} min ·{' '}
                      {rec.nutrition.kcal} kcal
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
   3. LISTE DE COURSES VIEW
   ============================================================================ */
interface ShoppingViewProps {
  items: ShoppingItem[];
  onToggleItem: (id: string) => void;
  onRemoveItem: (id: string) => void;
  onAddManual: (name: string, aisle: AisleId) => void;
  onClearChecked: () => void;
  onClearAll: () => void;
  onNotify: (msg: string) => void;
}

export function ShoppingView({
  items,
  onToggleItem,
  onRemoveItem,
  onAddManual,
  onClearChecked,
  onClearAll,
  onNotify,
}: ShoppingViewProps) {
  const [manualName, setManualName] = useState('');
  const [manualAisle, setManualAisle] = useState<AisleId>('fruits_legumes');

  const grouped = useMemo(() => {
    const order: AisleId[] = [
      'fruits_legumes',
      'frais',
      'boulangerie',
      'epicerie',
      'epices',
      'autres',
    ];
    return order
      .map((aisle) => ({
        aisle,
        label: AISLE_LABELS[aisle],
        items: items.filter((i) => i.aisle === aisle),
      }))
      .filter((g) => g.items.length > 0);
  }, [items]);

  const checkedCount = items.filter((i) => i.checked).length;

  const handleCopy = async () => {
    const lines = grouped.flatMap((g) => [
      `— ${g.label} —`,
      ...g.items
        .filter((i) => !i.checked)
        .map((i) => {
          const qty = formatQuantity(i.quantity, i.unit);
          return `• ${qty ? `${qty} ` : ''}${i.name}`;
        }),
    ]);
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      onNotify('Liste de courses copiée dans le presse-papiers !');
    } catch {
      onNotify('Impossible de copier automatiquement sur ce navigateur.');
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h2 className="font-display text-2xl font-semibold tracking-tight">Liste de courses</h2>
          <p className="text-xs text-[var(--sk-muted)]">
            Triée automatiquement par rayon. Les quantités identiques se cumulent toutes seules.
          </p>
        </div>

        {items.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] text-xs font-medium cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copier la liste</span>
            </button>
            {checkedCount > 0 && (
              <button
                type="button"
                onClick={onClearChecked}
                className="px-3 py-1.5 rounded-lg border border-[var(--sk-border)] text-xs font-medium text-[#5E8A45] hover:bg-[#5E8A45]/10 cursor-pointer"
              >
                Retirer les {checkedCount} cochés
              </button>
            )}
            <button
              type="button"
              onClick={onClearAll}
              className="px-3 py-1.5 rounded-lg text-xs text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
            >
              Tout vider
            </button>
          </div>
        )}
      </div>

      {/* Add Manual Item */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!manualName.trim()) return;
          onAddManual(manualName.trim(), manualAisle);
          setManualName('');
        }}
        className="flex flex-wrap sm:flex-nowrap items-center gap-2"
      >
        <input
          type="text"
          value={manualName}
          onChange={(e) => setManualName(e.target.value)}
          placeholder="Ajouter un article libre (ex. Savon, Café, Pain complet…)"
          className="flex-1 h-10 px-3.5 text-sm rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)]"
        />
        <select
          aria-label="Rayon"
          value={manualAisle}
          onChange={(e) => setManualAisle(e.target.value as AisleId)}
          className="h-10 px-3 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)]"
        >
          {(Object.keys(AISLE_LABELS) as AisleId[]).map((a) => (
            <option key={a} value={a}>
              {AISLE_LABELS[a]}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="h-10 px-4 rounded-lg bg-[#5E8A45] hover:bg-[#4e7438] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Ajouter</span>
        </button>
      </form>

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--sk-border-strong)] bg-[var(--sk-surface)] p-10 text-center space-y-2">
          <ShoppingBag className="w-7 h-7 text-[var(--sk-muted)] mx-auto" />
          <p className="text-sm font-medium">Votre liste de courses est vide.</p>
          <p className="text-xs text-[var(--sk-muted)] max-w-md mx-auto">
            Ajoutez un ingrédient individuel depuis n’importe quelle fiche recette, envoyez les
            manquants du vide-frigo ou générez la liste depuis votre mini-semainier.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {grouped.map((group) => (
            <section
              key={group.aisle}
              className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] overflow-hidden"
            >
              <div className="px-4 py-2.5 border-b border-[var(--sk-border)] bg-[var(--sk-bg)]/50 flex items-center justify-between">
                <h3 className="text-xs font-semibold text-[var(--sk-ink)]">{group.label}</h3>
                <span className="text-[11px] font-mono-tabular text-[var(--sk-muted)]">
                  {group.items.length}
                </span>
              </div>
              <ul className="divide-y divide-[var(--sk-border)]/70">
                {group.items.map((item) => {
                  const qty = formatQuantity(item.quantity, item.unit);
                  return (
                    <li
                      key={item.id}
                      className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-[var(--sk-surface-muted)]/35"
                    >
                      <button
                        type="button"
                        onClick={() => onToggleItem(item.id)}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <span
                          className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                            item.checked
                              ? 'bg-[#5E8A45] border-[#5E8A45] text-white'
                              : 'border-[var(--sk-border-strong)]'
                          }`}
                        >
                          {item.checked && <Check className="w-3 h-3" />}
                        </span>
                        <div className="min-w-0">
                          <span
                            className={`text-sm ${
                              item.checked ? 'line-through text-[var(--sk-muted)]' : ''
                            }`}
                          >
                            {qty && (
                              <strong className="font-semibold font-mono-tabular mr-1.5">
                                {qty}
                              </strong>
                            )}
                            {item.name}
                          </span>
                          {item.sourceRecipeTitle && (
                            <p className="text-[11px] text-[var(--sk-muted)] truncate">
                              Pour : {item.sourceRecipeTitle}
                            </p>
                          )}
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.id)}
                        aria-label={`Supprimer ${item.name}`}
                        className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--sk-muted)] hover:text-red-600 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

/* ============================================================================
   4. REPÈRES NUTRITION COMPLETS & BIENVEILLANTS VIEW
   ============================================================================ */
interface NutritionViewProps {
  recipes: Recipe[];
  weekPlan: WeekPlan;
  onOpenRecipe: (recipe: Recipe) => void;
}

type GuideTab = 'assiette' | 'proteines' | 'fibres' | 'lipides' | 'micros_subs';
type RecipeRankTab = 'protein' | 'fiber' | 'light' | 'energy' | 'vegan' | 'gluten_free';

const PROTEIN_TABLE = [
  { food: 'Blanc de poulet / dinde cuit', per100: '30 g', portion: '120 g → ~36 g', kind: 'Animale' },
  { food: 'Thon au naturel (en boîte)', per100: '25 g', portion: '1 petite boîte (100 g) → ~25 g', kind: 'Animale' },
  { food: 'Graines de courge / chanvre', per100: '30 g', portion: '2 c. à s. (25 g) → ~7,5 g', kind: 'Végétale' },
  { food: 'Comté / Parmesan / Emmental', per100: '28 g', portion: '30 g → ~8,5 g', kind: 'Animale' },
  { food: 'Tofu ferme (nature ou fumé)', per100: '15 g', portion: '125 g → ~19 g', kind: 'Végétale' },
  { food: 'Œufs entiers', per100: '13 g', portion: '2 œufs moyens → ~14 g', kind: 'Animale' },
  { food: 'Flocons d’avoine (secs)', per100: '13 g', portion: '60 g → ~8 g', kind: 'Végétale' },
  { food: 'Skyr / Fromage blanc', per100: '9 g', portion: '150 g → ~13,5 g', kind: 'Animale' },
  { food: 'Lentilles corail cuites', per100: '9 g', portion: '200 g cuits → ~18 g', kind: 'Végétale' },
  { food: 'Pois chiches / Haricots rouges cuits', per100: '8,5 g', portion: '200 g cuits → ~17 g', kind: 'Végétale' },
  { food: 'Quinoa cuit', per100: '4,5 g', portion: '200 g cuits → ~9 g', kind: 'Végétale' },
];

const FIBER_TABLE = [
  { food: 'Haricots rouges / Lentilles cuits', fiber: '7 à 8 g / 100 g', benefit: 'Satiété longue durée & glycémie douce' },
  { food: 'Flocons d’avoine', fiber: '10 g / 100 g', benefit: 'Fibres solubles (bêta-glucanes) très rassasiantes' },
  { food: 'Pois chiches cuits', fiber: '7 g / 100 g', benefit: 'Nourrit le microbiote, cale jusqu’au dîner' },
  { food: 'Avocat', fiber: '6,5 g / 100 g', benefit: 'Duo fibres + bons lipides ultra doux' },
  { food: 'Fruits rouges (framboises, myrtilles)', fiber: '5 à 6 g / 100 g', benefit: 'Peu sucrés, riches en antioxydants' },
  { food: 'Pain complet / au levain', fiber: '6 g / 100 g', benefit: '2× plus de fibres qu’une baguette blanche' },
  { food: 'Carottes, brocoli, épinards, pomme', fiber: '2,5 à 3,5 g / 100 g', benefit: 'Volume dans l’estomac + vitamines variées' },
];

const OILS_TABLE = [
  { oil: 'Huile d’olive vierge extra', use: 'Cuisson douce à vive + cru', note: 'Riche en oméga-9 protecteurs, très stable à la poêle et au four.' },
  { oil: 'Huile de colza / de noix', use: 'Cru uniquement (salades, fin de cuisson)', note: 'Championne des oméga-3 végétaux : fragile à haute chaleur.' },
  { oil: 'Huile de sésame toasté', use: 'En filet à la fin (wok, riz sauté)', note: 'Une cuillère suffit pour parfumer tout un plat.' },
  { oil: 'Beurre doux ou demi-sel', use: 'Cru ou feu très doux (ne pas noircir)', note: 'Source de vitamine A ; à alterner avec les huiles végétales.' },
  { oil: 'Avocat, noix, amandes, graines', use: 'À ajouter crus sur bowls & salades', note: 'Apportent du croquant et aident à absorber les vitamines A, D, E, K.' },
];

const MICRONUTRIENTS = [
  {
    name: 'Fer + Vitamine C (le duo malin)',
    sources: 'Lentilles, pois chiches, épinards, tofu, œufs + citron, poivron, persil',
    tip: 'Un simple filet de jus de citron sur des lentilles ou des pois chiches multiplie par 2 à 3 l’absorption du fer végétal !',
  },
  {
    name: 'Calcium (avec ou sans produits laitiers)',
    sources: 'Fromages affinés, yaourts, tofu préparé au calcium, amandes, brocoli, eaux calciques',
    tip: 'Si vous mangez sans lactose, vérifiez que votre boisson végétale (soja/avoine) est enrichie en calcium (~120 mg / 100 ml).',
  },
  {
    name: 'Magnésium (anti-fatigue & stress)',
    sources: 'Chocolat noir 70 %, flocons d’avoine, graines de courge, haricots rouges, banane',
    tip: 'Deux carrés de chocolat noir + une poignée de graines ou d’amandes couvrent déjà une belle part des besoins.',
  },
  {
    name: 'Oméga-3 (cerveau & inflammation)',
    sources: 'Huile de colza ou de noix à froid, noix, graines de lin/chia, poissons gras',
    tip: '1 à 2 cuillères à soupe d’huile de colza dans votre vinaigrette quotidienne suffisent pour un socle solide.',
  },
  {
    name: 'Vitamine D & Vitamine B12',
    sources: 'Soleil / poissons gras / œufs (Vit. D) · Produits animaux ou complément (B12)',
    tip: 'En alimentation 100 % végane, la vitamine B12 ne se trouve pas dans les végétaux : une supplémentation simple est indispensable.',
  },
];

const SUBSTITUTIONS = [
  {
    need: 'Sans gluten',
    swap: 'Remplacez pâtes de blé, pain et farine par : riz, quinoa, pommes de terre, galettes 100 % sarrasin, pâtes aux lentilles corail, flocons d’avoine certifiés sans gluten, sauce tamari (au lieu de soja classique).',
  },
  {
    need: 'Sans lactose',
    swap: 'Remplacez lait/crème par boisson d’avoine, soja ou lait de coco ; utilisez l’huile d’olive au lieu du beurre. Bon à savoir : les fromages affinés longtemps (Comté, Parmesan) ne contiennent presque plus de lactose.',
  },
  {
    need: 'Remplacer les œufs (végan)',
    swap: 'En mousse au chocolat : 140 ml d’aquafaba (jus de pois chiches) monté en neige = 4 blancs ! En gâteau/pancake : ½ banane écrasée ou 1 c. à s. de graines de chia moulues + 3 c. à s. d’eau = 1 œuf.',
  },
  {
    need: 'Remplacer le beurre / la crème',
    swap: 'En crumble ou gâteau : huile de coco, purée d’amande ou compote de pommes (pour alléger). En soupe ou sauce : crème de soja, avoine cuisine ou lait de coco.',
  },
];

export function NutritionView({ recipes, weekPlan, onOpenRecipe }: NutritionViewProps) {
  // 1. Personal indicative calculator state (gentle, local-only)
  const [weightKg, setWeightKg] = useState(68);
  const [activity, setActivity] = useState<'sedentaire' | 'modere' | 'actif' | 'sportif'>('modere');
  const [goal, setGoal] = useState<'equilibre' | 'satiete' | 'legerete'>('equilibre');

  // 2. Interactive test meal composer
  const entrees = useMemo(() => recipes.filter((r) => r.course === 'entree'), [recipes]);
  const plats = useMemo(() => recipes.filter((r) => r.course === 'plat'), [recipes]);
  const desserts = useMemo(() => recipes.filter((r) => r.course === 'dessert'), [recipes]);

  const [mealEntreeId, setMealEntreeId] = useState<string>(entrees[0]?.id ?? '');
  const [mealPlatId, setMealPlatId] = useState<string>(plats[0]?.id ?? '');
  const [mealDessertId, setMealDessertId] = useState<string>(desserts[0]?.id ?? '');

  // 3. Encyclopedia tab & recipe explorer tab
  const [guideTab, setGuideTab] = useState<GuideTab>('assiette');
  const [rankTab, setRankTab] = useState<RecipeRankTab>('protein');

  // Compute gentle daily references
  const dailyRef = useMemo(() => {
    const mult =
      activity === 'sedentaire'
        ? 27
        : activity === 'modere'
          ? 30
          : activity === 'actif'
            ? 33
            : 37;
    const baseKcal = Math.round((weightKg * mult) / 50) * 50;
    const kcal =
      goal === 'legerete'
        ? Math.max(1450, baseKcal - 250)
        : goal === 'satiete'
          ? baseKcal + 100
          : baseKcal;

    const proteinPerKg =
      goal === 'satiete' ? 1.4 : activity === 'sportif' ? 1.5 : activity === 'actif' ? 1.2 : 1.0;
    const protein = Math.round(weightKg * proteinPerKg);
    const fat = Math.round((kcal * 0.31) / 9);
    const carbs = Math.max(100, Math.round((kcal - protein * 4 - fat * 9) / 4));
    const fiber = kcal >= 2200 ? 30 : 25;
    const waterL = Math.round((weightKg * 0.032) * 10) / 10;

    return { kcal, protein, carbs, fat, fiber, waterL };
  }, [weightKg, activity, goal]);

  // Compute WeekPlan automatic nutrition summary
  const weekSummary = useMemo(() => {
    const plannedRecipes: Recipe[] = [];
    Object.values(weekPlan).forEach((daySlot) => {
      (['midi', 'soir'] as MealPeriod[]).forEach((p) => {
        const meal = daySlot?.[p];
        if (!meal) return;
        const found = recipes.find((r) => r.id === meal.recipeId);
        if (found) plannedRecipes.push(found);
      });
    });

    if (plannedRecipes.length === 0) return null;
    const sum = plannedRecipes.reduce(
      (acc, r) => ({
        kcal: acc.kcal + r.nutrition.kcal,
        protein: acc.protein + r.nutrition.protein,
        carbs: acc.carbs + r.nutrition.carbs,
        fat: acc.fat + r.nutrition.fat,
        fiber: acc.fiber + r.nutrition.fiber,
      }),
      { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 },
    );
    const n = plannedRecipes.length;
    const avg = {
      kcal: Math.round(sum.kcal / n),
      protein: Math.round(sum.protein / n),
      carbs: Math.round(sum.carbs / n),
      fat: Math.round(sum.fat / n),
      fiber: Math.round(sum.fiber / n),
    };

    let insight = 'Bel équilibre global sur vos repas planifiés !';
    if (avg.fiber < 5) {
      insight =
        'Astuce : glissez une entrée de crudités, une soupe ou un plat aux légumineuses (dhal, pois chiches) pour booster les fibres.';
    } else if (avg.protein < 15) {
      insight =
        'Astuce : complétez 1 ou 2 repas avec des œufs, du tofu, du thon ou des légumineuses pour une meilleure satiété.';
    } else if (avg.fiber >= 7 && avg.protein >= 18) {
      insight =
        'Excellente moyenne en protéines et en fibres : vos repas de la semaine calent durablement !';
    }

    return { count: n, avg, insight };
  }, [weekPlan, recipes]);

  // Compute interactive test meal totals
  const composedMeal = useMemo(() => {
    const selected = [
      recipes.find((r) => r.id === mealEntreeId),
      recipes.find((r) => r.id === mealPlatId),
      recipes.find((r) => r.id === mealDessertId),
    ].filter((r): r is Recipe => Boolean(r));

    const totals = selected.reduce(
      (acc, r) => ({
        kcal: acc.kcal + r.nutrition.kcal,
        protein: acc.protein + r.nutrition.protein,
        carbs: acc.carbs + r.nutrition.carbs,
        fat: acc.fat + r.nutrition.fat,
        fiber: acc.fiber + r.nutrition.fiber,
      }),
      { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 },
    );
    const totalMacroKcal = totals.protein * 4 + totals.carbs * 4 + totals.fat * 9 || 1;
    return {
      count: selected.length,
      totals,
      pctOfDay: Math.round((totals.kcal / dailyRef.kcal) * 100),
      pPct: Math.round(((totals.protein * 4) / totalMacroKcal) * 100),
      cPct: Math.round(((totals.carbs * 4) / totalMacroKcal) * 100),
      fPct: Math.round(((totals.fat * 9) / totalMacroKcal) * 100),
    };
  }, [recipes, mealEntreeId, mealPlatId, mealDessertId, dailyRef.kcal]);

  // Nutrition-ranked recipes
  const rankedRecipes = useMemo(() => {
    const list = [...recipes];
    switch (rankTab) {
      case 'protein':
        return list.sort((a, b) => b.nutrition.protein - a.nutrition.protein).slice(0, 6);
      case 'fiber':
        return list.sort((a, b) => b.nutrition.fiber - a.nutrition.fiber).slice(0, 6);
      case 'light':
        return list
          .filter((r) => r.nutrition.kcal <= 320)
          .sort((a, b) => a.nutrition.kcal - b.nutrition.kcal)
          .slice(0, 6);
      case 'energy':
        return list
          .filter((r) => r.course === 'plat')
          .sort((a, b) => b.nutrition.carbs + b.nutrition.fiber * 3 - (a.nutrition.carbs + a.nutrition.fiber * 3))
          .slice(0, 6);
      case 'vegan':
        return list
          .filter((r) => r.tags.includes('vegan'))
          .sort((a, b) => b.nutrition.protein + b.nutrition.fiber - (a.nutrition.protein + a.nutrition.fiber))
          .slice(0, 6);
      case 'gluten_free':
        return list
          .filter((r) => r.tags.includes('sans_gluten'))
          .sort((a, b) => b.nutrition.protein - a.nutrition.protein)
          .slice(0, 6);
    }
  }, [recipes, rankTab]);

  return (
    <div className="max-w-6xl mx-auto space-y-7">
      {/* Page Title */}
      <div className="space-y-1">
        <h2 className="font-display text-2xl md:text-3xl font-semibold tracking-tight">
          Repères nutrition & équilibre au quotidien
        </h2>
        <p className="text-xs text-[var(--sk-muted)] max-w-3xl leading-relaxed">
          Un guide concret, chiffré et bienveillant pour comprendre vos besoins, composer des repas
          qui tiennent au corps et adapter vos recettes (végan, sans gluten, sans lactose) sans jamais
          tomber dans la restriction.
        </p>
      </div>

      {/* =====================================================================
          SECTION 1: INTERACTIVE INDICATIVE DAILY REFERENCES CALCULATOR
         ===================================================================== */}
      <section className="rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 md:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5E8A45]">
              <Scale className="w-4 h-4" />
              <span>Mes repères journaliers estimés (100 % local)</span>
            </div>
            <p className="text-xs text-[var(--sk-muted)]">
              Ajustez votre rythme de journée pour obtenir un ordre de grandeur personnalisé (indicatif, jamais strict).
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Weight slider */}
          <div className="p-3.5 rounded-xl bg-[var(--sk-bg)] border border-[var(--sk-border)] space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold">Gabarit / poids indicatif</span>
              <span className="font-mono-tabular font-bold text-[#C2593F]">{weightKg} kg</span>
            </div>
            <input
              type="range"
              min={45}
              max={115}
              step={1}
              value={weightKg}
              onChange={(e) => setWeightKg(Number(e.target.value))}
              aria-label="Poids indicatif en kilogrammes"
              className="w-full accent-[#C2593F] cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-[var(--sk-muted)] font-mono-tabular">
              <span>45 kg</span>
              <span>70 kg</span>
              <span>115 kg</span>
            </div>
          </div>

          {/* Activity level */}
          <div className="p-3.5 rounded-xl bg-[var(--sk-bg)] border border-[var(--sk-border)] space-y-2">
            <span className="text-xs font-semibold block">Niveau d’activité</span>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { id: 'sedentaire', label: 'Plutôt assis' },
                  { id: 'modere', label: 'Modéré' },
                  { id: 'actif', label: 'Actif' },
                  { id: 'sportif', label: 'Très sportif' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setActivity(opt.id)}
                  className={`py-1.5 px-2 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                    activity === opt.id
                      ? 'border-[#5E8A45] bg-[#5E8A45] text-white'
                      : 'border-[var(--sk-border)] bg-[var(--sk-surface)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Gentle goal */}
          <div className="p-3.5 rounded-xl bg-[var(--sk-bg)] border border-[var(--sk-border)] space-y-2">
            <span className="text-xs font-semibold block">Priorité du moment</span>
            <div className="grid grid-cols-1 gap-1.5">
              {(
                [
                  { id: 'equilibre', label: 'Équilibre & énergie' },
                  { id: 'satiete', label: 'Plus de protéines & satiété' },
                  { id: 'legerete', label: 'Assiettes plus légères' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setGoal(opt.id)}
                  className={`py-1.5 px-2.5 rounded-lg border text-[11px] font-medium text-left cursor-pointer transition-colors ${
                    goal === opt.id
                      ? 'border-[#C2593F] bg-[#C2593F] text-white'
                      : 'border-[var(--sk-border)] bg-[var(--sk-surface)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 6 Clear Daily Metric Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="p-3.5 rounded-xl bg-[#C2593F]/8 border border-[#C2593F]/25 space-y-0.5">
            <p className="text-[11px] text-[var(--sk-muted)] flex items-center gap-1">
              <Flame className="w-3.5 h-3.5 text-[#C2593F]" />
              <span>Énergie / jour</span>
            </p>
            <p className="font-mono-tabular text-lg font-bold text-[#C2593F]">~{dailyRef.kcal} kcal</p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#5E8A45]/8 border border-[#5E8A45]/25 space-y-0.5">
            <p className="text-[11px] text-[var(--sk-muted)]">Protéines</p>
            <p className="font-mono-tabular text-lg font-bold text-[#476c32] dark:text-[#96c47b]">
              ~{dailyRef.protein} g
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#C88A2E]/8 border border-[#C88A2E]/25 space-y-0.5">
            <p className="text-[11px] text-[var(--sk-muted)]">Glucides</p>
            <p className="font-mono-tabular text-lg font-bold text-[#9a6719] dark:text-[#e5b563]">
              ~{dailyRef.carbs} g
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#8C6A4A]/8 border border-[#8C6A4A]/25 space-y-0.5">
            <p className="text-[11px] text-[var(--sk-muted)]">Bons lipides</p>
            <p className="font-mono-tabular text-lg font-bold text-[#7c5c3d] dark:text-[#d2ad89]">
              ~{dailyRef.fat} g
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#3E7A67]/8 border border-[#3E7A67]/25 space-y-0.5">
            <p className="text-[11px] text-[var(--sk-muted)] flex items-center gap-1">
              <Leaf className="w-3.5 h-3.5 text-[#3E7A67]" />
              <span>Fibres</span>
            </p>
            <p className="font-mono-tabular text-lg font-bold text-[#3E7A67] dark:text-[#7bc2ab]">
              {dailyRef.fiber}–30 g
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-sky-500/8 border border-sky-500/25 space-y-0.5">
            <p className="text-[11px] text-[var(--sk-muted)] flex items-center gap-1">
              <Droplets className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              <span>Hydratation</span>
            </p>
            <p className="font-mono-tabular text-lg font-bold text-sky-700 dark:text-sky-300">
              ~{dailyRef.waterL} L
            </p>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 2: MEAL COMPOSER SIMULATOR + WEEK PLAN NUTRITION SUMMARY
         ===================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Interactive Meal Composer */}
        <section className="lg:col-span-7 rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-4">
          <div className="space-y-0.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C2593F]">
              <Utensils className="w-4 h-4" />
              <span>Simulateur d’un repas complet</span>
            </div>
            <p className="text-xs text-[var(--sk-muted)]">
              Associez une entrée, un plat et un dessert du carnet pour visualiser instantanément
              l’équilibre du repas.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-[var(--sk-muted)]">Entrée</label>
              <select
                aria-label="Choisir une entrée"
                value={mealEntreeId}
                onChange={(e) => setMealEntreeId(e.target.value)}
                className="w-full h-9 px-2.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              >
                <option value="">Aucune entrée</option>
                {entrees.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title} ({r.nutrition.kcal} kcal)
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-[var(--sk-muted)]">Plat</label>
              <select
                aria-label="Choisir un plat"
                value={mealPlatId}
                onChange={(e) => setMealPlatId(e.target.value)}
                className="w-full h-9 px-2.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              >
                <option value="">Aucun plat</option>
                {plats.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title} ({r.nutrition.kcal} kcal)
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-[var(--sk-muted)]">Dessert</label>
              <select
                aria-label="Choisir un dessert"
                value={mealDessertId}
                onChange={(e) => setMealDessertId(e.target.value)}
                className="w-full h-9 px-2.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              >
                <option value="">Aucun dessert</option>
                {desserts.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title} ({r.nutrition.kcal} kcal)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[var(--sk-bg)] border border-[var(--sk-border)] space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-sm font-semibold font-mono-tabular">
                Total du repas : <span className="text-[#C2593F]">{composedMeal.totals.kcal} kcal</span>
              </p>
              <p className="text-xs text-[var(--sk-muted)] font-mono-tabular">
                ≈ {composedMeal.pctOfDay} % de votre repère journalier ({dailyRef.kcal} kcal)
              </p>
            </div>

            {/* Visual Macro Energy Distribution Bar */}
            <div className="h-2.5 rounded-full overflow-hidden flex bg-[var(--sk-surface-muted)]">
              <div
                style={{ width: `${composedMeal.pPct}%` }}
                className="bg-[#5E8A45] h-full"
                title={`Protéines : ${composedMeal.pPct}%`}
              />
              <div
                style={{ width: `${composedMeal.cPct}%` }}
                className="bg-[#C88A2E] h-full"
                title={`Glucides : ${composedMeal.cPct}%`}
              />
              <div
                style={{ width: `${composedMeal.fPct}%` }}
                className="bg-[#8C6A4A] h-full"
                title={`Lipides : ${composedMeal.fPct}%`}
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono-tabular">
              <div>
                <span className="text-[var(--sk-muted)] block text-[11px]">Protéines</span>
                <strong className="text-[#476c32] dark:text-[#96c47b]">
                  {composedMeal.totals.protein} g ({composedMeal.pPct} %)
                </strong>
              </div>
              <div>
                <span className="text-[var(--sk-muted)] block text-[11px]">Glucides</span>
                <strong className="text-[#9a6719] dark:text-[#e5b563]">
                  {composedMeal.totals.carbs} g ({composedMeal.cPct} %)
                </strong>
              </div>
              <div>
                <span className="text-[var(--sk-muted)] block text-[11px]">Lipides</span>
                <strong className="text-[#7c5c3d] dark:text-[#d2ad89]">
                  {composedMeal.totals.fat} g ({composedMeal.fPct} %)
                </strong>
              </div>
              <div>
                <span className="text-[var(--sk-muted)] block text-[11px]">Fibres</span>
                <strong className="text-[#3E7A67] dark:text-[#7bc2ab]">
                  {composedMeal.totals.fiber} g / {dailyRef.fiber} g
                </strong>
              </div>
            </div>
          </div>
        </section>

        {/* WeekPlan Automatic Nutrition Summary */}
        <section className="lg:col-span-5 rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5E8A45]">
              <Sparkles className="w-4 h-4" />
              <span>Bilan de mon mini-semainier</span>
            </div>

            {weekSummary ? (
              <>
                <p className="text-xs text-[var(--sk-muted)]">
                  Moyenne par repas sur les <strong>{weekSummary.count}</strong> repas actuellement
                  planifiés :
                </p>
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <div className="p-3 rounded-lg bg-[var(--sk-bg)] border border-[var(--sk-border)]">
                    <span className="text-[11px] text-[var(--sk-muted)] block">Moy. énergie</span>
                    <span className="font-mono-tabular text-base font-bold text-[#C2593F]">
                      {weekSummary.avg.kcal} kcal
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-[var(--sk-bg)] border border-[var(--sk-border)]">
                    <span className="text-[11px] text-[var(--sk-muted)] block">Moy. protéines</span>
                    <span className="font-mono-tabular text-base font-bold text-[#5E8A45]">
                      {weekSummary.avg.protein} g
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-[var(--sk-bg)] border border-[var(--sk-border)]">
                    <span className="text-[11px] text-[var(--sk-muted)] block">Moy. glucides</span>
                    <span className="font-mono-tabular text-base font-bold">
                      {weekSummary.avg.carbs} g
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-[var(--sk-bg)] border border-[var(--sk-border)]">
                    <span className="text-[11px] text-[var(--sk-muted)] block">Moy. fibres</span>
                    <span className="font-mono-tabular text-base font-bold text-[#3E7A67]">
                      {weekSummary.avg.fiber} g
                    </span>
                  </div>
                </div>
              </>
            ) : (
              <div className="p-4 rounded-xl border border-dashed border-[var(--sk-border-strong)] bg-[var(--sk-bg)]/50 text-xs text-[var(--sk-muted)] leading-relaxed">
                Aucun repas n’est encore placé dans votre <strong>Mini-semainier</strong>. Dès que
                vous y glissez quelques idées de la semaine, Mijote calcule automatiquement la moyenne
                nutritionnelle de vos repas ici.
              </div>
            )}
          </div>

          <div className="p-3.5 rounded-xl bg-[#5E8A45]/10 border border-[#5E8A45]/25 text-xs leading-relaxed">
            <span className="font-semibold text-[#476c32] dark:text-[#96c47b] block mb-0.5">
              {weekSummary ? 'Conseil sur votre semaine' : 'Bon à savoir'}
            </span>
            {weekSummary
              ? weekSummary.insight
              : 'L’équilibre alimentaire ne se joue jamais sur un seul repas, mais tranquillement sur 5 à 7 jours.'}
          </div>
        </section>
      </div>

      {/* =====================================================================
          SECTION 3: RICH 5-TAB NUTRITION ENCYCLOPEDIA & PRACTICAL TABLES
         ===================================================================== */}
      <section className="rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] overflow-hidden">
        <div className="px-5 pt-5 pb-3 border-b border-[var(--sk-border)] space-y-3">
          <h3 className="font-display text-lg font-semibold">
            Guide pratique : comprendre les aliments sans prise de tête
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'assiette', label: 'L’assiette & les portions' },
                { id: 'proteines', label: 'Protéines faciles' },
                { id: 'fibres', label: 'Fibres & satiété' },
                { id: 'lipides', label: 'Bons gras & huiles' },
                { id: 'micros_subs', label: 'Vitamines, minéraux & substitutions' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setGuideTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                  guideTab === tab.id
                    ? 'border-[#5E8A45] bg-[#5E8A45] text-white'
                    : 'border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="p-5 md:p-6">
          {guideTab === 'assiette' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl bg-[#5E8A45]/10 border border-[#5E8A45]/25 space-y-1.5">
                  <p className="text-xs font-mono-tabular font-bold text-[#476c32] dark:text-[#96c47b]">
                    ½ assiette · Fibres & vitamines
                  </p>
                  <h4 className="text-sm font-semibold">Légumes crus, poêlés ou en velouté</h4>
                  <p className="text-xs text-[var(--sk-muted)] leading-relaxed">
                    Ils apportent eau, volume, potassium et antioxydants. Zéro corvée : tomates
                    cerises, pousses d’épinards lavées, carottes râpées ou légumes surgelés nature.
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-[#C2593F]/10 border border-[#C2593F]/25 space-y-1.5">
                  <p className="text-xs font-mono-tabular font-bold text-[#C2593F]">
                    ¼ assiette · Satiété durable
                  </p>
                  <h4 className="text-sm font-semibold">Protéines animales ou végétales</h4>
                  <p className="text-xs text-[var(--sk-muted)] leading-relaxed">
                    2 œufs, 1 boîte de thon, tofu, lentilles corail, pois chiches ou fromage : elles
                    stabilisent la glycémie et évitent le coup de barre deux heures plus tard.
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-[#C88A2E]/10 border border-[#C88A2E]/25 space-y-1.5">
                  <p className="text-xs font-mono-tabular font-bold text-[#9a6719] dark:text-[#e5b563]">
                    ¼ assiette · Énergie douce
                  </p>
                  <h4 className="text-sm font-semibold">Féculents + 1 filet de bon gras</h4>
                  <p className="text-xs text-[var(--sk-muted)] leading-relaxed">
                    Riz, pâtes al dente, pommes de terre, quinoa, sarrasin ou bon pain + 1 c. à s.
                    d’huile d’olive/colza ou ½ avocat.
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[var(--sk-bg)] border border-[var(--sk-border)] space-y-2.5">
                <h4 className="text-xs font-semibold">
                  Mesurer ses portions sans balance (la méthode de la main)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div>
                    <strong className="block text-[#C2593F]">1 paume de main</strong>
                    <span className="text-[var(--sk-muted)]">
                      Portion de protéines (tofu, poisson, viande, ou 2 œufs / 1 bol de lentilles).
                    </span>
                  </div>
                  <div>
                    <strong className="block text-[#5E8A45]">2 mains en coupe</strong>
                    <span className="text-[var(--sk-muted)]">
                      Portion de légumes cuits ou crudités à chaque repas principal.
                    </span>
                  </div>
                  <div>
                    <strong className="block text-[#C88A2E]">1 poing fermé</strong>
                    <span className="text-[var(--sk-muted)]">
                      Portion de féculents cuits (riz, pâtes, quinoa, pommes de terre).
                    </span>
                  </div>
                  <div>
                    <strong className="block text-[#8C6A4A]">1 pouce</strong>
                    <span className="text-[var(--sk-muted)]">
                      Portion de bons lipides (1 c. à s. d’huile, une poignée de noix ou 30 g de fromage).
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {guideTab === 'proteines' && (
            <div className="space-y-4">
              <p className="text-xs text-[var(--sk-muted)] leading-relaxed">
                Repères rapides des meilleures sources du quotidien. <strong>Astuce végétale :</strong>{' '}
                associer sur la journée une céréale (riz, pain, avoine) et une légumineuse
                (lentilles, pois chiches, haricots rouges) fournit tous les acides aminés essentiels.
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--sk-border)] text-left text-[var(--sk-muted)]">
                      <th className="py-2 pr-3 font-semibold">Aliment</th>
                      <th className="py-2 px-3 font-semibold">Pour 100 g</th>
                      <th className="py-2 px-3 font-semibold">Portion pratique</th>
                      <th className="py-2 pl-3 font-semibold">Origine</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--sk-border)]/70">
                    {PROTEIN_TABLE.map((row) => (
                      <tr key={row.food}>
                        <td className="py-2.5 pr-3 font-medium">{row.food}</td>
                        <td className="py-2.5 px-3 font-mono-tabular font-semibold text-[#5E8A45]">
                          {row.per100}
                        </td>
                        <td className="py-2.5 px-3 font-mono-tabular text-[var(--sk-muted)]">
                          {row.portion}
                        </td>
                        <td className="py-2.5 pl-3 text-[var(--sk-muted)]">{row.kind}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {guideTab === 'fibres' && (
            <div className="space-y-4">
              <p className="text-xs text-[var(--sk-muted)] leading-relaxed">
                En moyenne, nous consommons 17–20 g de fibres par jour alors que le repère confort est
                autour de <strong>25 à 30 g/jour</strong>. Les fibres ralentissent la digestion des
                glucides, nourrissent le microbiote et réduisent naturellement les fringales.
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--sk-border)] text-left text-[var(--sk-muted)]">
                      <th className="py-2 pr-3 font-semibold">Source de fibres</th>
                      <th className="py-2 px-3 font-semibold">Teneur moyenne</th>
                      <th className="py-2 pl-3 font-semibold">Atout concret</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--sk-border)]/70">
                    {FIBER_TABLE.map((row) => (
                      <tr key={row.food}>
                        <td className="py-2.5 pr-3 font-medium">{row.food}</td>
                        <td className="py-2.5 px-3 font-mono-tabular font-semibold text-[#3E7A67]">
                          {row.fiber}
                        </td>
                        <td className="py-2.5 pl-3 text-[var(--sk-muted)]">{row.benefit}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="p-3.5 rounded-xl bg-[#3E7A67]/10 border border-[#3E7A67]/25 text-xs leading-relaxed">
                <strong>4 réflexes faciles :</strong> gardez la peau du potimarron et des courgettes
                bio, privilégiez les pâtes al dente, ajoutez 2 c. à s. de pois chiches ou graines dans
                vos salades, et mangez vos fruits entiers plutôt qu’en jus.
              </div>
            </div>
          )}

          {guideTab === 'lipides' && (
            <div className="space-y-4">
              <p className="text-xs text-[var(--sk-muted)] leading-relaxed">
                Les lipides sont indispensables (cerveau, hormones, absorption des vitamines). Le vrai
                secret n’est pas de les supprimer, mais de choisir le bon corps gras selon la
                température.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {OILS_TABLE.map((row) => (
                  <div
                    key={row.oil}
                    className="p-4 rounded-xl bg-[var(--sk-bg)] border border-[var(--sk-border)] space-y-1"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <h4 className="text-xs font-semibold">{row.oil}</h4>
                      <span className="text-[11px] font-medium text-[#C2593F]">{row.use}</span>
                    </div>
                    <p className="text-xs text-[var(--sk-muted)] leading-relaxed">{row.note}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {guideTab === 'micros_subs' && (
            <div className="space-y-6">
              <div className="space-y-3">
                <h4 className="text-xs font-semibold text-[#5E8A45]">
                  Vitamines & minéraux clés du quotidien
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {MICRONUTRIENTS.map((m) => (
                    <div
                      key={m.name}
                      className="p-4 rounded-xl bg-[var(--sk-bg)] border border-[var(--sk-border)] space-y-1.5"
                    >
                      <h5 className="text-xs font-semibold">{m.name}</h5>
                      <p className="text-[11px] text-[#5E8A45] font-medium">Sources : {m.sources}</p>
                      <p className="text-xs text-[var(--sk-muted)] leading-relaxed">{m.tip}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-3 pt-3 border-t border-[var(--sk-border)]">
                <h4 className="text-xs font-semibold text-[#C2593F]">
                  Substitutions malines (sans gluten, sans lactose, végan)
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {SUBSTITUTIONS.map((s) => (
                    <div
                      key={s.need}
                      className="p-4 rounded-xl bg-[var(--sk-bg)] border border-[var(--sk-border)] space-y-1"
                    >
                      <h5 className="text-xs font-semibold">{s.need}</h5>
                      <p className="text-xs text-[var(--sk-muted)] leading-relaxed">{s.swap}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* =====================================================================
          SECTION 4: EXPLORE RECIPES BY NUTRITIONAL PROFILE
         ===================================================================== */}
      <section className="rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 md:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1.5 text-sm font-semibold">
            <ChefHat className="w-4 h-4 text-[#5E8A45]" />
            <span>Explorer vos recettes par profil nutritionnel</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'protein', label: '+ Protéinées' },
                { id: 'fiber', label: '+ Riches en fibres' },
                { id: 'light', label: 'Légères (< 320 kcal)' },
                { id: 'energy', label: 'Énergie durable' },
                { id: 'vegan', label: '100 % Végan' },
                { id: 'gluten_free', label: 'Sans gluten' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRankTab(tab.id)}
                className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                  rankTab === tab.id
                    ? 'border-[#C2593F] bg-[#C2593F] text-white'
                    : 'border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {rankedRecipes.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => onOpenRecipe(r)}
              className="p-3 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-bg)]/60 hover:border-[var(--sk-border-strong)] flex items-center gap-3 text-left group cursor-pointer transition-colors"
            >
              <img
                src={getRecipePhoto(r)}
                alt={r.title}
                className="w-16 h-14 rounded-lg object-cover shrink-0"
              />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-xs font-semibold truncate group-hover:text-[#C2593F]">
                  {r.title}
                </p>
                <p className="text-[11px] font-mono-tabular text-[var(--sk-muted)]">
                  {r.nutrition.kcal} kcal · {r.prepMin + r.cookMin} min
                </p>
                <p className="text-[11px] font-mono-tabular text-[var(--sk-ink)]/85">
                  <span className="text-[#5E8A45] font-semibold">{r.nutrition.protein}g P</span> ·{' '}
                  {r.nutrition.carbs}g G · {r.nutrition.fat}g L ·{' '}
                  <span className="text-[#3E7A67] font-semibold">{r.nutrition.fiber}g fib.</span>
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
