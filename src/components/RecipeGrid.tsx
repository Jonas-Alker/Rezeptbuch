import { useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  BookOpen,
  ChefHat,
  Clock,
  Croissant,
  Flame,
  Gauge,
  LayoutGrid,
  Search,
  SlidersHorizontal,
  Table2,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import {
  CATEGORIES,
  DIETARY_TAGS,
  DIFFICULTIES,
  type RecipeSummary,
} from '../../shared/types';
import { imageUrl } from '../lib/api';
import {
  formatMinutes,
  getCategoryPillClass,
  getDietaryPillClass,
  getDifficultyBadgeClass,
} from '../lib/theme';

export type ViewTab =
  | 'all'
  | 'table'
  | 'backen'
  | 'kochen'
  | 'zubereiten'
  | 'kategorie'
  | 'schwierigkeit';

type SortKey = 'title-asc' | 'total-asc' | 'prep-asc' | 'recent';

interface RecipeGridProps {
  recipes: RecipeSummary[];
  cookbookTitle: string;
  heroImageId: string | null;
  activeTab: ViewTab;
  onChangeTab: (tab: ViewTab) => void;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  onSelectRecipe: (id: string) => void;
}

const VIEW_TABS: Array<{ id: ViewTab; label: string; icon: typeof LayoutGrid }> = [
  { id: 'all', label: 'Alle Rezepte', icon: LayoutGrid },
  { id: 'backen', label: 'Backen', icon: Croissant },
  { id: 'kochen', label: 'Kochen', icon: Flame },
  { id: 'zubereiten', label: 'Zubereiten', icon: Utensils },
  { id: 'kategorie', label: 'Kategorien', icon: BookOpen },
  { id: 'schwierigkeit', label: 'Schwierigkeit', icon: Gauge },
  { id: 'table', label: 'Tabelle', icon: Table2 },
];

export function RecipeGrid({
  recipes,
  cookbookTitle,
  heroImageId,
  activeTab,
  onChangeTab,
  searchInputRef,
  onSelectRecipe,
}: RecipeGridProps) {
  const localSearchRef = useRef<HTMLInputElement | null>(null);
  const effectiveSearchRef = searchInputRef || localSearchRef;

  const [query, setQuery] = useState('');
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [selectedDietary, setSelectedDietary] = useState<string[]>([]);
  const [selectedDifficulty, setSelectedDifficulty] = useState<string | null>(null);
  const [maxMinutes, setMaxMinutes] = useState<number | null>(null);
  const [sortBy, setSortBy] = useState<SortKey>('title-asc');
  const [showFilters, setShowFilters] = useState(false);

  const activeFilterCount =
    selectedCategories.length +
    selectedDietary.length +
    (selectedDifficulty ? 1 : 0) +
    (maxMinutes ? 1 : 0);

  const clearFilters = () => {
    setQuery('');
    setSelectedCategories([]);
    setSelectedDietary([]);
    setSelectedDifficulty(null);
    setMaxMinutes(null);
  };

  const filteredRecipes = useMemo(() => {
    const q = query.trim().toLowerCase();

    const list = recipes.filter((r) => {
      // View-specific base filter (matches Notion views!)
      if (activeTab === 'backen' && r.method !== 'Backen') return false;
      if (activeTab === 'kochen' && r.method !== 'Kochen') return false;
      if (activeTab === 'zubereiten' && r.method !== 'Zubereiten') return false;

      if (q) {
        const hay = [
          r.title,
          ...r.categories,
          ...r.dietary,
          r.method || '',
          r.difficulty || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      if (
        selectedCategories.length > 0 &&
        !selectedCategories.some((c) => r.categories.includes(c))
      ) {
        return false;
      }

      if (
        selectedDietary.length > 0 &&
        !selectedDietary.every((d) => r.dietary.includes(d))
      ) {
        return false;
      }

      if (selectedDifficulty && r.difficulty !== selectedDifficulty) {
        return false;
      }

      if (maxMinutes !== null) {
        const refTime = r.totalMinutes ?? r.prepMinutes;
        if (refTime === null || refTime > maxMinutes) return false;
      }

      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'title-asc') return a.title.localeCompare(b.title, 'de');
      if (sortBy === 'total-asc') {
        const at = a.totalMinutes ?? 99999;
        const bt = b.totalMinutes ?? 99999;
        return at - bt || a.title.localeCompare(b.title, 'de');
      }
      if (sortBy === 'prep-asc') {
        const ap = a.prepMinutes ?? 99999;
        const bp = b.prepMinutes ?? 99999;
        return ap - bp || a.title.localeCompare(b.title, 'de');
      }
      return b.updatedAt - a.updatedAt;
    });
  }, [
    recipes,
    activeTab,
    query,
    selectedCategories,
    selectedDietary,
    selectedDifficulty,
    maxMinutes,
    sortBy,
  ]);

  // Grouped views (Backen/Kochen/Zubereiten/Kategorie group by Kategorie; Schwierigkeit groups by Schwierigkeitsgrad)
  const groupedSections = useMemo(() => {
    const shouldGroupByCategory =
      activeTab === 'backen' ||
      activeTab === 'kochen' ||
      activeTab === 'zubereiten' ||
      activeTab === 'kategorie';

    if (shouldGroupByCategory) {
      const order = [...CATEGORIES, 'Ohne Kategorie'];
      const map = new Map<string, RecipeSummary[]>();
      for (const r of filteredRecipes) {
        const cats = r.categories.length > 0 ? r.categories : ['Ohne Kategorie'];
        for (const cat of cats) {
          if (!map.has(cat)) map.set(cat, []);
          map.get(cat)!.push(r);
        }
      }
      return [...map.entries()].sort((a, b) => {
        const ia = order.indexOf(a[0]);
        const ib = order.indexOf(b[0]);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      });
    }

    if (activeTab === 'schwierigkeit') {
      const order = [...DIFFICULTIES, 'Ohne Angabe'];
      const map = new Map<string, RecipeSummary[]>();
      for (const r of filteredRecipes) {
        const key = r.difficulty || 'Ohne Angabe';
        if (!map.has(key)) map.set(key, []);
        map.get(key)!.push(r);
      }
      return [...map.entries()].sort((a, b) => {
        const ia = order.indexOf(a[0]);
        const ib = order.indexOf(b[0]);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      });
    }

    return null;
  }, [filteredRecipes, activeTab]);

  const heroSrc = imageUrl(heroImageId);

  const toggleArr = (arr: string[], val: string, set: (v: string[]) => void) => {
    set(arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val]);
  };

  const renderCard = (r: RecipeSummary) => {
    const cover = imageUrl(r.coverImageId);
    return (
      <button
        key={r.id}
        type="button"
        onClick={() => onSelectRecipe(r.id)}
        className="group flex flex-col overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] text-left shadow-xs hover:shadow-md hover:border-[var(--accent)]/45 transition-all duration-200"
      >
        <div className="relative aspect-[16/10] w-full overflow-hidden bg-[var(--surface-soft)]">
          {cover ? (
            <img
              src={cover}
              alt={r.title}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-[var(--text-muted)]/40">
              <ChefHat className="h-10 w-10" />
            </div>
          )}

          {/* Subtle top-right time pill */}
          {(r.totalMinutes !== null || r.prepMinutes !== null) && (
            <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-black/60 backdrop-blur-md px-2.5 py-1 text-[11px] font-semibold text-white">
              <Clock className="h-3 w-3" />
              {formatMinutes(r.totalMinutes ?? r.prepMinutes)}
            </span>
          )}

          {/* Dietary badge top-left (e.g. Vegan/Scharf) */}
          {r.dietary.length > 0 && (
            <div className="absolute left-2.5 top-2.5 flex flex-wrap gap-1">
              {r.dietary.slice(0, 2).map((tag) => (
                <span
                  key={tag}
                  className="rounded-full bg-[#2C221C]/75 backdrop-blur-md px-2 py-0.5 text-[10px] font-semibold text-[#FAF6F0]"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-1 flex-col justify-between p-4">
          <div>
            <h3 className="font-serif-display text-lg font-semibold leading-snug text-[var(--text)] group-hover:text-[var(--accent)] transition-colors line-clamp-2">
              {r.title}
            </h3>

            {r.categories.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {r.categories.map((cat) => (
                  <span
                    key={cat}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getCategoryPillClass(cat)}`}
                  >
                    {cat}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-[var(--border)]/70 pt-2.5 text-xs text-[var(--text-muted)]">
            <div className="flex items-center gap-2">
              {r.difficulty && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${getDifficultyBadgeClass(r.difficulty)}`}
                >
                  {r.difficulty}
                </span>
              )}
              {r.method && <span>{r.method}</span>}
            </div>
            {r.servings !== null && (
              <span className="inline-flex items-center gap-1 font-medium">
                <Users className="h-3 w-3" />
                {r.servings}
              </span>
            )}
          </div>
        </div>
      </button>
    );
  };

  return (
    <div className="mx-auto max-w-7xl px-4 pb-28 sm:px-6">
      {/* Editorial Hero Banner */}
      <section className="relative mt-4 overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] shadow-sm">
        <div className="relative h-48 sm:h-60 w-full overflow-hidden bg-[#3B2E26]">
          {heroSrc && (
            <img
              src={heroSrc}
              alt={cookbookTitle}
              className="h-full w-full object-cover object-center opacity-85"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#1E1612]/85 via-[#1E1612]/35 to-[#1E1612]/15" />

          <div className="absolute inset-0 flex flex-col justify-end p-5 sm:p-8 text-white">
            <div className="inline-flex w-fit items-center gap-1.5 rounded-full bg-white/15 backdrop-blur-md px-3 py-1 text-xs font-semibold text-[#FAF6F0] mb-2">
              <BookOpen className="h-3.5 w-3.5" />
              {recipes.length} Rezepte gesammelt
            </div>
            <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight drop-shadow-xs">
              {cookbookTitle}
            </h1>
            <p className="mt-1.5 max-w-xl text-sm sm:text-base text-white/85">
              Kochen, Backen &amp; Lieblingsgerichte — mit Portionen-Rechner und Kochmodus.
            </p>
          </div>
        </div>
      </section>

      {/* View Tabs (matches all 7 Notion views) */}
      <div className="mt-5 flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {VIEW_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeTab(tab.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold transition ${
                active
                  ? 'bg-[var(--text)] text-[var(--bg)] shadow-xs'
                  : 'bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)] hover:border-[var(--accent)] hover:text-[var(--text)]'
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Search, Filter & Sort Toolbar */}
      <div className="mt-4 flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            ref={effectiveSearchRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rezept, Kategorie oder „Vegan“ suchen..."
            className="w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] pl-10 pr-9 py-2.5 text-sm outline-none focus:border-[var(--accent)] transition"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-[var(--text-muted)] hover:text-[var(--text)]"
              aria-label="Suche leeren"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowFilters((s) => !s)}
            className={`inline-flex items-center gap-2 rounded-2xl border px-4 py-2.5 text-sm font-semibold transition ${
              showFilters || activeFilterCount > 0
                ? 'border-[var(--accent)] bg-[var(--accent)]/12 text-[var(--accent)]'
                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-soft)]'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
            Filter
            {activeFilterCount > 0 && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--accent)] px-1.5 text-[11px] font-bold text-white">
                {activeFilterCount}
              </span>
            )}
          </button>

          <div className="relative flex-1 sm:flex-initial">
            <ArrowUpDown className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="w-full appearance-none rounded-2xl border border-[var(--border)] bg-[var(--surface)] pl-9 pr-7 py-2.5 text-sm font-medium outline-none focus:border-[var(--accent)] cursor-pointer"
              aria-label="Sortierung"
            >
              <option value="title-asc">Name A–Z</option>
              <option value="total-asc">Schnellste Gesamtzeit</option>
              <option value="prep-asc">Wenigste Arbeitszeit</option>
              <option value="recent">Zuletzt bearbeitet</option>
            </select>
          </div>
        </div>
      </div>

      {/* Expandable Filter Panel */}
      {showFilters && (
        <div className="mt-3 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 space-y-4 shadow-xs">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-2">
              Kategorie
            </div>
            <div className="flex flex-wrap gap-1.5">
              {CATEGORIES.map((cat) => {
                const active = selectedCategories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleArr(selectedCategories, cat, setSelectedCategories)}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? 'bg-[var(--accent)] text-white'
                        : 'bg-[var(--surface-soft)] text-[var(--text-muted)] hover:bg-[var(--border)]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-2">
                Ernährungshinweise
              </div>
              <div className="flex flex-wrap gap-1.5">
                {DIETARY_TAGS.map((tag) => {
                  const active = selectedDietary.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleArr(selectedDietary, tag, setSelectedDietary)}
                      className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                        active
                          ? 'bg-[var(--sage)] text-white'
                          : 'bg-[var(--surface-soft)] text-[var(--text-muted)] hover:bg-[var(--border)]'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-2">
                Schwierigkeitsgrad
              </div>
              <div className="flex flex-wrap gap-1.5">
                {DIFFICULTIES.map((diff) => {
                  const active = selectedDifficulty === diff;
                  return (
                    <button
                      key={diff}
                      type="button"
                      onClick={() => setSelectedDifficulty(active ? null : diff)}
                      className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                        active
                          ? 'bg-[var(--text)] text-[var(--bg)]'
                          : 'bg-[var(--surface-soft)] text-[var(--text-muted)] hover:bg-[var(--border)]'
                      }`}
                    >
                      {diff}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-2">
                Max. Gesamtzeit
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[30, 45, 60, 90].map((mins) => {
                  const active = maxMinutes === mins;
                  return (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setMaxMinutes(active ? null : mins)}
                      className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                        active
                          ? 'bg-[var(--accent)] text-white'
                          : 'bg-[var(--surface-soft)] text-[var(--text-muted)] hover:bg-[var(--border)]'
                      }`}
                    >
                      ≤ {mins} Min.
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {activeFilterCount > 0 && (
            <div className="flex justify-end border-t border-[var(--border)] pt-3">
              <button
                type="button"
                onClick={clearFilters}
                className="text-xs font-semibold text-[var(--accent)] hover:underline"
              >
                Alle Filter zurücksetzen
              </button>
            </div>
          )}
        </div>
      )}

      {/* Result Counter */}
      <div className="mt-4 flex items-center justify-between text-xs font-medium text-[var(--text-muted)]">
        <span>
          {filteredRecipes.length} {filteredRecipes.length === 1 ? 'Rezept' : 'Rezepte'}
          {(query || activeFilterCount > 0) ? ' gefunden' : ''}
        </span>
        {(query || activeFilterCount > 0) && (
          <button
            type="button"
            onClick={clearFilters}
            className="font-semibold text-[var(--accent)] hover:underline"
          >
            Zurücksetzen
          </button>
        )}
      </div>

      {/* Empty State */}
      {filteredRecipes.length === 0 ? (
        <div className="mt-10 rounded-3xl border border-dashed border-[var(--border)] bg-[var(--surface)] px-6 py-16 text-center">
          <ChefHat className="mx-auto h-10 w-10 text-[var(--text-muted)]/50" />
          <h3 className="mt-3 text-lg font-semibold">Keine passenden Rezepte gefunden</h3>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Probiere einen anderen Suchbegriff oder setze die Filter zurück.
          </p>
          <button
            type="button"
            onClick={clearFilters}
            className="mt-4 rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--accent-hover)] transition"
          >
            Filter zurücksetzen
          </button>
        </div>
      ) : activeTab === 'table' ? (
        /* Table View (like Notion Table) */
        <div className="mt-4 overflow-x-auto rounded-3xl border border-[var(--border)] bg-[var(--surface)] shadow-xs">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--surface-soft)]/60 text-xs uppercase tracking-wider text-[var(--text-muted)]">
                <th className="px-3.5 py-3 font-semibold">Name</th>
                <th className="px-2.5 py-3 font-semibold">Kategorie</th>
                <th className="px-2.5 py-3 font-semibold">Ernährung</th>
                <th className="px-2.5 py-3 font-semibold">Art</th>
                <th className="px-2.5 py-3 font-semibold">Level</th>
                <th className="px-2 py-3 font-semibold">Port.</th>
                <th className="px-2.5 py-3 font-semibold">Arbeit</th>
                <th className="px-3.5 py-3 font-semibold">Gesamt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]/70">
              {filteredRecipes.map((r) => (
                <tr
                  key={r.id}
                  onClick={() => onSelectRecipe(r.id)}
                  className="cursor-pointer hover:bg-[var(--surface-soft)]/60 transition"
                >
                  <td className="px-4 py-3 font-semibold text-[var(--text)]">
                    <div className="flex items-center gap-3">
                      {r.coverImageId && (
                        <img
                          src={imageUrl(r.coverImageId) || ''}
                          alt=""
                          loading="lazy"
                          className="h-9 w-12 shrink-0 rounded-lg object-cover"
                        />
                      )}
                      <span>{r.title}</span>
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap gap-1">
                      {r.categories.map((c) => (
                        <span key={c} className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${getCategoryPillClass(c)}`}>
                          {c}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap gap-1">
                      {r.dietary.map((d) => (
                        <span key={d} className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${getDietaryPillClass(d)}`}>
                          {d}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-3 py-3 text-[var(--text-muted)]">{r.method || '–'}</td>
                  <td className="px-3 py-3">
                    {r.difficulty ? (
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${getDifficultyBadgeClass(r.difficulty)}`}>
                        {r.difficulty}
                      </span>
                    ) : (
                      '–'
                    )}
                  </td>
                  <td className="px-3 py-3 text-[var(--text-muted)]">{r.servings ?? '–'}</td>
                  <td className="px-3 py-3">
                    {r.prepMinutes !== null ? (
                      <div className="flex items-center gap-2">
                        <span className="w-8 text-xs font-medium">{r.prepMinutes}</span>
                        <div className="h-1.5 w-14 overflow-hidden rounded-full bg-[var(--border)]">
                          <div
                            className="h-full rounded-full bg-[var(--sage)]"
                            style={{ width: `${Math.min(100, r.prepMinutes)}%` }}
                          />
                        </div>
                      </div>
                    ) : (
                      '–'
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {r.totalMinutes !== null ? (
                      <div className="flex items-center gap-2">
                        <span className="w-8 text-xs font-medium">{r.totalMinutes}</span>
                        <div className="h-1.5 w-14 overflow-hidden rounded-full bg-[var(--border)]">
                          <div
                            className="h-full rounded-full bg-[var(--accent)]"
                            style={{ width: `${Math.min(100, r.totalMinutes)}%` }}
                          />
                        </div>
                      </div>
                    ) : (
                      '–'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : groupedSections ? (
        /* Grouped Gallery Sections */
        <div className="mt-6 space-y-9">
          {groupedSections.map(([groupName, items]) => (
            <section key={groupName}>
              <div className="mb-3.5 flex items-center gap-2.5">
                <h2 className="text-xl sm:text-2xl font-semibold">{groupName}</h2>
                <span className="rounded-full bg-[var(--surface-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--text-muted)]">
                  {items.length}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
                {items.map(renderCard)}
              </div>
            </section>
          ))}
        </div>
      ) : (
        /* Flat Gallery Grid */
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
          {filteredRecipes.map(renderCard)}
        </div>
      )}
    </div>
  );
}
