import { useEffect, useRef, useState } from 'react';
import { RefreshCw, Sparkles, X } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { APP_VERSION } from '../data/changelog';
import { useI18n } from '../i18n';

const SNOOZE_STORAGE_KEY = 'pdf-comics-pwa-snooze-until';
const LAST_SEEN_VERSION_KEY = 'pdf-comics-last-seen-version';
const SNOOZE_DURATION_MS = 24 * 60 * 60 * 1000;
const PERIODIC_CHECK_MS = 60 * 60 * 1000; // 1 h
const VISIBILITY_THROTTLE_MS = 15 * 60 * 1000; // 15 min

function isSnoozed(): boolean {
  try {
    const until = Number(localStorage.getItem(SNOOZE_STORAGE_KEY) || '0');
    return until > Date.now();
  } catch {
    return false;
  }
}

function shouldShowPostUpdateNotice(): boolean {
  try {
    const lastSeen = localStorage.getItem(LAST_SEEN_VERSION_KEY);
    if (!lastSeen) {
      // Premier chargement : on mémorise silencieusement sans interrompre l'utilisateur
      localStorage.setItem(LAST_SEEN_VERSION_KEY, APP_VERSION);
      return false;
    }
    return lastSeen !== APP_VERSION;
  } catch {
    return false;
  }
}

interface PwaUpdateBannerProps {
  onOpenChangelog?: () => void;
}

export function PwaUpdateBanner({ onOpenChangelog }: PwaUpdateBannerProps) {
  const { t } = useI18n();
  const [dismissed, setDismissed] = useState<boolean>(() => isSnoozed());
  const [showPostUpdate, setShowPostUpdate] = useState<boolean>(() => shouldShowPostUpdateNotice());
  const swRegRef = useRef<ServiceWorkerRegistration | null>(null);
  const lastVisibilityCheckRef = useRef<number>(0);

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      if (registration) {
        swRegRef.current = registration;
      }
    },
  });

  // Vérification périodique (1 h) + retour au premier plan throttlé à 15 min
  useEffect(() => {
    const checkUpdate = () => {
      void swRegRef.current?.update();
    };

    const intervalId = window.setInterval(checkUpdate, PERIODIC_CHECK_MS);
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (now - lastVisibilityCheckRef.current >= VISIBILITY_THROTTLE_MS) {
        lastVisibilityCheckRef.current = now;
        checkUpdate();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const dismissPostUpdate = () => {
    try {
      localStorage.setItem(LAST_SEEN_VERSION_KEY, APP_VERSION);
    } catch {
      // ignore storage errors
    }
    setShowPostUpdate(false);
  };

  if (needRefresh && !dismissed) {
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
              <p className="text-xs font-bold text-ui-ink truncate">
                {t('Nouvelle version disponible', 'New version available')}
              </p>
              <p className="text-[11px] text-ui-ink-muted truncate">
                {t(
                  'Actualisez quand vous êtes prêt (report 24 h possible).',
                  'Update when ready (24h snooze available).'
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleUpdate}
              className="px-3 py-2 min-h-[40px] rounded-xl ui-btn-primary text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              {t('Actualiser', 'Update')}
            </button>
            <button
              type="button"
              onClick={handleSnooze}
              title={t('Plus tard (24 h)', 'Later (24h)')}
              aria-label={t('Reporter la mise à jour pendant 24 h', 'Snooze update for 24 hours')}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-ui-ink-muted hover:text-ui-ink hover:bg-ui-surface-hover cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (showPostUpdate) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="no-print fixed bottom-4 left-4 right-4 sm:right-auto sm:max-w-md z-50 safe-pb"
      >
        <div className="rounded-2xl border border-emerald-500/40 bg-ui-surface text-ui-ink shadow-2xl p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-ui-ink truncate">
                {t(`Mis à jour vers v${APP_VERSION}`, `Updated to v${APP_VERSION}`)}
              </p>
              <p className="text-[11px] text-ui-ink-muted truncate">
                {t('Découvrez les nouveautés de cette version.', 'See what’s new in this release.')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onOpenChangelog && (
              <button
                type="button"
                onClick={() => {
                  dismissPostUpdate();
                  onOpenChangelog();
                }}
                className="px-3 py-2 min-h-[40px] rounded-xl ui-btn-primary text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                {t('Nouveautés', 'What’s new')}
              </button>
            )}
            <button
              type="button"
              onClick={dismissPostUpdate}
              aria-label={t('Fermer', 'Dismiss')}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-ui-ink-muted hover:text-ui-ink hover:bg-ui-surface-hover cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
