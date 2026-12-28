import { useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';

const SNOOZE_STORAGE_KEY = 'pdf-comics-pwa-snooze-until';
const SNOOZE_DURATION_MS = 24 * 60 * 60 * 1000;

function isSnoozed(): boolean {
  try {
    const until = Number(localStorage.getItem(SNOOZE_STORAGE_KEY) || '0');
    return until > Date.now();
  } catch {
    return false;
  }
}

export function PwaUpdateBanner() {
  const [dismissed, setDismissed] = useState<boolean>(() => isSnoozed());

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!needRefresh || dismissed) {
    return null;
  }

  const handleSnooze = () => {
    try {
      localStorage.setItem(SNOOZE_STORAGE_KEY, String(Date.now() + SNOOZE_DURATION_MS));
    } catch {
      // ignore storage errors
    }
    setDismissed(true);
    setNeedRefresh(false);
  };

  const handleUpdate = () => {
    void updateServiceWorker(true);
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print fixed bottom-4 left-4 right-4 sm:right-auto sm:max-w-md z-50 safe-pb"
    >
      <div className="rounded-2xl border border-ui-accent/40 bg-ui-surface text-ui-ink shadow-2xl p-3.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-2 rounded-xl bg-ui-accent-soft text-ui-accent-text shrink-0">
            <RefreshCw className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-ui-ink truncate">Nouvelle version disponible</p>
            <p className="text-[11px] text-ui-ink-muted truncate">
              Mettez à jour quand vous êtes prêt (report 24 h possible).
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleUpdate}
            className="px-3 py-2 min-h-[40px] rounded-xl ui-btn-primary text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            Mettre à jour
          </button>
          <button
            type="button"
            onClick={handleSnooze}
            title="Reporter pendant 24 h"
            aria-label="Reporter la mise à jour pendant 24 h"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-ui-ink-muted hover:text-ui-ink hover:bg-ui-surface-hover cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
