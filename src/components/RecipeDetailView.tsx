import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChefHat,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Flame,
  Gauge,
  Heart,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  Share2,
  Sparkles,
  Timer,
  Trash2,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import type { RecipeDetail } from '../../shared/types';
import { detectTimersInStep, scaleIngredientLine } from '../../shared/ingredients';
import { imageUrl } from '../lib/api';
import {
  formatMinutes,
  getCategoryPillClass,
  getDietaryPillClass,
  getDifficultyBadgeClass,
} from '../lib/theme';
import { CookModeModal } from './CookModeModal';

interface RecipeDetailViewProps {
  recipe: RecipeDetail;
  isAdmin: boolean;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  onBack: () => void;
  onEdit: () => void;
  onDelete: () => Promise<void>;
}

export function RecipeDetailView({
  recipe,
  isAdmin,
  isFavorite,
  onToggleFavorite,
  onBack,
  onEdit,
  onDelete,
}: RecipeDetailViewProps) {
  const baseServings = recipe.servings && recipe.servings > 0 ? recipe.servings : null;
  const [targetServings, setTargetServings] = useState<number>(baseServings ?? 4);
  const [manualFactor, setManualFactor] = useState<number>(1);
  const [checkedIngredients, setCheckedIngredients] = useState<Set<string>>(new Set());
  const [checkedSteps, setCheckedSteps] = useState<Set<number>>(new Set());
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  const [cookModeOpen, setCookModeOpen] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);

  // Quick inline countdown timer (outside CookMode too!)
  const [quickTimer, setQuickTimer] = useState<{ label: string; remaining: number } | null>(null);

  useEffect(() => {
    setTargetServings(baseServings ?? 4);
    setManualFactor(1);
    setCheckedIngredients(new Set());
    setCheckedSteps(new Set());
    setCollapsedGroups(new Set());
    setQuickTimer(null);
  }, [recipe.id, baseServings]);

  useEffect(() => {
    if (!quickTimer || quickTimer.remaining <= 0) return;
    const id = window.setInterval(() => {
      setQuickTimer((prev) => {
        if (!prev) return null;
        if (prev.remaining <= 1) return { ...prev, remaining: 0 };
        return { ...prev, remaining: prev.remaining - 1 };
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [quickTimer]);

  const scaleFactor = useMemo(() => {
    if (baseServings) return targetServings / baseServings;
    return manualFactor;
  }, [baseServings, targetServings, manualFactor]);

  const displayServings = baseServings ? targetServings : null;

  const toggleIngredient = (key: string) => {
    setCheckedIngredients((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleStep = (idx: number) => {
    setCheckedSteps((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const toggleGroup = (key: string) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleShare = async () => {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: recipe.title, url });
        return;
      } catch {
        // user cancelled
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleConfirmDelete = async () => {
    setDeleting(true);
    try {
      await onDelete();
    } finally {
      setDeleting(false);
    }
  };

  const coverSrc = imageUrl(recipe.coverImageId);
  const nutritionSrc = imageUrl(recipe.nutritionImageId);
  const prepPct = recipe.prepMinutes ? Math.min(100, Math.round((recipe.prepMinutes / 100) * 100)) : 0;
  const totalPct = recipe.totalMinutes ? Math.min(100, Math.round((recipe.totalMinutes / 100) * 100)) : 0;

  let runningStepIdx = 0;

  return (
    <article className="mx-auto max-w-4xl px-4 pb-8 pt-4 sm:px-6 sm:pt-6">
      {/* Top Action Row */}
      <div className="mb-4 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-sm font-medium hover:bg-[var(--surface-soft)] transition"
        >
          <ArrowLeft className="h-4 w-4" />
          Alle Rezepte
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleFavorite}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-medium transition ${
              isFavorite
                ? 'border-[#C85A5A]/50 bg-[#C85A5A]/12 text-[#C85A5A]'
                : 'border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-soft)]'
            }`}
            title={isFavorite ? 'Aus Favoriten entfernen' : 'Als Favorit merken'}
          >
            <Heart className={`h-4 w-4 ${isFavorite ? 'fill-current' : ''}`} />
            <span className="hidden sm:inline">{isFavorite ? 'Gemerkt' : 'Merken'}</span>
          </button>

          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm font-medium hover:bg-[var(--surface-soft)] transition"
            title="Link teilen"
          >
            <Share2 className="h-4 w-4" />
            <span className="hidden sm:inline">{copiedShare ? 'Kopiert!' : 'Teilen'}</span>
          </button>

          {isAdmin && (
            <>
              <button
                type="button"
                onClick={onEdit}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm font-medium hover:border-[var(--accent)] hover:text-[var(--accent)] transition"
              >
                <Pencil className="h-4 w-4" />
                <span className="hidden sm:inline">Bearbeiten</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10 transition"
                aria-label="Rezept löschen"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Provisional Cloudflare AI Review Notice */}
      {recipe.needsReview && (
        <div className="mb-4 flex items-start gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/12 px-4 py-3 text-sm text-amber-900 dark:text-amber-200">
          <Sparkles className="mt-0.5 h-4.5 w-4.5 shrink-0 text-amber-600 dark:text-amber-400" />
          <div>
            <p className="font-semibold">Noch zu überprüfen (Cloudflare KI-Entwurf)</p>
            <p className="text-xs opacity-90 mt-0.5">
              Dieses Rezept wurde vorläufig per Cloudflare-KI aus deinen Fotos erstellt und wird automatisch von Antigravity gegen die Originalfotos geprüft, sobald dein PC wieder erreichbar ist.
            </p>
          </div>
        </div>
      )}

      {/* Hero Cover + Title Card */}
      <div className="overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] shadow-sm">
        {coverSrc ? (
          <div className="relative h-60 sm:h-80 w-full overflow-hidden bg-[var(--surface-soft)]">
            <img
              src={coverSrc}
              alt={recipe.title}
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/15 to-transparent" />
            <div className="absolute bottom-0 left-0 right-0 p-5 sm:p-7 text-white">
              <div className="flex flex-wrap gap-1.5 mb-2.5">
                {recipe.categories.map((cat) => (
                  <span
                    key={cat}
                    className="rounded-full bg-white/20 backdrop-blur-md px-2.5 py-0.5 text-xs font-semibold text-white"
                  >
                    {cat}
                  </span>
                ))}
                {recipe.dietary.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full bg-[#5E7C60]/85 backdrop-blur-md px-2.5 py-0.5 text-xs font-semibold text-white"
                  >
                    {tag}
                  </span>
                ))}
              </div>
              <h1 className="text-2xl sm:text-4xl font-semibold leading-tight drop-shadow-xs">
                {recipe.title}
              </h1>
            </div>
          </div>
        ) : (
          <div className="p-6 sm:p-8 border-b border-[var(--border)]">
            <div className="flex flex-wrap gap-1.5 mb-3">
              {recipe.categories.map((cat) => (
                <span key={cat} className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${getCategoryPillClass(cat)}`}>
                  {cat}
                </span>
              ))}
              {recipe.dietary.map((tag) => (
                <span key={tag} className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getDietaryPillClass(tag)}`}>
                  {tag}
                </span>
              ))}
            </div>
            <h1 className="text-2xl sm:text-4xl font-semibold leading-tight">{recipe.title}</h1>
          </div>
        )}

        {/* Metadata Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 sm:p-6 bg-[var(--surface)]">
          <div className="rounded-2xl bg-[var(--surface-soft)]/70 p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
              <Timer className="h-3.5 w-3.5 text-[var(--sage)]" />
              Arbeitszeit
            </div>
            <div className="mt-1 text-base font-bold">{formatMinutes(recipe.prepMinutes)}</div>
            {recipe.prepMinutes !== null && (
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--border)]">
                <div className="h-full rounded-full bg-[var(--sage)]" style={{ width: `${prepPct}%` }} />
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-[var(--surface-soft)]/70 p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
              <Clock className="h-3.5 w-3.5 text-[var(--accent)]" />
              Gesamtzeit
            </div>
            <div className="mt-1 text-base font-bold">{formatMinutes(recipe.totalMinutes)}</div>
            {recipe.totalMinutes !== null && (
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--border)]">
                <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${totalPct}%` }} />
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-[var(--surface-soft)]/70 p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
              <Gauge className="h-3.5 w-3.5" />
              Schwierigkeit
            </div>
            <div className="mt-1.5">
              {recipe.difficulty ? (
                <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${getDifficultyBadgeClass(recipe.difficulty)}`}>
                  {recipe.difficulty}
                </span>
              ) : (
                <span className="text-base font-bold">–</span>
              )}
            </div>
          </div>

          <div className="rounded-2xl bg-[var(--surface-soft)]/70 p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
              <Utensils className="h-3.5 w-3.5" />
              Zubereitung
            </div>
            <div className="mt-1 text-base font-bold">{recipe.method || '–'}</div>
          </div>
        </div>

        {/* Cook Mode CTA Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] bg-[var(--surface-soft)]/40 px-4 py-3.5 sm:px-6">
          <div className="flex flex-wrap items-center gap-1.5">
            {recipe.dietary.map((tag) => (
              <span
                key={tag}
                className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${getDietaryPillClass(tag)}`}
              >
                {tag}
              </span>
            ))}
            {recipe.sourceUrl && (
              <a
                href={recipe.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-0.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--accent)] transition"
              >
                <ExternalLink className="h-3 w-3" />
                Quelle öffnen
              </a>
            )}
          </div>

          <button
            type="button"
            onClick={() => setCookModeOpen(true)}
            className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition"
          >
            <Flame className="h-4 w-4" />
            Kochmodus starten
          </button>
        </div>
      </div>

      {/* Inline Quick Timer Pill */}
      {quickTimer && (
        <div className="mt-4 flex items-center justify-between rounded-2xl border border-[var(--accent)]/40 bg-[var(--accent)]/12 px-4 py-3 text-sm font-semibold">
          <div className="flex items-center gap-2 text-[var(--accent)]">
            <Timer className="h-4 w-4" />
            <span>
              {quickTimer.remaining === 0
                ? `Timer (${quickTimer.label}) fertig!`
                : `Timer (${quickTimer.label}): ${Math.floor(quickTimer.remaining / 60)}:${String(quickTimer.remaining % 60).padStart(2, '0')}`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setQuickTimer(null)}
            className="rounded-lg p-1 hover:bg-black/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Main Content: Ingredients + Steps */}
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Ingredients Column */}
        <section className="lg:col-span-5">
          <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 shadow-xs lg:sticky lg:top-20">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="text-xl font-semibold">Zutaten</h2>
              {Math.abs(scaleFactor - 1) > 0.01 && (
                <button
                  type="button"
                  onClick={() => {
                    setTargetServings(baseServings ?? 4);
                    setManualFactor(1);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--accent)]/10 transition"
                >
                  <RotateCcw className="h-3 w-3" />
                  Original
                </button>
              )}
            </div>

            {/* Portionen-Umrechner */}
            <div className="mb-5 flex items-center justify-between gap-2 rounded-2xl bg-[var(--surface-soft)] p-3">
              <div className="flex items-center gap-2 text-sm font-medium">
                <Users className="h-4 w-4 text-[var(--accent)]" />
                <span>
                  {baseServings
                    ? `${targetServings} ${recipe.servingsUnit || 'Portionen'}`
                    : `Menge ×${manualFactor.toFixed(manualFactor % 1 === 0 ? 0 : 1).replace('.', ',')}`}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (baseServings) {
                      setTargetServings((s) => Math.max(1, s - (s > 10 ? 2 : 1)));
                    } else {
                      setManualFactor((f) => Math.max(0.5, Math.round((f - 0.5) * 10) / 10));
                    }
                  }}
                  className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--accent)] transition"
                  aria-label="Weniger Portionen"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (baseServings) {
                      setTargetServings((s) => Math.min(100, s + (s >= 10 ? 2 : 1)));
                    } else {
                      setManualFactor((f) => Math.min(5, Math.round((f + 0.5) * 10) / 10));
                    }
                  }}
                  className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--accent)] transition"
                  aria-label="Mehr Portionen"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>

            {recipe.ingredients.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">
                Noch keine Zutaten eingetragen.
              </p>
            ) : (
              <div className="space-y-4">
                {recipe.ingredients.map((group, gi) => {
                  const groupKey = `ing-${gi}`;
                  const isCollapsed = collapsedGroups.has(groupKey);
                  return (
                    <div key={groupKey}>
                      {group.title && (
                        <button
                          type="button"
                          onClick={() => toggleGroup(groupKey)}
                          className="mb-2 flex w-full items-center justify-between text-left text-xs font-bold uppercase tracking-wider text-[var(--accent)]"
                        >
                          <span>{group.title}</span>
                          {isCollapsed ? (
                            <ChevronDown className="h-4 w-4" />
                          ) : (
                            <ChevronUp className="h-4 w-4" />
                          )}
                        </button>
                      )}
                      {!isCollapsed && (
                        <ul className="space-y-1.5">
                          {group.items.map((item, ii) => {
                            const key = `${gi}-${ii}`;
                            const checked = checkedIngredients.has(key);
                            const scaled = scaleIngredientLine(item, scaleFactor);
                            return (
                              <li key={key}>
                                <button
                                  type="button"
                                  onClick={() => toggleIngredient(key)}
                                  className={`flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm leading-snug transition ${
                                    checked
                                      ? 'text-[var(--text-muted)] line-through opacity-65'
                                      : 'hover:bg-[var(--surface-soft)]/70'
                                  }`}
                                >
                                  <span
                                    className={`mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-md border transition ${
                                      checked
                                        ? 'border-[var(--sage)] bg-[var(--sage)] text-white'
                                        : 'border-[var(--border)] bg-[var(--bg)]'
                                    }`}
                                  >
                                    {checked && <Check className="h-3 w-3" />}
                                  </span>
                                  <span>{scaled}</span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Steps & Extras Column */}
        <section className="lg:col-span-7 space-y-6">
          <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 shadow-xs">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-xl font-semibold flex items-center gap-2">
                <ChefHat className="h-5 w-5 text-[var(--accent)]" />
                Zubereitung
              </h2>
              {checkedSteps.size > 0 && (
                <button
                  type="button"
                  onClick={() => setCheckedSteps(new Set())}
                  className="text-xs font-medium text-[var(--text-muted)] hover:text-[var(--accent)]"
                >
                  Haken zurücksetzen
                </button>
              )}
            </div>

            {recipe.steps.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">
                Noch keine Zubereitungsschritte hinterlegt.
              </p>
            ) : (
              <div className="space-y-6">
                {recipe.steps.map((group, gi) => (
                  <div key={gi}>
                    {group.title && (
                      <h3 className="text-base font-semibold text-[var(--accent)] mb-3">
                        {group.title}
                      </h3>
                    )}
                    <ol className="space-y-3">
                      {group.items.map((step, si) => {
                        const idx = runningStepIdx++;
                        const done = checkedSteps.has(idx);
                        const timers = detectTimersInStep(step);
                        return (
                          <li
                            key={`${gi}-${si}`}
                            className={`rounded-2xl border p-4 transition ${
                              done
                                ? 'border-[var(--sage)]/30 bg-[var(--sage)]/5 opacity-75'
                                : 'border-[var(--border)] bg-[var(--bg)]/50'
                            }`}
                          >
                            <div className="flex items-start gap-3">
                              <button
                                type="button"
                                onClick={() => toggleStep(idx)}
                                className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold transition ${
                                  done
                                    ? 'bg-[var(--sage)] text-white'
                                    : 'bg-[var(--accent)]/15 text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white'
                                }`}
                                aria-label={`Schritt ${idx + 1} abhaken`}
                              >
                                {done ? <Check className="h-4 w-4" /> : idx + 1}
                              </button>
                              <div className="flex-1 min-w-0">
                                <p
                                  onClick={() => toggleStep(idx)}
                                  className={`cursor-pointer text-[15px] leading-relaxed ${
                                    done ? 'line-through text-[var(--text-muted)]' : ''
                                  }`}
                                >
                                  {step}
                                </p>
                                {timers.length > 0 && (
                                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                                    {timers.map((t) => (
                                      <button
                                        key={t.seconds}
                                        type="button"
                                        onClick={() =>
                                          setQuickTimer({ label: t.label, remaining: t.seconds })
                                        }
                                        className="inline-flex items-center gap-1 rounded-lg bg-[var(--surface)] border border-[var(--border)] px-2.5 py-1 text-xs font-semibold text-[var(--accent)] hover:border-[var(--accent)] transition"
                                      >
                                        <Timer className="h-3 w-3" />
                                        {t.label}
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Notes */}
          {recipe.notes && (
            <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 shadow-xs">
              <h2 className="text-lg font-semibold mb-2">Anmerkungen</h2>
              <p className="whitespace-pre-line text-sm leading-relaxed text-[var(--text-muted)]">
                {recipe.notes}
              </p>
            </div>
          )}

          {/* Nutrition */}
          {(recipe.nutritionText || nutritionSrc) && (
            <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 shadow-xs">
              <h2 className="text-lg font-semibold mb-3">Nährwerte</h2>
              {recipe.nutritionText && (
                <p className="whitespace-pre-line text-sm leading-relaxed text-[var(--text-muted)] mb-3">
                  {recipe.nutritionText}
                </p>
              )}
              {nutritionSrc && (
                <button
                  type="button"
                  onClick={() => setLightboxUrl(nutritionSrc)}
                  className="block w-full overflow-hidden rounded-2xl border border-[var(--border)] bg-white p-2 hover:opacity-95 transition"
                >
                  <img
                    src={nutritionSrc}
                    alt="Nährwerttabelle"
                    className="w-full h-auto rounded-xl object-contain"
                  />
                </button>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Cook Mode Fullscreen Modal */}
      {cookModeOpen && (
        <CookModeModal
          recipe={recipe}
          scaleFactor={scaleFactor}
          displayServings={displayServings}
          checkedIngredients={checkedIngredients}
          onToggleIngredient={toggleIngredient}
          checkedSteps={checkedSteps}
          onToggleStep={toggleStep}
          onClose={() => setCookModeOpen(false)}
        />
      )}

      {/* Image Lightbox */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            className="absolute right-4 top-4 rounded-full bg-white/15 p-2.5 text-white hover:bg-white/25"
            aria-label="Schließen"
          >
            <X className="h-6 w-6" />
          </button>
          <img
            src={lightboxUrl}
            alt="Vergrößerte Ansicht"
            className="max-h-[90dvh] max-w-full rounded-2xl bg-white p-2 object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setConfirmDelete(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-semibold">Rezept wirklich löschen?</h3>
            <p className="mt-2 text-sm text-[var(--text-muted)]">
              „{recipe.title}“ wird dauerhaft aus dem Rezeptbuch entfernt.
            </p>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="flex-1 rounded-xl border border-[var(--border)] py-2.5 text-sm font-semibold hover:bg-[var(--surface-soft)]"
              >
                Abbrechen
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="flex-1 rounded-xl bg-red-600 hover:bg-red-700 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
              >
                {deleting ? 'Lösche...' : 'Löschen'}
              </button>
            </div>
          </div>
        </div>
      )}
    </article>
  );
}
