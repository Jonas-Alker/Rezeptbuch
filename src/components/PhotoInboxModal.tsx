import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Clock,
  ImagePlus,
  Loader2,
  Pencil,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type { PhotoInboxItem } from '../../shared/types';
import {
  compressImageFile,
  createPhotoInboxApi,
  deletePhotoInboxApi,
  fetchPhotoInbox,
  imageUrl,
  triggerInboxFallbackApi,
  updatePhotoInboxInstructionApi,
} from '../lib/api';

interface PhotoInboxModalProps {
  onClose: () => void;
  onOpenRecipe: (recipeId: string) => void;
  onInboxChanged: () => Promise<void>;
}

interface StagedPhoto {
  id: string;
  dataUrl: string;
  sizeKb: number;
}

const QUICK_HINTS = [
  'Nur oberes Rezept',
  'Nur unteres Rezept',
  'Nur linke Seite',
  'Nur rechte Seite',
];

function formatRelativeDate(ts: number): string {
  const diffMin = Math.max(0, Math.round((Date.now() - ts) / 60000));
  if (diffMin < 1) return 'Gerade eben';
  if (diffMin < 60) return `vor ${diffMin} Min.`;
  const diffH = Math.round(diffMin / 60);
  if (diffH < 24) return `vor ${diffH} Std.`;
  return new Date(ts).toLocaleDateString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function PhotoInboxModal({
  onClose,
  onOpenRecipe,
  onInboxChanged,
}: PhotoInboxModalProps) {
  const [items, setItems] = useState<PhotoInboxItem[]>([]);
  const [loadingList, setLoadingList] = useState(true);

  const [stagedPhotos, setStagedPhotos] = useState<StagedPhoto[]>([]);
  const [coverIndex, setCoverIndex] = useState<number | null>(null);
  const [instruction, setInstruction] = useState('');
  const [compressing, setCompressing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [runningFallbackId, setRunningFallbackId] = useState<string | null>(null);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);

  const loadInbox = useCallback(async () => {
    try {
      const list = await fetchPhotoInbox();
      setItems(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Posteingang konnte nicht geladen werden.');
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    loadInbox();
  }, [loadInbox]);

  const handleFilesSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const remaining = 5 - stagedPhotos.length;
    if (remaining <= 0) {
      setError('Maximal 5 Fotos pro Rezept-Auftrag.');
      e.target.value = '';
      return;
    }

    const picked = Array.from(fileList).slice(0, remaining);
    setError(null);
    setSuccessMsg(null);
    setCompressing(true);
    try {
      const added: StagedPhoto[] = [];
      for (const file of picked) {
        // High resolution (1600px) so cookbook text remains razor-sharp for AI extraction
        const { dataUrl, byteSize } = await compressImageFile(file, 1600, 0.84);
        added.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          dataUrl,
          sizeKb: Math.round(byteSize / 1024),
        });
      }
      setStagedPhotos((prev) => [...prev, ...added]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Foto konnte nicht verarbeitet werden.');
    } finally {
      setCompressing(false);
      e.target.value = '';
    }
  };

  const removeStaged = (idx: number) => {
    setStagedPhotos((prev) => prev.filter((_, i) => i !== idx));
    setCoverIndex((prev) => {
      if (prev === null) return null;
      if (prev === idx) return null;
      return prev > idx ? prev - 1 : prev;
    });
  };

  const appendQuickHint = (chip: string) => {
    setInstruction((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return chip;
      if (trimmed.toLowerCase().includes(chip.toLowerCase())) return trimmed;
      return `${trimmed} – ${chip}`;
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (stagedPhotos.length === 0) {
      setError('Bitte füge mindestens ein Foto hinzu.');
      return;
    }
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      await createPhotoInboxApi({
        images: stagedPhotos.map((p) => p.dataUrl),
        coverIndex,
        instruction: instruction.trim(),
      });
      setStagedPhotos([]);
      setCoverIndex(null);
      setInstruction('');
      setSuccessMsg('Rezeptfotos abgelegt! Die Antigravity-Automation extrahiert sie beim nächsten Lauf.');
      await loadInbox();
      await onInboxChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload fehlgeschlagen.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveEdit = async (id: string) => {
    try {
      await updatePhotoInboxInstructionApi(id, editingText);
      setEditingId(null);
      await loadInbox();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Hinweis konnte nicht gespeichert werden.');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deletePhotoInboxApi(id);
      await loadInbox();
      await onInboxChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Löschen fehlgeschlagen.');
    }
  };

  const handleFallbackNow = async (id: string) => {
    setError(null);
    setSuccessMsg(null);
    setRunningFallbackId(id);
    try {
      const res = await triggerInboxFallbackApi(id);
      setSuccessMsg(`Vorläufig als „${res.title}“ angelegt (markiert als „Noch zu überprüfen“).`);
      await loadInbox();
      await onInboxChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cloudflare-KI-Extraktion fehlgeschlagen.');
    } finally {
      setRunningFallbackId(null);
    }
  };

  const pendingCount = items.filter(
    (x) => x.status === 'pending' || x.status === 'processing' || x.status === 'needs_review'
  ).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[94dvh] w-full sm:max-w-2xl flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--accent)]/15 text-[var(--accent)]">
              <Camera className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-xl font-semibold leading-tight">Foto-Posteingang</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Kochbuchseiten ablegen – Antigravity macht Rezepte daraus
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

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6 space-y-6 safe-bottom">
          {/* Upload Form (1 Auftrag = 1 Rezept mit 1-5 Fotos) */}
          <form onSubmit={handleSubmit} className="rounded-2xl border border-[var(--border)] bg-[var(--bg)]/70 p-4 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold">Neues Rezept ablegen</h3>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  1 Upload = 1 Rezept (bis zu 5 Fotos, z. B. Doppelseite + Foto vom Gericht).
                </p>
              </div>
              <span className="rounded-full bg-[var(--surface-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-muted)] shrink-0">
                {stagedPhotos.length} / 5 Fotos
              </span>
            </div>

            {error && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                {error}
              </div>
            )}
            {successMsg && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            {/* Staged Photos Grid */}
            {stagedPhotos.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {stagedPhotos.map((photo, idx) => {
                  const isCover = coverIndex === idx;
                  return (
                    <div
                      key={photo.id}
                      className={`relative overflow-hidden rounded-2xl border bg-[var(--surface)] ${
                        isCover ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/30' : 'border-[var(--border)]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setLightboxSrc(photo.dataUrl)}
                        className="block aspect-[4/3] w-full overflow-hidden bg-[var(--surface-soft)]"
                      >
                        <img
                          src={photo.dataUrl}
                          alt={`Seite ${idx + 1}`}
                          className="h-full w-full object-cover"
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeStaged(idx)}
                        className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/65 text-white hover:bg-red-600 transition"
                        aria-label="Foto entfernen"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                      <div className="flex items-center justify-between gap-1 px-2 py-1.5 text-[11px]">
                        <span className="font-medium text-[var(--text-muted)]">
                          Foto {idx + 1} · {photo.sizeKb} KB
                        </span>
                        <button
                          type="button"
                          onClick={() => setCoverIndex(isCover ? null : idx)}
                          className={`inline-flex items-center gap-1 rounded-lg px-1.5 py-0.5 font-semibold transition ${
                            isCover
                              ? 'bg-[var(--accent)] text-white'
                              : 'bg-[var(--surface-soft)] text-[var(--text-muted)] hover:text-[var(--text)]'
                          }`}
                          title="Dieses Foto als Titelbild des Rezepts verwenden"
                        >
                          <Star className={`h-3 w-3 ${isCover ? 'fill-current' : ''}`} />
                          Cover
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Add Photos Buttons: Direct Camera + Gallery Picker */}
            {stagedPhotos.length < 5 && (
              <div className="space-y-2">
                {compressing ? (
                  <div className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-[var(--border)] bg-[var(--surface)] py-5 px-4 text-center text-xs text-[var(--text-muted)]">
                    <Loader2 className="h-5 w-5 animate-spin text-[var(--accent)]" />
                    <span>Optimiere Fotos für scharfe Texterkennung...</span>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-[var(--accent)]/45 bg-[var(--accent)]/6 py-4 px-3 text-center text-xs hover:border-[var(--accent)] hover:bg-[var(--accent)]/12 transition">
                      <Camera className="h-5 w-5 text-[var(--accent)]" />
                      <span className="font-semibold text-[var(--text)]">
                        {stagedPhotos.length === 0 ? 'Foto aufnehmen' : '+ Weiteres Foto'}
                      </span>
                      <span className="text-[11px] text-[var(--text-muted)]">
                        Direkt mit Kamera
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        disabled={compressing}
                        onChange={handleFilesSelected}
                        className="hidden"
                      />
                    </label>

                    <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-[var(--border)] bg-[var(--surface)] py-4 px-3 text-center text-xs hover:border-[var(--accent)] transition">
                      <ImagePlus className="h-5 w-5 text-[var(--text-muted)]" />
                      <span className="font-semibold text-[var(--text)]">
                        Aus Galerie
                      </span>
                      <span className="text-[11px] text-[var(--text-muted)]">
                        Mehrere wählbar
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        disabled={compressing}
                        onChange={handleFilesSelected}
                        className="hidden"
                      />
                    </label>
                  </div>
                )}
                <p className="text-center text-[11px] text-[var(--text-muted)]">
                  Tipp: Mit ★ Cover markierst du ein Gerichtfoto als späteres Titelbild.
                </p>
              </div>
            )}

            {/* Optional Instruction / Which Recipe Field */}
            <div>
              <label className="block text-xs font-semibold mb-1.5">
                Hinweis für Antigravity{' '}
                <span className="font-normal text-[var(--text-muted)]">
                  (optional – wichtig falls 2 Rezepte auf einer Seite sind)
                </span>
              </label>
              <div className="mb-2 flex flex-wrap gap-1.5">
                {QUICK_HINTS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => appendQuickHint(chip)}
                    className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition"
                  >
                    + {chip}
                  </button>
                ))}
              </div>
              <textarea
                rows={2}
                value={instruction}
                onChange={(e) => setInstruction(e.target.value)}
                placeholder="z. B. „Nur das obere Rezept (Erdbeerkuchen)“, „Rezept links, aber ohne Rosinen“"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--accent)]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || compressing || stagedPhotos.length === 0}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] py-3 text-sm font-semibold text-white shadow-xs transition disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              {submitting ? 'Lade hoch...' : 'In den Foto-Posteingang legen'}
            </button>
          </form>

          {/* Inbox Queue List */}
          <div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold">
                  Warteschlange &amp; Verlauf
                </h3>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Antigravity prüft stündlich · nach 5 Tagen übernimmt automatisch die Cloudflare-KI als Entwurf.
                </p>
              </div>
              {pendingCount > 0 && (
                <span className="rounded-full bg-[var(--amber)]/15 px-2.5 py-0.5 text-xs font-semibold text-[var(--amber)]">
                  {pendingCount} offen
                </span>
              )}
            </div>

            {loadingList ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-[var(--accent)]" />
              </div>
            ) : items.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--border)] px-4 py-8 text-center text-xs text-[var(--text-muted)]">
                Der Foto-Posteingang ist leer. Lade oben einfach 1–5 Fotos eines Rezepts hoch.
              </div>
            ) : (
              <div className="space-y-3">
                {items.map((item) => {
                  const isEditingThis = editingId === item.id;
                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-[var(--border)] bg-[var(--bg)]/60 p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {item.status === 'pending' && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                              <Clock className="h-3 w-3" />
                              Wartet auf Extraktion
                            </span>
                          )}
                          {item.status === 'processing' && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent)]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent)]">
                              <Loader2 className="h-3 w-3 animate-spin" />
                              Wird ausgelesen
                            </span>
                          )}
                          {item.status === 'needs_review' && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                              <Sparkles className="h-3 w-3" />
                              Noch zu prüfen (KI-Entwurf)
                            </span>
                          )}
                          {item.status === 'done' && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                              <CheckCircle2 className="h-3 w-3" />
                              Fertig
                            </span>
                          )}
                          {item.status === 'error' && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-red-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-red-700 dark:text-red-300">
                              <AlertCircle className="h-3 w-3" />
                              Hinweis nötig
                            </span>
                          )}
                          <span className="text-[11px] text-[var(--text-muted)]">
                            {item.imageIds.length} {item.imageIds.length === 1 ? 'Foto' : 'Fotos'} · {formatRelativeDate(item.createdAt)}
                          </span>
                        </div>

                        <div className="flex items-center gap-1">
                          {item.status === 'pending' && !isEditingThis && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(item.id);
                                setEditingText(item.instruction);
                              }}
                              className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--text)]"
                              title="Hinweis bearbeiten"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDelete(item.id)}
                            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400"
                            title="Eintrag löschen"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Thumbnails */}
                      <div className="flex gap-2 overflow-x-auto no-scrollbar">
                        {item.imageIds.map((imgId, idx) => {
                          const src = imageUrl(imgId);
                          if (!src) return null;
                          const isCover = item.coverImageId === imgId;
                          return (
                            <button
                              key={imgId}
                              type="button"
                              onClick={() => setLightboxSrc(src)}
                              className={`relative h-16 w-20 shrink-0 overflow-hidden rounded-xl border bg-[var(--surface-soft)] ${
                                isCover ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]' : 'border-[var(--border)]'
                              }`}
                            >
                              <img src={src} alt={`Foto ${idx + 1}`} className="h-full w-full object-cover" />
                              {isCover && (
                                <span className="absolute bottom-1 right-1 rounded bg-[var(--accent)] p-0.5 text-white">
                                  <Star className="h-2.5 w-2.5 fill-current" />
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {/* Instruction display or inline edit */}
                      {isEditingThis ? (
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={editingText}
                            onChange={(e) => setEditingText(e.target.value)}
                            placeholder="Hinweis anpassen..."
                            className="flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs outline-none focus:border-[var(--accent)]"
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveEdit(item.id)}
                            className="rounded-xl bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white"
                          >
                            Speichern
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="rounded-xl border border-[var(--border)] px-2.5 py-1.5 text-xs"
                          >
                            Abbrechen
                          </button>
                        </div>
                      ) : item.instruction ? (
                        <p className="rounded-xl bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text)]">
                          <span className="font-semibold text-[var(--accent)]">Hinweis: </span>
                          {item.instruction}
                        </p>
                      ) : null}

                      {item.resultNote && (
                        <p className="text-xs text-[var(--text-muted)]">{item.resultNote}</p>
                      )}

                      <div className="flex flex-wrap items-center gap-2">
                        {item.createdRecipeId && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenRecipe(item.createdRecipeId!);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--sage)]/15 hover:bg-[var(--sage)]/25 px-3 py-1.5 text-xs font-semibold text-[var(--sage)] transition"
                          >
                            {item.status === 'needs_review' ? 'KI-Entwurf öffnen' : 'Fertiges Rezept öffnen'}
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        )}

                        {item.status === 'pending' && (
                          <button
                            type="button"
                            disabled={runningFallbackId === item.id}
                            onClick={() => handleFallbackNow(item.id)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)] hover:text-[var(--accent)] px-3 py-1.5 text-[11px] font-semibold text-[var(--text-muted)] transition disabled:opacity-50"
                          >
                            {runningFallbackId === item.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Sparkles className="h-3 w-3" />
                            )}
                            {runningFallbackId === item.id ? 'Extrahiere...' : 'Sofort per Cloudflare-KI vorab anlegen'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Photo Lightbox */}
      {lightboxSrc && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center bg-black/85 p-4"
          onClick={() => setLightboxSrc(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxSrc(null)}
            className="absolute right-4 top-4 rounded-full bg-white/15 p-2.5 text-white hover:bg-white/25"
            aria-label="Schließen"
          >
            <X className="h-6 w-6" />
          </button>
          <img
            src={lightboxSrc}
            alt="Foto-Vorschau"
            className="max-h-[90dvh] max-w-full rounded-2xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
