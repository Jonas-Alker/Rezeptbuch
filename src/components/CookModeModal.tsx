import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Flame,
  ListChecks,
  Pause,
  Play,
  RotateCcw,
  Sun,
  Timer,
  X,
} from 'lucide-react';
import type { RecipeDetail } from '../../shared/types';
import { detectTimersInStep, scaleIngredientLine } from '../../shared/ingredients';

interface CookModeModalProps {
  recipe: RecipeDetail;
  scaleFactor: number;
  displayServings: number | null;
  checkedIngredients: Set<string>;
  onToggleIngredient: (key: string) => void;
  checkedSteps: Set<number>;
  onToggleStep: (index: number) => void;
  onClose: () => void;
}

interface ActiveTimer {
  id: string;
  label: string;
  remainingSeconds: number;
  totalSeconds: number;
  running: boolean;
  finished: boolean;
}

interface FlattenedStep {
  index: number;
  groupTitle: string;
  text: string;
}

function playChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, now + i * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.22, now + i * 0.16 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.16 + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.16);
      osc.stop(now + i * 0.16 + 0.6);
    });
  } catch {
    // ignore audio restrictions
  }
}

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function CookModeModal({
  recipe,
  scaleFactor,
  displayServings,
  checkedIngredients,
  onToggleIngredient,
  checkedSteps,
  onToggleStep,
  onClose,
}: CookModeModalProps) {
  const steps = useMemo<FlattenedStep[]>(() => {
    const out: FlattenedStep[] = [];
    let idx = 0;
    for (const group of recipe.steps) {
      for (const item of group.items) {
        out.push({ index: idx++, groupTitle: group.title, text: item });
      }
    }
    return out;
  }, [recipe.steps]);

  const [activeStep, setActiveStep] = useState(0);
  const [mobileTab, setMobileTab] = useState<'steps' | 'ingredients'>('steps');
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [timers, setTimers] = useState<ActiveTimer[]>([]);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);

  // Screen Wake Lock to keep display awake while cooking
  useEffect(() => {
    let cancelled = false;
    const requestWakeLock = async () => {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void>; addEventListener?: (e: string, cb: () => void) => void }> };
        };
        if (!nav.wakeLock) return;
        const sentinel = await nav.wakeLock.request('screen');
        if (cancelled) {
          await sentinel.release();
          return;
        }
        wakeLockRef.current = sentinel;
        setWakeLockActive(true);
        sentinel.addEventListener?.('release', () => {
          if (!cancelled) setWakeLockActive(false);
        });
      } catch {
        setWakeLockActive(false);
      }
    };

    requestWakeLock();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        requestWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
      wakeLockRef.current?.release().catch(() => undefined);
    };
  }, []);

  // Keyboard navigation
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setActiveStep((s) => Math.min(steps.length - 1, s + 1));
      if (e.key === 'ArrowLeft') setActiveStep((s) => Math.max(0, s - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, steps.length]);

  // Countdown tick
  useEffect(() => {
    if (!timers.some((t) => t.running)) return;
    const id = window.setInterval(() => {
      setTimers((prev) =>
        prev.map((t) => {
          if (!t.running) return t;
          const next = t.remainingSeconds - 1;
          if (next <= 0) {
            playChime();
            return { ...t, remainingSeconds: 0, running: false, finished: true };
          }
          return { ...t, remainingSeconds: next };
        })
      );
    }, 1000);
    return () => window.clearInterval(id);
  }, [timers]);

  const startTimer = (label: string, seconds: number) => {
    setTimers((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random()}`,
        label,
        remainingSeconds: seconds,
        totalSeconds: seconds,
        running: true,
        finished: false,
      },
    ]);
  };

  const currentStepObj = steps[activeStep];
  const detectedTimers = currentStepObj ? detectTimersInStep(currentStepObj.text) : [];
  const progressPct = steps.length > 0 ? Math.round(((activeStep + 1) / steps.length) * 100) : 100;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[var(--bg)] text-[var(--text)]">
      {/* Top Bar */}
      <header className="flex items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface)] px-4 py-3 sm:px-6">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--accent)]">
            <Flame className="h-3.5 w-3.5" />
            <span>Kochmodus</span>
            {wakeLockActive && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium normal-case tracking-normal text-emerald-700 dark:text-emerald-300">
                <Sun className="h-3 w-3" />
                Bildschirm bleibt an
              </span>
            )}
          </div>
          <h2 className="truncate text-lg sm:text-xl font-semibold mt-0.5">{recipe.title}</h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3.5 py-2 text-sm font-medium hover:bg-[var(--border)] transition shrink-0"
        >
          <X className="h-4 w-4" />
          <span className="hidden sm:inline">Beenden</span>
        </button>
      </header>

      {/* Active Timers Strip */}
      {timers.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar border-b border-[var(--border)] bg-[var(--surface-soft)] px-4 py-2 sm:px-6">
          {timers.map((t) => (
            <div
              key={t.id}
              className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-medium shrink-0 ${
                t.finished
                  ? 'border-red-500 bg-red-500 text-white animate-pulse'
                  : 'border-[var(--border)] bg-[var(--surface)]'
              }`}
            >
              {t.finished ? <Bell className="h-4 w-4" /> : <Timer className="h-4 w-4 text-[var(--accent)]" />}
              <span>{t.label}:</span>
              <span className="font-mono font-bold">{formatClock(t.remainingSeconds)}</span>
              {!t.finished && (
                <button
                  type="button"
                  onClick={() =>
                    setTimers((prev) =>
                      prev.map((x) => (x.id === t.id ? { ...x, running: !x.running } : x))
                    )
                  }
                  className="rounded-full p-1 hover:bg-[var(--surface-soft)]"
                  aria-label={t.running ? 'Pause' : 'Start'}
                >
                  {t.running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  setTimers((prev) =>
                    prev.map((x) =>
                      x.id === t.id
                        ? { ...x, remainingSeconds: x.totalSeconds, running: false, finished: false }
                        : x
                    )
                  )
                }
                className="rounded-full p-1 hover:bg-black/10"
                aria-label="Zurücksetzen"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setTimers((prev) => prev.filter((x) => x.id !== t.id))}
                className="rounded-full p-1 hover:bg-black/10"
                aria-label="Timer entfernen"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Mobile Tab Switcher */}
      <div className="flex lg:hidden border-b border-[var(--border)] bg-[var(--surface)] px-4 pt-2 gap-2">
        <button
          type="button"
          onClick={() => setMobileTab('steps')}
          className={`flex-1 pb-2.5 text-sm font-semibold border-b-2 transition ${
            mobileTab === 'steps'
              ? 'border-[var(--accent)] text-[var(--accent)]'
              : 'border-transparent text-[var(--text-muted)]'
          }`}
        >
          Zubereitung ({steps.length})
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('ingredients')}
          className={`flex-1 pb-2.5 text-sm font-semibold border-b-2 transition ${
            mobileTab === 'ingredients'
              ? 'border-[var(--accent)] text-[var(--accent)]'
              : 'border-transparent text-[var(--text-muted)]'
          }`}
        >
          Zutaten {displayServings ? `(${displayServings})` : ''}
        </button>
      </div>

      {/* Main Split Body */}
      <div className="flex-1 overflow-hidden lg:grid lg:grid-cols-12">
        {/* Ingredients Sidebar */}
        <aside
          className={`${
            mobileTab === 'ingredients' ? 'block' : 'hidden'
          } lg:block lg:col-span-4 h-full overflow-y-auto border-r border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6`}
        >
          <div className="flex items-center justify-between mb-4">
            <h3 className="flex items-center gap-2 text-lg font-semibold">
              <ListChecks className="h-5 w-5 text-[var(--accent)]" />
              Zutaten
            </h3>
            {displayServings !== null && (
              <span className="rounded-full bg-[var(--surface-soft)] px-3 py-1 text-xs font-semibold text-[var(--text-muted)]">
                Für {displayServings} {recipe.servingsUnit || 'Portionen'}
              </span>
            )}
          </div>

          <div className="space-y-5">
            {recipe.ingredients.map((group, gi) => (
              <div key={gi}>
                {group.title && (
                  <h4 className="text-sm font-bold uppercase tracking-wider text-[var(--accent)] mb-2">
                    {group.title}
                  </h4>
                )}
                <ul className="space-y-2">
                  {group.items.map((item, ii) => {
                    const key = `${gi}-${ii}`;
                    const checked = checkedIngredients.has(key);
                    const scaled = scaleIngredientLine(item, scaleFactor);
                    return (
                      <li key={key}>
                        <button
                          type="button"
                          onClick={() => onToggleIngredient(key)}
                          className={`flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left text-base transition ${
                            checked
                              ? 'bg-[var(--surface-soft)]/60 text-[var(--text-muted)] line-through'
                              : 'bg-[var(--bg)] hover:bg-[var(--surface-soft)]'
                          }`}
                        >
                          <span
                            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${
                              checked
                                ? 'border-[var(--sage)] bg-[var(--sage)] text-white'
                                : 'border-[var(--border)] bg-[var(--surface)]'
                            }`}
                          >
                            {checked && <Check className="h-3.5 w-3.5" />}
                          </span>
                          <span>{scaled}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </aside>

        {/* Step Focus Area */}
        <main
          className={`${
            mobileTab === 'steps' ? 'flex' : 'hidden'
          } lg:flex lg:col-span-8 h-full flex-col justify-between overflow-y-auto p-5 sm:p-8`}
        >
          {steps.length === 0 ? (
            <div className="flex flex-1 items-center justify-center text-[var(--text-muted)]">
              Für dieses Rezept wurden noch keine Zubereitungsschritte hinterlegt.
            </div>
          ) : (
            <>
              <div>
                {/* Progress Bar */}
                <div className="mb-6">
                  <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-muted)] mb-2">
                    <span>
                      Schritt {activeStep + 1} von {steps.length}
                    </span>
                    <span>{progressPct}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-soft)]">
                    <div
                      className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>

                {/* Focused Step Card */}
                <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8 shadow-sm">
                  {currentStepObj.groupTitle && (
                    <div className="mb-3 inline-flex rounded-full bg-[var(--accent)]/12 px-3 py-1 text-xs font-bold uppercase tracking-wider text-[var(--accent)]">
                      {currentStepObj.groupTitle}
                    </div>
                  )}

                  <p className="text-xl sm:text-2xl leading-relaxed font-medium text-[var(--text)]">
                    {currentStepObj.text}
                  </p>

                  {/* Action pills: Mark done + Detected Timers */}
                  <div className="mt-6 flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => onToggleStep(currentStepObj.index)}
                      className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                        checkedSteps.has(currentStepObj.index)
                          ? 'bg-[var(--sage)] text-white'
                          : 'bg-[var(--surface-soft)] hover:bg-[var(--border)] text-[var(--text)]'
                      }`}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      {checkedSteps.has(currentStepObj.index) ? 'Erledigt' : 'Schritt abhaken'}
                    </button>

                    {detectedTimers.map((t) => (
                      <button
                        key={t.seconds}
                        type="button"
                        onClick={() => startTimer(t.label, t.seconds)}
                        className="inline-flex items-center gap-2 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent)]/10 px-4 py-2.5 text-sm font-semibold text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white transition"
                      >
                        <Timer className="h-4 w-4" />
                        Timer: {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Quick Step Overview Pills */}
                <div className="mt-6 flex flex-wrap gap-2">
                  {steps.map((s) => {
                    const isCurrent = s.index === activeStep;
                    const isDone = checkedSteps.has(s.index);
                    return (
                      <button
                        key={s.index}
                        type="button"
                        onClick={() => setActiveStep(s.index)}
                        className={`flex h-9 w-9 items-center justify-center rounded-xl text-sm font-semibold transition ${
                          isCurrent
                            ? 'bg-[var(--accent)] text-white shadow-sm'
                            : isDone
                              ? 'bg-[var(--sage)]/20 text-[var(--sage)]'
                              : 'bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)] hover:border-[var(--accent)]'
                        }`}
                      >
                        {isDone && !isCurrent ? <Check className="h-4 w-4" /> : s.index + 1}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => startTimer('5 Min.', 300)}
                    className="ml-auto inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)]"
                  >
                    <Timer className="h-3.5 w-3.5" />
                    +5 Min.
                  </button>
                  <button
                    type="button"
                    onClick={() => startTimer('10 Min.', 600)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)]"
                  >
                    <Timer className="h-3.5 w-3.5" />
                    +10 Min.
                  </button>
                </div>
              </div>

              {/* Big Prev / Next Navigation Footer */}
              <div className="mt-8 flex items-center gap-3 safe-bottom">
                <button
                  type="button"
                  disabled={activeStep === 0}
                  onClick={() => setActiveStep((s) => Math.max(0, s - 1))}
                  className="flex flex-1 items-center justify-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] py-4 text-base font-semibold transition hover:bg-[var(--surface-soft)] disabled:opacity-40"
                >
                  <ChevronLeft className="h-5 w-5" />
                  Zurück
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!checkedSteps.has(currentStepObj.index)) {
                      onToggleStep(currentStepObj.index);
                    }
                    if (activeStep < steps.length - 1) {
                      setActiveStep((s) => s + 1);
                    } else {
                      onClose();
                    }
                  }}
                  className="flex flex-[1.4] items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] py-4 text-base font-semibold text-white shadow-sm transition"
                >
                  <span>{activeStep < steps.length - 1 ? 'Nächster Schritt' : 'Fertig gekocht!'}</span>
                  <ChevronRight className="h-5 w-5" />
                </button>
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
