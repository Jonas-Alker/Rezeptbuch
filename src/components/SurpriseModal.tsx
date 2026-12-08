import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ChefHat,
  Clock,
  Croissant,
  Dices,
  Flame,
  RefreshCw,
  Sparkles,
  Utensils,
  X,
} from 'lucide-react';
import type { RecipeSummary } from '../../shared/types';
import { imageUrl } from '../lib/api';
import { formatMinutes, getDifficultyBadgeClass } from '../lib/theme';

type MoodChoice = 'all' | 'Kochen' | 'Backen' | 'Zubereiten';

interface SurpriseModalProps {
  recipes: RecipeSummary[];
  onSelectRecipe: (id: string) => void;
  onClose: () => void;
}

const MOODS: Array<{ id: MoodChoice; label: string; icon: typeof Sparkles }> = [
  { id: 'all', label: 'Egal', icon: Sparkles },
  { id: 'Kochen', label: 'Kochen', icon: Flame },
  { id: 'Backen', label: 'Backen', icon: Croissant },
  { id: 'Zubereiten', label: 'Zubereiten', icon: Utensils },
];

export function SurpriseModal({
  recipes,
  onSelectRecipe,
  onClose,
}: SurpriseModalProps) {
  const [mood, setMood] = useState<MoodChoice>('all');
  const [veggieOnly, setVeggieOnly] = useState(false);
  const [quickOnly, setQuickOnly] = useState(false);
  const [picked, setPicked] = useState<RecipeSummary | null>(null);

  const candidates = useMemo(() => {
    return recipes.filter((r) => {
      if (mood !== 'all' && r.method !== mood) return false;
      if (
        veggieOnly &&
        !r.dietary.includes('Vegan') &&
        !r.dietary.includes('Vegetarisch')
      ) {
        return false;
      }
      if (quickOnly) {
        const mins = r.totalMinutes ?? r.prepMinutes;
        if (mins === null || mins > 45) return false;
      }
      return true;
    });
  }, [recipes, mood, veggieOnly, quickOnly]);

  const rollRandom = (excludeId?: string | null) => {
    if (candidates.length === 0) {
      setPicked(null);
      return;
    }
    const pool =
      candidates.length > 1 && excludeId
        ? candidates.filter((r) => r.id !== excludeId)
        : candidates;
    const choice = pool[Math.floor(Math.random() * pool.length)];
    setPicked(choice);
  };

  useEffect(() => {
    rollRandom();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candidates]);

  const cover = imageUrl(picked?.coverImageId);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--accent)]/15 text-[var(--accent)]">
              <Dices className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-xl font-semibold leading-tight">Überrasch mich</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Worauf habt ihr heute Lust?
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-[var(--text-muted)] hover:bg-[var(--surface-soft)] transition"
            aria-label="Schließen"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mood Selector (Backen / Kochen / Zubereiten / Egal) */}
        <div className="grid grid-cols-4 gap-1.5 mb-3">
          {MOODS.map((m) => {
            const Icon = m.icon;
            const active = mood === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setMood(m.id)}
                className={`flex flex-col items-center justify-center gap-1 rounded-2xl border py-2.5 px-1 text-xs font-semibold transition ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-white shadow-xs'
                    : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>

        {/* Quick Optional Toggles */}
        <div className="flex items-center gap-2 mb-4">
          <button
            type="button"
            onClick={() => setVeggieOnly((v) => !v)}
            className={`rounded-full px-3 py-1 text-xs font-semibold border transition ${
              veggieOnly
                ? 'border-[var(--sage)] bg-[var(--sage)]/15 text-[var(--sage)]'
                : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text-muted)]'
            }`}
          >
            Vegetarisch / Vegan
          </button>
          <button
            type="button"
            onClick={() => setQuickOnly((q) => !q)}
            className={`rounded-full px-3 py-1 text-xs font-semibold border transition ${
              quickOnly
                ? 'border-[var(--accent)] bg-[var(--accent)]/12 text-[var(--accent)]'
                : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text-muted)]'
            }`}
          >
            ≤ 45 Min.
          </button>
          <span className="ml-auto text-[11px] font-medium text-[var(--text-muted)]">
            {candidates.length} zur Wahl
          </span>
        </div>

        {/* Picked Recipe Card */}
        {picked ? (
          <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg)]">
            <div className="relative aspect-[16/10] w-full overflow-hidden bg-[var(--surface-soft)]">
              {cover ? (
                <img
                  src={cover}
                  alt={picked.title}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-[var(--text-muted)]/40">
                  <ChefHat className="h-10 w-10" />
                </div>
              )}
              {(picked.totalMinutes !== null || picked.prepMinutes !== null) && (
                <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-black/65 backdrop-blur-md px-2.5 py-1 text-xs font-semibold text-white">
                  <Clock className="h-3.5 w-3.5" />
                  {formatMinutes(picked.totalMinutes ?? picked.prepMinutes)}
                </span>
              )}
            </div>
            <div className="p-4">
              <h3 className="font-serif-display text-xl font-semibold leading-snug">
                {picked.title}
              </h3>
              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-muted)]">
                {picked.method && (
                  <span className="rounded-full bg-[var(--surface-soft)] px-2.5 py-0.5 font-semibold text-[var(--text)]">
                    {picked.method}
                  </span>
                )}
                {picked.difficulty && (
                  <span className={`rounded-full px-2.5 py-0.5 font-semibold ${getDifficultyBadgeClass(picked.difficulty)}`}>
                    {picked.difficulty}
                  </span>
                )}
                {picked.categories.slice(0, 2).map((c) => (
                  <span key={c} className="text-[var(--text-muted)]">
                    · {c}
                  </span>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--bg)] px-4 py-10 text-center text-sm text-[var(--text-muted)]">
            Kein Rezept passt zu dieser Kombination. Probiere eine andere Auswahl!
          </div>
        )}

        {/* Action Buttons */}
        <div className="mt-4 flex gap-2.5 safe-bottom">
          <button
            type="button"
            disabled={candidates.length <= 1}
            onClick={() => rollRandom(picked?.id)}
            className="flex flex-1 items-center justify-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)] hover:bg-[var(--border)] py-3 text-sm font-semibold transition disabled:opacity-45"
          >
            <RefreshCw className="h-4 w-4" />
            Nochmal
          </button>
          <button
            type="button"
            disabled={!picked}
            onClick={() => {
              if (!picked) return;
              onClose();
              onSelectRecipe(picked.id);
            }}
            className="flex flex-[1.3] items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] py-3 text-sm font-semibold text-white shadow-xs transition disabled:opacity-45"
          >
            <span>Rezept öffnen</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
