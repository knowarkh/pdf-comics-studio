import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';

interface ProgressBannerProps {
  status: 'idle' | 'loading' | 'success' | 'error';
  message: string;
  progress?: number; // 0 to 100
}

export function ProgressBanner({ status, message, progress }: ProgressBannerProps) {
  if (status === 'idle' || !message) return null;

  const styles = {
    loading:
      'bg-sky-50 dark:bg-sky-500/10 border-sky-200 dark:border-sky-500/30 text-sky-900 dark:text-sky-200',
    success:
      'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30 text-emerald-900 dark:text-emerald-200',
    error:
      'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30 text-rose-900 dark:text-rose-200',
  }[status];

  return (
    <div className={`rounded-lg border px-4 py-3 text-sm ${styles}`} role="status">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {status === 'loading' && <Loader2 className="w-4 h-4 shrink-0 animate-spin" />}
          {status === 'success' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
          {status === 'error' && <AlertCircle className="w-4 h-4 shrink-0" />}
          <span className="font-medium truncate">{message}</span>
        </div>
        {status === 'loading' && typeof progress === 'number' && (
          <span className="font-mono-num text-xs font-semibold shrink-0">{Math.round(progress)} %</span>
        )}
      </div>

      {status === 'loading' && typeof progress === 'number' && (
        <div className="mt-2 h-1.5 w-full rounded-full bg-ui-border overflow-hidden">
          <div
            className="h-full bg-ui-accent transition-all duration-150"
            style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
          />
        </div>
      )}
    </div>
  );
}
