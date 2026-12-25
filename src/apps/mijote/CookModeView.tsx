import { useEffect, useState } from 'react';
import {
  Bell,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Pause,
  Play,
  Trash2,
  X,
} from 'lucide-react';
import {
  GESTURE_IMAGES,
  GESTURE_LABELS,
  getRecipeIngredientsArt,
  getRecipePhoto,
} from './media';
import { formatQuantity, formatTimerSeconds, scaleQuantity } from './storage';
import type { ActiveTimer, Recipe } from './types';

interface CookModeViewProps {
  recipe: Recipe;
  servings: number;
  timers: ActiveTimer[];
  onStartTimer: (label: string, minutes: number) => void;
  onToggleTimer: (id: string) => void;
  onRemoveTimer: (id: string) => void;
  onClose: () => void;
}

export function CookModeView({
  recipe,
  servings,
  timers,
  onStartTimer,
  onToggleTimer,
  onRemoveTimer,
  onClose,
}: CookModeViewProps) {
  // Slide 0 = Mise en place (Les ingrédients), 1..steps.length = Steps, steps.length+1 = Finale
  const [slideIdx, setSlideIdx] = useState(0);
  const [checkedIngs, setCheckedIngs] = useState<Record<string, boolean>>({});
  const totalSlides = recipe.steps.length + 2;
  const isPrepSlide = slideIdx === 0;
  const isFinished = slideIdx === totalSlides - 1;
  const currentStep = !isPrepSlide && !isFinished ? recipe.steps[slideIdx - 1] : null;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') setSlideIdx((i) => Math.min(totalSlides - 1, i + 1));
      else if (e.key === 'ArrowLeft') setSlideIdx((i) => Math.max(0, i - 1));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, totalSlides]);

  const stepIngredients = currentStep
    ? (currentStep.ingredientIds ?? [])
        .map((id) => recipe.ingredients.find((ing) => ing.id === id))
        .filter((ing): ing is NonNullable<typeof ing> => Boolean(ing))
    : [];

  const visualSrc = isPrepSlide
    ? getRecipeIngredientsArt(recipe)
    : currentStep
      ? GESTURE_IMAGES[currentStep.gesture] ?? GESTURE_IMAGES.chop
      : getRecipePhoto(recipe);

  const visualBadge = isPrepSlide
    ? 'Mise en place · Les ingrédients'
    : currentStep
      ? GESTURE_LABELS[currentStep.gesture] ?? 'Préparation'
      : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Mode cuisine pas-à-pas — ${recipe.title}`}
      className="fixed inset-0 z-50 bg-[#FBF8F3] dark:bg-[#191614] text-[var(--sk-ink)] flex flex-col"
    >
      {/* Slim Top Header + Progress Segments + Active Timers */}
      <header className="border-b border-[var(--sk-border)] bg-[var(--sk-surface)]/95 px-4 md:px-8 py-3.5 space-y-3 shrink-0">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-[#C2593F] uppercase tracking-wider">
              Mode cuisine pas-à-pas · {servings} pers.
            </p>
            <h2 className="font-display text-lg md:text-xl font-semibold truncate">
              {recipe.title}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {timers.map((t) => (
              <div
                key={t.id}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium ${
                  t.finished
                    ? 'border-[#C2593F] bg-[#C2593F] text-white animate-pulse'
                    : 'border-[#C2593F]/40 bg-[#C2593F]/10 text-[#C2593F] dark:text-[#e88a72]'
                }`}
              >
                <Bell className="w-3.5 h-3.5 shrink-0" />
                <span className="max-w-[110px] truncate">{t.label}</span>
                <span className="font-mono-tabular font-bold">
                  {t.finished ? 'Prêt !' : formatTimerSeconds(t.remainingSec)}
                </span>
                {!t.finished && (
                  <button
                    type="button"
                    onClick={() => onToggleTimer(t.id)}
                    aria-label={t.running ? 'Mettre en pause' : 'Reprendre'}
                    className="hover:opacity-80 cursor-pointer"
                  >
                    {t.running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onRemoveTimer(t.id)}
                  aria-label="Supprimer le minuteur"
                  className="hover:opacity-80 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}

            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] text-xs font-medium cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>Quitter</span>
            </button>
          </div>
        </div>

        {/* Segmented Progress Bar */}
        <div className="max-w-6xl mx-auto flex items-center gap-2">
          {Array.from({ length: totalSlides }).map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setSlideIdx(idx)}
              aria-label={
                idx === 0
                  ? 'Ingrédients'
                  : idx <= recipe.steps.length
                    ? `Aller à l’étape ${idx}`
                    : 'Voir le plat terminé'
              }
              className="flex-1 h-2 rounded-full overflow-hidden bg-[var(--sk-border)] cursor-pointer"
            >
              <span
                className={`block h-full rounded-full transition-all duration-300 ${
                  idx <= slideIdx ? 'bg-[#C2593F] w-full' : 'w-0'
                }`}
              />
            </button>
          ))}
          <span className="text-xs font-mono-tabular text-[var(--sk-muted)] shrink-0 ml-1">
            {isPrepSlide
              ? 'Ingrédients'
              : isFinished
                ? 'Terminé'
                : `${slideIdx} / ${recipe.steps.length}`}
          </span>
        </div>
      </header>

      {/* Main Kitchen Counter View */}
      <main className="flex-1 overflow-y-auto px-4 md:px-8 py-6 md:py-10 flex items-center">
        <div className="max-w-6xl mx-auto w-full rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] overflow-hidden shadow-sm grid grid-cols-1 lg:grid-cols-12">
          {/* Left Visual Panel */}
          <div className="lg:col-span-6 bg-[#f3ede2] dark:bg-[#231f1c] relative min-h-[260px] lg:min-h-[440px]">
            <img
              src={visualSrc}
              alt={isPrepSlide ? 'Les ingrédients' : currentStep ? currentStep.title : recipe.title}
              className="w-full h-full object-cover"
            />
            {visualBadge && (
              <div className="absolute bottom-3 left-3 px-3 py-1.5 rounded-lg bg-black/65 backdrop-blur-xs text-white text-xs font-medium">
                {visualBadge}
              </div>
            )}
          </div>

          {/* Right Large-Text Panel */}
          <div className="lg:col-span-6 p-6 md:p-9 flex flex-col justify-between gap-6">
            {isPrepSlide ? (
              <div className="space-y-5">
                <div className="space-y-1.5">
                  <p className="text-xs font-mono-tabular font-semibold text-[#5E8A45] uppercase tracking-wider">
                    Avant de commencer · {servings} pers.
                  </p>
                  <h3 className="font-display text-2xl md:text-3xl font-semibold tracking-tight">
                    Rassemblez les ingrédients
                  </h3>
                </div>

                <ul className="space-y-2.5">
                  {recipe.ingredients.map((ing) => {
                    const key = `prep-${ing.id}`;
                    const done = Boolean(checkedIngs[key]);
                    const qty = formatQuantity(
                      scaleQuantity(ing.quantity, recipe.defaultServings, servings),
                      ing.unit,
                    );
                    return (
                      <li key={key}>
                        <button
                          type="button"
                          onClick={() =>
                            setCheckedIngs((prev) => ({ ...prev, [key]: !prev[key] }))
                          }
                          className="flex items-center gap-3 text-left text-sm md:text-base cursor-pointer group"
                        >
                          <span
                            className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                              done
                                ? 'bg-[#5E8A45] border-[#5E8A45] text-white'
                                : 'border-[var(--sk-border-strong)] group-hover:border-[#5E8A45]'
                            }`}
                          >
                            {done && <Check className="w-3.5 h-3.5" />}
                          </span>
                          <span className={done ? 'line-through text-[var(--sk-muted)]' : ''}>
                            {qty && (
                              <strong className="font-semibold font-mono-tabular mr-1.5">
                                {qty}
                              </strong>
                            )}
                            {ing.name}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : currentStep ? (
              <div className="space-y-6">
                <div className="space-y-2">
                  <p className="text-xs font-mono-tabular font-semibold text-[#C2593F] uppercase tracking-wider">
                    Étape {slideIdx} sur {recipe.steps.length}
                  </p>
                  <h3 className="font-display text-2xl md:text-3xl font-semibold tracking-tight">
                    {currentStep.title}
                  </h3>
                </div>

                <p className="text-base md:text-lg leading-relaxed text-[var(--sk-ink)]">
                  {currentStep.instruction}
                </p>

                {stepIngredients.length > 0 && (
                  <div className="pt-4 border-t border-[var(--sk-border)] space-y-2.5">
                    <p className="text-xs font-semibold text-[var(--sk-muted)]">
                      Pour cette étape ({servings} pers.)
                    </p>
                    <ul className="space-y-2">
                      {stepIngredients.map((ing) => {
                        const key = `${currentStep.id}-${ing.id}`;
                        const done = Boolean(checkedIngs[key]);
                        const qty = formatQuantity(
                          scaleQuantity(ing.quantity, recipe.defaultServings, servings),
                          ing.unit,
                        );
                        return (
                          <li key={key}>
                            <button
                              type="button"
                              onClick={() =>
                                setCheckedIngs((prev) => ({ ...prev, [key]: !prev[key] }))
                              }
                              className="flex items-center gap-3 text-left text-sm md:text-base cursor-pointer group"
                            >
                              <span
                                className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                  done
                                    ? 'bg-[#5E8A45] border-[#5E8A45] text-white'
                                    : 'border-[var(--sk-border-strong)] group-hover:border-[#C2593F]'
                                }`}
                              >
                                {done && <Check className="w-3.5 h-3.5" />}
                              </span>
                              <span className={done ? 'line-through text-[var(--sk-muted)]' : ''}>
                                {qty && (
                                  <strong className="font-semibold font-mono-tabular mr-1.5">
                                    {qty}
                                  </strong>
                                )}
                                {ing.name}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                {currentStep.durationMin && currentStep.durationMin > 0 && (
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() =>
                        onStartTimer(currentStep.title, currentStep.durationMin as number)
                      }
                      className="inline-flex items-center gap-2.5 px-5 py-3.5 rounded-xl bg-[#C2593F] hover:bg-[#ab4c34] text-white text-sm font-semibold shadow-xs transition-colors cursor-pointer"
                    >
                      <Clock className="w-4 h-4" />
                      <span>Lancer le minuteur · {currentStep.durationMin} min</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-5 my-auto">
                <div className="inline-flex items-center gap-2 text-[#5E8A45] font-semibold text-sm">
                  <CheckCircle2 className="w-5 h-5" />
                  <span>Bravo, c’est prêt !</span>
                </div>
                <h3 className="font-display text-3xl font-semibold tracking-tight">
                  Bon appétit !
                </h3>
                <p className="text-base text-[var(--sk-muted)] leading-relaxed">
                  Votre <strong className="text-[var(--sk-ink)]">{recipe.title}</strong> est prêt à
                  être servi ({recipe.nutrition.kcal} kcal par part).
                </p>
                <div className="p-4 rounded-xl bg-[#5E8A45]/10 border border-[#5E8A45]/25 text-sm text-[var(--sk-ink)] leading-relaxed">
                  <span className="font-semibold text-[#476c32] dark:text-[#96c47b] block mb-1">
                    Astuce équilibre
                  </span>
                  {recipe.nutrition.balanceTip}
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#5E8A45] hover:bg-[#4e7438] text-white text-sm font-semibold cursor-pointer"
                >
                  <span>Retourner à la fiche recette</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Large Kitchen-Friendly Bottom Navigation */}
      <footer className="border-t border-[var(--sk-border)] bg-[var(--sk-surface)] px-4 md:px-8 py-4 shrink-0">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <button
            type="button"
            disabled={slideIdx === 0}
            onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] disabled:opacity-35 text-sm font-semibold cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Précédent</span>
          </button>

          <span className="hidden sm:inline text-xs text-[var(--sk-muted)]">
            Flèches clavier ← / → disponibles
          </span>

          {isFinished ? (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#5E8A45] hover:bg-[#4e7438] text-white text-sm font-semibold cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Terminer</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setSlideIdx((i) => Math.min(totalSlides - 1, i + 1))}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#C2593F] hover:bg-[#ab4c34] text-white text-sm font-semibold cursor-pointer"
            >
              <span>
                {isPrepSlide
                  ? 'Commencer l’étape 1'
                  : slideIdx === recipe.steps.length
                    ? 'Finir la recette'
                    : 'Étape suivante'}
              </span>
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
