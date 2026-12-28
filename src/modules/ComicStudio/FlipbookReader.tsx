import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  FileText,
  Maximize2,
  Minimize2,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { ComicMeta, ComicPage } from '../../types';
import { useI18n } from '../../i18n';
import { playFlipSound } from '../../utils/audio';

interface FlipbookReaderProps {
  isActive: boolean;
  pages: ComicPage[];
  meta: ComicMeta;
  onGoToOrganize: () => void;
}

type BookSlot = ComicPage | { spacer: true; id: string };

export function FlipbookReader({ isActive, pages, meta, onGoToOrganize }: FlipbookReaderProps) {
  const { t } = useI18n();
  const stageRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const zoomBackdropRef = useRef<HTMLDivElement>(null);
  const touchStartX = useRef<number | null>(null);
  const movingTimerRef = useRef<number | null>(null);
  const fsHideTimerRef = useRef<number | null>(null);
  const panStartRef = useRef<{ x: number; y: number; origX: number; origY: number } | null>(null);

  const [singleMode, setSingleMode] = useState<boolean>(() => window.innerWidth < 768);
  const [soundOn, setSoundOn] = useState(true);
  const [rawSheet, setCurrentSheet] = useState(0);
  const [rawSingle, setCurrentSingle] = useState(0);
  const [movingSheet, setMovingSheet] = useState(-1);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [zoomScale, setZoomScale] = useState(1);
  const [zoomPan, setZoomPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fsChromeVisible, setFsChromeVisible] = useState(true);
  const [bookSize, setBookSize] = useState({ width: 640, height: 480 });

  const pageRatio = useMemo(() => {
    if (pages[0] && pages[0].w > 0 && pages[0].h > 0) {
      return pages[0].w / pages[0].h;
    }
    return 2 / 3;
  }, [pages]);

  const bookPages: BookSlot[] = useMemo(() => {
    if (pages.length === 0) return [];
    const arr: BookSlot[] = [...pages];
    if (arr.length >= 3 && arr.length % 2 === 1) {
      arr.splice(arr.length - 1, 0, { spacer: true, id: 'spacer-inner' });
    } else if (arr.length === 1) {
      arr.push({ spacer: true, id: 'spacer-end' });
    }
    return arr;
  }, [pages]);

  const totalSheets = bookPages.length / 2;
  const currentSheet = Math.min(rawSheet, totalSheets);
  const currentSingle = Math.min(rawSingle, Math.max(0, pages.length - 1));

  const resizeBook = useCallback(() => {
    const stage = stageRef.current;
    if (!stage || !stage.clientWidth) return;
    const availW = Math.max(240, stage.clientWidth - 116);
    const availH = Math.max(220, stage.clientHeight - 28);
    const ratio = pageRatio * 2;
    let w: number;
    let h: number;
    if (availW / availH > ratio) {
      h = availH;
      w = h * ratio;
    } else {
      w = availW;
      h = w / ratio;
    }
    setBookSize({ width: Math.floor(w), height: Math.floor(h) });
  }, [pageRatio]);

  useEffect(() => {
    resizeBook();
    const stage = stageRef.current;
    if (!stage) return;
    const ro = new ResizeObserver(() => resizeBook());
    ro.observe(stage);
    return () => ro.disconnect();
  }, [resizeBook, singleMode]);

  useEffect(() => {
    const onFsChange = () => {
      const active = Boolean(document.fullscreenElement);
      setIsFullscreen(active);
      setFsChromeVisible(true);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Masquage automatique des barres en plein écran après 2,5s d'inactivité souris
  const pokeFullscreenChrome = useCallback(() => {
    if (!isFullscreen) return;
    setFsChromeVisible(true);
    if (fsHideTimerRef.current !== null) {
      window.clearTimeout(fsHideTimerRef.current);
    }
    fsHideTimerRef.current = window.setTimeout(() => {
      setFsChromeVisible(false);
    }, 2500);
  }, [isFullscreen]);

  useEffect(() => {
    if (!isFullscreen) {
      if (fsHideTimerRef.current !== null) window.clearTimeout(fsHideTimerRef.current);
      return;
    }
    fsHideTimerRef.current = window.setTimeout(() => {
      setFsChromeVisible(false);
    }, 2500);
    return () => {
      if (fsHideTimerRef.current !== null) window.clearTimeout(fsHideTimerRef.current);
    };
  }, [isFullscreen]);

  useEffect(() => {
    if (!zoomOpen) return;
    const el = zoomBackdropRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.2 : -0.2;
      setZoomScale((prev) => {
        const next = Math.min(3, Math.max(1, Number((prev + delta).toFixed(2))));
        if (next <= 1) setZoomPan({ x: 0, y: 0 });
        return next;
      });
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [zoomOpen]);

  useEffect(() => {
    return () => {
      if (movingTimerRef.current !== null) {
        window.clearTimeout(movingTimerRef.current);
      }
    };
  }, []);

  const triggerMoving = useCallback((idx: number) => {
    if (movingTimerRef.current !== null) {
      window.clearTimeout(movingTimerRef.current);
    }
    setMovingSheet(idx);
    movingTimerRef.current = window.setTimeout(() => {
      setMovingSheet(-1);
      movingTimerRef.current = null;
    }, 720);
  }, []);

  const goNext = useCallback(() => {
    if (!pages.length) return;
    if (singleMode) {
      if (currentSingle < pages.length - 1) {
        if (soundOn) playFlipSound();
        setCurrentSingle((prev) => prev + 1);
      }
    } else if (currentSheet < totalSheets) {
      const mv = currentSheet;
      if (soundOn) playFlipSound();
      setCurrentSheet((prev) => prev + 1);
      triggerMoving(mv);
    }
  }, [pages.length, singleMode, currentSingle, currentSheet, totalSheets, soundOn, triggerMoving]);

  const goPrev = useCallback(() => {
    if (!pages.length) return;
    if (singleMode) {
      if (currentSingle > 0) {
        if (soundOn) playFlipSound();
        setCurrentSingle((prev) => prev - 1);
      }
    } else if (currentSheet > 0) {
      const target = currentSheet - 1;
      if (soundOn) playFlipSound();
      setCurrentSheet(target);
      triggerMoving(target);
    }
  }, [pages.length, singleMode, currentSingle, currentSheet, soundOn, triggerMoving]);

  const goLeft = useCallback(() => (meta.rtl ? goNext() : goPrev()), [meta.rtl, goNext, goPrev]);
  const goRight = useCallback(() => (meta.rtl ? goPrev() : goNext()), [meta.rtl, goNext, goPrev]);

  const toggleFullscreen = useCallback(() => {
    const target = containerRef.current || document.documentElement;
    if (!document.fullscreenElement) {
      target.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  const openZoomModal = useCallback(() => {
    setZoomScale(1);
    setZoomPan({ x: 0, y: 0 });
    setZoomOpen(true);
  }, []);

  useEffect(() => {
    if (!isActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (zoomOpen) {
        if (e.key === 'Escape' || e.key.toLowerCase() === 'z') setZoomOpen(false);
        else if (e.key === '+' || e.key === '=') {
          setZoomScale((s) => Math.min(3, Number((s + 0.25).toFixed(2))));
        } else if (e.key === '-') {
          setZoomScale((s) => {
            const next = Math.max(1, Number((s - 0.25).toFixed(2)));
            if (next === 1) setZoomPan({ x: 0, y: 0 });
            return next;
          });
        }
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        goRight();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goLeft();
      } else if (e.key === ' ') {
        e.preventDefault();
        goNext();
      } else if (e.key.toLowerCase() === 'z' && pages.length > 0) {
        openZoomModal();
      } else if (e.key.toLowerCase() === 'f') {
        toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isActive, zoomOpen, goLeft, goRight, goNext, toggleFullscreen, openZoomModal, pages.length]);

  const toggleMode = () => {
    const nextSingle = !singleMode;
    setSingleMode(nextSingle);
    if (nextSingle) {
      setCurrentSingle(Math.min(pages.length - 1, currentSheet === 0 ? 0 : currentSheet * 2 - 1));
    } else {
      setCurrentSheet(Math.min(totalSheets, Math.ceil(currentSingle / 2)));
    }
  };

  const zoomImages = useMemo(() => {
    if (!pages.length) return [];
    if (singleMode) return [pages[currentSingle].src];
    if (currentSheet === 0) {
      const first = bookPages[0];
      return first && !('spacer' in first) ? [first.src] : [];
    }
    if (currentSheet === totalSheets) {
      const last = bookPages[bookPages.length - 1];
      return last && !('spacer' in last) ? [last.src] : [];
    }
    const a = bookPages[currentSheet * 2 - 1];
    const b = bookPages[currentSheet * 2];
    const list: string[] = [];
    if (meta.rtl) {
      if (b && !('spacer' in b)) list.push(b.src);
      if (a && !('spacer' in a)) list.push(a.src);
    } else {
      if (a && !('spacer' in a)) list.push(a.src);
      if (b && !('spacer' in b)) list.push(b.src);
    }
    return list;
  }, [pages, singleMode, currentSingle, currentSheet, totalSheets, bookPages, meta.rtl]);

  const getLocalizedRoleLabel = (idx: number, total: number): string => {
    if (idx === 0) return t('Couverture', 'Cover');
    if (idx === total - 1 && total >= 3) return t('4e de couv.', 'Back cover');
    return t(`Page ${idx}`, `Page ${idx}`);
  };

  if (pages.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center gap-4">
        <BookOpen className="w-12 h-12 text-ui-ink-muted/60" />
        <div className="space-y-1">
          <h3 className="text-base font-bold text-ui-ink">
            {t('Aucune page à feuilleter', 'No pages to flip through')}
          </h3>
          <p className="text-sm text-ui-ink-muted max-w-md">
            {t(
              'Importez d’abord vos images, un dossier, un fichier .CBZ ou un PDF dans l’onglet Organiser.',
              'First import your images, a folder, a .CBZ archive, or a PDF in the Organize tab.'
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={onGoToOrganize}
          className="px-4 py-2 rounded-lg text-sm font-semibold ui-btn-primary cursor-pointer"
        >
          {t('Aller dans Organiser', 'Go to Organize')}
        </button>
      </div>
    );
  }

  const atStart = singleMode ? currentSingle <= 0 : currentSheet <= 0;
  const atEnd = singleMode ? currentSingle >= pages.length - 1 : currentSheet >= totalSheets;
  const prevDisabled = meta.rtl ? atEnd : atStart;
  const nextDisabled = meta.rtl ? atStart : atEnd;

  let pageLabel: string;
  if (singleMode) {
    pageLabel = `${getLocalizedRoleLabel(currentSingle, pages.length)} (${currentSingle + 1}/${pages.length})`;
  } else if (currentSheet === 0) {
    pageLabel = t('Couverture', 'Cover');
  } else if (currentSheet === totalSheets) {
    pageLabel = t('4e de couverture', 'Back cover');
  } else {
    const p1 = currentSheet * 2 - 1;
    const p2 = currentSheet * 2;
    const secondSlot = bookPages[p2];
    pageLabel =
      secondSlot && 'spacer' in secondSlot
        ? t(`Page ${p1}`, `Page ${p1}`)
        : t(`Pages ${p1} – ${p2}`, `Pages ${p1} – ${p2}`);
  }

  const navCount = singleMode ? pages.length : totalSheets + 1;
  const navActive = singleMode ? currentSingle : currentSheet;

  const handleNavSelect = (idx: number) => {
    if (singleMode) {
      if (idx !== currentSingle) {
        if (soundOn) playFlipSound();
        setCurrentSingle(idx);
      }
    } else if (idx !== currentSheet) {
      if (soundOn) playFlipSound();
      const mv = idx > currentSheet ? currentSheet : idx;
      setCurrentSheet(idx);
      triggerMoving(mv);
    }
  };

  const renderFaceSlot = (slot: BookSlot) => {
    if ('spacer' in slot) {
      return (
        <div className="w-full h-full flex flex-col items-center justify-center text-center p-6 bg-ui-surface border-4 border-ui-border gap-3">
          {meta.badge && (
            <span className="px-2.5 py-1 rounded border border-ui-accent text-ui-accent-text text-xs font-bold tracking-wider uppercase">
              {meta.badge}
            </span>
          )}
          <h4 className="text-lg font-extrabold text-ui-ink">
            {meta.title || t('Fin', 'End')}
          </h4>
          <p className="text-xs text-ui-ink-muted">
            {t('Tournez la page pour la 4e de couverture.', 'Turn the page for the back cover.')}
          </p>
        </div>
      );
    }
    return (
      <img
        src={slot.src}
        alt={slot.name}
        referrerPolicy="no-referrer"
        className="w-full h-full object-contain bg-ui-surface"
      />
    );
  };

  const bookStateClass =
    currentSheet === 0 ? 'closed-front' : currentSheet === totalSheets ? 'closed-back' : 'open';

  const chromeOpacityClass =
    isFullscreen && !fsChromeVisible ? 'opacity-0 pointer-events-none' : 'opacity-100';

  const setPresetZoom = (val: number) => {
    setZoomScale(val);
    if (val <= 1) setZoomPan({ x: 0, y: 0 });
  };

  return (
    <div
      ref={containerRef}
      onMouseMove={pokeFullscreenChrome}
      className={`flex-1 flex flex-col min-h-0 select-none ui-canvas-bg ${
        meta.rtl ? 'rtl-book' : ''
      }`}
    >
      {/* Sous-barre contrôles lecteur (auto-hide en plein écran) */}
      <div
        className={`h-12 px-4 flex items-center justify-between gap-3 border-b border-ui-border bg-ui-surface shrink-0 transition-opacity duration-200 ${chromeOpacityClass}`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {meta.badge && (
            <span className="px-2 py-0.5 rounded bg-ui-accent text-ui-accent-fg text-[11px] font-extrabold uppercase tracking-wider shrink-0">
              {meta.badge}
            </span>
          )}
          <span className="text-sm font-bold text-ui-ink truncate">
            {meta.title || t('Ma BD / Comic Book', 'My Comic Book')}
          </span>
          <span className="hidden sm:inline text-xs text-ui-ink-muted shrink-0">
            · {meta.rtl ? t('Manga (D → G)', 'Manga (R → L)') : t('BD (G → D)', 'Comics (L → R)')}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={toggleMode}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-ui-border-strong bg-ui-surface-muted hover:bg-ui-surface-hover text-ui-ink cursor-pointer whitespace-nowrap"
          >
            {singleMode ? <FileText className="w-3.5 h-3.5" /> : <BookOpen className="w-3.5 h-3.5" />}
            {singleMode ? t('1 page', '1 page') : t('2 pages', '2 pages')}
          </button>

          <button
            type="button"
            onClick={openZoomModal}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-ui-border-strong bg-ui-surface-muted hover:bg-ui-surface-hover text-ui-ink cursor-pointer whitespace-nowrap"
          >
            <ZoomIn className="w-3.5 h-3.5" />
            {t('Zoom', 'Zoom')}
          </button>

          <button
            type="button"
            onClick={() => setSoundOn((v) => !v)}
            title={
              soundOn
                ? t('Couper le son de page', 'Mute page flip sound')
                : t('Activer le son de page', 'Enable page flip sound')
            }
            aria-label={t('Son de page', 'Page flip sound')}
            className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
              soundOn
                ? 'border-ui-accent text-ui-accent-text bg-ui-accent-soft'
                : 'border-ui-border-strong text-ui-ink-muted bg-ui-surface-muted'
            }`}
          >
            {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          {typeof document !== 'undefined' &&
            Boolean(document.fullscreenEnabled) &&
            !window.matchMedia('(display-mode: standalone)').matches && (
              <button
                type="button"
                onClick={toggleFullscreen}
                title={t('Plein écran immersif (F)', 'Immersive fullscreen (F)')}
                aria-label={t('Plein écran', 'Fullscreen')}
                className="hidden sm:inline-flex p-1.5 rounded-lg border border-ui-border-strong bg-ui-surface-muted hover:bg-ui-surface-hover text-ui-ink cursor-pointer"
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
            )}
        </div>
      </div>

      {/* Scène 3D / 1 page */}
      <div
        ref={stageRef}
        onTouchStart={(e) => {
          touchStartX.current = e.changedTouches[0].clientX;
        }}
        onTouchEnd={(e) => {
          if (touchStartX.current === null) return;
          const dx = e.changedTouches[0].clientX - touchStartX.current;
          if (dx < -45) goRight();
          else if (dx > 45) goLeft();
          touchStartX.current = null;
        }}
        className="flex-1 min-h-0 relative flex items-center justify-center overflow-hidden px-12 sm:px-16 py-4"
      >
        <button
          type="button"
          onClick={goLeft}
          disabled={prevDisabled}
          aria-label={t('Page à gauche', 'Page left')}
          className={`absolute left-3 top-1/2 -translate-y-1/2 w-10 h-16 rounded-xl border border-ui-border-strong bg-ui-surface ui-card text-ui-ink hover:border-ui-accent disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center z-40 transition-all cursor-pointer ${chromeOpacityClass}`}
        >
          <ChevronLeft className="w-6 h-6" />
        </button>

        {singleMode ? (
          <div
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              if (e.clientX - r.left < r.width * 0.35) goLeft();
              else goRight();
            }}
            className="max-w-full max-h-full rounded-md overflow-hidden shadow-2xl cursor-pointer"
          >
            <img
              src={pages[currentSingle].src}
              alt={getLocalizedRoleLabel(currentSingle, pages.length)}
              referrerPolicy="no-referrer"
              className="block max-w-[calc(100vw-110px)] max-h-[calc(100dvh-220px)] object-contain"
            />
          </div>
        ) : (
          <div className="book-wrapper">
            <div
              className={`book ${bookStateClass}`}
              style={{ width: `${bookSize.width}px`, height: `${bookSize.height}px` }}
            >
              {Array.from({ length: totalSheets }, (_, i) => {
                const isFlipped = i < currentSheet;
                const zIndex =
                  i === movingSheet
                    ? totalSheets + 20
                    : i < currentSheet
                      ? i + 1
                      : totalSheets - i;

                return (
                  <div
                    key={i}
                    onClick={() => {
                      if (i === currentSheet) goNext();
                      else if (i === currentSheet - 1) goPrev();
                    }}
                    style={{ zIndex }}
                    className={`book-sheet ${isFlipped ? 'flipped' : ''}`}
                  >
                    <div className="book-face front bg-ui-surface">
                      {renderFaceSlot(bookPages[i * 2])}
                    </div>
                    <div className="book-face back bg-ui-surface">
                      {renderFaceSlot(bookPages[i * 2 + 1])}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={goRight}
          disabled={nextDisabled}
          aria-label={t('Page à droite', 'Page right')}
          className={`absolute right-3 top-1/2 -translate-y-1/2 w-10 h-16 rounded-xl border border-ui-border-strong bg-ui-surface ui-card text-ui-ink hover:border-ui-accent disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center z-40 transition-all cursor-pointer ${chromeOpacityClass}`}
        >
          <ChevronRight className="w-6 h-6" />
        </button>
      </div>

      {/* Pied de lecteur (auto-hide en plein écran) */}
      <div
        className={`h-12 px-4 flex items-center justify-between gap-4 border-t border-ui-border bg-ui-surface text-xs text-ui-ink-muted shrink-0 transition-opacity duration-200 ${chromeOpacityClass}`}
      >
        <div className="font-mono-num font-semibold text-ui-ink whitespace-nowrap">
          {pageLabel}
        </div>

        <div className="flex-1 max-w-xs flex items-center justify-center">
          {navCount <= 16 ? (
            <div className="flex items-center gap-1.5">
              {Array.from({ length: navCount }, (_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => handleNavSelect(i)}
                  aria-label={t(`Aller à la vue ${i + 1}`, `Go to view ${i + 1}`)}
                  className={`h-2 rounded-full transition-all cursor-pointer ${
                    i === navActive
                      ? 'w-6 bg-ui-accent'
                      : 'w-2 bg-ui-border-strong hover:bg-ui-ink-muted'
                  }`}
                />
              ))}
            </div>
          ) : (
            <input
              type="range"
              min={0}
              max={navCount - 1}
              value={navActive}
              onChange={(e) => handleNavSelect(Number(e.target.value))}
              aria-label={t('Position dans la BD', 'Position in comic')}
              className="w-full accent-ui-accent cursor-pointer"
            />
          )}
        </div>

        <div className="hidden md:block whitespace-nowrap">
          {t('← → ou clic · Z = Zoom · F = Plein écran', '← → or click · Z = Zoom · F = Fullscreen')}
        </div>
      </div>

      {/* Modale Zoom Interactif (molette, paliers, panoramique clic-glissé) */}
      {zoomOpen && (
        <div
          ref={zoomBackdropRef}
          className="fixed inset-0 z-50 bg-slate-950/92 backdrop-blur-sm flex flex-col"
        >
          {/* Barre de contrôle Zoom */}
          <div className="h-14 px-4 flex items-center justify-between gap-3 bg-slate-900/90 border-b border-slate-800 shrink-0 z-10">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setPresetZoom(Math.max(1, Number((zoomScale - 0.25).toFixed(2))))
                }
                aria-label={t('Dézoomer', 'Zoom out')}
                className="p-1.5 rounded-lg border border-slate-700 bg-slate-800 text-slate-200 hover:border-sky-400 cursor-pointer"
              >
                <ZoomOut className="w-4 h-4" />
              </button>

              {[1, 1.5, 2, 2.5].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setPresetZoom(preset)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-mono-num font-bold border transition-colors cursor-pointer ${
                    Math.abs(zoomScale - preset) < 0.05
                      ? 'border-ui-accent bg-ui-accent text-ui-accent-fg'
                      : 'border-slate-700 bg-slate-800 text-slate-200 hover:border-slate-500'
                  }`}
                >
                  {t(`${Math.round(preset * 100)} %`, `${Math.round(preset * 100)}%`)}
                </button>
              ))}

              <button
                type="button"
                onClick={() =>
                  setPresetZoom(Math.min(3, Number((zoomScale + 0.25).toFixed(2))))
                }
                aria-label={t('Zoomer', 'Zoom in')}
                className="p-1.5 rounded-lg border border-slate-700 bg-slate-800 text-slate-200 hover:border-sky-400 cursor-pointer"
              >
                <ZoomIn className="w-4 h-4" />
              </button>

              {zoomScale > 1 && (
                <button
                  type="button"
                  onClick={() => setPresetZoom(1)}
                  title={t('Réinitialiser le cadrage', 'Reset view')}
                  className="ml-1 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border border-slate-700 bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {t('Réinitialiser', 'Reset')}
                </button>
              )}
            </div>

            <div className="flex items-center gap-3">
              <span className="hidden md:inline text-xs text-slate-400">
                {t('Molette pour zoomer · Glisser pour déplacer', 'Scroll to zoom · Drag to pan')}
              </span>
              <button
                type="button"
                onClick={() => setZoomOpen(false)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold ui-btn-primary cursor-pointer"
              >
                <X className="w-4 h-4" />
                {t('Fermer (Échap)', 'Close (Esc)')}
              </button>
            </div>
          </div>

          {/* Zone d'affichage interactive */}
          <div
            onMouseDown={(e) => {
              if (zoomScale <= 1) return;
              setIsPanning(true);
              panStartRef.current = {
                x: e.clientX,
                y: e.clientY,
                origX: zoomPan.x,
                origY: zoomPan.y,
              };
            }}
            onMouseMove={(e) => {
              if (!isPanning || !panStartRef.current) return;
              const dx = e.clientX - panStartRef.current.x;
              const dy = e.clientY - panStartRef.current.y;
              setZoomPan({
                x: panStartRef.current.origX + dx,
                y: panStartRef.current.origY + dy,
              });
            }}
            onMouseUp={() => {
              setIsPanning(false);
              panStartRef.current = null;
            }}
            onMouseLeave={() => {
              setIsPanning(false);
              panStartRef.current = null;
            }}
            onClick={(e) => {
              if (e.target === e.currentTarget && zoomScale <= 1) setZoomOpen(false);
            }}
            className={`flex-1 min-h-0 overflow-hidden flex items-center justify-center p-4 ${
              zoomScale > 1 ? (isPanning ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-zoom-in'
            }`}
          >
            <div
              style={{
                transform: `translate(${zoomPan.x}px, ${zoomPan.y}px) scale(${zoomScale})`,
                transition: isPanning ? 'none' : 'transform 120ms ease-out',
              }}
              onClick={() => {
                if (zoomScale <= 1) setPresetZoom(1.75);
              }}
              className="flex items-center justify-center gap-3 max-w-full max-h-full"
            >
              {zoomImages.map((src, i) => (
                <img
                  key={i}
                  src={src}
                  alt={t(`Zoom page ${i + 1}`, `Zoom page ${i + 1}`)}
                  referrerPolicy="no-referrer"
                  draggable={false}
                  className={`max-h-[82vh] object-contain rounded shadow-2xl pointer-events-none ${
                    zoomImages.length === 1 ? 'max-w-[88vw]' : 'max-w-[45vw]'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
