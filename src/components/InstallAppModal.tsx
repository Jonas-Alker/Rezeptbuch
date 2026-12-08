import { Download, Share, Smartphone, X } from 'lucide-react';

interface InstallAppModalProps {
  canInstallPrompt: boolean;
  onTriggerInstall: () => Promise<void>;
  onClose: () => void;
}

export function InstallAppModal({
  canInstallPrompt,
  onTriggerInstall,
  onClose,
}: InstallAppModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <img src="/icon-192.png" alt="Rezeptbuch App" className="h-12 w-12 rounded-2xl shadow-xs" />
            <div>
              <h2 className="text-xl font-semibold">Als App installieren</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Wie eine echte App direkt auf dem Homescreen – inkl. Offline-Ansicht
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-[var(--text-muted)] hover:bg-[var(--surface-soft)]"
            aria-label="Schließen"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {canInstallPrompt ? (
          <button
            type="button"
            onClick={async () => {
              await onTriggerInstall();
              onClose();
            }}
            className="mb-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] py-3 text-sm font-semibold text-white shadow-sm transition"
          >
            <Download className="h-4 w-4" />
            Jetzt auf diesem Gerät installieren
          </button>
        ) : null}

        <div className="space-y-3 text-sm">
          <div className="rounded-2xl bg-[var(--surface-soft)]/80 p-3.5">
            <div className="flex items-center gap-2 font-semibold mb-1">
              <Share className="h-4 w-4 text-[var(--accent)]" />
              iPhone / iPad (Safari)
            </div>
            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              Tippe unten in Safari auf <strong>Teilen</strong> (Quadrat mit Pfeil) und wähle{' '}
              <strong>Zum Home-Bildschirm</strong>.
            </p>
          </div>

          <div className="rounded-2xl bg-[var(--surface-soft)]/80 p-3.5">
            <div className="flex items-center gap-2 font-semibold mb-1">
              <Smartphone className="h-4 w-4 text-[var(--sage)]" />
              Android (Chrome)
            </div>
            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              Tippe oben rechts auf das <strong>Menü (⋮)</strong> und wähle{' '}
              <strong>App installieren</strong> bzw. <strong>Zum Startbildschirm hinzufügen</strong>.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
