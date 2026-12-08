import { useState, type FormEvent } from 'react';
import { KeyRound, Lock, LogOut, ShieldCheck, X } from 'lucide-react';
import type { AuthState } from '../../shared/types';
import { changeAdminPin, loginAdminPin, logoutAdmin, setupAdminPin } from '../lib/api';

interface AuthModalProps {
  auth: AuthState;
  onClose: () => void;
  onAuthUpdated: () => Promise<void>;
}

export function AuthModal({ auth, onClose, onAuthUpdated }: AuthModalProps) {
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const handleSetup = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (pin.trim().length < 4) {
      setError('Bitte wähle mindestens 4 Zeichen für eure PIN.');
      return;
    }
    if (pin !== confirmPin) {
      setError('Die beiden PINs stimmen nicht überein.');
      return;
    }
    setLoading(true);
    try {
      await setupAdminPin(pin.trim());
      await onAuthUpdated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Einrichtung fehlgeschlagen.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await loginAdminPin(pin.trim());
      await onAuthUpdated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Anmeldung fehlgeschlagen.');
    } finally {
      setLoading(false);
    }
  };

  const handleChangePin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    if (pin.trim().length < 4) {
      setError('Neue PIN muss mindestens 4 Zeichen lang sein.');
      return;
    }
    if (pin !== confirmPin) {
      setError('Die beiden neuen PINs stimmen nicht überein.');
      return;
    }
    setLoading(true);
    try {
      await changeAdminPin(pin.trim());
      setPin('');
      setConfirmPin('');
      setMessage('Die Bearbeitungs-PIN wurde aktualisiert.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Änderung fehlgeschlagen.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    setLoading(true);
    try {
      await logoutAdmin();
      await onAuthUpdated();
      onClose();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[var(--surface)] border border-[var(--border)] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 mb-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--accent)]/15 text-[var(--accent)]">
              {auth.isAdmin ? <ShieldCheck className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
            </div>
            <div>
              <h2 className="text-xl font-semibold text-[var(--text)]">
                {auth.isAdmin
                  ? 'Bearbeitungsmodus aktiv'
                  : auth.pinConfigured
                    ? 'Zum Bearbeiten entsperren'
                    : 'Bearbeitungs-PIN einrichten'}
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                {auth.isAdmin
                  ? 'Du kannst Rezepte anlegen, importieren & bearbeiten.'
                  : auth.pinConfigured
                    ? 'Lesen ist immer offen – zum Bearbeiten PIN eingeben.'
                    : 'Lege einmalig eure geheime PIN fürs Hinzufügen & Bearbeiten fest.'}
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

        {error && (
          <div className="mb-4 rounded-xl bg-red-500/10 border border-red-500/30 px-3.5 py-2.5 text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        )}
        {message && (
          <div className="mb-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3.5 py-2.5 text-sm text-emerald-700 dark:text-emerald-300">
            {message}
          </div>
        )}

        {!auth.pinConfigured && (
          <form onSubmit={handleSetup} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1.5">Neue Bearbeitungs-PIN</label>
              <input
                type="password"
                inputMode="text"
                autoFocus
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="z. B. 4–8 Ziffern oder Passwort"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-base outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">PIN bestätigen</label>
              <input
                type="password"
                inputMode="text"
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value)}
                placeholder="Nochmals eingeben"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-base outline-none focus:border-[var(--accent)]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-semibold py-3 transition disabled:opacity-60"
            >
              {loading ? 'Wird gespeichert...' : 'PIN festlegen & entsperren'}
            </button>
          </form>
        )}

        {auth.pinConfigured && !auth.isAdmin && (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1.5">Bearbeitungs-PIN</label>
              <input
                type="password"
                autoFocus
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="PIN eingeben"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-base outline-none focus:border-[var(--accent)]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-semibold py-3 transition disabled:opacity-60"
            >
              {loading ? 'Prüfe PIN...' : 'Entsperren (14 Tage aktiv)'}
            </button>
          </form>
        )}

        {auth.isAdmin && (
          <div className="space-y-5">
            <form onSubmit={handleChangePin} className="space-y-3 border-t border-[var(--border)] pt-4">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <KeyRound className="h-4 w-4 text-[var(--accent)]" />
                PIN ändern
              </div>
              <input
                type="password"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="Neue PIN"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--accent)]"
              />
              <input
                type="password"
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value)}
                placeholder="Neue PIN bestätigen"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--accent)]"
              />
              <button
                type="submit"
                disabled={loading || !pin}
                className="w-full rounded-xl bg-[var(--surface-soft)] hover:bg-[var(--border)] text-[var(--text)] font-medium py-2.5 text-sm transition disabled:opacity-50"
              >
                PIN aktualisieren
              </button>
            </form>

            <button
              type="button"
              onClick={handleLogout}
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border)] py-2.5 text-sm font-medium text-[var(--text-muted)] hover:text-red-600 dark:hover:text-red-400 hover:border-red-400/50 transition"
            >
              <LogOut className="h-4 w-4" />
              Bearbeitungsmodus sperren
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
