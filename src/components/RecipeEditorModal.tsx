import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Camera,
  ImagePlus,
  Link2,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  CATEGORIES,
  DIETARY_TAGS,
  DIFFICULTIES,
  METHODS,
  type RecipeDetail,
  type RecipePayload,
  type RecipeSection,
} from '../../shared/types';
import {
  compressImageFile,
  fetchAndCompressRemoteImage,
  imageUrl,
  importRecipeUrlApi,
} from '../lib/api';

interface RecipeEditorModalProps {
  initialRecipe?: RecipeDetail | null;
  onClose: () => void;
  onOpenPhotoInbox?: () => void;
  onSave: (payload: RecipePayload) => Promise<void>;
}

interface EditableGroup {
  title: string;
  text: string;
}

function sectionsToGroups(sections: RecipeSection[] | undefined): EditableGroup[] {
  if (!sections || sections.length === 0) {
    return [{ title: '', text: '' }];
  }
  return sections.map((s) => ({
    title: s.title,
    text: s.items.join('\n'),
  }));
}

function groupsToSections(groups: EditableGroup[]): RecipeSection[] {
  return groups
    .map((g) => ({
      title: g.title.trim(),
      items: g.text
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
    }))
    .filter((g) => g.items.length > 0);
}

export function RecipeEditorModal({
  initialRecipe,
  onClose,
  onOpenPhotoInbox,
  onSave,
}: RecipeEditorModalProps) {
  const isEditing = Boolean(initialRecipe);

  const [importUrl, setImportUrl] = useState('');
  const [importing, setImporting] = useState(false);
  const [importMsg, setImportMsg] = useState<string | null>(null);

  const [title, setTitle] = useState(initialRecipe?.title || '');
  const [categories, setCategories] = useState<string[]>(initialRecipe?.categories || []);
  const [dietary, setDietary] = useState<string[]>(initialRecipe?.dietary || []);
  const [servings, setServings] = useState(
    initialRecipe?.servings != null ? String(initialRecipe.servings) : ''
  );
  const [servingsUnit, setServingsUnit] = useState(initialRecipe?.servingsUnit || 'Portionen');
  const [difficulty, setDifficulty] = useState<string>(initialRecipe?.difficulty || '');
  const [method, setMethod] = useState<string>(initialRecipe?.method || '');
  const [prepMinutes, setPrepMinutes] = useState(
    initialRecipe?.prepMinutes != null ? String(initialRecipe.prepMinutes) : ''
  );
  const [totalMinutes, setTotalMinutes] = useState(
    initialRecipe?.totalMinutes != null ? String(initialRecipe.totalMinutes) : ''
  );

  const [coverImageId, setCoverImageId] = useState<string | null>(
    initialRecipe?.coverImageId || null
  );
  const [coverDataUrl, setCoverDataUrl] = useState<string | null>(null);
  const [coverSizeKb, setCoverSizeKb] = useState<number | null>(null);

  const [nutritionImageId, setNutritionImageId] = useState<string | null>(
    initialRecipe?.nutritionImageId || null
  );
  const [nutritionDataUrl, setNutritionDataUrl] = useState<string | null>(null);

  const [ingredientGroups, setIngredientGroups] = useState<EditableGroup[]>(() =>
    sectionsToGroups(initialRecipe?.ingredients)
  );
  const [stepGroups, setStepGroups] = useState<EditableGroup[]>(() =>
    sectionsToGroups(initialRecipe?.steps)
  );
  const [notes, setNotes] = useState(initialRecipe?.notes || '');
  const [nutritionText, setNutritionText] = useState(initialRecipe?.nutritionText || '');
  const [sourceUrl, setSourceUrl] = useState(initialRecipe?.sourceUrl || '');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleInList = (list: string[], value: string, setter: (v: string[]) => void) => {
    setter(list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);
  };

  const handleImportUrl = async () => {
    if (!importUrl.trim()) return;
    setError(null);
    setImportMsg(null);
    setImporting(true);
    try {
      const draft = await importRecipeUrlApi(importUrl.trim());
      if (draft.title) setTitle(draft.title);
      if (draft.categories.length) setCategories(draft.categories);
      if (draft.dietary.length) setDietary(draft.dietary);
      if (draft.servings != null) setServings(String(draft.servings));
      if (draft.method) setMethod(draft.method);
      if (draft.prepMinutes != null) setPrepMinutes(String(draft.prepMinutes));
      if (draft.totalMinutes != null) setTotalMinutes(String(draft.totalMinutes));
      if (draft.ingredients.length) setIngredientGroups(sectionsToGroups(draft.ingredients));
      if (draft.steps.length) setStepGroups(sectionsToGroups(draft.steps));
      if (draft.notes) setNotes(draft.notes);
      if (draft.nutritionText) setNutritionText(draft.nutritionText);
      if (draft.sourceUrl) setSourceUrl(draft.sourceUrl);

      if (draft.remoteCoverUrl) {
        const compressed = await fetchAndCompressRemoteImage(draft.remoteCoverUrl);
        if (compressed) {
          setCoverDataUrl(compressed.dataUrl);
          setCoverImageId(null);
          setCoverSizeKb(Math.round(compressed.byteSize / 1024));
        }
      }

      setImportMsg(
        draft.ingredients.length > 0
          ? 'Rezept erfolgreich ausgelesen! Prüfe kurz die Felder und speichere.'
          : 'Basisdaten geladen (die Seite hatte keine strukturierten Zutaten – bitte kurz ergänzen).'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Link konnte nicht importiert werden.');
    } finally {
      setImporting(false);
    }
  };

  const handleCoverUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const { dataUrl, byteSize } = await compressImageFile(file, 1100, 0.78);
      setCoverDataUrl(dataUrl);
      setCoverImageId(null);
      setCoverSizeKb(Math.round(byteSize / 1024));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bild konnte nicht verarbeitet werden.');
    }
  };

  const handleNutritionUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const { dataUrl } = await compressImageFile(file, 1200, 0.82);
      setNutritionDataUrl(dataUrl);
      setNutritionImageId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bild konnte nicht verarbeitet werden.');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!title.trim()) {
      setError('Bitte gib einen Titel für das Rezept ein.');
      return;
    }

    const parseOptNum = (v: string) => {
      if (!v.trim()) return null;
      const n = Number(v.replace(',', '.'));
      return Number.isFinite(n) && n >= 0 ? n : null;
    };

    const payload: RecipePayload = {
      title: title.trim(),
      categories,
      dietary,
      servings: parseOptNum(servings),
      servingsUnit: servingsUnit.trim() || 'Portionen',
      difficulty: difficulty || null,
      method: method || null,
      prepMinutes: parseOptNum(prepMinutes),
      totalMinutes: parseOptNum(totalMinutes),
      coverImageId,
      coverImageDataUrl: coverDataUrl,
      ingredients: groupsToSections(ingredientGroups),
      steps: groupsToSections(stepGroups),
      notes: notes.trim(),
      nutritionText: nutritionText.trim(),
      nutritionImageId,
      nutritionImageDataUrl: nutritionDataUrl,
      sourceUrl: sourceUrl.trim(),
    };

    setSaving(true);
    try {
      await onSave(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Speichern fehlgeschlagen.');
    } finally {
      setSaving(false);
    }
  };

  const coverPreview = coverDataUrl || imageUrl(coverImageId);
  const nutritionPreview = nutritionDataUrl || imageUrl(nutritionImageId);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[95dvh] w-full sm:max-w-3xl flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4 sm:px-6">
          <h2 className="text-xl font-semibold">
            {isEditing ? 'Rezept bearbeiten' : 'Neues Rezept'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-[var(--text-muted)] hover:bg-[var(--surface-soft)] transition"
            aria-label="Schließen"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Form */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 py-5 sm:px-6 space-y-6">
          {/* URL Importer + Photo Inbox shortcut */}
          {!isEditing && (
            <div className="space-y-2.5">
              {onOpenPhotoInbox && (
                <button
                  type="button"
                  onClick={onOpenPhotoInbox}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] hover:border-[var(--accent)] px-4 py-3 text-left transition"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)]/15 text-[var(--accent)]">
                      <Camera className="h-4.5 w-4.5" />
                    </span>
                    <div>
                      <div className="text-sm font-semibold text-[var(--text)]">
                        Rezept aus Buch oder Zettel fotografieren?
                      </div>
                      <div className="text-xs text-[var(--text-muted)]">
                        Im Foto-Posteingang ablegen – Antigravity extrahiert es automatisch.
                      </div>
                    </div>
                  </div>
                  <span className="rounded-xl bg-[var(--surface-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--accent)] shrink-0">
                    Foto-Inbox
                  </span>
                </button>
              )}

              <div className="rounded-2xl border border-[var(--accent)]/30 bg-[var(--accent)]/8 p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--accent)] mb-2">
                <Sparkles className="h-4 w-4" />
                Rezept per Link importieren (z. B. oetker.de, chefkoch.de, Foodblogs)
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    type="url"
                    value={importUrl}
                    onChange={(e) => setImportUrl(e.target.value)}
                    placeholder="https://www.oetker.de/rezepte/..."
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] pl-9 pr-3 py-2.5 text-sm outline-none focus:border-[var(--accent)]"
                  />
                </div>
                <button
                  type="button"
                  disabled={importing || !importUrl.trim()}
                  onClick={handleImportUrl}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] px-4 py-2.5 text-sm font-semibold text-white transition disabled:opacity-50 shrink-0"
                >
                  {importing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  {importing ? 'Lese aus...' : 'Importieren'}
                </button>
              </div>
              {importMsg && (
                <p className="mt-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                  {importMsg}
                </p>
              )}
            </div>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {/* Title & Cover */}
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-semibold mb-1.5">Rezepttitel *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="z. B. Vegane Tantanmen Ramen"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-base font-medium outline-none focus:border-[var(--accent)]"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold mb-1.5">
                Titelbild{' '}
                {coverSizeKb !== null && (
                  <span className="font-normal text-xs text-[var(--text-muted)]">
                    (komprimiert als WebP: {coverSizeKb} KB)
                  </span>
                )}
              </label>
              {coverPreview ? (
                <div className="relative h-48 w-full overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]">
                  <img src={coverPreview} alt="Vorschau" className="h-full w-full object-cover" />
                  <div className="absolute right-3 top-3 flex gap-2">
                    <label className="cursor-pointer rounded-xl bg-black/60 backdrop-blur-xs px-3 py-1.5 text-xs font-semibold text-white hover:bg-black/75">
                      Ändern
                      <input type="file" accept="image/*" onChange={handleCoverUpload} className="hidden" />
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setCoverDataUrl(null);
                        setCoverImageId(null);
                        setCoverSizeKb(null);
                      }}
                      className="rounded-xl bg-red-600/85 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-600"
                    >
                      Entfernen
                    </button>
                  </div>
                </div>
              ) : (
                <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[var(--border)] bg-[var(--bg)]/60 py-7 text-sm text-[var(--text-muted)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition">
                  <ImagePlus className="h-6 w-6" />
                  <span>Foto auswählen oder aufnehmen (wird automatisch komprimiert)</span>
                  <input type="file" accept="image/*" onChange={handleCoverUpload} className="hidden" />
                </label>
              )}
            </div>
          </div>

          {/* Categories & Dietary */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label className="block text-sm font-semibold mb-2">Kategorie</label>
              <div className="flex flex-wrap gap-1.5">
                {CATEGORIES.map((cat) => {
                  const active = categories.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => toggleInList(categories, cat, setCategories)}
                      className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                        active
                          ? 'bg-[var(--accent)] text-white shadow-xs'
                          : 'bg-[var(--surface-soft)] text-[var(--text-muted)] hover:bg-[var(--border)]'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold mb-2">Ernährungshinweise</label>
              <div className="flex flex-wrap gap-1.5">
                {DIETARY_TAGS.map((tag) => {
                  const active = dietary.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleInList(dietary, tag, setDietary)}
                      className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                        active
                          ? 'bg-[var(--sage)] text-white shadow-xs'
                          : 'bg-[var(--surface-soft)] text-[var(--text-muted)] hover:bg-[var(--border)]'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Method, Difficulty, Numbers */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold mb-2">Zubereitungsart</label>
              <div className="flex gap-2">
                {METHODS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMethod(method === m ? '' : m)}
                    className={`flex-1 rounded-xl py-2 text-xs font-semibold border transition ${
                      method === m
                        ? 'border-[var(--accent)] bg-[var(--accent)]/12 text-[var(--accent)]'
                        : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text-muted)]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold mb-2">Schwierigkeitsgrad</label>
              <div className="flex gap-2">
                {DIFFICULTIES.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDifficulty(difficulty === d ? '' : d)}
                    className={`flex-1 rounded-xl py-2 text-xs font-semibold border transition ${
                      difficulty === d
                        ? 'border-[var(--accent)] bg-[var(--accent)]/12 text-[var(--accent)]'
                        : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text-muted)]'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">Portionen</label>
              <input
                type="number"
                min="0"
                step="any"
                value={servings}
                onChange={(e) => setServings(e.target.value)}
                placeholder="4"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">Einheit</label>
              <input
                type="text"
                value={servingsUnit}
                onChange={(e) => setServingsUnit(e.target.value)}
                placeholder="Portionen"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">Arbeitszeit (Min.)</label>
              <input
                type="number"
                min="0"
                value={prepMinutes}
                onChange={(e) => setPrepMinutes(e.target.value)}
                placeholder="25"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">Gesamtzeit (Min.)</label>
              <input
                type="number"
                min="0"
                value={totalMinutes}
                onChange={(e) => setTotalMinutes(e.target.value)}
                placeholder="45"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
              />
            </div>
          </div>

          {/* Ingredient Groups */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold">Zutaten</h3>
                <p className="text-xs text-[var(--text-muted)]">Eine Zutat pro Zeile (z. B. „250 g Mehl“)</p>
              </div>
              <button
                type="button"
                onClick={() => setIngredientGroups((g) => [...g, { title: '', text: '' }])}
                className="inline-flex items-center gap-1 rounded-xl bg-[var(--surface-soft)] hover:bg-[var(--border)] px-3 py-1.5 text-xs font-semibold transition"
              >
                <Plus className="h-3.5 w-3.5" />
                Gruppe
              </button>
            </div>

            {ingredientGroups.map((group, idx) => (
              <div key={idx} className="rounded-2xl border border-[var(--border)] bg-[var(--bg)]/60 p-3.5 space-y-2">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={group.title}
                    onChange={(e) =>
                      setIngredientGroups((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, title: e.target.value } : x))
                      )
                    }
                    placeholder="Abschnitt optional (z. B. Hefeteig, Für die Soße)"
                    className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold outline-none focus:border-[var(--accent)]"
                  />
                  {ingredientGroups.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setIngredientGroups((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="rounded-lg p-1.5 text-[var(--text-muted)] hover:text-red-500"
                      aria-label="Gruppe entfernen"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
                <textarea
                  rows={5}
                  value={group.text}
                  onChange={(e) =>
                    setIngredientGroups((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, text: e.target.value } : x))
                    )
                  }
                  placeholder={'250 ml Milch\n500 g Weizenmehl\n1/2 TL Salz'}
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-sm leading-relaxed outline-none focus:border-[var(--accent)]"
                />
              </div>
            ))}
          </div>

          {/* Step Groups */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold">Zubereitung</h3>
                <p className="text-xs text-[var(--text-muted)]">Ein Schritt pro Zeile</p>
              </div>
              <button
                type="button"
                onClick={() => setStepGroups((g) => [...g, { title: '', text: '' }])}
                className="inline-flex items-center gap-1 rounded-xl bg-[var(--surface-soft)] hover:bg-[var(--border)] px-3 py-1.5 text-xs font-semibold transition"
              >
                <Plus className="h-3.5 w-3.5" />
                Abschnitt
              </button>
            </div>

            {stepGroups.map((group, idx) => (
              <div key={idx} className="rounded-2xl border border-[var(--border)] bg-[var(--bg)]/60 p-3.5 space-y-2">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={group.title}
                    onChange={(e) =>
                      setStepGroups((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, title: e.target.value } : x))
                      )
                    }
                    placeholder="Abschnitt optional (z. B. Vorbereitung, Backen)"
                    className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold outline-none focus:border-[var(--accent)]"
                  />
                  {stepGroups.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setStepGroups((prev) => prev.filter((_, i) => i !== idx))}
                      className="rounded-lg p-1.5 text-[var(--text-muted)] hover:text-red-500"
                      aria-label="Abschnitt entfernen"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
                <textarea
                  rows={5}
                  value={group.text}
                  onChange={(e) =>
                    setStepGroups((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, text: e.target.value } : x))
                    )
                  }
                  placeholder={'Backofen auf 180 °C Ober-/Unterhitze vorheizen.\nAlle Zutaten zu einem glatten Teig verkneten und 25 Min. backen.'}
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-sm leading-relaxed outline-none focus:border-[var(--accent)]"
                />
              </div>
            ))}
          </div>

          {/* Notes, Nutrition, Source */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold mb-1.5">Anmerkungen / Tipps</label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="z. B. Schmeckt am nächsten Tag noch besser..."
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 text-sm outline-none focus:border-[var(--accent)]"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold mb-1.5">Nährwerte (Text)</label>
              <textarea
                rows={3}
                value={nutritionText}
                onChange={(e) => setNutritionText(e.target.value)}
                placeholder="z. B. 366 kcal pro Portion"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 text-sm outline-none focus:border-[var(--accent)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold mb-1.5">Quelle (URL)</label>
              <input
                type="url"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--accent)]"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold mb-1.5">Nährwert-Screenshot (optional)</label>
              {nutritionPreview ? (
                <div className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-2">
                  <img
                    src={nutritionPreview}
                    alt="Nährwerte"
                    className="h-12 w-20 rounded-lg object-cover bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setNutritionDataUrl(null);
                      setNutritionImageId(null);
                    }}
                    className="text-xs font-semibold text-red-600 dark:text-red-400 hover:underline"
                  >
                    Entfernen
                  </button>
                </div>
              ) : (
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border)] bg-[var(--bg)] py-2.5 text-xs font-medium text-[var(--text-muted)] hover:border-[var(--accent)]">
                  <ImagePlus className="h-4 w-4" />
                  Screenshot hochladen
                  <input type="file" accept="image/*" onChange={handleNutritionUpload} className="hidden" />
                </label>
              )}
            </div>
          </div>

          {/* Sticky Footer Actions */}
          <div className="sticky bottom-0 -mx-5 sm:-mx-6 -mb-5 flex items-center justify-end gap-2.5 border-t border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-xs px-5 py-4 sm:px-6 safe-bottom">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[var(--border)] px-4 py-2.5 text-sm font-semibold hover:bg-[var(--surface-soft)] transition"
            >
              Abbrechen
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition disabled:opacity-60"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {saving ? 'Speichere...' : isEditing ? 'Änderungen speichern' : 'Rezept speichern'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
