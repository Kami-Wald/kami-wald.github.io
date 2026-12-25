import { useEffect, useMemo, useState } from 'react';
import { Clock, Film, Pause, Play, RotateCcw, Sparkles } from 'lucide-react';
import {
  GESTURE_IMAGES,
  GESTURE_LABELS,
  getRecipeIngredientsArt,
  getRecipePhoto,
} from './media';
import { formatQuantity, scaleQuantity } from './storage';
import type { Recipe } from './types';

interface StoryPlayerProps {
  recipe: Recipe;
  servings: number;
  onStartCookMode: () => void;
}

interface Slide {
  id: string;
  kind: 'ingredients' | 'step' | 'final';
  image: string;
  kicker: string;
  title: string;
  caption: string;
  durationMin?: number;
  ingredientLines: string[];
  thumbLabel: string;
}

export function StoryPlayer({ recipe, servings, onStartCookMode }: StoryPlayerProps) {
  const [slideIndex, setSlideIndex] = useState(0);
  const [progress, setProgress] = useState(0); // 0..100
  const [playing, setPlaying] = useState(true);
  const [fast, setFast] = useState(false);
  const [showCustomVideo, setShowCustomVideo] = useState(false);

  const slides: Slide[] = useMemo(() => {
    const allScaledIngredients = recipe.ingredients.map((ing) => {
      const qty = formatQuantity(
        scaleQuantity(ing.quantity, recipe.defaultServings, servings),
        ing.unit,
      );
      return qty ? `${qty} ${ing.name}` : ing.name;
    });

    // Slide 1: Always « Les ingrédients » in warm gouache flat-lay style
    const builtSlides: Slide[] = [
      {
        id: 'ingredients-overview',
        kind: 'ingredients',
        image: getRecipeIngredientsArt(recipe),
        kicker: `Mise en place · ${recipe.ingredients.length} ingrédients (${servings} pers.)`,
        title: 'Les ingrédients',
        caption: 'Rassemblez tout sur le plan de travail avant de commencer :',
        ingredientLines: allScaledIngredients,
        thumbLabel: 'Ingr.',
      },
    ];

    // Slides 2..N+1: Every cooking step strictly in warm gouache style
    recipe.steps.forEach((step, idx) => {
      const matchedIngredients = (step.ingredientIds ?? [])
        .map((ingId) => recipe.ingredients.find((i) => i.id === ingId))
        .filter((i): i is NonNullable<typeof i> => Boolean(i))
        .slice(0, 4)
        .map((ing) => {
          const qty = formatQuantity(
            scaleQuantity(ing.quantity, recipe.defaultServings, servings),
            ing.unit,
          );
          return qty ? `${qty} ${ing.name}` : ing.name;
        });

      builtSlides.push({
        id: step.id,
        kind: 'step',
        image: GESTURE_IMAGES[step.gesture] ?? GESTURE_IMAGES.chop,
        kicker: `Étape ${idx + 1} / ${recipe.steps.length} · ${GESTURE_LABELS[step.gesture] ?? 'Préparation'}`,
        title: step.title,
        caption: step.instruction,
        durationMin: step.durationMin,
        ingredientLines: matchedIngredients,
        thumbLabel: String(idx + 1),
      });
    });

    // Final Slide: Realistic editorial food photograph (« À table ! »)
    const totalMin = recipe.prepMin + recipe.cookMin;
    builtSlides.push({
      id: 'final-dish',
      kind: 'final',
      image: getRecipePhoto(recipe),
      kicker: `À table · ${totalMin} min au total`,
      title: recipe.title,
      caption: `${recipe.nutrition.kcal} kcal / part · ${servings} ${servings > 1 ? 'personnes' : 'personne'}`,
      ingredientLines: [],
      thumbLabel: 'Plat',
    });

    return builtSlides;
  }, [recipe, servings]);

  // Reset when switching recipe
  useEffect(() => {
    setSlideIndex(0);
    setProgress(0);
    setPlaying(true);
    setShowCustomVideo(false);
  }, [recipe.id]);

  // Animated progress loop
  useEffect(() => {
    if (!playing || showCustomVideo || slides.length === 0) return;
    const stepDurationMs = fast ? 2400 : 3800;
    const tickMs = 50;
    const increment = (tickMs / stepDurationMs) * 100;

    const timer = window.setInterval(() => {
      setProgress((prev) => {
        if (prev + increment >= 100) {
          setSlideIndex((cur) => (cur + 1) % slides.length);
          return 0;
        }
        return prev + increment;
      });
    }, tickMs);

    return () => window.clearInterval(timer);
  }, [playing, fast, showCustomVideo, slides.length]);

  const safeIndex = Math.min(slideIndex, slides.length - 1);
  const current = slides[safeIndex];

  const jumpTo = (index: number) => {
    const clamped = (index + slides.length) % slides.length;
    setSlideIndex(clamped);
    setProgress(0);
  };

  return (
    <div className="space-y-2.5">
      {recipe.customVideoUrl && (
        <div className="inline-flex items-center p-0.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-xs">
          <button
            type="button"
            onClick={() => setShowCustomVideo(false)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md font-medium cursor-pointer transition-colors ${
              !showCustomVideo
                ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] shadow-xs'
                : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Aperçu animé</span>
          </button>
          <button
            type="button"
            onClick={() => setShowCustomVideo(true)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md font-medium cursor-pointer transition-colors ${
              showCustomVideo
                ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] shadow-xs'
                : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
            }`}
          >
            <Film className="w-3.5 h-3.5" />
            <span>Ma vidéo</span>
          </button>
        </div>
      )}

      {showCustomVideo && recipe.customVideoUrl ? (
        <div className="relative rounded-2xl overflow-hidden border border-[var(--sk-border)] bg-black aspect-[4/5]">
          {recipe.customVideoUrl.startsWith('data:image/') ? (
            <img
              src={recipe.customVideoUrl}
              alt={recipe.title}
              className="w-full h-full object-cover"
            />
          ) : (
            <video
              src={recipe.customVideoUrl}
              controls
              loop
              playsInline
              className="w-full h-full object-cover"
            />
          )}
        </div>
      ) : (
        <div className="relative rounded-2xl overflow-hidden border border-[var(--sk-border-strong)] bg-[#1f1915] aspect-[4/5] shadow-sm select-none group">
          {/* Animated visual frame */}
          <img
            key={`${recipe.id}-${current.id}`}
            src={current.image}
            alt={current.title}
            className="w-full h-full object-cover transition-transform ease-out"
            style={{
              transform: `scale(${1 + (progress / 100) * 0.055})`,
              transitionDuration: '200ms',
            }}
          />

          {/* Subtle top & bottom editorial readability scrims */}
          <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/65 via-black/25 to-transparent pointer-events-none" />
          <div
            className={`absolute inset-x-0 bottom-0 pointer-events-none ${
              current.kind === 'ingredients'
                ? 'h-72 bg-gradient-to-t from-black/92 via-black/72 to-transparent'
                : 'h-56 bg-gradient-to-t from-black/88 via-black/55 to-transparent'
            }`}
          />

          {/* Slim Story Progress Bars */}
          <div className="absolute top-3 inset-x-3 z-20 flex items-center gap-1.5">
            {slides.map((s, idx) => {
              const fill = idx < safeIndex ? 100 : idx === safeIndex ? progress : 0;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => jumpTo(idx)}
                  aria-label={`Aller à ${s.title}`}
                  className="flex-1 h-1.5 py-2 -my-2 flex items-center cursor-pointer"
                >
                  <span className="w-full h-1 rounded-full bg-white/30 overflow-hidden block">
                    <span
                      className="block h-full bg-white rounded-full transition-[width] duration-75"
                      style={{ width: `${fill}%` }}
                    />
                  </span>
                </button>
              );
            })}
          </div>

          {/* Top Controls Row */}
          <div className="absolute top-7 inset-x-3.5 z-20 flex items-center justify-between gap-2 text-white">
            <span className="text-[11px] font-medium tracking-wide text-white/95 truncate drop-shadow-xs">
              {current.kicker}
            </span>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setFast((prev) => !prev)}
                title="Changer la vitesse de défilement"
                className="px-2 h-7 rounded-md bg-black/40 hover:bg-black/60 backdrop-blur-xs text-[11px] font-mono-tabular font-medium text-white cursor-pointer"
              >
                {fast ? '1,5×' : '1×'}
              </button>
              <button
                type="button"
                onClick={() => setPlaying((prev) => !prev)}
                aria-label={playing ? 'Mettre en pause' : 'Reprendre la lecture'}
                className="w-7 h-7 rounded-md bg-black/40 hover:bg-black/60 backdrop-blur-xs flex items-center justify-center text-white cursor-pointer"
              >
                {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {/* Invisible Left / Right tap zones */}
          <button
            type="button"
            onClick={() => jumpTo(safeIndex - 1)}
            aria-label="Étape précédente de l’aperçu"
            className="absolute inset-y-16 left-0 w-1/3 z-10 cursor-pointer"
          />
          <button
            type="button"
            onClick={() => jumpTo(safeIndex + 1)}
            aria-label="Étape suivante de l’aperçu"
            className="absolute inset-y-16 right-0 w-2/3 z-10 cursor-pointer"
          />

          {/* Bottom Caption & Active Ingredients Overlay */}
          <div className="absolute bottom-0 inset-x-0 z-20 p-4 space-y-2 text-white">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-lg font-semibold leading-snug drop-shadow-xs">
                {current.title}
              </h3>
              {current.durationMin ? (
                <span className="inline-flex items-center gap-1 text-xs font-mono-tabular font-medium text-amber-200 shrink-0">
                  <Clock className="w-3.5 h-3.5" />
                  <span>{current.durationMin} min</span>
                </span>
              ) : null}
            </div>

            {current.kind === 'ingredients' ? (
              <ul className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-amber-50/95 leading-snug pt-0.5">
                {current.ingredientLines.slice(0, 8).map((line, i) => (
                  <li key={i} className="truncate">
                    • {line}
                  </li>
                ))}
                {current.ingredientLines.length > 8 && (
                  <li className="text-amber-200/90 font-medium">
                    + {current.ingredientLines.length - 8} autres…
                  </li>
                )}
              </ul>
            ) : (
              <>
                <p className="text-xs text-white/90 leading-relaxed line-clamp-3">
                  {current.caption}
                </p>
                {current.ingredientLines.length > 0 && (
                  <p className="text-[11px] text-amber-100/95 leading-snug border-t border-white/15 pt-2 truncate">
                    {current.ingredientLines.join(' · ')}
                  </p>
                )}
              </>
            )}

            {current.kind === 'final' && (
              <div className="pt-1 flex items-center gap-2">
                <button
                  type="button"
                  onClick={onStartCookMode}
                  className="flex-1 py-2 px-3 rounded-lg bg-[#C2593F] hover:bg-[#ad4c34] text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  Lancer le mode pas-à-pas
                </button>
                <button
                  type="button"
                  onClick={() => {
                    jumpTo(0);
                    setPlaying(true);
                  }}
                  aria-label="Rejouer l’aperçu"
                  className="w-8 h-8 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center text-white cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Compact step thumbnails strip underneath for instant scrubbing */}
      {!showCustomVideo && (
        <div className="flex items-center gap-1.5">
          {slides.map((s, idx) => {
            const active = idx === safeIndex;
            return (
              <button
                key={`thumb-${s.id}`}
                type="button"
                onClick={() => jumpTo(idx)}
                title={s.title}
                className={`relative flex-1 aspect-square max-w-[78px] rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                  active
                    ? 'border-[#C2593F] scale-[1.02]'
                    : 'border-transparent opacity-70 hover:opacity-100'
                }`}
              >
                <img src={s.image} alt={s.title} className="w-full h-full object-cover" />
                <span className="absolute bottom-0.5 right-1 text-[10px] font-mono-tabular font-bold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                  {s.thumbLabel}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
