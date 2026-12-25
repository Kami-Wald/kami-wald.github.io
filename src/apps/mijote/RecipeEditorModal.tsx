import { useRef, useState } from 'react';
import { Film, ImagePlus, Plus, Trash2, X } from 'lucide-react';
import { GESTURE_IMAGES, GESTURE_LABELS, PHOTO_IMAGES, PHOTO_LABELS } from './media';
import {
  AISLE_LABELS,
  COURSE_LABELS,
  TAG_LABELS,
  type AisleId,
  type CourseCategory,
  type GestureId,
  type Ingredient,
  type PhotoId,
  type Recipe,
  type RecipeStep,
  type RecipeTag,
} from './types';

interface RecipeEditorModalProps {
  initial?: Recipe | null;
  onSave: (recipe: Recipe) => void;
  onClose: () => void;
}

const ALL_TAGS: RecipeTag[] = [
  'express',
  'sans_cuisson',
  'vegetarien',
  'vegan',
  'sans_gluten',
  'sans_lactose',
  'budget',
  'comfort',
];

const ALL_GESTURES: GestureId[] = [
  'chop',
  'chop_fresh',
  'chop_fruits',
  'boil',
  'whisk',
  'whip',
  'pour',
  'saute',
  'wok',
  'pan_flat',
  'simmer',
  'blend',
  'oven',
  'oven_sweet',
  'bowl',
  'tartine',
  'dessert',
];

const ALL_PHOTOS: PhotoId[] = [
  'gratin',
  'pasta',
  'pasta_tuna',
  'pesto',
  'curry',
  'chili',
  'shakshuka',
  'rice',
  'tofu_courgette',
  'potato_feta',
  'bowl',
  'wrap',
  'omelette',
  'galette',
  'croque',
  'tartine',
  'bruschetta',
  'soup',
  'soup_courgette',
  'salad',
  'salade_pc',
  'taboule',
  'carottes',
  'choco',
  'mousse_vegan',
  'mugcake',
  'crumble',
  'compote',
  'crepes',
  'crepes_fines',
  'verrine',
];

function resizeImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 960;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = reject;
      img.src = String(reader.result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function RecipeEditorModal({ initial, onSave, onClose }: RecipeEditorModalProps) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [subtitle, setSubtitle] = useState(initial?.subtitle ?? '');
  const [course, setCourse] = useState<CourseCategory>(initial?.course ?? 'plat');
  const [prepMin, setPrepMin] = useState(initial?.prepMin ?? 10);
  const [cookMin, setCookMin] = useState(initial?.cookMin ?? 10);
  const [defaultServings, setDefaultServings] = useState(initial?.defaultServings ?? 2);
  const [tags, setTags] = useState<RecipeTag[]>(initial?.tags ?? ['express']);
  const [photoId, setPhotoId] = useState<PhotoId>(initial?.photoId ?? 'pasta');
  const [customPhotoUrl, setCustomPhotoUrl] = useState<string | undefined>(initial?.customPhotoUrl);
  const [customVideoUrl, setCustomVideoUrl] = useState<string | undefined>(initial?.customVideoUrl);
  const [videoNotice, setVideoNotice] = useState<string | null>(null);

  const [ingredients, setIngredients] = useState<Ingredient[]>(
    initial?.ingredients ?? [
      { id: 'ing-1', name: '', quantity: 200, unit: 'g', aisle: 'epicerie' },
      { id: 'ing-2', name: '', quantity: 1, unit: '', aisle: 'fruits_legumes' },
    ],
  );

  const [steps, setSteps] = useState<RecipeStep[]>(
    initial?.steps ?? [
      { id: 'st-1', title: 'Préparer les ingrédients', instruction: '', durationMin: 5, gesture: 'chop' },
      { id: 'st-2', title: 'Cuire & assembler', instruction: '', durationMin: 10, gesture: 'saute' },
    ],
  );

  const [kcal, setKcal] = useState<string>(initial ? String(initial.nutrition.kcal) : '');
  const [protein, setProtein] = useState<string>(initial ? String(initial.nutrition.protein) : '');
  const [carbs, setCarbs] = useState<string>(initial ? String(initial.nutrition.carbs) : '');
  const [fat, setFat] = useState<string>(initial ? String(initial.nutrition.fat) : '');
  const [fiber, setFiber] = useState<string>(initial ? String(initial.nutrition.fiber) : '');
  const [balanceTip, setBalanceTip] = useState(initial?.nutrition.balanceTip ?? '');
  const [error, setError] = useState<string | null>(null);

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);

  const toggleTag = (tag: RecipeTag) => {
    setTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  };

  const handlePhotoUpload = async (file: File | undefined) => {
    if (!file) return;
    try {
      const dataUrl = await resizeImageFile(file);
      setCustomPhotoUrl(dataUrl);
    } catch {
      setError('Impossible de lire cette image.');
    }
  };

  const handleVideoUpload = (file: File | undefined) => {
    if (!file) return;
    setVideoNotice(null);
    if (file.size > 6 * 1024 * 1024) {
      setVideoNotice('Choisissez un clip court ou GIF de moins de 6 Mo pour garder Mijote fluide.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setCustomVideoUrl(String(reader.result));
      setVideoNotice(`Clip « ${file.name} » prêt !`);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const validIngredients = ingredients.filter((i) => i.name.trim().length > 0);
    const validSteps = steps.filter((s) => s.instruction.trim().length > 0);

    if (!cleanTitle) {
      setError('Donnez un titre à votre recette.');
      return;
    }
    if (validIngredients.length === 0) {
      setError('Ajoutez au moins un ingrédient.');
      return;
    }
    if (validSteps.length === 0) {
      setError('Décrivez au moins une étape de préparation.');
      return;
    }

    const estKcal = Number(kcal) || (course === 'dessert' ? 280 : course === 'entree' ? 210 : 450);
    const estProtein = Number(protein) || (course === 'plat' ? 18 : 7);
    const estCarbs = Number(carbs) || (course === 'plat' ? 45 : 28);
    const estFat = Number(fat) || 15;
    const estFiber = Number(fiber) || 5;

    const recipe: Recipe = {
      id: initial?.id ?? `custom-${Date.now()}`,
      title: cleanTitle,
      subtitle: subtitle.trim() || 'Recette personnelle enregistrée dans votre carnet Mijote.',
      course,
      prepMin: Math.max(0, Number(prepMin) || 0),
      cookMin: Math.max(0, Number(cookMin) || 0),
      defaultServings: Math.max(1, Number(defaultServings) || 2),
      difficulty: 'Facile',
      tags,
      photoId,
      customPhotoUrl,
      customVideoUrl,
      isCustom: true,
      ingredients: validIngredients.map((i) => ({
        ...i,
        name: i.name.trim(),
        unit: i.unit.trim(),
      })),
      steps: validSteps.map((s, idx) => ({
        ...s,
        title: s.title.trim() || `Étape ${idx + 1}`,
        instruction: s.instruction.trim(),
        durationMin: s.durationMin && s.durationMin > 0 ? s.durationMin : undefined,
      })),
      nutrition: {
        kcal: estKcal,
        protein: estProtein,
        carbs: estCarbs,
        fat: estFat,
        fiber: estFiber,
        balanceTip:
          balanceTip.trim() ||
          'Ajoutez une poignée de légumes frais ou une salade croquante à côté pour un repas encore plus équilibré.',
      },
      createdAt: initial?.createdAt ?? new Date().toISOString(),
    };

    onSave(recipe);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={initial ? 'Modifier ma recette' : 'Ajouter ma propre recette'}
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-3 md:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-w-3xl w-full max-h-[90vh] rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] flex flex-col overflow-hidden shadow-2xl"
      >
        <div className="px-6 py-4 border-b border-[var(--sk-border)] flex items-center justify-between gap-3 shrink-0">
          <div>
            <p className="text-[11px] font-semibold text-[#5E8A45]">Carnet personnel</p>
            <h2 className="font-display text-xl font-semibold">
              {initial ? 'Modifier ma recette' : 'Ajouter ma propre recette'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          {error && (
            <div className="p-3 rounded-lg border border-red-300 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {/* Basics */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2 space-y-1">
              <label className="text-xs font-semibold">Nom de la recette *</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex. Pâtes crémeuses aux champignons, Gâteau au yaourt…"
                className="w-full h-10 px-3 text-sm rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
            </div>

            <div className="md:col-span-2 space-y-1">
              <label className="text-xs font-semibold">Petite description (optionnel)</label>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Ex. Super rapide et encore meilleur réchauffé le lendemain."
                className="w-full h-9 px-3 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold">Catégorie</label>
              <div className="grid grid-cols-3 gap-1.5">
                {(['entree', 'plat', 'dessert'] as CourseCategory[]).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCourse(c)}
                    className={`py-2 text-xs font-medium rounded-lg border cursor-pointer ${
                      course === c
                        ? 'border-[#5E8A45] bg-[#5E8A45] text-white'
                        : 'border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-muted)]'
                    }`}
                  >
                    {COURSE_LABELS[c]}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1">
                <label className="text-xs font-semibold">Prép. (min)</label>
                <input
                  type="number"
                  min={0}
                  max={240}
                  value={prepMin}
                  onChange={(e) => setPrepMin(Number(e.target.value))}
                  className="w-full h-9 px-2.5 text-xs font-mono-tabular rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Cuiss. (min)</label>
                <input
                  type="number"
                  min={0}
                  max={240}
                  value={cookMin}
                  onChange={(e) => setCookMin(Number(e.target.value))}
                  className="w-full h-9 px-2.5 text-xs font-mono-tabular rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Parts</label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={defaultServings}
                  onChange={(e) => setDefaultServings(Number(e.target.value))}
                  className="w-full h-9 px-2.5 text-xs font-mono-tabular rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                />
              </div>
            </div>
          </div>

          {/* Tags */}
          <div className="space-y-2">
            <label className="text-xs font-semibold block">Filtres & régimes</label>
            <div className="flex flex-wrap gap-1.5">
              {ALL_TAGS.map((tag) => {
                const active = tags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag)}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                      active
                        ? 'border-[#5E8A45] bg-[#5E8A45]/15 text-[#476c32] dark:text-[#96c47b]'
                        : 'border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                    }`}
                  >
                    {TAG_LABELS[tag]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Photo & Optional Video/GIF */}
          <div className="space-y-3 p-4 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-bg)]/50">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold">Photo du plat & clip vidéo optionnel</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] text-xs font-medium cursor-pointer"
                >
                  <ImagePlus className="w-3.5 h-3.5 text-[#C2593F]" />
                  <span>{customPhotoUrl ? 'Changer ma photo' : 'Importer ma photo'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => videoInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] text-xs font-medium cursor-pointer"
                >
                  <Film className="w-3.5 h-3.5 text-[#5E8A45]" />
                  <span>{customVideoUrl ? 'Changer clip/GIF' : 'Joindre vidéo/GIF'}</span>
                </button>
              </div>
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  void handlePhotoUpload(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <input
                ref={videoInputRef}
                type="file"
                accept="video/mp4,video/webm,image/gif"
                className="hidden"
                onChange={(e) => {
                  handleVideoUpload(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </div>

            {videoNotice && <p className="text-[11px] text-[#5E8A45]">{videoNotice}</p>}

            {customPhotoUrl ? (
              <div className="flex items-center gap-3">
                <img
                  src={customPhotoUrl}
                  alt="Aperçu"
                  className="w-24 h-18 object-cover rounded-lg border border-[var(--sk-border)]"
                />
                <button
                  type="button"
                  onClick={() => setCustomPhotoUrl(undefined)}
                  className="text-xs text-red-600 hover:underline cursor-pointer"
                >
                  Utiliser plutôt une photo intégrée
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                {ALL_PHOTOS.map((pid) => (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => setPhotoId(pid)}
                    title={PHOTO_LABELS[pid]}
                    className={`relative aspect-[4/3] rounded-lg overflow-hidden border-2 cursor-pointer ${
                      photoId === pid ? 'border-[#C2593F]' : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img src={PHOTO_IMAGES[pid]} alt={PHOTO_LABELS[pid]} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Ingredients List Editor */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold">Ingrédients *</label>
              <button
                type="button"
                onClick={() =>
                  setIngredients((prev) => [
                    ...prev,
                    { id: `ing-${Date.now()}`, name: '', quantity: null, unit: '', aisle: 'epicerie' },
                  ])
                }
                className="inline-flex items-center gap-1 text-xs font-medium text-[#5E8A45] hover:underline cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Ajouter un ingrédient</span>
              </button>
            </div>

            <div className="space-y-2">
              {ingredients.map((ing, idx) => (
                <div key={ing.id} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    type="number"
                    step="any"
                    placeholder="Qté"
                    value={ing.quantity ?? ''}
                    onChange={(e) => {
                      const val = e.target.value === '' ? null : Number(e.target.value);
                      setIngredients((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, quantity: val } : item)),
                      );
                    }}
                    className="col-span-2 h-9 px-2 text-xs font-mono-tabular rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                  />
                  <input
                    type="text"
                    placeholder="Unité (g, ml…)"
                    value={ing.unit}
                    onChange={(e) =>
                      setIngredients((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, unit: e.target.value } : item)),
                      )
                    }
                    className="col-span-2 h-9 px-2 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                  />
                  <input
                    type="text"
                    placeholder="Ingrédient (ex. Tomates cerises)"
                    value={ing.name}
                    onChange={(e) =>
                      setIngredients((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item)),
                      )
                    }
                    className="col-span-4 h-9 px-2.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                  />
                  <select
                    aria-label="Rayon"
                    value={ing.aisle}
                    onChange={(e) =>
                      setIngredients((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, aisle: e.target.value as AisleId } : item,
                        ),
                      )
                    }
                    className="col-span-3 h-9 px-2 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                  >
                    {(Object.keys(AISLE_LABELS) as AisleId[]).map((a) => (
                      <option key={a} value={a}>
                        {AISLE_LABELS[a]}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setIngredients((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label="Retirer l’ingrédient"
                    className="col-span-1 h-9 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Steps Editor with Gouache Gesture Picker */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold">
                Étapes (avec illustration gouache & minuteur) *
              </label>
              <button
                type="button"
                onClick={() =>
                  setSteps((prev) => [
                    ...prev,
                    {
                      id: `st-${Date.now()}`,
                      title: `Étape ${prev.length + 1}`,
                      instruction: '',
                      durationMin: undefined,
                      gesture: 'saute',
                    },
                  ])
                }
                className="inline-flex items-center gap-1 text-xs font-medium text-[#5E8A45] hover:underline cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Ajouter une étape</span>
              </button>
            </div>

            <div className="space-y-3">
              {steps.map((step, idx) => (
                <div
                  key={step.id}
                  className="p-3.5 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-bg)]/50 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-mono-tabular font-bold text-[#C2593F]">
                      {idx + 1}.
                    </span>
                    <input
                      type="text"
                      placeholder="Titre court (ex. Faire dorer)"
                      value={step.title}
                      onChange={(e) =>
                        setSteps((prev) =>
                          prev.map((s, i) => (i === idx ? { ...s, title: e.target.value } : s)),
                        )
                      }
                      className="flex-1 min-w-[140px] h-8 px-2.5 text-xs font-medium rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)]"
                    />
                    <input
                      type="number"
                      min={0}
                      max={180}
                      placeholder="Min."
                      title="Durée pour le minuteur intégré (optionnel)"
                      value={step.durationMin ?? ''}
                      onChange={(e) =>
                        setSteps((prev) =>
                          prev.map((s, i) =>
                            i === idx
                              ? { ...s, durationMin: e.target.value ? Number(e.target.value) : undefined }
                              : s,
                          ),
                        )
                      }
                      className="w-20 h-8 px-2 text-xs font-mono-tabular rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)]"
                    />
                    <select
                      aria-label="Illustration gouache"
                      value={step.gesture}
                      onChange={(e) =>
                        setSteps((prev) =>
                          prev.map((s, i) =>
                            i === idx ? { ...s, gesture: e.target.value as GestureId } : s,
                          ),
                        )
                      }
                      className="h-8 px-2 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)]"
                    >
                      {ALL_GESTURES.map((g) => (
                        <option key={g} value={g}>
                          {GESTURE_LABELS[g]}
                        </option>
                      ))}
                    </select>
                    <img
                      src={GESTURE_IMAGES[step.gesture]}
                      alt={GESTURE_LABELS[step.gesture]}
                      className="w-9 h-7 object-cover rounded border border-[var(--sk-border)]"
                    />
                    {steps.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setSteps((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label="Supprimer l’étape"
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <textarea
                    rows={2}
                    placeholder="Expliquez simplement le geste de cette étape…"
                    value={step.instruction}
                    onChange={(e) =>
                      setSteps((prev) =>
                        prev.map((s, i) => (i === idx ? { ...s, instruction: e.target.value } : s)),
                      )
                    }
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)]"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Optional Nutrition */}
          <div className="space-y-2.5 pt-2 border-t border-[var(--sk-border)]">
            <label className="text-xs font-semibold block">
              Repères nutritionnels par part (optionnel — estimés automatiquement si laissés vides)
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <input
                type="number"
                placeholder="kcal"
                value={kcal}
                onChange={(e) => setKcal(e.target.value)}
                className="h-9 px-2.5 text-xs font-mono-tabular rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
              <input
                type="number"
                placeholder="Protéines (g)"
                value={protein}
                onChange={(e) => setProtein(e.target.value)}
                className="h-9 px-2.5 text-xs font-mono-tabular rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
              <input
                type="number"
                placeholder="Glucides (g)"
                value={carbs}
                onChange={(e) => setCarbs(e.target.value)}
                className="h-9 px-2.5 text-xs font-mono-tabular rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
              <input
                type="number"
                placeholder="Lipides (g)"
                value={fat}
                onChange={(e) => setFat(e.target.value)}
                className="h-9 px-2.5 text-xs font-mono-tabular rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
              <input
                type="number"
                placeholder="Fibres (g)"
                value={fiber}
                onChange={(e) => setFiber(e.target.value)}
                className="h-9 px-2.5 text-xs font-mono-tabular rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
            </div>
            <input
              type="text"
              placeholder="Astuce équilibre perso (optionnel)"
              value={balanceTip}
              onChange={(e) => setBalanceTip(e.target.value)}
              className="w-full h-9 px-3 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--sk-border)]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-[var(--sk-border)] text-xs font-medium hover:bg-[var(--sk-surface-muted)] cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-[#5E8A45] hover:bg-[#4e7438] text-white text-xs font-semibold cursor-pointer"
            >
              {initial ? 'Enregistrer les modifications' : 'Ajouter à mon carnet'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
