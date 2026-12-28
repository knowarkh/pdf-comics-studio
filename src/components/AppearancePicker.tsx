import { useEffect, useRef, useState } from 'react';
import { Check, ChevronsUpDown, Moon, Palette, Sun } from 'lucide-react';
import type { UiStyle } from '../types';
import { useI18n } from '../i18n';

export interface UiStyleOption {
  id: UiStyle;
  label: string;
  tagline: string;
  fontFamily: string;
  radius: string;
  preview: {
    light: {
      canvas: string;
      surface: string;
      border: string;
      ink: string;
      accent: string;
      shadow: string;
      pattern?: string;
    };
    dark: {
      canvas: string;
      surface: string;
      border: string;
      ink: string;
      accent: string;
      shadow: string;
      pattern?: string;
    };
  };
}

const UI_STYLE_OPTIONS: UiStyleOption[] = [
  {
    id: 'studio',
    label: 'Studio',
    tagline: 'Actuel · Épuré',
    fontFamily: "'Plus Jakarta Sans', sans-serif",
    radius: '8px',
    preview: {
      light: {
        canvas: '#f1f5f9',
        surface: '#ffffff',
        border: '#cbd5e1',
        ink: '#0f172a',
        accent: '#d97706',
        shadow: '0 1px 2px rgba(15,23,42,0.06)',
      },
      dark: {
        canvas: '#0b0e14',
        surface: '#141923',
        border: '#263247',
        ink: '#e8eef7',
        accent: '#f5b935',
        shadow: '0 1px 2px rgba(0,0,0,0.35)',
      },
    },
  },
  {
    id: 'papeterie',
    label: 'Papeterie',
    tagline: 'Édition · Serif',
    fontFamily: "'Fraunces', Georgia, serif",
    radius: '6px',
    preview: {
      light: {
        canvas: '#f6f2ea',
        surface: '#fffdf9',
        border: '#d6cab6',
        ink: '#1f1b16',
        accent: '#a63a2b',
        shadow: '0 2px 6px rgba(38,28,16,0.08)',
        pattern: 'radial-gradient(rgba(74,58,38,0.16) 0.75px, transparent 0.75px)',
      },
      dark: {
        canvas: '#151210',
        surface: '#211c18',
        border: '#443930',
        ink: '#f3ede2',
        accent: '#df9458',
        shadow: '0 2px 6px rgba(0,0,0,0.45)',
        pattern: 'radial-gradient(rgba(235,218,194,0.12) 0.75px, transparent 0.75px)',
      },
    },
  },
  {
    id: 'comics',
    label: 'Comics',
    tagline: 'Riso · Corail',
    fontFamily: "'Bricolage Grotesque', sans-serif",
    radius: '4px',
    preview: {
      light: {
        canvas: '#f5f3ec',
        surface: '#ffffff',
        border: '#23242a',
        ink: '#16171c',
        accent: '#dc382c',
        shadow: '2px 2px 0 rgba(22,23,28,0.85)',
        pattern: 'radial-gradient(rgba(22,23,28,0.2) 0.9px, transparent 0.9px)',
      },
      dark: {
        canvas: '#111114',
        surface: '#1d1d24',
        border: '#4d4d61',
        ink: '#f5f4f0',
        accent: '#ff5b49',
        shadow: '2px 2px 0 rgba(4,4,8,0.95)',
        pattern: 'radial-gradient(rgba(255,248,240,0.14) 0.9px, transparent 0.9px)',
      },
    },
  },
  {
    id: 'pixel',
    label: 'Pixel',
    tagline: 'Rétro · Précis',
    fontFamily: "'JetBrains Mono', monospace",
    radius: '2px',
    preview: {
      light: {
        canvas: '#ecefe9',
        surface: '#fbfcf9',
        border: '#798774',
        ink: '#131917',
        accent: '#0f766e',
        shadow: '2px 2px 0 rgba(19,25,23,0.24)',
        pattern:
          'linear-gradient(to right, rgba(19,25,23,0.09) 1px, transparent 1px), linear-gradient(to bottom, rgba(19,25,23,0.09) 1px, transparent 1px)',
      },
      dark: {
        canvas: '#0a0f0e',
        surface: '#141e1c',
        border: '#3b5851',
        ink: '#e7f4f0',
        accent: '#2dd4bf',
        shadow: '2px 2px 0 rgba(0,0,0,0.85)',
        pattern:
          'linear-gradient(to right, rgba(45,212,191,0.1) 1px, transparent 1px), linear-gradient(to bottom, rgba(45,212,191,0.1) 1px, transparent 1px)',
      },
    },
  },
];

const STYLE_TAGLINES_EN: Record<UiStyle, string> = {
  studio: 'Modern · Clean',
  papeterie: 'Editorial · Serif',
  comics: 'Riso · Coral',
  pixel: 'Retro · Crisp',
};

interface AppearancePickerProps {
  uiStyle: UiStyle;
  theme: 'dark' | 'light';
  onStyleChange: (style: UiStyle) => void;
  onThemeChange: (theme: 'dark' | 'light') => void;
  variant: 'sidebar' | 'collapsed' | 'mobile';
}

export function AppearancePicker({
  uiStyle,
  theme,
  onStyleChange,
  onThemeChange,
  variant,
}: AppearancePickerProps) {
  const { locale, setLocale, toggleLocale, t } = useI18n();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const activeOption =
    UI_STYLE_OPTIONS.find((opt) => opt.id === uiStyle) ?? UI_STYLE_OPTIONS[0];
  const activeSwatch = activeOption.preview[theme];

  const popoverPositionClass =
    variant === 'collapsed'
      ? 'left-full bottom-0 ml-2.5 w-[256px]'
      : variant === 'mobile'
        ? 'right-0 top-full mt-2 w-[256px] max-w-[calc(100vw-1.5rem)]'
        : 'left-0 right-0 bottom-full mb-2';

  const renderPopover = () => (
    <div
      role="dialog"
      aria-label={t('Apparence et style d’interface', 'Appearance and interface style')}
      className={`absolute z-50 rounded-xl border border-ui-border bg-ui-surface shadow-2xl p-2.5 space-y-2.5 ${popoverPositionClass}`}
    >
      {/* Mode Clair / Sombre en segmenté moderne */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        <span className="text-xs font-bold text-ui-ink">{t('Apparence', 'Appearance')}</span>
        <div
          role="group"
          aria-label={t('Mode clair ou sombre', 'Light or dark mode')}
          className="inline-flex items-center p-0.5 rounded-lg border border-ui-border bg-ui-surface-muted"
        >
          <button
            type="button"
            aria-pressed={theme === 'dark'}
            onClick={() => onThemeChange('dark')}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
              theme === 'dark'
                ? 'bg-ui-surface text-ui-ink shadow-xs'
                : 'text-ui-ink-muted hover:text-ui-ink'
            }`}
          >
            <Moon className="w-3 h-3" />
            {t('Sombre', 'Dark')}
          </button>
          <button
            type="button"
            aria-pressed={theme === 'light'}
            onClick={() => onThemeChange('light')}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
              theme === 'light'
                ? 'bg-ui-surface text-ui-ink shadow-xs'
                : 'text-ui-ink-muted hover:text-ui-ink'
            }`}
          >
            <Sun className="w-3 h-3" />
            {t('Clair', 'Light')}
          </button>
        </div>
      </div>

      {/* Langue FR / EN en segmenté identique */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        <span className="text-xs font-bold text-ui-ink">{t('Langue', 'Language')}</span>
        <div
          role="group"
          aria-label={t('Langue de l’interface', 'Interface language')}
          className="inline-flex items-center p-0.5 rounded-lg border border-ui-border bg-ui-surface-muted"
        >
          <button
            type="button"
            aria-pressed={locale === 'fr'}
            onClick={() => setLocale('fr')}
            className={`px-2.5 py-1 rounded-md text-[11px] font-mono-num font-bold transition-colors cursor-pointer ${
              locale === 'fr'
                ? 'bg-ui-surface text-ui-ink shadow-xs'
                : 'text-ui-ink-muted hover:text-ui-ink'
            }`}
          >
            FR
          </button>
          <button
            type="button"
            aria-pressed={locale === 'en'}
            onClick={() => setLocale('en')}
            className={`px-2.5 py-1 rounded-md text-[11px] font-mono-num font-bold transition-colors cursor-pointer ${
              locale === 'en'
                ? 'bg-ui-surface text-ui-ink shadow-xs'
                : 'text-ui-ink-muted hover:text-ui-ink'
            }`}
          >
            EN
          </button>
        </div>
      </div>

      {/* Grille 2x2 de vignettes d'aperçu réel */}
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t('Style d’interface', 'Interface style')}>
        {UI_STYLE_OPTIONS.map((opt) => {
          const isSelected = uiStyle === opt.id;
          const p = opt.preview[theme];
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => onStyleChange(opt.id)}
              className={`group text-left rounded-lg border p-1.5 transition-all cursor-pointer ${
                isSelected
                  ? 'border-ui-accent bg-ui-accent-soft'
                  : 'border-ui-border bg-ui-surface-muted/50 hover:border-ui-border-strong'
              }`}
            >
              {/* Mini maquette fidèle du thème */}
              <div
                style={{
                  backgroundColor: p.canvas,
                  backgroundImage: p.pattern,
                  backgroundSize: opt.id === 'pixel' ? '8px 8px' : '7px 7px',
                  borderRadius: opt.radius,
                }}
                className="h-12 w-full p-1.5 flex items-center justify-between gap-1.5 border border-black/10 dark:border-white/10 overflow-hidden"
              >
                <div
                  style={{
                    backgroundColor: p.surface,
                    borderColor: p.border,
                    borderRadius: opt.radius,
                    boxShadow: p.shadow,
                  }}
                  className="flex-1 h-full border px-1.5 py-1 flex flex-col justify-between"
                >
                  <span
                    style={{
                      color: p.ink,
                      fontFamily: opt.fontFamily,
                    }}
                    className="text-[11px] font-bold leading-none"
                  >
                    Aa
                  </span>
                  <span
                    style={{
                      backgroundColor: p.accent,
                      borderRadius: opt.radius,
                    }}
                    className="h-1.5 w-8 block"
                  />
                </div>
              </div>

              {/* Libellé + état actif */}
              <div className="mt-1.5 px-0.5 flex items-start justify-between gap-1">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-ui-ink leading-tight truncate">
                    {opt.label}
                  </div>
                  <div className="text-[10px] text-ui-ink-muted leading-tight mt-0.5 truncate">
                    {t(opt.tagline, STYLE_TAGLINES_EN[opt.id])}
                  </div>
                </div>
                {isSelected && (
                  <span className="w-4 h-4 rounded-full bg-ui-accent text-ui-accent-fg flex items-center justify-center shrink-0 mt-0.5">
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );

  if (variant === 'mobile') {
    return (
      <div ref={containerRef} className="relative flex items-center gap-1">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={t(`Style d’interface : ${activeOption.label}`, `Interface style: ${activeOption.label}`)}
          title={t(`Style : ${activeOption.label}`, `Style: ${activeOption.label}`)}
          className="p-2 rounded-lg text-ui-ink hover:bg-ui-surface-hover cursor-pointer flex items-center gap-1.5"
        >
          <span
            aria-hidden="true"
            style={{
              backgroundColor: activeSwatch.accent,
              borderRadius: activeOption.radius,
            }}
            className="w-3 h-3 block border border-black/15 dark:border-white/25"
          />
          <Palette className="w-4 h-4 text-ui-ink-muted" />
        </button>

        <button
          type="button"
          onClick={() => onThemeChange(theme === 'dark' ? 'light' : 'dark')}
          aria-label={t('Basculer clair ou sombre', 'Toggle light or dark mode')}
          className="p-2 -mr-2 rounded-lg text-ui-ink hover:bg-ui-surface-hover cursor-pointer"
        >
          {theme === 'dark' ? (
            <Sun className="w-4 h-4 text-ui-accent-text" />
          ) : (
            <Moon className="w-4 h-4 text-ui-ink-muted" />
          )}
        </button>

        {open && renderPopover()}
      </div>
    );
  }

  if (variant === 'collapsed') {
    return (
      <div ref={containerRef} className="relative w-full flex flex-col items-center gap-1.5">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-haspopup="dialog"
          aria-expanded={open}
          title={t(`Apparence : ${activeOption.label}`, `Appearance: ${activeOption.label}`)}
          aria-label={t(`Changer le style d’interface (${activeOption.label})`, `Change interface style (${activeOption.label})`)}
          className={`p-2.5 w-full rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
            open
              ? 'border-ui-accent bg-ui-accent-soft text-ui-accent-text'
              : 'border-ui-border bg-ui-surface-muted hover:bg-ui-surface-hover text-ui-ink'
          }`}
        >
          <Palette className="w-4 h-4 text-ui-accent-text" />
        </button>

        <button
          type="button"
          onClick={() => onThemeChange(theme === 'dark' ? 'light' : 'dark')}
          title={theme === 'dark' ? t('Passer en thème clair', 'Switch to light theme') : t('Passer en thème sombre', 'Switch to dark theme')}
          aria-label={theme === 'dark' ? t('Passer en thème clair', 'Switch to light theme') : t('Passer en thème sombre', 'Switch to dark theme')}
          className="p-2.5 w-full rounded-lg border border-ui-border bg-ui-surface-muted hover:bg-ui-surface-hover text-ui-ink flex items-center justify-center transition-colors cursor-pointer"
        >
          {theme === 'dark' ? (
            <Sun className="w-4 h-4 text-ui-accent-text" />
          ) : (
            <Moon className="w-4 h-4 text-ui-ink-muted" />
          )}
        </button>

        {open && renderPopover()}
      </div>
    );
  }

  // Variant 'sidebar' (dépliée) : 1 seule ligne compacte [Style + aperçu] + [Clair/Sombre]
  return (
    <div ref={containerRef} className="relative w-full">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={t(`Style d’interface : ${activeOption.label}`, `Interface style: ${activeOption.label}`)}
          className={`flex-1 min-w-0 px-2.5 py-2 rounded-lg border text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
            open
              ? 'border-ui-accent bg-ui-accent-soft text-ui-accent-text'
              : 'border-ui-border bg-ui-surface-muted hover:bg-ui-surface-hover text-ui-ink'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <span
              aria-hidden="true"
              style={{
                backgroundColor: activeSwatch.surface,
                borderColor: activeSwatch.border,
                borderRadius: activeOption.radius,
              }}
              className="w-5 h-5 border flex items-center justify-center shrink-0"
            >
              <span
                style={{
                  backgroundColor: activeSwatch.accent,
                  borderRadius: activeOption.radius,
                }}
                className="w-2.5 h-2.5 block"
              />
            </span>
            <span className="truncate">{activeOption.label}</span>
          </span>
          <ChevronsUpDown className="w-3.5 h-3.5 text-ui-ink-muted shrink-0" />
        </button>

        <button
          type="button"
          onClick={toggleLocale}
          title={locale === 'fr' ? 'Switch to English (EN)' : 'Passer en Français (FR)'}
          aria-label={locale === 'fr' ? 'Switch to English' : 'Passer en Français'}
          className="px-2 py-2 rounded-lg border border-ui-border bg-ui-surface-muted hover:bg-ui-surface-hover text-[11px] font-mono-num font-bold leading-4 text-ui-ink transition-colors cursor-pointer shrink-0"
        >
          {locale.toUpperCase()}
        </button>

        <button
          type="button"
          onClick={() => onThemeChange(theme === 'dark' ? 'light' : 'dark')}
          title={theme === 'dark' ? t('Passer en thème clair', 'Switch to light theme') : t('Passer en thème sombre', 'Switch to dark theme')}
          aria-label={theme === 'dark' ? t('Passer en thème clair', 'Switch to light theme') : t('Passer en thème sombre', 'Switch to dark theme')}
          className="p-2 rounded-lg border border-ui-border bg-ui-surface-muted hover:bg-ui-surface-hover text-ui-ink transition-colors cursor-pointer shrink-0"
        >
          {theme === 'dark' ? (
            <Sun className="w-4 h-4 text-ui-accent-text" />
          ) : (
            <Moon className="w-4 h-4 text-ui-ink-muted" />
          )}
        </button>
      </div>

      {open && renderPopover()}
    </div>
  );
}
