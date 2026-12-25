import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CalendarPlus,
  Check,
  ChefHat,
  Clock,
  Heart,
  Minus,
  Pencil,
  Plus,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { formatQuantity, scaleQuantity } from './storage';
import { StoryPlayer } from './StoryPlayer';
import {
  COURSE_LABELS,
  DAYS_LIST,
  TAG_LABELS,
  type DayId,
  type Ingredient,
  type MealPeriod,
  type Recipe,
} from './types';

interface RecipeDetailViewProps {
  recipe: Recipe;
  isFavorite: boolean;
  personalNote: string;
  onBack: () => void;
  onToggleFavorite: () => void;
  onSaveNote: (note: string) => void;
  onStartCookMode: (servings: number) => void;
  onStartTimer: (label: string, minutes: number) => void;
  onAddIngredientsToShopping: (
    items: Array<{ ingredient: Ingredient; scaledQty: number | null }>,
    recipeTitle: string,
  ) => void;
  onPlanRecipe: (day: DayId, period: MealPeriod, servings: number) => void;
  onEditCustom?: () => void;
  onDeleteCustom?: () => void;
}

export function RecipeDetailView({
  recipe,
  isFavorite,
  personalNote,
  onBack,
  onToggleFavorite,
  onSaveNote,
  onStartCookMode,
  onStartTimer,
  onAddIngredientsToShopping,
  onPlanRecipe,
  onEditCustom,
  onDeleteCustom,
}: RecipeDetailViewProps) {
  const [servings, setServings] = useState(recipe.defaultServings);
  const [haveIds, setHaveIds] = useState<Record<string, boolean>>({});
  const [addedToShopIds, setAddedToShopIds] = useState<Record<string, boolean>>({});
  const [planOpen, setPlanOpen] = useState(false);
  const [planDay, setPlanDay] = useState<DayId>('lun');
  const [planPeriod, setPlanPeriod] = useState<MealPeriod>('soir');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const scaledIngredients = useMemo(
    () =>
      recipe.ingredients.map((ing) => ({
        ingredient: ing,
        scaledQty: scaleQuantity(ing.quantity, recipe.defaultServings, servings),
      })),
    [recipe.ingredients, recipe.defaultServings, servings],
  );

  const missingCount = scaledIngredients.filter((x) => !haveIds[x.ingredient.id]).length;

  const handleAddSingle = (item: { ingredient: Ingredient; scaledQty: number | null }) => {
    onAddIngredientsToShopping([item], recipe.title);
    setAddedToShopIds((prev) => ({ ...prev, [item.ingredient.id]: true }));
  };

  const handleAddMissing = () => {
    const missing = scaledIngredients.filter((x) => !haveIds[x.ingredient.id]);
    const listToSend = missing.length > 0 ? missing : scaledIngredients;
    onAddIngredientsToShopping(listToSend, recipe.title);
    const marked: Record<string, boolean> = {};
    listToSend.forEach((x) => {
      marked[x.ingredient.id] = true;
    });
    setAddedToShopIds((prev) => ({ ...prev, ...marked }));
  };

  const totalMin = recipe.prepMin + recipe.cookMin;
  const nut = recipe.nutrition;

  const macroRows = [
    { label: 'Calories', value: `${nut.kcal} kcal`, pct: Math.min(100, (nut.kcal / 750) * 100), color: '#C2593F' },
    { label: 'Protéines', value: `${nut.protein} g`, pct: Math.min(100, (nut.protein / 40) * 100), color: '#5E8A45' },
    { label: 'Glucides', value: `${nut.carbs} g`, pct: Math.min(100, (nut.carbs / 90) * 100), color: '#C88A2E' },
    { label: 'Lipides', value: `${nut.fat} g`, pct: Math.min(100, (nut.fat / 40) * 100), color: '#8C6A4A' },
    { label: 'Fibres', value: `${nut.fiber} g`, pct: Math.min(100, (nut.fiber / 18) * 100), color: '#3E7A67' },
  ];

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Retour aux recettes</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleFavorite}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
              isFavorite
                ? 'border-[#C2593F]/40 bg-[#C2593F]/10 text-[#C2593F]'
                : 'border-[var(--sk-border)] bg-[var(--sk-surface)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current' : ''}`} />
            <span>{isFavorite ? 'Dans mes favoris' : 'Favori'}</span>
          </button>

          <button
            type="button"
            onClick={() => setPlanOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] text-xs font-medium cursor-pointer"
          >
            <CalendarPlus className="w-3.5 h-3.5 text-[#5E8A45]" />
            <span>Semainier</span>
          </button>

          {recipe.isCustom && onEditCustom && (
            <button
              type="button"
              onClick={onEditCustom}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] text-xs font-medium cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Modifier</span>
            </button>
          )}

          {recipe.isCustom && onDeleteCustom && (
            confirmDelete ? (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onDeleteCustom}
                  className="px-2.5 py-1.5 rounded-lg bg-red-600 text-white text-xs font-medium cursor-pointer"
                >
                  Confirmer suppression
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-2 py-1.5 text-xs text-[var(--sk-muted)] cursor-pointer"
                >
                  Annuler
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                aria-label="Supprimer cette recette personnelle"
                className="w-8 h-8 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:text-red-600 flex items-center justify-center text-[var(--sk-muted)] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )
          )}
        </div>
      </div>

      {/* Inline Quick Planner Drawer */}
      {planOpen && (
        <div className="rounded-xl border border-[#5E8A45]/40 bg-[var(--sk-surface)] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold">Planifier dans le mini-semainier :</span>
            <select
              aria-label="Jour de la semaine"
              value={planDay}
              onChange={(e) => setPlanDay(e.target.value as DayId)}
              className="h-8 px-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-xs"
            >
              {DAYS_LIST.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Repas"
              value={planPeriod}
              onChange={(e) => setPlanPeriod(e.target.value as MealPeriod)}
              className="h-8 px-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-xs"
            >
              <option value="midi">Midi</option>
              <option value="soir">Soir</option>
            </select>
            <span className="text-[var(--sk-muted)] font-mono-tabular">
              ({servings} pers.)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onPlanRecipe(planDay, planPeriod, servings);
                setPlanOpen(false);
              }}
              className="px-3.5 py-1.5 rounded-lg bg-[#5E8A45] hover:bg-[#4e7438] text-white text-xs font-semibold cursor-pointer"
            >
              Enregistrer au menu
            </button>
            <button
              type="button"
              onClick={() => setPlanOpen(false)}
              className="px-2 py-1.5 text-xs text-[var(--sk-muted)] cursor-pointer"
            >
              Fermer
            </button>
          </div>
        </div>
      )}

      {/* Main 2-Column Editorial Layout (faithful to UI 01) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        {/* Left Column: Hybrid Story Player + Nutrition Card + Personal Note */}
        <div className="lg:col-span-5 space-y-5">
          <StoryPlayer
            recipe={recipe}
            servings={servings}
            onStartCookMode={() => onStartCookMode(servings)}
          />

          {/* Visual Nutrition Card */}
          <section className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] overflow-hidden">
            <div className="p-5 space-y-3.5">
              <div className="flex items-baseline justify-between">
                <h3 className="text-xs font-semibold text-[var(--sk-ink)]">
                  Repères nutritionnels estimés
                </h3>
                <span className="text-[11px] text-[var(--sk-muted)]">par portion</span>
              </div>

              <div className="space-y-2.5">
                {macroRows.map((row) => (
                  <div key={row.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[var(--sk-muted)]">{row.label}</span>
                      <span className="font-mono-tabular font-semibold">{row.value}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--sk-surface-muted)] overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${row.pct}%`, backgroundColor: row.color }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="px-5 py-4 bg-[#5E8A45]/10 border-t border-[#5E8A45]/20 space-y-1">
              <p className="text-[11px] font-semibold text-[#476c32] dark:text-[#96c47b]">
                Conseil équilibre
              </p>
              <p className="text-xs text-[var(--sk-ink)]/90 leading-relaxed">{nut.balanceTip}</p>
            </div>
          </section>

          {/* Personal Note */}
          <section className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-4 space-y-2">
            <label
              htmlFor="mijote-personal-note"
              className="text-xs font-semibold text-[var(--sk-muted)] block"
            >
              Mes notes & variantes personnelles
            </label>
            <textarea
              id="mijote-personal-note"
              rows={2}
              value={personalNote}
              onChange={(e) => onSaveNote(e.target.value)}
              placeholder="Ex. « Moins de sel la prochaine fois », « Top avec du lait d’avoine »…"
              className="w-full text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] px-3 py-2 text-[var(--sk-ink)] placeholder:text-[var(--sk-muted)] focus:border-[#5E8A45]"
            />
          </section>
        </div>

        {/* Right Column: Title, Portions, Ingredients (+ individual shopping button!), Steps */}
        <div className="lg:col-span-7 space-y-6">
          {/* Header Metadata */}
          <div className="space-y-2.5">
            <p className="text-xs font-medium text-[var(--sk-muted)] flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-semibold text-[#5E8A45]">{COURSE_LABELS[recipe.course]}</span>
              <span>·</span>
              <span className="font-mono-tabular">
                {totalMin} min ({recipe.prepMin} prép.{recipe.cookMin > 0 ? ` + ${recipe.cookMin} cuiss.` : ''})
              </span>
              <span>·</span>
              <span>{recipe.difficulty}</span>
              {recipe.isCustom && (
                <>
                  <span>·</span>
                  <span className="text-[#C2593F] font-medium">Ma recette</span>
                </>
              )}
            </p>
            <h1 className="font-display text-3xl md:text-4xl font-semibold tracking-tight leading-tight">
              {recipe.title}
            </h1>
            <p className="text-sm text-[var(--sk-muted)] leading-relaxed">{recipe.subtitle}</p>
            {recipe.tags.length > 0 && (
              <p className="text-xs text-[var(--sk-muted)] pt-0.5">
                {recipe.tags.map((t) => TAG_LABELS[t]).join(' · ')}
              </p>
            )}
          </div>

          {/* Portion Stepper + Primary Cooking CTA */}
          <div className="flex flex-wrap items-center justify-between gap-4 py-3 border-y border-[var(--sk-border)]">
            <div className="flex items-center gap-3">
              <span className="text-xs font-medium text-[var(--sk-muted)]">Quantités pour</span>
              <div className="inline-flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setServings((s) => Math.max(1, s - 1))}
                  aria-label="Diminuer le nombre de personnes"
                  className="w-8 h-8 rounded-full border border-[#C2593F]/50 text-[#C2593F] hover:bg-[#C2593F]/10 flex items-center justify-center cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="min-w-[74px] text-center text-sm font-semibold font-mono-tabular">
                  {servings} {servings > 1 ? 'pers.' : 'pers.'}
                </span>
                <button
                  type="button"
                  onClick={() => setServings((s) => Math.min(12, s + 1))}
                  aria-label="Augmenter le nombre de personnes"
                  className="w-8 h-8 rounded-full border border-[#C2593F]/50 text-[#C2593F] hover:bg-[#C2593F]/10 flex items-center justify-center cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onStartCookMode(servings)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C2593F] hover:bg-[#ab4c34] text-white text-sm font-semibold shadow-xs transition-colors cursor-pointer"
            >
              <ChefHat className="w-4 h-4" />
              <span>Mode cuisine pas-à-pas</span>
            </button>
          </div>

          {/* Ingredients Card with Individual + Bulk Shopping List Buttons */}
          <section className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[var(--sk-border)] flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold">Ingrédients</h2>
                <p className="text-[11px] text-[var(--sk-muted)]">
                  Cochez ce que vous avez déjà, ou ajoutez un ingrédient précis aux courses.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddMissing}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#C2593F]/50 text-[#C2593F] hover:bg-[#C2593F]/10 text-xs font-semibold transition-colors cursor-pointer"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>
                  {missingCount < scaledIngredients.length && missingCount > 0
                    ? `Ajouter les ${missingCount} manquants`
                    : 'Tout ajouter aux courses'}
                </span>
              </button>
            </div>

            <ul className="divide-y divide-[var(--sk-border)]/70">
              {scaledIngredients.map((item) => {
                const { ingredient, scaledQty } = item;
                const checked = Boolean(haveIds[ingredient.id]);
                const added = Boolean(addedToShopIds[ingredient.id]);
                const qtyStr = formatQuantity(scaledQty, ingredient.unit);

                return (
                  <li
                    key={ingredient.id}
                    className="px-5 py-2.5 flex items-center justify-between gap-3 hover:bg-[var(--sk-surface-muted)]/35 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setHaveIds((prev) => ({
                          ...prev,
                          [ingredient.id]: !prev[ingredient.id],
                        }))
                      }
                      className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer group"
                    >
                      <span
                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                          checked
                            ? 'bg-[#5E8A45] border-[#5E8A45] text-white'
                            : 'border-[var(--sk-border-strong)] group-hover:border-[#5E8A45]'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3" />}
                      </span>
                      <span
                        className={`text-sm leading-snug ${
                          checked ? 'line-through text-[var(--sk-muted)]' : 'text-[var(--sk-ink)]'
                        }`}
                      >
                        {qtyStr && (
                          <strong className="font-semibold font-mono-tabular mr-1.5">
                            {qtyStr}
                          </strong>
                        )}
                        {ingredient.name}
                      </span>
                    </button>

                    {/* Individual Add-to-Shopping-List Button next to each ingredient */}
                    <button
                      type="button"
                      onClick={() => handleAddSingle(item)}
                      title={`Ajouter « ${ingredient.name} » à la liste de courses`}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium shrink-0 transition-colors cursor-pointer ${
                        added
                          ? 'text-[#5E8A45] bg-[#5E8A45]/10'
                          : 'text-[var(--sk-muted)] hover:text-[#C2593F] hover:bg-[#C2593F]/10'
                      }`}
                    >
                      {added ? (
                        <>
                          <Check className="w-3 h-3" />
                          <span>Ajouté</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-3 h-3" />
                          <span>Courses</span>
                        </>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          {/* Preparation Steps with Inline Clickable Timers */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Préparation étape par étape</h2>
              <button
                type="button"
                onClick={() => onStartCookMode(servings)}
                className="text-xs font-medium text-[#C2593F] hover:underline cursor-pointer"
              >
                Ouvrir en grand format
              </button>
            </div>

            <ol className="space-y-3">
              {recipe.steps.map((step, idx) => (
                <li
                  key={step.id}
                  className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-4 flex items-start gap-4"
                >
                  <span className="w-7 h-7 rounded-full bg-[#C2593F]/12 text-[#C2593F] font-mono-tabular text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    {idx + 1}
                  </span>
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold">{step.title}</h3>
                      {step.durationMin && step.durationMin > 0 && (
                        <button
                          type="button"
                          onClick={() => onStartTimer(step.title, step.durationMin as number)}
                          title={`Démarrer un minuteur de ${step.durationMin} min`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[var(--sk-border)] hover:border-[#C2593F] hover:text-[#C2593F] text-[11px] font-mono-tabular font-medium text-[var(--sk-muted)] transition-colors cursor-pointer"
                        >
                          <Clock className="w-3 h-3" />
                          <span>{step.durationMin} min</span>
                        </button>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-[var(--sk-muted)] leading-relaxed">
                      {step.instruction}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
}
