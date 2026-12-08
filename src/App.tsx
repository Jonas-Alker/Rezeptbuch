import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Croissant,
  Flame,
  Loader2,
  Lock,
  Moon,
  Plus,
  Search,
  ShieldCheck,
  Smartphone,
  Sun,
  X,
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
import { useTheme } from './lib/theme';
import { AuthModal } from './components/AuthModal';
import { InstallAppModal } from './components/InstallAppModal';
import { RecipeDetailView } from './components/RecipeDetailView';
import { RecipeEditorModal } from './components/RecipeEditorModal';
import { RecipeGrid, type ViewTab } from './components/RecipeGrid';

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
  const [auth, setAuth] = useState<AuthState>({
    pinConfigured: true,
    isAdmin: false,
    cookbookTitle: 'Saskias Rezeptbuch',
    heroImageId: 'hero-cover',
  });
  const [recipes, setRecipes] = useState<RecipeSummary[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(() => getRecipeIdFromPath());
  const [selectedRecipe, setSelectedRecipe] = useState<RecipeDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [activeTab, setActiveTab] = useState<ViewTab>('all');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [editorMode, setEditorMode] = useState<'create' | 'edit' | null>(null);
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [installBannerDismissed, setInstallBannerDismissed] = useState(() => {
    try {
      return localStorage.getItem('rezeptbuch-install-dismissed') === '1';
    } catch {
      return false;
    }
  });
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

  // Listen for browser Back/Forward navigation
  useEffect(() => {
    const onPopState = () => {
      setSelectedId(getRecipeIdFromPath());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // PWA install prompt detection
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

  // Load selected recipe detail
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
        if (!cancelled) {
          setSelectedRecipe(null);
        }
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

  const navigateHome = (tab?: ViewTab) => {
    if (selectedId) {
      window.history.pushState({}, '', '/');
      setSelectedId(null);
    }
    if (tab) setActiveTab(tab);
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
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg)]/90 backdrop-blur-md">
        <div className="mx-auto flex h-15 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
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

          <div className="flex shrink-0 items-center gap-2">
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
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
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
                onClick={() => setEditorMode('create')}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition"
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
          activeTab={activeTab}
          onChangeTab={setActiveTab}
          searchInputRef={searchInputRef}
          onSelectRecipe={navigateToRecipe}
        />
      )}

      {/* Subtle Bottom Footer with "Als App installieren" */}
      {!isStandalone ? (
        <footer className="mx-auto max-w-7xl px-4 pb-40 md:pb-12 sm:px-6">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 rounded-3xl border border-[var(--border)] bg-[var(--surface)] px-5 py-4 shadow-xs">
            <div className="flex items-center gap-3">
              <img src="/icon-192.png" alt="" className="h-10 w-10 rounded-2xl shadow-xs shrink-0" />
              <div>
                <p className="text-sm font-semibold text-[var(--text)]">
                  Rezeptbuch als App auf dem Handy nutzen
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  Schnellstart vom Homescreen &amp; Offline-Ansicht beim Kochen.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setInstallModalOpen(true)}
              className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition shrink-0"
            >
              <Smartphone className="h-4 w-4" />
              Als App installieren
            </button>
          </div>
        </footer>
      ) : (
        <div className="h-24 md:h-8" />
      )}

      {/* Compact Mobile Bottom Install Pill (right above bottom nav, dismissible) */}
      {!isStandalone && !installBannerDismissed && (
        <div className="fixed bottom-[4.35rem] left-3 right-3 z-25 md:hidden">
          <div className="mx-auto flex max-w-lg items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md px-3.5 py-2.5 shadow-lg">
            <button
              type="button"
              onClick={() => setInstallModalOpen(true)}
              className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)]/15 text-[var(--accent)]">
                <Smartphone className="h-4 w-4" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-xs font-semibold text-[var(--text)]">
                  Als App installieren
                </span>
                <span className="block truncate text-[11px] text-[var(--text-muted)]">
                  Direkt auf den Homescreen
                </span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => setInstallModalOpen(true)}
              className="rounded-xl bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white shrink-0"
            >
              Anleitung
            </button>
            <button
              type="button"
              onClick={() => {
                setInstallBannerDismissed(true);
                try {
                  localStorage.setItem('rezeptbuch-install-dismissed', '1');
                } catch {
                  // ignore
                }
              }}
              className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--surface-soft)] shrink-0"
              aria-label="Hinweis ausblenden"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation Bar (App-like, similar to Coupling) */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 border-t border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md md:hidden safe-bottom">
        <div className="mx-auto grid max-w-lg grid-cols-5 px-2 pt-1.5">
          <button
            type="button"
            onClick={() => navigateHome('all')}
            className={`flex flex-col items-center gap-0.5 py-1.5 text-[11px] font-semibold transition ${
              !selectedId && activeTab === 'all'
                ? 'text-[var(--accent)]'
                : 'text-[var(--text-muted)]'
            }`}
          >
            <BookOpen className="h-5 w-5" />
            <span>Alle</span>
          </button>

          <button
            type="button"
            onClick={() => navigateHome('backen')}
            className={`flex flex-col items-center gap-0.5 py-1.5 text-[11px] font-semibold transition ${
              !selectedId && activeTab === 'backen'
                ? 'text-[var(--accent)]'
                : 'text-[var(--text-muted)]'
            }`}
          >
            <Croissant className="h-5 w-5" />
            <span>Backen</span>
          </button>

          <button
            type="button"
            onClick={() => navigateHome('kochen')}
            className={`flex flex-col items-center gap-0.5 py-1.5 text-[11px] font-semibold transition ${
              !selectedId && activeTab === 'kochen'
                ? 'text-[var(--accent)]'
                : 'text-[var(--text-muted)]'
            }`}
          >
            <Flame className="h-5 w-5" />
            <span>Kochen</span>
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
      {authModalOpen && (
        <AuthModal
          auth={auth}
          onClose={() => setAuthModalOpen(false)}
          onAuthUpdated={refreshAuth}
        />
      )}

      {editorMode && (
        <RecipeEditorModal
          initialRecipe={editorMode === 'edit' ? selectedRecipe : null}
          onClose={() => setEditorMode(null)}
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
