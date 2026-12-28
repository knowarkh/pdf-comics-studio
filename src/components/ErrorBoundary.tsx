import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
  scopeLabel?: string;
  fullScreen?: boolean;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const message =
      error instanceof Error && error.message.trim()
        ? error.message
        : 'Une erreur inattendue est survenue lors du traitement.';
    return {
      hasError: true,
      errorMessage: message,
    };
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    console.error(`[ErrorBoundary${this.props.scopeLabel ? `:${this.props.scopeLabel}` : ''}]`, error, info.componentStack);
  }

  private handleReset = (): void => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const { scopeLabel, fullScreen = false } = this.props;
    const isEn = typeof document !== 'undefined' && document.documentElement.lang === 'en';

    return (
      <div
        role="alert"
        className={`flex items-center justify-center p-6 text-ui-ink ${
          fullScreen ? 'min-h-[100dvh] w-full bg-ui-canvas' : 'flex-1 min-h-0 h-full bg-ui-canvas/60'
        }`}
      >
        <div className="w-full max-w-md rounded-2xl border border-rose-500/40 bg-ui-surface p-6 shadow-xl space-y-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-1">
              <h2 className="font-display font-bold text-base text-ui-ink">
                {scopeLabel
                  ? isEn
                    ? `Error in “${scopeLabel}”`
                    : `Erreur dans « ${scopeLabel} »`
                  : isEn
                    ? 'An unexpected error occurred'
                    : 'Une erreur inattendue est survenue'}
              </h2>
              <p className="text-xs text-ui-ink-muted leading-relaxed">
                {isEn
                  ? 'Your other open tools and files remain intact. You can reset this view to continue.'
                  : `Vos autres outils et fichiers ouverts dans le navigateur restent intacts. Vous pouvez réinitialiser ${scopeLabel ? 'ce module' : "l'affichage"} pour continuer.`}
              </p>
            </div>
          </div>

          {this.state.errorMessage && (
            <pre className="text-[11px] font-mono-num text-rose-700 dark:text-rose-300 bg-rose-500/10 border border-rose-500/20 rounded-xl p-3 overflow-x-auto whitespace-pre-wrap break-words">
              {this.state.errorMessage}
            </pre>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={this.handleReset}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl ui-btn-primary text-xs font-bold cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              {scopeLabel
                ? isEn
                  ? 'Reset module'
                  : 'Réinitialiser le module'
                : isEn
                  ? 'Try again'
                  : 'Réessayer'}
            </button>

            {fullScreen && (
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl border border-ui-border bg-ui-surface-hover text-xs font-semibold text-ui-ink hover:opacity-90 cursor-pointer"
              >
                {isEn ? 'Reload page' : 'Recharger la page'}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }
}
