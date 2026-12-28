import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  FileImage,
  Files,
  Home,
  Image as ImageIcon,
  Info,
  Loader2,
  Lock,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Scissors,
  Search,
  SlidersHorizontal,
  Stamp,
  Tag,
  X,
  Zap,
} from 'lucide-react';
import type { ComicMeta, ComicPage, NotifyFn, ToastAction, ToastNotice, ToolId, UiStyle } from './types';
import { createUid, revokeComicPages } from './utils/fileHelpers';
import { AboutModal } from './components/AboutModal';
import type { AboutTab } from './components/AboutModal';
import { AppearancePicker } from './components/AppearancePicker';
import { BrandLogo } from './components/BrandLogo';
import { CommandPalette } from './components/CommandPalette';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PwaUpdateBanner } from './components/PwaUpdateBanner';
import { HomeHubModule } from './modules/HomeHubModule';
import { APP_VERSION } from './data/changelog';
import { useI18n } from './i18n';

const MergePdfModule = lazy(() =>
  import('./modules/MergePdfModule').then((m) => ({ default: m.MergePdfModule }))
);
const OrganizePdfModule = lazy(() =>
  import('./modules/OrganizePdfModule').then((m) => ({ default: m.OrganizePdfModule }))
);
const PdfStampModule = lazy(() =>
  import('./modules/PdfStampModule').then((m) => ({ default: m.PdfStampModule }))
);
const ImagesToPdfModule = lazy(() =>
  import('./modules/ImagesToPdfModule').then((m) => ({ default: m.ImagesToPdfModule }))
);
const PdfToImagesModule = lazy(() =>
  import('./modules/PdfToImagesModule').then((m) => ({ default: m.PdfToImagesModule }))
);
const ImageOptimizerModule = lazy(() =>
  import('./modules/ImageOptimizerModule').then((m) => ({ default: m.ImageOptimizerModule }))
);
const MetadataEditorModule = lazy(() =>
  import('./modules/MetadataEditorModule').then((m) => ({ default: m.MetadataEditorModule }))
);
const VisualCompareModule = lazy(() =>
  import('./modules/VisualCompareModule').then((m) => ({ default: m.VisualCompareModule }))
);
const ComicStudio = lazy(() =>
  import('./modules/ComicStudio/ComicStudio').then((m) => ({ default: m.ComicStudio }))
);

function ModuleLoadingFallback({ label }: { label: string }) {
  const { t } = useI18n();
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex-1 min-h-0 h-full flex flex-col items-center justify-center gap-3 p-6 text-ui-ink-muted"
    >
      <Loader2 className="w-6 h-6 animate-spin text-ui-accent-text" />
      <p className="text-xs font-semibold">
        {t(`Chargement de ${label}…`, `Loading ${label}…`)}
      </p>
    </div>
  );
}

interface NavItem {
  id: ToolId;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

export default function App() {
  const { locale, toggleLocale, t } = useI18n();
  const [activeTool, setActiveTool] = useState<ToolId>('home');
  const [mountedTools, setMountedTools] = useState<Set<ToolId>>(() => new Set<ToolId>());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [aboutTab, setAboutTab] = useState<AboutTab>('about');
  const [paletteOpen, setPaletteOpen] = useState(false);

  const openAbout = useCallback((tab: AboutTab = 'about') => {
    setAboutTab(tab);
    setAboutOpen(true);
  }, []);

  const navGroups = useMemo<NavGroup[]>(
    () => [
      {
        title: 'PDF',
        items: [
          {
            id: 'merge-pdf',
            label: t('Fusionner des PDF', 'Merge PDFs'),
            subtitle: t('Assembler plusieurs PDF', 'Combine multiple PDFs'),
            icon: Files,
          },
          {
            id: 'organize-pdf',
            label: t('Organiser / Découper PDF', 'Organize / Split PDF'),
            subtitle: t('Pivoter, supprimer, extraire', 'Rotate, delete, extract'),
            icon: Scissors,
          },
          {
            id: 'pdf-stamp',
            label: t('Numérotation & Filigrane', 'Numbers & Watermark'),
            subtitle: t('Folios reliure & tampon PDF', 'Folios & PDF watermark'),
            icon: Stamp,
          },
          {
            id: 'metadata-editor',
            label: t('Métadonnées PDF & CBZ', 'PDF & CBZ Metadata'),
            subtitle: t('Propriétés & ComicInfo.xml', 'Properties & ComicInfo.xml'),
            icon: Tag,
          },
        ],
      },
      {
        title: t('Images & Contrôle', 'Images & Inspection'),
        items: [
          {
            id: 'images-to-pdf',
            label: 'Images → PDF',
            subtitle: t('A4, A5, Comic US ou adapté', 'A4, A5, US Comic or fitted'),
            icon: ImageIcon,
          },
          {
            id: 'pdf-to-images',
            label: 'PDF → Images / CBZ',
            subtitle: t('PNG, JPG, WebP, ZIP ou BD', 'PNG, JPG, WebP, ZIP or CBZ'),
            icon: FileImage,
          },
          {
            id: 'image-optimizer',
            label: t('Optimiseur d’images', 'Image Optimizer'),
            subtitle: t('Convertir & alléger par lot', 'Batch convert & compress'),
            icon: Zap,
          },
          {
            id: 'visual-compare',
            label: t('Comparateur Avant / Après', 'Before / After Compare'),
            subtitle: t('Rideau, fondu & différences', 'Curtain, blend & pixel diff'),
            icon: SlidersHorizontal,
          },
        ],
      },
      {
        title: t('BD & Comics', 'Comics & Manga'),
        items: [
          {
            id: 'comic-studio',
            label: t('Studio BD & Comics', 'Comic Studio'),
            subtitle: t('Organiser, Flipbook 3D, Livret A5', 'Organize, 3D Flipbook, A5 Booklet'),
            icon: BookOpen,
          },
        ],
      },
    ],
    [t]
  );

  const selectTool = useCallback((tool: ToolId) => {
    if (tool !== 'home') {
      setMountedTools((prev) => {
        if (prev.has(tool)) return prev;
        const next = new Set(prev);
        next.add(tool);
        return next;
      });
    }
    setActiveTool(tool);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('pdf-comics-sidebar-collapsed') === '1';
    } catch {
      return false;
    }
  });

  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = localStorage.getItem('bd-pdf-studio-theme');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // ignore storage errors
    }
    return 'dark';
  });

  const [uiStyle, setUiStyle] = useState<UiStyle>(() => {
    try {
      const saved = localStorage.getItem('pdf-comics-ui-style');
      if (saved === 'studio' || saved === 'papeterie' || saved === 'comics' || saved === 'pixel') {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return 'studio';
  });

  // État partagé du Studio BD & passerelles entre modules
  const [comicPages, setComicPages] = useState<ComicPage[]>([]);
  const [comicMeta, setComicMeta] = useState<ComicMeta>({
    title: 'Ma BD / Comic Book',
    badge: 'BD',
    rtl: false,
  });
  const [incomingPdfToOrganize, setIncomingPdfToOrganize] = useState<{
    file: File;
    token: number;
  } | null>(null);
  const [incomingImagesForPdf, setIncomingImagesForPdf] = useState<{
    files: File[];
    token: number;
  } | null>(null);

  const comicPagesRef = useRef<ComicPage[]>([]);
  const toastTimersRef = useRef<Map<string, number>>(new Map());
  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  useEffect(() => {
    comicPagesRef.current = comicPages;
  }, [comicPages]);

  useEffect(() => {
    const timers = toastTimersRef.current;
    return () => {
      revokeComicPages(comicPagesRef.current);
      timers.forEach((timerId) => window.clearTimeout(timerId));
      timers.clear();
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('bd-pdf-studio-theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.dataset.uiStyle = uiStyle;
    try {
      localStorage.setItem('pdf-comics-ui-style', uiStyle);
    } catch {
      // ignore storage errors
    }
  }, [uiStyle]);

  useEffect(() => {
    try {
      localStorage.setItem('pdf-comics-sidebar-collapsed', sidebarCollapsed ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [sidebarCollapsed]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const dismissToast = useCallback((id: string) => {
    const timer = toastTimersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify: NotifyFn = useCallback(
    (type: 'success' | 'error' | 'info', message: string, action?: ToastAction) => {
      const id = createUid('toast');
      setToasts((prev) => [...prev.slice(-2), { id, type, message, action }]);
      const duration = action ? 6500 : 4200;
      const timerId = window.setTimeout(() => {
        toastTimersRef.current.delete(id);
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, duration);
      toastTimersRef.current.set(id, timerId);
    },
    []
  );

  // Passerelles directes entre modules
  const handleSendPagesToStudio = useCallback(
    (incomingPages: ComicPage[], suggestedTitle: string) => {
      setComicPages((prev) => {
        revokeComicPages(prev);
        return incomingPages;
      });
      if (suggestedTitle) {
        setComicMeta((prev) => ({ ...prev, title: suggestedTitle }));
      }
      selectTool('comic-studio');
      notify(
        'success',
        `${incomingPages.length} page${incomingPages.length > 1 ? 's' : ''} envoyée${incomingPages.length > 1 ? 's' : ''} dans le Studio BD.`
      );
    },
    [notify, selectTool]
  );

  const handleSendMergedToOrganize = useCallback(
    (file: File) => {
      setIncomingPdfToOrganize({ file, token: Date.now() });
      selectTool('organize-pdf');
      notify('success', `"${file.name}" ouvert dans Organiser / Découper PDF.`);
    },
    [notify, selectTool]
  );

  const handleSendOptimizedToImagesPdf = useCallback(
    (files: File[]) => {
      setIncomingImagesForPdf({ files, token: Date.now() });
      selectTool('images-to-pdf');
      notify(
        'success',
        `${files.length} image${files.length > 1 ? 's' : ''} envoyée${files.length > 1 ? 's' : ''} dans Images → PDF.`
      );
    },
    [notify, selectTool]
  );

  const renderSidebarContent = (collapsed: boolean, isMobileDrawer = false) => (
    <div className="flex flex-col h-full bg-ui-sidebar border-r border-ui-border">
      {/* Marque + bouton repli desktop */}
      <div
        className={`h-14 flex items-center border-b border-ui-border shrink-0 ${
          collapsed ? 'justify-center px-2' : 'justify-between px-4'
        }`}
      >
        {!collapsed && (
          <button
            type="button"
            onClick={() => {
              selectTool('home');
              setMobileMenuOpen(false);
            }}
            className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer group"
          >
            <BrandLogo size="md" />
            <div className="min-w-0 leading-none">
              <div className="font-display font-extrabold text-[15px] tracking-tight text-ui-ink group-hover:text-ui-accent-text transition-colors truncate">
                PDF &amp; Comics
              </div>
              <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-ui-accent-text mt-1">
                Studio
              </div>
            </div>
          </button>
        )}

        {isMobileDrawer ? (
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Fermer le menu"
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-lg text-ui-ink-muted hover:text-ui-ink cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setSidebarCollapsed((v) => !v)}
            title={collapsed ? 'Déplier la barre latérale' : 'Replier la barre latérale'}
            aria-label={collapsed ? 'Déplier la barre latérale' : 'Replier la barre latérale'}
            className="p-1.5 rounded-lg text-ui-ink-muted hover:text-ui-ink hover:bg-ui-surface-hover transition-colors cursor-pointer shrink-0"
          >
            {collapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        )}
      </div>

      {/* Navigation compacte */}
      <nav
        aria-label="Outils PDF & Comics Studio"
        className={`flex-1 overflow-y-auto ${collapsed ? 'p-2 space-y-1' : 'px-2.5 py-2 space-y-1.5'}`}
      >
        <button
          type="button"
          onClick={() => {
            setPaletteOpen(true);
            setMobileMenuOpen(false);
          }}
          title="Recherche rapide (⌘K / Ctrl+K)"
          aria-label="Ouvrir la palette rapide"
          className={`w-full rounded-xl border border-ui-border bg-ui-surface-muted hover:bg-ui-surface-hover text-ui-ink-muted hover:text-ui-ink transition-colors flex items-center cursor-pointer ${
            collapsed ? 'justify-center py-2 px-2' : 'justify-between px-2.5 py-1.5 text-xs'
          }`}
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <Search className="w-3.5 h-3.5 shrink-0" />
            {!collapsed && <span className="truncate font-medium">{t('Rechercher…', 'Search…')}</span>}
          </span>
          {!collapsed && (
            <kbd className="px-1.5 py-0.5 rounded border border-ui-border-strong bg-ui-surface font-mono-num text-[10px] font-bold text-ui-ink-muted shrink-0">
              ⌘K
            </kbd>
          )}
        </button>

        <button
          type="button"
          title={collapsed ? t('Accueil — Tous les outils', 'Home — All tools') : undefined}
          onClick={() => {
            selectTool('home');
            setMobileMenuOpen(false);
          }}
          className={`relative w-full rounded-xl flex transition-colors cursor-pointer ${
            collapsed
              ? 'justify-center items-center py-2 px-2'
              : 'text-left px-2.5 py-1.5 items-center gap-2.5'
          } ${
            activeTool === 'home'
              ? 'bg-ui-accent-soft text-ui-accent-text'
              : 'text-ui-ink hover:bg-ui-surface-hover'
          }`}
        >
          {activeTool === 'home' && !collapsed && (
            <span className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full bg-ui-accent" />
          )}
          <Home
            className={`w-4 h-4 shrink-0 ${
              activeTool === 'home' ? 'text-ui-accent-text' : 'text-ui-ink-muted'
            }`}
          />
          {!collapsed && <span className="text-[13px] font-bold truncate">{t('Accueil', 'Home')}</span>}
        </button>

        {navGroups.map((group) => (
          <div key={group.title} className="space-y-0.5">
            {collapsed ? (
              <div className="my-1 mx-1 border-t border-ui-border" />
            ) : (
              <div className="px-2.5 pt-1 pb-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-ui-ink-muted/80">
                {group.title}
              </div>
            )}

            {group.items.map((item) => {
              const Icon = item.icon;
              const active = activeTool === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={collapsed ? `${item.label} — ${item.subtitle}` : item.subtitle}
                  onClick={() => {
                    selectTool(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`relative w-full rounded-xl flex transition-colors cursor-pointer ${
                    collapsed
                      ? 'justify-center items-center py-2 px-2'
                      : 'text-left px-2.5 py-1.5 items-start gap-2.5'
                  } ${
                    active
                      ? 'bg-ui-accent-soft text-ui-accent-text'
                      : 'text-ui-ink hover:bg-ui-surface-hover'
                  }`}
                >
                  {active && !collapsed && (
                    <span className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full bg-ui-accent" />
                  )}
                  <Icon
                    className={`w-4 h-4 shrink-0 ${collapsed ? '' : 'mt-0.5'} ${
                      active ? 'text-ui-accent-text' : 'text-ui-ink-muted'
                    }`}
                  />
                  {!collapsed && (
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-bold leading-tight truncate">
                          {item.label}
                        </span>
                        {item.id === 'comic-studio' && comicPages.length > 0 && (
                          <span className="text-[11px] font-mono-num font-bold opacity-85 shrink-0">
                            {comicPages.length}p
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] leading-tight text-ui-ink-muted truncate mt-0.5">
                        {item.subtitle}
                      </div>
                    </div>
                  )}
                  {collapsed && item.id === 'comic-studio' && comicPages.length > 0 && (
                    <span className="absolute top-0.5 right-1 text-[9px] font-mono-num font-bold text-ui-accent-text">
                      {comicPages.length}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Bas de barre latérale compact : Apparence + À propos / Badge local */}
      <div
        className={`border-t border-ui-border space-y-1.5 shrink-0 safe-pb ${
          collapsed ? 'p-2 flex flex-col items-center' : 'p-2.5'
        }`}
      >
        <AppearancePicker
          uiStyle={uiStyle}
          theme={theme}
          onStyleChange={setUiStyle}
          onThemeChange={setTheme}
          variant={collapsed ? 'collapsed' : 'sidebar'}
        />

        {collapsed ? (
          <div className="flex flex-col items-center gap-1 w-full">
            <button
              type="button"
              onClick={toggleLocale}
              title={locale === 'fr' ? 'Switch to English (EN)' : 'Passer en Français (FR)'}
              aria-label={locale === 'fr' ? 'Switch to English' : 'Passer en Français'}
              className="w-full rounded-xl flex items-center justify-center min-w-[40px] min-h-[34px] text-[10px] font-mono-num font-bold text-ui-ink-muted hover:text-ui-ink hover:bg-ui-surface-hover transition-colors cursor-pointer"
            >
              {locale.toUpperCase()}
            </button>
            <button
              type="button"
              onClick={() => openAbout('about')}
              title={`${t('À propos & Versions', 'About & Releases')} (v${APP_VERSION})`}
              aria-label={t('À propos, versions et contact', 'About, releases and contact')}
              className="w-full rounded-xl flex items-center justify-center min-w-[40px] min-h-[34px] text-ui-ink-muted hover:text-ui-ink hover:bg-ui-surface-hover transition-colors cursor-pointer"
            >
              <Info className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-1.5 px-1 pt-0.5">
            <span
              title={t('100 % local dans votre navigateur', '100% local in your browser')}
              className="inline-flex items-center gap-1.5 text-[11px] text-ui-ink-muted min-w-0"
            >
              <Lock className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span className="truncate">{t('100 % local', '100% local')}</span>
            </span>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={toggleLocale}
                title={locale === 'fr' ? 'Switch to English (EN)' : 'Passer en Français (FR)'}
                aria-label={locale === 'fr' ? 'Switch to English' : 'Passer en Français'}
                className="px-1.5 py-1 rounded-lg border border-ui-border bg-ui-surface-muted hover:bg-ui-surface-hover text-[10px] font-mono-num font-bold text-ui-ink-muted hover:text-ui-ink transition-colors cursor-pointer"
              >
                {locale.toUpperCase()}
              </button>

              <button
                type="button"
                onClick={() => {
                  openAbout('about');
                  setMobileMenuOpen(false);
                }}
                title={t('À propos, versions et contact', 'About, releases and contact')}
                aria-label={t('À propos, versions et contact', 'About, releases and contact')}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-ui-ink-muted hover:text-ui-ink hover:bg-ui-surface-hover transition-colors cursor-pointer shrink-0"
              >
                <Info className="w-3.5 h-3.5" />
                <span className="font-mono-num">v{APP_VERSION}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="h-[100dvh] w-full flex flex-col lg:flex-row overflow-hidden ui-canvas-bg text-ui-ink">
      {/* En-tête mobile uniquement */}
      <header className="no-print relative z-30 lg:hidden min-h-14 px-3 safe-pt flex items-center justify-between border-b border-ui-border bg-ui-sidebar shrink-0">
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          aria-label="Ouvrir le menu des outils"
          className="min-w-[44px] min-h-[44px] -ml-1 flex items-center justify-center rounded-lg text-ui-ink hover:bg-ui-surface-hover cursor-pointer"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 min-w-0">
          <BrandLogo size="sm" />
          <span className="font-display font-extrabold text-sm tracking-tight text-ui-ink whitespace-nowrap">
            PDF &amp; Comics Studio
          </span>
        </div>

        <AppearancePicker
          uiStyle={uiStyle}
          theme={theme}
          onStyleChange={setUiStyle}
          onThemeChange={setTheme}
          variant="mobile"
        />
      </header>

      {/* Barre latérale fixe desktop (repliable) */}
      <aside
        className={`no-print relative z-30 hidden lg:block shrink-0 h-full transition-[width] duration-200 ${
          sidebarCollapsed ? 'w-[68px]' : 'w-[264px]'
        }`}
      >
        {renderSidebarContent(sidebarCollapsed, false)}
      </aside>

      {/* Tiroir mobile */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="no-print lg:hidden fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-[272px] max-w-[85vw] h-full shadow-2xl"
          >
            {renderSidebarContent(false, true)}
          </div>
        </div>
      )}

      {/* Espace de travail principal : accueil + modules chargés à la demande puis conservés en mémoire */}
      <main className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
        {activeTool === 'home' && (
          <div className="no-print flex flex-col flex-1 min-h-0 h-full">
            <HomeHubModule
              comicPageCount={comicPages.length}
              onSelectTool={selectTool}
              onSendPdfToOrganize={handleSendMergedToOrganize}
              onSendImagesToPdf={handleSendOptimizedToImagesPdf}
              onSendPagesToStudio={handleSendPagesToStudio}
              onNotify={notify}
            />
          </div>
        )}

        {mountedTools.has('merge-pdf') && (
          <div
            className={`no-print ${
              activeTool === 'merge-pdf' ? 'flex flex-col flex-1 min-h-0 h-full' : 'hidden'
            }`}
          >
            <ErrorBoundary scopeLabel="Fusionner des PDF">
              <Suspense fallback={<ModuleLoadingFallback label="Fusionner des PDF" />}>
                <MergePdfModule
                  onSendToOrganize={handleSendMergedToOrganize}
                  onNotify={notify}
                />
              </Suspense>
            </ErrorBoundary>
          </div>
        )}

        {mountedTools.has('organize-pdf') && (
          <div
            className={`no-print ${
              activeTool === 'organize-pdf' ? 'flex flex-col flex-1 min-h-0 h-full' : 'hidden'
            }`}
          >
            <ErrorBoundary scopeLabel="Organiser / Découper PDF">
              <Suspense fallback={<ModuleLoadingFallback label="Organiser / Découper PDF" />}>
                <OrganizePdfModule incomingPdf={incomingPdfToOrganize} onNotify={notify} />
              </Suspense>
            </ErrorBoundary>
          </div>
        )}

        {mountedTools.has('pdf-stamp') && (
          <div
            className={`no-print ${
              activeTool === 'pdf-stamp' ? 'flex flex-col flex-1 min-h-0 h-full' : 'hidden'
            }`}
          >
            <ErrorBoundary scopeLabel="Numérotation & Filigrane">
              <Suspense fallback={<ModuleLoadingFallback label="Numérotation & Filigrane" />}>
                <PdfStampModule onNotify={notify} />
              </Suspense>
            </ErrorBoundary>
          </div>
        )}

        {mountedTools.has('images-to-pdf') && (
          <div
            className={`no-print ${
              activeTool === 'images-to-pdf' ? 'flex flex-col flex-1 min-h-0 h-full' : 'hidden'
            }`}
          >
            <ErrorBoundary scopeLabel="Images → PDF">
              <Suspense fallback={<ModuleLoadingFallback label="Images → PDF" />}>
                <ImagesToPdfModule incomingFiles={incomingImagesForPdf} onNotify={notify} />
              </Suspense>
            </ErrorBoundary>
          </div>
        )}

        {mountedTools.has('pdf-to-images') && (
          <div
            className={`no-print ${
              activeTool === 'pdf-to-images' ? 'flex flex-col flex-1 min-h-0 h-full' : 'hidden'
            }`}
          >
            <ErrorBoundary scopeLabel="PDF → Images / CBZ">
              <Suspense fallback={<ModuleLoadingFallback label="PDF → Images / CBZ" />}>
                <PdfToImagesModule onSendToStudio={handleSendPagesToStudio} onNotify={notify} />
              </Suspense>
            </ErrorBoundary>
          </div>
        )}

        {mountedTools.has('image-optimizer') && (
          <div
            className={`no-print ${
              activeTool === 'image-optimizer' ? 'flex flex-col flex-1 min-h-0 h-full' : 'hidden'
            }`}
          >
            <ErrorBoundary scopeLabel="Optimiseur d'images">
              <Suspense fallback={<ModuleLoadingFallback label="Optimiseur d'images" />}>
                <ImageOptimizerModule
                  onSendToImagesPdf={handleSendOptimizedToImagesPdf}
                  onSendToStudio={handleSendPagesToStudio}
                  onNotify={notify}
                />
              </Suspense>
            </ErrorBoundary>
          </div>
        )}

        {mountedTools.has('metadata-editor') && (
          <div
            className={`no-print ${
              activeTool === 'metadata-editor' ? 'flex flex-col flex-1 min-h-0 h-full' : 'hidden'
            }`}
          >
            <ErrorBoundary scopeLabel="Métadonnées PDF & CBZ">
              <Suspense fallback={<ModuleLoadingFallback label="Métadonnées PDF & CBZ" />}>
                <MetadataEditorModule onNotify={notify} />
              </Suspense>
            </ErrorBoundary>
          </div>
        )}

        {mountedTools.has('visual-compare') && (
          <div
            className={`no-print ${
              activeTool === 'visual-compare' ? 'flex flex-col flex-1 min-h-0 h-full' : 'hidden'
            }`}
          >
            <ErrorBoundary scopeLabel="Comparateur Avant / Après">
              <Suspense fallback={<ModuleLoadingFallback label="Comparateur Avant / Après" />}>
                <VisualCompareModule onNotify={notify} />
              </Suspense>
            </ErrorBoundary>
          </div>
        )}

        {mountedTools.has('comic-studio') && (
          <div
            className={
              activeTool === 'comic-studio' ? 'flex flex-col flex-1 min-h-0 h-full' : 'hidden no-print'
            }
          >
            <ErrorBoundary scopeLabel="Studio BD & Comics">
              <Suspense fallback={<ModuleLoadingFallback label="Studio BD & Comics" />}>
                <ComicStudio
                  isActive={activeTool === 'comic-studio'}
                  pages={comicPages}
                  meta={comicMeta}
                  theme={theme}
                  onPagesChange={setComicPages}
                  onMetaChange={setComicMeta}
                  onNotify={notify}
                />
              </Suspense>
            </ErrorBoundary>
          </div>
        )}
      </main>

      {/* Fenêtre À propos / Versions / Contact */}
      <AboutModal
        open={aboutOpen}
        initialTab={aboutTab}
        onClose={() => setAboutOpen(false)}
      />

      {/* Palette de commandes rapide ⌘K / Ctrl+K */}
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        activeTool={activeTool}
        theme={theme}
        uiStyle={uiStyle}
        onSelectTool={selectTool}
        onThemeChange={setTheme}
        onStyleChange={setUiStyle}
        onToggleSidebar={() => setSidebarCollapsed((v) => !v)}
        onOpenAbout={() => openAbout('about')}
      />

      {/* Notification de mise à jour PWA (mode prompt, report 24 h + toast post-MAJ) */}
      <PwaUpdateBanner onOpenChangelog={() => openAbout('changelog')} />

      {/* Notifications discrètes avec action Annuler */}
      {toasts.length > 0 && (
        <div className="no-print fixed bottom-4 right-4 left-4 sm:left-auto z-50 safe-pb flex flex-col gap-2 max-w-md pointer-events-none">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs font-semibold shadow-xl bg-ui-surface ${
                toast.type === 'success'
                  ? 'border-emerald-500/50 text-emerald-700 dark:text-emerald-300'
                  : toast.type === 'error'
                    ? 'border-rose-500/50 text-rose-700 dark:text-rose-300'
                    : 'border-sky-500/50 text-sky-700 dark:text-sky-300'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {toast.type === 'success' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                {toast.type === 'error' && <AlertCircle className="w-4 h-4 shrink-0" />}
                {toast.type === 'info' && <Info className="w-4 h-4 shrink-0" />}
                <span className="truncate">{toast.message}</span>
              </div>

              {toast.action && (
                <button
                  type="button"
                  onClick={() => {
                    toast.action?.onClick();
                    dismissToast(toast.id);
                  }}
                  className="px-2.5 py-1 rounded-md ui-btn-primary font-bold cursor-pointer shrink-0"
                >
                  {toast.action.label}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
