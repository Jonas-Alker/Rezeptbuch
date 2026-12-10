import { useMemo, useRef, useState } from 'react';
import {
  ChefHat,
  Clock,
  Dices,
  Heart,
  LayoutGrid,
  Search,
  SlidersHorizontal,
  Table2,
  X,
} from 'lucide-react';
import {
  CATEGORIES,
  DIETARY_TAGS,
  DIFFICULTIES,
  METHODS,
  type RecipeSummary,
} from '../../shared/types';
import { imageUrl } from '../lib/api';
import {
  formatMinutes,
  getCategoryPillClass,
  getDietaryPillClass,
  getDifficultyBadgeClass,
} from '../lib/theme';

export type CategoryFilter = 'all' | 'favorites' | (typeof CATEGORIES)[number];
type DisplayMode = 'grid' | 'table';
type SortKey = 'title-asc' | 'total-asc' | 'prep-asc' | 'recent' | 'favorites';

interface RecipeGridProps {
  recipes: RecipeSummary[];
  cookbookTitle: string;
  heroImageId: string | null;
  activeCategory: CategoryFilter;
  onChangeCategory: (cat: CategoryFilter) => void;
  favorites: Set<string>;
  onToggleFavorite: (id: string) => void;
  onOpenSurprise: () => void;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  onSelectRecipe: (id: string) => void;
}

export function RecipeGrid({
  recipes,
  cookbookTitle,
  heroImageId,
  activeCategory,
  onChangeCategory,
  favorites,
  onToggleFavorite,
  onOpenSurprise,
  searchInputRef,
  onSelectRecipe,
}: RecipeGridProps) {
  const localSearchRef = useRef<HTMLInputElement | null>(null);
  const effectiveSearchRef = searchInputRef || localSearchRef;

  const [query, setQuery] = useState('');
  const [displayMode, setDisplayMode] = useState<DisplayMode>('grid');
  const [selectedMethod, setSelectedMethod] = useState<string | null>(null);
  const [selectedDietary, setSelectedDietary] = useState<string[]>([]);
  const [selectedDifficulty, setSelectedDifficulty] = useState<string | null>(null);
  const [maxMinutes, setMaxMinutes] = useState<number | null>(null);
  const [sortBy, setSortBy] = useState<SortKey>('title-asc');
  const [showFilters, setShowFilters] = useState(false);

  const activeFilterCount =
    (selectedMethod ? 1 : 0) +
    selectedDietary.length +
    (selectedDifficulty ? 1 : 0) +
    (maxMinutes ? 1 : 0) +
    (sortBy !== 'title-asc' ? 1 : 0);

  const clearAllFilters = () => {
    setQuery('');
    setSelectedMethod(null);
    setSelectedDietary([]);
    setSelectedDifficulty(null);
    setMaxMinutes(null);
    setSortBy('title-asc');
    if (activeCategory !== 'all') onChangeCategory('all');
  };

  const filteredRecipes = useMemo(() => {
    const q = query.trim().toLowerCase();

    const list = recipes.filter((r) => {
      if (activeCategory === 'favorites' && !favorites.has(r.id)) return false;
      if (
        activeCategory !== 'all' &&
        activeCategory !== 'favorites' &&
        !r.categories.includes(activeCategory)
      ) {
        return false;
      }

      if (selectedMethod && r.method !== selectedMethod) return false;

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
      if (sortBy === 'favorites') {
        const af = favorites.has(a.id) ? 0 : 1;
        const bf = favorites.has(b.id) ? 0 : 1;
        if (af !== bf) return af - bf;
        return a.title.localeCompare(b.title, 'de');
      }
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
      if (sortBy === 'recent') {
        return b.updatedAt - a.updatedAt;
      }
      return a.title.localeCompare(b.title, 'de');
    });
  }, [
    recipes,
    activeCategory,
    favorites,
    selectedMethod,
    query,
    selectedDietary,
    selectedDifficulty,
    maxMinutes,
    sortBy,
  ]);

  const heroSrc = imageUrl(heroImageId);

  const toggleDietary = (tag: string) => {
    setSelectedDietary((prev) =>
      prev.includes(tag) ? prev.filter((x) => x !== tag) : [...prev, tag]
    );
  };

  return (
    <div className="mx-auto max-w-7xl px-3.5 sm:px-6 pb-8">
      {/* Slim Editorial Hero — Desktop/Tablet only so Mobile opens straight to recipes */}
      <section className="hidden sm:block relative mt-5 overflow-hidden rounded-3xl border border-[var(--border)] bg-[#3B2E26] shadow-xs">
        <div className="relative h-32 w-full overflow-hidden">
          {heroSrc && (
            <img
              src={heroSrc}
              alt={cookbookTitle}
              className="h-full w-full object-cover object-center opacity-80"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-r from-[#1E1612]/85 via-[#1E1612]/45 to-[#1E1612]/25" />

          <div className="absolute inset-0 flex items-center justify-between gap-4 px-7 text-white">
            <div>
              <h1 className="text-3xl font-semibold tracking-tight drop-shadow-xs">
                {cookbookTitle}
              </h1>
              <p className="mt-1 text-sm text-white/85">
                {recipes.length} Rezepte zum Kochen, Backen &amp; Genießen
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenSurprise}
              className="inline-flex items-center gap-2 rounded-2xl bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/20 px-4 py-2.5 text-sm font-semibold text-white transition shrink-0"
            >
              <Dices className="h-4 w-4" />
              Überrasch mich
            </button>
          </div>
        </div>
      </section>

      {/* Single Compact Search + Filter + View Toolbar */}
      <div className="mt-3 sm:mt-4 flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            ref={effectiveSearchRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rezept suchen..."
            className="w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] pl-9 pr-8 py-2.5 text-sm outline-none focus:border-[var(--accent)] transition"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-[var(--text-muted)] hover:text-[var(--text)]"
              aria-label="Suche leeren"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowFilters((s) => !s)}
          className={`relative inline-flex h-10.5 items-center gap-1.5 rounded-2xl border px-3.5 text-sm font-semibold transition shrink-0 ${
            showFilters || activeFilterCount > 0
              ? 'border-[var(--accent)] bg-[var(--accent)]/12 text-[var(--accent)]'
              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-soft)]'
          }`}
          aria-label="Filter und Sortierung"
        >
          <SlidersHorizontal className="h-4 w-4" />
          <span className="hidden sm:inline">Filter</span>
          {activeFilterCount > 0 && (
            <span className="flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[10px] font-bold text-white">
              {activeFilterCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setDisplayMode((m) => (m === 'grid' ? 'table' : 'grid'))}
          className="inline-flex h-10.5 w-10.5 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)] transition shrink-0"
          aria-label={displayMode === 'grid' ? 'Tabellenansicht' : 'Galerieansicht'}
          title={displayMode === 'grid' ? 'Als Tabelle anzeigen' : 'Als Galerie anzeigen'}
        >
          {displayMode === 'grid' ? <Table2 className="h-4 w-4" /> : <LayoutGrid className="h-4 w-4" />}
        </button>
      </div>

      {/* Single Calm Category Pill Strip */}
      <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        <button
          type="button"
          onClick={() => onChangeCategory('all')}
          className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs sm:text-sm font-semibold transition ${
            activeCategory === 'all'
              ? 'bg-[var(--text)] text-[var(--bg)]'
              : 'bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]'
          }`}
        >
          Alle
        </button>

        <button
          type="button"
          onClick={() => onChangeCategory('favorites')}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs sm:text-sm font-semibold transition ${
            activeCategory === 'favorites'
              ? 'bg-[#C85A5A] text-white'
              : 'bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]'
          }`}
        >
          <Heart className={`h-3.5 w-3.5 ${activeCategory === 'favorites' ? 'fill-current' : ''}`} />
          Favoriten
          {favorites.size > 0 && (
            <span className="opacity-80">({favorites.size})</span>
          )}
        </button>

        {CATEGORIES.map((cat) => {
          const active = activeCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => onChangeCategory(active ? 'all' : cat)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs sm:text-sm font-semibold transition ${
                active
                  ? 'bg-[var(--accent)] text-white'
                  : 'bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      {/* Expandable Filter & Sort Drawer */}
      {showFilters && (
        <div className="mt-2.5 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 space-y-4 shadow-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-2">
                Zubereitung
              </div>
              <div className="flex flex-wrap gap-1.5">
                {METHODS.map((m) => {
                  const active = selectedMethod === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setSelectedMethod(active ? null : m)}
                      className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                        active
                          ? 'bg-[var(--accent)] text-white'
                          : 'bg-[var(--surface-soft)] text-[var(--text-muted)] hover:bg-[var(--border)]'
                      }`}
                    >
                      {m}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-2">
                Ernährung
              </div>
              <div className="flex flex-wrap gap-1.5">
                {DIETARY_TAGS.map((tag) => {
                  const active = selectedDietary.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleDietary(tag)}
                      className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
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
              <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-2">
                Schwierigkeit &amp; Zeit
              </div>
              <div className="flex flex-wrap gap-1.5">
                {DIFFICULTIES.map((diff) => {
                  const active = selectedDifficulty === diff;
                  return (
                    <button
                      key={diff}
                      type="button"
                      onClick={() => setSelectedDifficulty(active ? null : diff)}
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                        active
                          ? 'bg-[var(--text)] text-[var(--bg)]'
                          : 'bg-[var(--surface-soft)] text-[var(--text-muted)] hover:bg-[var(--border)]'
                      }`}
                    >
                      {diff}
                    </button>
                  );
                })}
                {[30, 45, 60].map((mins) => {
                  const active = maxMinutes === mins;
                  return (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setMaxMinutes(active ? null : mins)}
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                        active
                          ? 'bg-[var(--accent)] text-white'
                          : 'bg-[var(--surface-soft)] text-[var(--text-muted)] hover:bg-[var(--border)]'
                      }`}
                    >
                      ≤ {mins}m
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-2">
                Sortierung
              </div>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-xs font-semibold outline-none focus:border-[var(--accent)]"
              >
                <option value="title-asc">Name A–Z</option>
                <option value="total-asc">Schnellste Gesamtzeit</option>
                <option value="prep-asc">Wenigste Arbeitszeit</option>
                <option value="favorites">Favoriten zuerst</option>
                <option value="recent">Zuletzt bearbeitet</option>
              </select>
            </div>
          </div>

          {activeFilterCount > 0 && (
            <div className="flex justify-end border-t border-[var(--border)] pt-2.5">
              <button
                type="button"
                onClick={clearAllFilters}
                className="text-xs font-semibold text-[var(--accent)] hover:underline"
              >
                Filter zurücksetzen
              </button>
            </div>
          )}
        </div>
      )}

      {/* Subtle Counter / Active Filter Hint */}
      <div className="mt-3 flex items-center justify-between text-xs text-[var(--text-muted)]">
        <span>
          {filteredRecipes.length} {filteredRecipes.length === 1 ? 'Rezept' : 'Rezepte'}
          {selectedMethod ? ` · ${selectedMethod}` : ''}
        </span>
        {(query || activeFilterCount > 0 || activeCategory !== 'all') && (
          <button
            type="button"
            onClick={clearAllFilters}
            className="font-semibold text-[var(--accent)] hover:underline"
          >
            Alle anzeigen
          </button>
        )}
      </div>

      {/* Empty State */}
      {filteredRecipes.length === 0 ? (
        <div className="mt-8 rounded-3xl border border-dashed border-[var(--border)] bg-[var(--surface)] px-6 py-14 text-center">
          {activeCategory === 'favorites' ? (
            <>
              <Heart className="mx-auto h-9 w-9 text-[var(--text-muted)]/45" />
              <h3 className="mt-3 text-lg font-semibold">Noch keine Favoriten</h3>
              <p className="mt-1 text-sm text-[var(--text-muted)]">
                Tippe einfach auf das kleine Herz an einem Rezept, um es dir hier zu merken.
              </p>
            </>
          ) : (
            <>
              <ChefHat className="mx-auto h-9 w-9 text-[var(--text-muted)]/45" />
              <h3 className="mt-3 text-lg font-semibold">Keine passenden Rezepte</h3>
              <p className="mt-1 text-sm text-[var(--text-muted)]">
                Probiere einen anderen Suchbegriff oder setze die Filter zurück.
              </p>
            </>
          )}
          <button
            type="button"
            onClick={clearAllFilters}
            className="mt-4 rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--accent-hover)] transition"
          >
            Alle Rezepte zeigen
          </button>
        </div>
      ) : displayMode === 'table' ? (
        /* Compact Table View */
        <div className="mt-3 overflow-x-auto rounded-3xl border border-[var(--border)] bg-[var(--surface)] shadow-xs">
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
                  <td className="px-3.5 py-2.5 font-semibold text-[var(--text)]">
                    <div className="flex items-center gap-2.5">
                      {r.coverImageId && (
                        <img
                          src={imageUrl(r.coverImageId) || ''}
                          alt=""
                          loading="lazy"
                          className="h-8 w-11 shrink-0 rounded-lg object-cover"
                        />
                      )}
                      <span>{r.title}</span>
                    </div>
                  </td>
                  <td className="px-2.5 py-2.5">
                    <div className="flex flex-wrap gap-1">
                      {r.categories.map((c) => (
                        <span key={c} className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${getCategoryPillClass(c)}`}>
                          {c}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-2.5 py-2.5">
                    <div className="flex flex-wrap gap-1">
                      {r.dietary.map((d) => (
                        <span key={d} className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${getDietaryPillClass(d)}`}>
                          {d}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-2.5 py-2.5 text-[var(--text-muted)]">{r.method || '–'}</td>
                  <td className="px-2.5 py-2.5">
                    {r.difficulty ? (
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${getDifficultyBadgeClass(r.difficulty)}`}>
                        {r.difficulty}
                      </span>
                    ) : (
                      '–'
                    )}
                  </td>
                  <td className="px-2 py-2.5 text-[var(--text-muted)]">{r.servings ?? '–'}</td>
                  <td className="px-2.5 py-2.5 text-xs text-[var(--text-muted)]">
                    {r.prepMinutes !== null ? `${r.prepMinutes} Min.` : '–'}
                  </td>
                  <td className="px-3.5 py-2.5 text-xs font-medium">
                    {r.totalMinutes !== null ? `${r.totalMinutes} Min.` : '–'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        /* Clean, Calm 2-Column Mobile / 3-4 Column Desktop Cards */
        <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
          {filteredRecipes.map((r) => {
            const cover = imageUrl(r.coverImageId);
            const fav = favorites.has(r.id);
            const mins = r.totalMinutes ?? r.prepMinutes;
            const metaBits = [
              r.categories[0] || r.method,
              r.dietary.includes('Vegan')
                ? 'Vegan'
                : r.dietary.includes('Vegetarisch')
                  ? 'Veggie'
                  : r.difficulty,
            ].filter(Boolean);

            return (
              <div
                key={r.id}
                onClick={() => onSelectRecipe(r.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectRecipe(r.id);
                  }
                }}
                className="group relative flex cursor-pointer flex-col overflow-hidden rounded-2xl sm:rounded-3xl border border-[var(--border)] bg-[var(--surface)] text-left shadow-xs hover:shadow-md hover:border-[var(--accent)]/45 transition-all duration-200"
              >
                <div className="relative aspect-[4/3] sm:aspect-[16/10] w-full overflow-hidden bg-[var(--surface-soft)]">
                  {cover ? (
                    <img
                      src={cover}
                      alt={r.title}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-[var(--text-muted)]/35">
                      <ChefHat className="h-8 w-8" />
                    </div>
                  )}

                  {/* Needs Review badge top-left when provisionally created by Cloudflare AI fallback */}
                  {r.needsReview && (
                    <span className="absolute left-2 top-2 rounded-full bg-amber-500/90 backdrop-blur-md px-2 py-0.5 text-[10px] font-bold text-white shadow-xs">
                      Noch prüfen
                    </span>
                  )}

                  {/* Subtle Heart Favorite Toggle */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleFavorite(r.id);
                    }}
                    className={`absolute right-2 top-2 flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-full backdrop-blur-md transition ${
                      fav
                        ? 'bg-[#C85A5A] text-white shadow-xs'
                        : 'bg-black/35 text-white/90 hover:bg-black/55'
                    }`}
                    aria-label={fav ? 'Aus Favoriten entfernen' : 'Als Favorit merken'}
                  >
                    <Heart className={`h-3.5 w-3.5 sm:h-4 sm:w-4 ${fav ? 'fill-current' : ''}`} />
                  </button>

                  {/* Quiet Time Badge bottom-left */}
                  {mins !== null && (
                    <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-black/60 backdrop-blur-md px-2 py-0.5 text-[10px] sm:text-[11px] font-semibold text-white">
                      <Clock className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                      {formatMinutes(mins)}
                    </span>
                  )}
                </div>

                <div className="flex flex-1 flex-col justify-between p-2.5 sm:p-3.5">
                  <h3 className="font-serif-display text-[14px] sm:text-base font-semibold leading-snug text-[var(--text)] group-hover:text-[var(--accent)] transition-colors line-clamp-2">
                    {r.title}
                  </h3>
                  {metaBits.length > 0 && (
                    <p className="mt-1.5 truncate text-[11px] sm:text-xs text-[var(--text-muted)]">
                      {metaBits.join(' · ')}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
