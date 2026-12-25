import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Clock,
  Heart,
  Pause,
  Play,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { useSuite } from '../../components/SuiteContext';
import { getAppById } from '../../core/registry';
import { CookModeView } from './CookModeView';
import { getRecipePhoto } from './media';
import { FridgeView, NutritionView, PlannerView, ShoppingView } from './MijoteSections';
import { RecipeDetailView } from './RecipeDetailView';
import { RecipeEditorModal } from './RecipeEditorModal';
import { BUILTIN_RECIPES } from './recipesData';
import {
  DEFAULT_MIJOTE_DATA,
  EMPTY_WEEK_PLAN,
  formatTimerSeconds,
  loadMijoteData,
  mergeShoppingItems,
  playTimerChime,
  saveMijoteData,
  scaleQuantity,
} from './storage';
import {
  COURSE_LABELS,
  TAG_LABELS,
  type ActiveTimer,
  type AisleId,
  type CourseCategory,
  type DayId,
  type Ingredient,
  type MealPeriod,
  type MijoteData,
  type Recipe,
  type RecipeTag,
} from './types';

const FILTER_TAGS: RecipeTag[] = [
  'express',
  'sans_cuisson',
  'vegetarien',
  'vegan',
  'sans_gluten',
  'sans_lactose',
  'budget',
  'comfort',
];

export default function MijoteApp() {
  const app = getAppById('mijote');
  const { activeSectionId, setActiveSectionId, recordRecent, notify } = useSuite();

  const [data, setData] = useState<MijoteData>(DEFAULT_MIJOTE_DATA);
  const [loaded, setLoaded] = useState(false);

  // Catalog filter state
  const [search, setSearch] = useState('');
  const [courseFilter, setCourseFilter] = useState<CourseCategory | 'all'>('all');
  const [activeTags, setActiveTags] = useState<RecipeTag[]>([]);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [onlyCustom, setOnlyCustom] = useState(false);

  // Active recipe detail / cook mode / editor
  const [selectedRecipeId, setSelectedRecipeId] = useState<string | null>(null);
  const [cookModeState, setCookModeState] = useState<{ recipe: Recipe; servings: number } | null>(
    null,
  );
  const [editorState, setEditorState] = useState<{ open: boolean; editing: Recipe | null }>({
    open: false,
    editing: null,
  });

  // Persistent multi-timers across Mijote
  const [timers, setTimers] = useState<ActiveTimer[]>([]);

  const section = activeSectionId || 'recipes';

  useEffect(() => {
    let active = true;
    void loadMijoteData().then((saved) => {
      if (!active) return;
      setData(saved);
      setLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!loaded) return;
    void saveMijoteData(data);
  }, [data, loaded]);

  // Countdown tick for all running kitchen timers
  useEffect(() => {
    if (timers.every((t) => !t.running || t.finished)) return;
    const interval = window.setInterval(() => {
      let chimeTriggered = false;
      setTimers((prev) =>
        prev.map((t) => {
          if (!t.running || t.finished) return t;
          if (t.remainingSec <= 1) {
            chimeTriggered = true;
            return { ...t, remainingSec: 0, running: false, finished: true };
          }
          return { ...t, remainingSec: t.remainingSec - 1 };
        }),
      );
      if (chimeTriggered) {
        playTimerChime();
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [timers]);

  const allRecipes = useMemo(
    () => [...data.customRecipes, ...BUILTIN_RECIPES],
    [data.customRecipes],
  );

  const selectedRecipe = useMemo(
    () => (selectedRecipeId ? allRecipes.find((r) => r.id === selectedRecipeId) ?? null : null),
    [allRecipes, selectedRecipeId],
  );

  const filteredRecipes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allRecipes.filter((rec) => {
      if (courseFilter !== 'all' && rec.course !== courseFilter) return false;
      if (onlyFavorites && !data.favoriteIds.includes(rec.id)) return false;
      if (onlyCustom && !rec.isCustom) return false;
      if (activeTags.length > 0 && !activeTags.every((t) => rec.tags.includes(t))) return false;
      if (!q) return true;
      return (
        rec.title.toLowerCase().includes(q) ||
        rec.subtitle.toLowerCase().includes(q) ||
        rec.ingredients.some((i) => i.name.toLowerCase().includes(q))
      );
    });
  }, [allRecipes, courseFilter, onlyFavorites, onlyCustom, activeTags, search, data.favoriteIds]);

  const openRecipe = (recipe: Recipe) => {
    setSelectedRecipeId(recipe.id);
    setActiveSectionId('recipes');
    void recordRecent({
      id: `mijote-${recipe.id}`,
      appId: 'mijote',
      title: recipe.title,
      subtitle: `${COURSE_LABELS[recipe.course]} · ${recipe.prepMin + recipe.cookMin} min`,
    });
  };

  const toggleFavorite = (recipeId: string) => {
    setData((prev) => {
      const exists = prev.favoriteIds.includes(recipeId);
      return {
        ...prev,
        favoriteIds: exists
          ? prev.favoriteIds.filter((id) => id !== recipeId)
          : [...prev.favoriteIds, recipeId],
      };
    });
  };

  const addIngredientsToShopping = (
    items: Array<{ ingredient: Ingredient; scaledQty: number | null }>,
    recipeTitle: string,
  ) => {
    setData((prev) => ({
      ...prev,
      shoppingList: mergeShoppingItems(
        prev.shoppingList,
        items.map(({ ingredient, scaledQty }) => ({
          name: ingredient.name,
          quantity: scaledQty,
          unit: ingredient.unit,
          aisle: ingredient.aisle,
          sourceRecipeTitle: recipeTitle,
        })),
      ),
    }));
    notify(
      items.length === 1
        ? `« ${items[0].ingredient.name} » ajouté à la liste de courses.`
        : `${items.length} ingrédients ajoutés à la liste de courses.`,
      'success',
    );
  };

  const startTimer = (label: string, minutes: number) => {
    const secs = Math.max(10, Math.round(minutes * 60));
    const newTimer: ActiveTimer = {
      id: `tm-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      label,
      totalSec: secs,
      remainingSec: secs,
      running: true,
      finished: false,
    };
    setTimers((prev) => [...prev, newTimer]);
    notify(`Minuteur lancé : ${label} (${minutes} min).`, 'info');
  };

  const toggleTimer = (id: string) => {
    setTimers((prev) => prev.map((t) => (t.id === id ? { ...t, running: !t.running } : t)));
  };

  const removeTimer = (id: string) => {
    setTimers((prev) => prev.filter((t) => t.id !== id));
  };

  const setPlannedMeal = (
    day: DayId,
    period: MealPeriod,
    recipeId: string | null,
    servings?: number,
  ) => {
    setData((prev) => {
      const nextDay = { ...(prev.weekPlan[day] ?? {}) };
      if (!recipeId) {
        delete nextDay[period];
      } else {
        nextDay[period] = { recipeId, servings: servings ?? 2 };
      }
      return {
        ...prev,
        weekPlan: { ...prev.weekPlan, [day]: nextDay },
      };
    });
  };

  const sendWeekToShopping = () => {
    const incoming: Array<Omit<MijoteData['shoppingList'][number], 'id' | 'checked'>> = [];
    Object.values(data.weekPlan).forEach((daySlot) => {
      (['midi', 'soir'] as MealPeriod[]).forEach((p) => {
        const meal = daySlot?.[p];
        if (!meal) return;
        const rec = allRecipes.find((r) => r.id === meal.recipeId);
        if (!rec) return;
        rec.ingredients.forEach((ing) => {
          incoming.push({
            name: ing.name,
            quantity: scaleQuantity(ing.quantity, rec.defaultServings, meal.servings),
            unit: ing.unit,
            aisle: ing.aisle,
            sourceRecipeTitle: rec.title,
          });
        });
      });
    });

    if (incoming.length === 0) return;
    setData((prev) => ({
      ...prev,
      shoppingList: mergeShoppingItems(prev.shoppingList, incoming),
    }));
    setActiveSectionId('shopping');
    notify('Ingrédients du mini-semainier ajoutés et fusionnés dans votre liste de courses.', 'success');
  };

  const handleSaveCustomRecipe = (recipe: Recipe) => {
    setData((prev) => {
      const exists = prev.customRecipes.some((r) => r.id === recipe.id);
      return {
        ...prev,
        customRecipes: exists
          ? prev.customRecipes.map((r) => (r.id === recipe.id ? recipe : r))
          : [recipe, ...prev.customRecipes],
      };
    });
    setEditorState({ open: false, editing: null });
    openRecipe(recipe);
    notify(`Recette « ${recipe.title} » enregistrée dans votre carnet.`, 'success');
  };

  const handleDeleteCustomRecipe = (recipeId: string) => {
    setData((prev) => ({
      ...prev,
      customRecipes: prev.customRecipes.filter((r) => r.id !== recipeId),
      favoriteIds: prev.favoriteIds.filter((id) => id !== recipeId),
    }));
    setSelectedRecipeId(null);
    notify('Recette personnelle supprimée.', 'info');
  };

  const shoppingPendingCount = data.shoppingList.filter((i) => !i.checked).length;

  return (
    <AppShell
      app={app}
      onNewAction={() => setEditorState({ open: true, editing: null })}
      newLabel="Ajouter ma recette"
      statusLine={
        <>
          <span>
            {allRecipes.length} recettes locales ({data.customRecipes.length} perso) ·{' '}
            {shoppingPendingCount} article{shoppingPendingCount > 1 ? 's' : ''} en courses
          </span>
          <span>100 % hors-ligne · Carnet & courses locaux</span>
        </>
      }
    >
      {/* Persistent Floating Kitchen Timers Bar (visible across all Mijote tabs!) */}
      {timers.length > 0 && !cookModeState && (
        <div className="max-w-6xl mx-auto mb-5 flex flex-wrap items-center gap-2 p-3 rounded-xl border border-[#C2593F]/35 bg-[#C2593F]/8">
          <span className="text-xs font-semibold text-[#C2593F] mr-1 inline-flex items-center gap-1.5">
            <Bell className="w-3.5 h-3.5" />
            <span>Minuteurs actifs :</span>
          </span>
          {timers.map((t) => (
            <div
              key={t.id}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium ${
                t.finished
                  ? 'border-[#C2593F] bg-[#C2593F] text-white'
                  : 'border-[var(--sk-border)] bg-[var(--sk-surface)] text-[var(--sk-ink)]'
              }`}
            >
              <span className="max-w-[140px] truncate">{t.label}</span>
              <span className="font-mono-tabular font-bold">
                {t.finished ? 'Terminé !' : formatTimerSeconds(t.remainingSec)}
              </span>
              {!t.finished && (
                <button
                  type="button"
                  onClick={() => toggleTimer(t.id)}
                  aria-label={t.running ? 'Pause' : 'Reprendre'}
                  className="hover:text-[#C2593F] cursor-pointer"
                >
                  {t.running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                </button>
              )}
              <button
                type="button"
                onClick={() => removeTimer(t.id)}
                aria-label="Retirer le minuteur"
                className="hover:opacity-75 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Active Section Content */}
      {section === 'fridge' ? (
        <FridgeView
          recipes={allRecipes}
          selectedKeys={data.fridgeKeys}
          onToggleKey={(key) =>
            setData((prev) => ({
              ...prev,
              fridgeKeys: prev.fridgeKeys.includes(key)
                ? prev.fridgeKeys.filter((k) => k !== key)
                : [...prev.fridgeKeys, key],
            }))
          }
          onClearKeys={() => setData((prev) => ({ ...prev, fridgeKeys: [] }))}
          onSelectRecipe={openRecipe}
          onAddMissingToShopping={addIngredientsToShopping}
        />
      ) : section === 'planner' ? (
        <PlannerView
          recipes={allRecipes}
          weekPlan={data.weekPlan}
          onSetMeal={setPlannedMeal}
          onOpenRecipe={openRecipe}
          onSendWeekToShopping={sendWeekToShopping}
          onClearWeek={() => {
            setData((prev) => ({ ...prev, weekPlan: { ...EMPTY_WEEK_PLAN } }));
            notify('Mini-semainier vidé.', 'info');
          }}
        />
      ) : section === 'shopping' ? (
        <ShoppingView
          items={data.shoppingList}
          onToggleItem={(id) =>
            setData((prev) => ({
              ...prev,
              shoppingList: prev.shoppingList.map((i) =>
                i.id === id ? { ...i, checked: !i.checked } : i,
              ),
            }))
          }
          onRemoveItem={(id) =>
            setData((prev) => ({
              ...prev,
              shoppingList: prev.shoppingList.filter((i) => i.id !== id),
            }))
          }
          onAddManual={(name: string, aisle: AisleId) =>
            setData((prev) => ({
              ...prev,
              shoppingList: mergeShoppingItems(prev.shoppingList, [
                { name, quantity: null, unit: '', aisle },
              ]),
            }))
          }
          onClearChecked={() =>
            setData((prev) => ({
              ...prev,
              shoppingList: prev.shoppingList.filter((i) => !i.checked),
            }))
          }
          onClearAll={() => setData((prev) => ({ ...prev, shoppingList: [] }))}
          onNotify={(msg) => notify(msg, 'info')}
        />
      ) : section === 'nutrition' ? (
        <NutritionView recipes={allRecipes} weekPlan={data.weekPlan} onOpenRecipe={openRecipe} />
      ) : selectedRecipe ? (
        <RecipeDetailView
          key={selectedRecipe.id}
          recipe={selectedRecipe}
          isFavorite={data.favoriteIds.includes(selectedRecipe.id)}
          personalNote={data.recipeNotes[selectedRecipe.id] ?? ''}
          onBack={() => setSelectedRecipeId(null)}
          onToggleFavorite={() => toggleFavorite(selectedRecipe.id)}
          onSaveNote={(note) =>
            setData((prev) => ({
              ...prev,
              recipeNotes: { ...prev.recipeNotes, [selectedRecipe.id]: note },
            }))
          }
          onStartCookMode={(servings) => setCookModeState({ recipe: selectedRecipe, servings })}
          onStartTimer={startTimer}
          onAddIngredientsToShopping={addIngredientsToShopping}
          onPlanRecipe={(day, period, servings) => {
            setPlannedMeal(day, period, selectedRecipe.id, servings);
            notify(`« ${selectedRecipe.title} » ajouté au mini-semainier.`, 'success');
          }}
          onEditCustom={
            selectedRecipe.isCustom
              ? () => setEditorState({ open: true, editing: selectedRecipe })
              : undefined
          }
          onDeleteCustom={
            selectedRecipe.isCustom
              ? () => handleDeleteCustomRecipe(selectedRecipe.id)
              : undefined
          }
        />
      ) : (
        /* ================= CATALOGUE & CARNET VIEW ================= */
        <div className="max-w-6xl mx-auto space-y-6">
          {/* Header + Search + Create Button */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-1">
              <h1 className="font-display text-2xl md:text-3xl font-semibold tracking-tight">
                Carnet de recettes
              </h1>
              <p className="text-xs text-[var(--sk-muted)]">
                Recettes simples, rapides et accessibles avec aperçu animé, quantités auto et
                repères nutritionnels.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative flex-1 md:w-72">
                <Search className="w-4 h-4 text-[var(--sk-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Chercher un plat ou un ingrédient…"
                  className="w-full h-10 pl-9 pr-3 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)]"
                />
              </div>
              <button
                type="button"
                onClick={() => setEditorState({ open: true, editing: null })}
                className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-[#5E8A45] hover:bg-[#4e7438] text-white text-xs font-semibold shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span className="hidden sm:inline">Ma recette</span>
              </button>
            </div>
          </div>

          {/* Course Filter Bar (Entrée / Plat / Dessert + Favoris + Mes recettes) */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--sk-border)] pb-2">
            <div className="flex items-center gap-1.5 overflow-x-auto">
              {(
                [
                  { id: 'all', label: 'Tout' },
                  { id: 'entree', label: 'Entrées' },
                  { id: 'plat', label: 'Plats' },
                  { id: 'dessert', label: 'Desserts' },
                ] as const
              ).map((tab) => {
                const active = courseFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCourseFilter(tab.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#5E8A45] text-white'
                        : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setOnlyFavorites((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors cursor-pointer ${
                  onlyFavorites
                    ? 'border-[#C2593F]/50 bg-[#C2593F]/10 text-[#C2593F]'
                    : 'border-[var(--sk-border)] bg-[var(--sk-surface)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                }`}
              >
                <Heart className={`w-3.5 h-3.5 ${onlyFavorites ? 'fill-current' : ''}`} />
                <span>Favoris</span>
              </button>
              <button
                type="button"
                onClick={() => setOnlyCustom((v) => !v)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors cursor-pointer ${
                  onlyCustom
                    ? 'border-[#5E8A45]/50 bg-[#5E8A45]/10 text-[#5E8A45]'
                    : 'border-[var(--sk-border)] bg-[var(--sk-surface)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                }`}
              >
                Mes recettes ({data.customRecipes.length})
              </button>
            </div>
          </div>

          {/* Dietary & Practical Filter Buttons (NO "Une seule poêle", WITH Végan, Sans gluten, Sans lactose!) */}
          <div className="flex flex-wrap items-center gap-1.5">
            {FILTER_TAGS.map((tag) => {
              const active = activeTags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() =>
                    setActiveTags((prev) =>
                      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
                    )
                  }
                  aria-pressed={active}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'border-[#C2593F] bg-[#C2593F] text-white'
                      : 'border-[var(--sk-border)] bg-[var(--sk-surface)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:border-[var(--sk-border-strong)]'
                  }`}
                >
                  {TAG_LABELS[tag]}
                </button>
              );
            })}
            {(activeTags.length > 0 || courseFilter !== 'all' || onlyFavorites || onlyCustom || search) && (
              <button
                type="button"
                onClick={() => {
                  setActiveTags([]);
                  setCourseFilter('all');
                  setOnlyFavorites(false);
                  setOnlyCustom(false);
                  setSearch('');
                }}
                className="px-2.5 py-1.5 text-xs font-medium text-[#C2593F] hover:underline cursor-pointer"
              >
                Réinitialiser
              </button>
            )}
          </div>

          {/* Recipe Grid */}
          {filteredRecipes.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--sk-border-strong)] bg-[var(--sk-surface)] p-10 text-center space-y-2">
              <p className="text-sm font-medium">Aucune recette ne correspond à ces filtres.</p>
              <button
                type="button"
                onClick={() => {
                  setActiveTags([]);
                  setCourseFilter('all');
                  setOnlyFavorites(false);
                  setOnlyCustom(false);
                  setSearch('');
                }}
                className="text-xs font-medium text-[#5E8A45] hover:underline cursor-pointer"
              >
                Afficher toutes les recettes
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredRecipes.map((rec) => {
                const fav = data.favoriteIds.includes(rec.id);
                const totalMin = rec.prepMin + rec.cookMin;

                return (
                  <article
                    key={rec.id}
                    className="group rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] overflow-hidden flex flex-col hover:border-[var(--sk-border-strong)] hover:-translate-y-0.5 transition-all"
                  >
                    <div className="relative aspect-[16/10] overflow-hidden bg-[var(--sk-surface-muted)]">
                      <button
                        type="button"
                        onClick={() => openRecipe(rec)}
                        className="block w-full h-full cursor-pointer"
                      >
                        <img
                          src={getRecipePhoto(rec)}
                          alt={rec.title}
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleFavorite(rec.id)}
                        aria-label={fav ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                        className={`absolute top-2.5 right-2.5 w-8 h-8 rounded-full backdrop-blur-xs flex items-center justify-center transition-colors cursor-pointer ${
                          fav
                            ? 'bg-[#C2593F] text-white'
                            : 'bg-black/45 text-white hover:bg-black/65'
                        }`}
                      >
                        <Heart className={`w-4 h-4 ${fav ? 'fill-current' : ''}`} />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => openRecipe(rec)}
                      className="p-4 text-left flex-1 flex flex-col gap-2 cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--sk-muted)]">
                        <span className="font-semibold text-[#5E8A45]">
                          {COURSE_LABELS[rec.course]}
                          {rec.isCustom ? ' · Perso' : ''}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono-tabular">
                          <Clock className="w-3 h-3" />
                          <span>{totalMin} min</span>
                          <span>·</span>
                          <span>{rec.nutrition.kcal} kcal</span>
                        </span>
                      </div>

                      <h3 className="font-display text-base font-semibold tracking-tight group-hover:text-[#C2593F] transition-colors leading-snug">
                        {rec.title}
                      </h3>

                      <p className="text-xs text-[var(--sk-muted)] line-clamp-2 leading-relaxed">
                        {rec.subtitle}
                      </p>

                      {rec.tags.length > 0 && (
                        <p className="pt-2 mt-auto border-t border-[var(--sk-border)]/70 text-[11px] text-[var(--sk-muted)] truncate">
                          {rec.tags
                            .slice(0, 4)
                            .map((t) => TAG_LABELS[t])
                            .join(' · ')}
                        </p>
                      )}
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Distraction-Free Full-Screen Step-by-Step Cooking Mode */}
      {cookModeState && (
        <CookModeView
          recipe={cookModeState.recipe}
          servings={cookModeState.servings}
          timers={timers}
          onStartTimer={startTimer}
          onToggleTimer={toggleTimer}
          onRemoveTimer={removeTimer}
          onClose={() => setCookModeState(null)}
        />
      )}

      {/* Personal Recipe Editor Modal */}
      {editorState.open && (
        <RecipeEditorModal
          initial={editorState.editing}
          onSave={handleSaveCustomRecipe}
          onClose={() => setEditorState({ open: false, editing: null })}
        />
      )}
    </AppShell>
  );
}
