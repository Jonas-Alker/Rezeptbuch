import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Camera,
  Dices,
  Heart,
  Loader2,
  Lock,
  Moon,
  Plus,
  Search,
  ShieldCheck,
  Smartphone,
  Sun,
} from 'lucide-react';
import type {
  AuthState,
  RecipeDetail,
  RecipePayload,
  RecipeSummary,
} from '../shared/types';
import {
  createRecipeApi,
  deleteRecipeApi,
  fetchAuthState,
  fetchRecipeDetail,
  fetchRecipes,
  updateRecipeApi,
} from './lib/api';
import { useFavorites } from './lib/favorites';
import { useTheme } from './lib/theme';
import { AuthModal } from './components/AuthModal';
import { InstallAppModal } from './components/InstallAppModal';
import { PhotoInboxModal } from './components/PhotoInboxModal';
import { RecipeDetailView } from './components/RecipeDetailView';
import { RecipeEditorModal } from './components/RecipeEditorModal';
import { RecipeGrid, type CategoryFilter } from './components/RecipeGrid';
import { SurpriseModal } from './components/SurpriseModal';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function getRecipeIdFromPath(): string | null {
  const match = window.location.pathname.match(/^\/rezept\/([^/]+)$/);
  return match ? decodeURIComponent(match[1]) : null;
}

export default function App() {
  const { theme, toggleTheme } = useTheme();
  const { favorites, toggleFavorite, isFavorite } = useFavorites();

  const [auth, setAuth] = useState<AuthState>({
    pinConfigured: true,
    isAdmin: false,
    cookbookTitle: 'Saskias Rezeptbuch',
    heroImageId: 'hero-cover',
    pendingInboxCount: 0,
  });
  const [recipes, setRecipes] = useState<RecipeSummary[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(() => getRecipeIdFromPath());
  const [selectedRecipe, setSelectedRecipe] = useState<RecipeDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [activeCategory, setActiveCategory] = useState<CategoryFilter>('all');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [photoInboxOpen, setPhotoInboxOpen] = useState(false);
  const [surpriseModalOpen, setSurpriseModalOpen] = useState(false);
  const [editorMode, setEditorMode] = useState<'create' | 'edit' | null>(null);
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const refreshAuth = useCallback(async () => {
    try {
      const state = await fetchAuthState();
      setAuth(state);
    } catch {
      // ignore offline
    }
  }, []);

  const refreshRecipes = useCallback(async () => {
    try {
      setListError(null);
      const list = await fetchRecipes();
      setRecipes(list);
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Rezepte konnten nicht geladen werden.');
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    refreshAuth();
    refreshRecipes();
  }, [refreshAuth, refreshRecipes]);

  useEffect(() => {
    const onPopState = () => {
      setSelectedId(getRecipeIdFromPath());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((window.navigator as unknown as { standalone?: boolean }).standalone);
    setIsStandalone(standalone);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  }, []);

  useEffect(() => {
    if (!selectedId) {
      setSelectedRecipe(null);
      return;
    }
    let cancelled = false;
    setLoadingDetail(true);
    fetchRecipeDetail(selectedId)
      .then((detail) => {
        if (!cancelled) {
          setSelectedRecipe(detail);
          document.title = `${detail.title} — ${auth.cookbookTitle}`;
        }
      })
      .catch(() => {
        if (!cancelled) setSelectedRecipe(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingDetail(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId, auth.cookbookTitle]);

  useEffect(() => {
    if (!selectedId) {
      document.title = auth.cookbookTitle;
    }
  }, [selectedId, auth.cookbookTitle]);

  const navigateToRecipe = (id: string) => {
    window.history.pushState({}, '', `/rezept/${encodeURIComponent(id)}`);
    setSelectedId(id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateHome = (cat?: CategoryFilter) => {
    if (selectedId) {
      window.history.pushState({}, '', '/');
      setSelectedId(null);
    }
    if (cat) setActiveCategory(cat);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenNewRecipe = () => {
    if (!auth.isAdmin) {
      setAuthModalOpen(true);
      return;
    }
    setEditorMode('create');
  };

  const handleSaveRecipe = async (payload: RecipePayload) => {
    if (editorMode === 'edit' && selectedRecipe) {
      const updated = await updateRecipeApi(selectedRecipe.id, payload);
      setSelectedRecipe(updated);
      setEditorMode(null);
      await refreshRecipes();
    } else {
      const created = await createRecipeApi(payload);
      setEditorMode(null);
      await refreshRecipes();
      navigateToRecipe(created.id);
    }
  };

  const handleDeleteRecipe = async () => {
    if (!selectedRecipe) return;
    await deleteRecipeApi(selectedRecipe.id);
    await refreshRecipes();
    navigateHome();
  };

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--text)]">
      {/* Clean Sticky Top Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg)]/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3.5 sm:px-6">
          <button
            type="button"
            onClick={() => navigateHome('all')}
            className="flex min-w-0 items-center gap-2.5 text-left group"
          >
            <img src="/icon-192.png" alt="" className="h-8 w-8 shrink-0 rounded-xl shadow-xs" />
            <span className="truncate font-serif-display text-lg font-semibold tracking-tight group-hover:text-[var(--accent)] transition">
              {auth.cookbookTitle}
            </span>
          </button>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)] transition"
              aria-label={theme === 'dark' ? 'Helles Design' : 'Dunkles Design'}
              title={theme === 'dark' ? 'Helles Design' : 'Dunkles Design'}
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-2.5 sm:px-3 text-xs font-semibold transition ${
                auth.isAdmin
                  ? 'border-[var(--sage)]/50 bg-[var(--sage)]/12 text-[var(--sage)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
              title={auth.isAdmin ? 'Bearbeitungsmodus aktiv' : 'Zum Bearbeiten entsperren'}
            >
              {auth.isAdmin ? (
                <ShieldCheck className="h-4 w-4" />
              ) : (
                <Lock className="h-4 w-4" />
              )}
              <span className="hidden sm:inline">
                {auth.isAdmin ? 'Entsperrt' : 'Bearbeiten'}
              </span>
            </button>

            {auth.isAdmin && (
              <button
                type="button"
                onClick={() => setPhotoInboxOpen(true)}
                className="relative inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 sm:px-3 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition"
                title="Foto-Posteingang (Kochbuchseiten ablegen)"
              >
                <Camera className="h-4 w-4 text-[var(--accent)]" />
                <span className="hidden sm:inline">Foto-Inbox</span>
                {auth.pendingInboxCount > 0 && (
                  <span className="flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[10px] font-bold text-white">
                    {auth.pendingInboxCount}
                  </span>
                )}
              </button>
            )}

            {auth.isAdmin && (
              <button
                type="button"
                onClick={() => setEditorMode('create')}
                className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] px-3.5 text-xs font-semibold text-white shadow-xs transition"
              >
                <Plus className="h-4 w-4" />
                Neues Rezept
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      {selectedId ? (
        loadingDetail ? (
          <div className="flex min-h-[60dvh] items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-[var(--accent)]" />
          </div>
        ) : selectedRecipe ? (
          <RecipeDetailView
            recipe={selectedRecipe}
            isAdmin={auth.isAdmin}
            isFavorite={isFavorite(selectedRecipe.id)}
            onToggleFavorite={() => toggleFavorite(selectedRecipe.id)}
            onBack={() => navigateHome()}
            onEdit={() => setEditorMode('edit')}
            onDelete={handleDeleteRecipe}
          />
        ) : (
          <div className="mx-auto max-w-md px-4 py-20 text-center">
            <h2 className="text-xl font-semibold">Rezept nicht gefunden</h2>
            <p className="mt-2 text-sm text-[var(--text-muted)]">
              Dieses Rezept existiert nicht mehr oder der Link ist ungültig.
            </p>
            <button
              type="button"
              onClick={() => navigateHome('all')}
              className="mt-5 rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-white"
            >
              Zur Übersicht
            </button>
          </div>
        )
      ) : loadingList ? (
        <div className="flex min-h-[60dvh] flex-col items-center justify-center gap-3 text-[var(--text-muted)]">
          <Loader2 className="h-8 w-8 animate-spin text-[var(--accent)]" />
          <p className="text-sm font-medium">Lade Rezepte...</p>
        </div>
      ) : listError ? (
        <div className="mx-auto max-w-md px-4 py-20 text-center">
          <p className="text-sm text-red-600 dark:text-red-400">{listError}</p>
          <button
            type="button"
            onClick={refreshRecipes}
            className="mt-4 rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white"
          >
            Erneut versuchen
          </button>
        </div>
      ) : (
        <RecipeGrid
          recipes={recipes}
          cookbookTitle={auth.cookbookTitle}
          heroImageId={auth.heroImageId}
          activeCategory={activeCategory}
          onChangeCategory={setActiveCategory}
          favorites={favorites}
          onToggleFavorite={toggleFavorite}
          onOpenSurprise={() => setSurpriseModalOpen(true)}
          searchInputRef={searchInputRef}
          onSelectRecipe={navigateToRecipe}
        />
      )}

      {/* Subtle Bottom Footer with "Als App installieren" (only when not already running as PWA) */}
      {!isStandalone ? (
        <footer className="mx-auto max-w-7xl px-3.5 pb-24 md:pb-10 sm:px-6">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 rounded-3xl border border-[var(--border)] bg-[var(--surface)] px-5 py-4 shadow-xs">
            <div className="flex items-center gap-3">
              <img src="/icon-192.png" alt="" className="h-9 w-9 rounded-2xl shadow-xs shrink-0" />
              <div>
                <p className="text-sm font-semibold text-[var(--text)]">
                  Als App auf dem Handy nutzen
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  Direkt vom Homescreen starten &amp; Rezepte offline öffnen.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setInstallModalOpen(true)}
              className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)] hover:border-[var(--accent)] hover:text-[var(--accent)] px-4 py-2 text-xs font-semibold transition shrink-0"
            >
              <Smartphone className="h-4 w-4" />
              Als App installieren
            </button>
          </div>
        </footer>
      ) : (
        <div className="h-24 md:h-8" />
      )}

      {/* Single Calm Mobile Bottom Navigation Bar */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 border-t border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md md:hidden safe-bottom">
        <div className="mx-auto grid max-w-lg grid-cols-5 px-2 pt-1.5">
          <button
            type="button"
            onClick={() => navigateHome('all')}
            className={`flex flex-col items-center gap-0.5 py-1.5 text-[11px] font-semibold transition ${
              !selectedId && activeCategory === 'all'
                ? 'text-[var(--accent)]'
                : 'text-[var(--text-muted)]'
            }`}
          >
            <BookOpen className="h-5 w-5" />
            <span>Alle</span>
          </button>

          <button
            type="button"
            onClick={() => navigateHome('favorites')}
            className={`flex flex-col items-center gap-0.5 py-1.5 text-[11px] font-semibold transition ${
              !selectedId && activeCategory === 'favorites'
                ? 'text-[#C85A5A]'
                : 'text-[var(--text-muted)]'
            }`}
          >
            <Heart
              className={`h-5 w-5 ${
                !selectedId && activeCategory === 'favorites' ? 'fill-current' : ''
              }`}
            />
            <span>Favoriten</span>
          </button>

          <button
            type="button"
            onClick={() => setSurpriseModalOpen(true)}
            className="flex flex-col items-center gap-0.5 py-1.5 text-[11px] font-semibold text-[var(--accent)] transition"
          >
            <Dices className="h-5 w-5" />
            <span>Zufall</span>
          </button>

          <button
            type="button"
            onClick={() => {
              navigateHome('all');
              setTimeout(() => searchInputRef.current?.focus(), 100);
            }}
            className="flex flex-col items-center gap-0.5 py-1.5 text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--accent)] transition"
          >
            <Search className="h-5 w-5" />
            <span>Suche</span>
          </button>

          <button
            type="button"
            onClick={handleOpenNewRecipe}
            className={`flex flex-col items-center gap-0.5 py-1.5 text-[11px] font-semibold transition ${
              auth.isAdmin ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
            }`}
          >
            {auth.isAdmin ? <Plus className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
            <span>{auth.isAdmin ? 'Neu' : 'Admin'}</span>
          </button>
        </div>
      </nav>

      {/* Modals */}
      {surpriseModalOpen && (
        <SurpriseModal
          recipes={recipes}
          onSelectRecipe={navigateToRecipe}
          onClose={() => setSurpriseModalOpen(false)}
        />
      )}

      {authModalOpen && (
        <AuthModal
          auth={auth}
          onClose={() => setAuthModalOpen(false)}
          onAuthUpdated={refreshAuth}
        />
      )}

      {photoInboxOpen && (
        <PhotoInboxModal
          onClose={() => setPhotoInboxOpen(false)}
          onOpenRecipe={navigateToRecipe}
          onInboxChanged={async () => {
            await Promise.all([refreshAuth(), refreshRecipes()]);
          }}
        />
      )}

      {editorMode && (
        <RecipeEditorModal
          initialRecipe={editorMode === 'edit' ? selectedRecipe : null}
          onClose={() => setEditorMode(null)}
          onOpenPhotoInbox={
            editorMode === 'create'
              ? () => {
                  setEditorMode(null);
                  setPhotoInboxOpen(true);
                }
              : undefined
          }
          onSave={handleSaveRecipe}
        />
      )}

      {installModalOpen && (
        <InstallAppModal
          canInstallPrompt={Boolean(deferredPrompt)}
          onTriggerInstall={async () => {
            if (!deferredPrompt) return;
            await deferredPrompt.prompt();
            setDeferredPrompt(null);
          }}
          onClose={() => setInstallModalOpen(false)}
        />
      )}
    </div>
  );
}
