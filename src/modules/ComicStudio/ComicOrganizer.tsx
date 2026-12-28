import { useEffect, useRef, useState } from 'react';
import {
  ArrowDownAZ,
  ChevronLeft,
  ChevronRight,
  Eye,
  FilePlus2,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { ComicMeta, ComicPage } from '../../types';
import { useI18n } from '../../i18n';
import { DropZone } from '../../components/DropZone';

interface ComicOrganizerProps {
  pages: ComicPage[];
  meta: ComicMeta;
  onMetaChange: (meta: ComicMeta) => void;
  onAddFiles: (files: FileList | File[]) => void;
  onInsertBlankPage: (afterIndex?: number) => void;
  onMovePage: (fromIdx: number, toIdx: number) => void;
  onRemovePage: (idx: number) => void;
  onSortByName: () => void;
  onClearAll: () => void;
}

function getSpreadInfo(
  idx: number,
  total: number,
  rtl: boolean,
  t: (fr: string, en: string) => string
): string {
  if (idx === 0) return t('Couverture seule', 'Cover only');
  if (idx === total - 1 && total >= 3 && total % 2 === 0) {
    return t('4e de couv. seule', 'Back cover only');
  }
  const spreadNum = Math.ceil(idx / 2);
  const isFirstInSpread = idx % 2 === 1;
  const side = rtl
    ? isFirstInSpread
      ? t('Droite', 'Right')
      : t('Gauche', 'Left')
    : isFirstInSpread
      ? t('Gauche', 'Left')
      : t('Droite', 'Right');
  return t(`Double-page ${spreadNum} · ${side}`, `Spread ${spreadNum} · ${side}`);
}

export function ComicOrganizer({
  pages,
  meta,
  onMetaChange,
  onAddFiles,
  onInsertBlankPage,
  onMovePage,
  onRemovePage,
  onSortByName,
  onClearAll,
}: ComicOrganizerProps) {
  const { t } = useI18n();
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const addInputRef = useRef<HTMLInputElement>(null);
  const clearTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (clearTimerRef.current !== null) window.clearTimeout(clearTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (lightboxIdx === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxIdx(null);
      } else if (e.key === 'ArrowLeft') {
        setLightboxIdx((i) => (i !== null && i > 0 ? i - 1 : i));
      } else if (e.key === 'ArrowRight') {
        setLightboxIdx((i) => (i !== null && i < pages.length - 1 ? i + 1 : i));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIdx, pages.length]);

  const getLocalizedRoleLabel = (idx: number, total: number): string => {
    if (idx === 0) return t('Couverture', 'Cover');
    if (idx === total - 1 && total >= 3) return t('4e de couv.', 'Back cover');
    return t(`Page ${idx}`, `Page ${idx}`);
  };

  const paddedCount = Math.ceil(pages.length / 4) * 4;
  const blankCount = paddedCount - pages.length;
  const bookletSummary =
    pages.length === 0
      ? t('0 page', '0 pages')
      : pages.length % 4 === 0
        ? t(
            `${pages.length} pages · Multiple de 4 parfait pour livret A5`,
            `${pages.length} pages · Perfect multiple of 4 for A5 booklet`
          )
        : t(
            `${pages.length} pages · Livret A5 : ${paddedCount} pages (${blankCount} page${blankCount > 1 ? 's' : ''} blanche${blankCount > 1 ? 's' : ''} auto)`,
            `${pages.length} pages · A5 Booklet: ${paddedCount} pages (${blankCount} auto blank page${blankCount > 1 ? 's' : ''})`
          );

  const handleClearClick = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      if (clearTimerRef.current !== null) window.clearTimeout(clearTimerRef.current);
      clearTimerRef.current = window.setTimeout(() => {
        setConfirmClear(false);
        clearTimerRef.current = null;
      }, 3500);
      return;
    }
    if (clearTimerRef.current !== null) {
      window.clearTimeout(clearTimerRef.current);
      clearTimerRef.current = null;
    }
    setConfirmClear(false);
    onClearAll();
  };

  const lightboxPage = lightboxIdx !== null ? pages[lightboxIdx] : null;

  return (
    <div className="flex flex-col gap-5 p-5 sm:p-6 overflow-y-auto flex-1">
      {/* Barre métadonnées & actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ui-border bg-ui-surface ui-card p-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="text"
            value={meta.title}
            onChange={(e) => onMetaChange({ ...meta, title: e.target.value })}
            placeholder={t('Titre de la BD', 'Comic title')}
            aria-label={t('Titre de la BD', 'Comic title')}
            className="w-52 px-3 py-2 text-sm rounded-lg border border-ui-border-strong bg-ui-surface-muted text-ui-ink focus:outline-none focus:border-ui-accent"
          />
          <input
            type="text"
            value={meta.badge}
            onChange={(e) => onMetaChange({ ...meta, badge: e.target.value })}
            placeholder={t('Badge (ex: TOME 1)', 'Badge (e.g. VOL. 1)')}
            aria-label={t('Badge de la BD', 'Comic badge')}
            className="w-32 px-3 py-2 text-sm rounded-lg border border-ui-border-strong bg-ui-surface-muted text-ui-ink focus:outline-none focus:border-ui-accent"
          />
          <select
            value={meta.rtl ? 'rtl' : 'ltr'}
            onChange={(e) => onMetaChange({ ...meta, rtl: e.target.value === 'rtl' })}
            aria-label={t('Sens de lecture', 'Reading direction')}
            className="px-3 py-2 text-sm font-medium rounded-lg border border-ui-border-strong bg-ui-surface-muted text-ui-ink focus:outline-none focus:border-ui-accent cursor-pointer"
          >
            <option value="ltr">{t('BD / Comics (G → D)', 'Comics (L → R)')}</option>
            <option value="rtl">{t('Manga (D → G)', 'Manga (R → L)')}</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => addInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-semibold ui-btn-primary cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {t('Ajouter fichiers', 'Add files')}
          </button>

          <button
            type="button"
            onClick={() => onInsertBlankPage()}
            title={t(
              'Insérer une page blanche (utile pour aligner une double-page)',
              'Insert a blank page (useful to align a spread)'
            )}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium border border-ui-border-strong bg-ui-surface-muted hover:bg-ui-surface-hover text-ui-ink transition-colors cursor-pointer whitespace-nowrap"
          >
            <FilePlus2 className="w-4 h-4" />
            {t('Page blanche', 'Blank page')}
          </button>

          <button
            type="button"
            onClick={onSortByName}
            disabled={pages.length < 2}
            title={t('Trier par nom de fichier (A→Z)', 'Sort by filename (A→Z)')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium border border-ui-border-strong bg-ui-surface-muted hover:bg-ui-surface-hover text-ui-ink disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowDownAZ className="w-4 h-4" />
            A→Z
          </button>

          <button
            type="button"
            onClick={handleClearClick}
            disabled={pages.length === 0}
            title={
              confirmClear
                ? t('Cliquez à nouveau pour confirmer', 'Click again to confirm')
                : t('Vider toutes les pages', 'Clear all pages')
            }
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium border transition-colors cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed ${
              confirmClear
                ? 'border-rose-500 bg-rose-600 text-white hover:bg-rose-700'
                : 'border-ui-border-strong bg-ui-surface-muted hover:border-rose-500 hover:text-rose-500 text-ui-ink'
            }`}
          >
            <Trash2 className="w-4 h-4" />
            {confirmClear ? t('Confirmer ?', 'Confirm?') : t('Vider', 'Clear')}
          </button>

          <input
            ref={addInputRef}
            type="file"
            accept="image/*,.cbz,.pdf,application/pdf"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) onAddFiles(e.target.files);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      {pages.length === 0 ? (
        <DropZone
          title={t(
            'Glissez-déposez vos images, un dossier, un .CBZ ou un PDF',
            'Drag & drop your images, a folder, a .CBZ, or a PDF'
          )}
          description={t(
            "Importez vos planches dans n'importe quel ordre : réorganisez-les librement par glisser-déposer, feuilletez votre BD en 3D, exportez en HTML autonome / CBZ / PDF ou imprimez en livret A5.",
            'Import your pages in any order: freely reorder them via drag & drop, flip through your comic in 3D, export as standalone HTML / CBZ / PDF, or print as an A5 booklet.'
          )}
          accept="image/*,.cbz,.pdf,application/pdf"
          multiple
          allowFolder
          primaryButtonLabel={t('Importer images, CBZ ou PDF', 'Import images, CBZ, or PDF')}
          onFiles={onAddFiles}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ui-ink-muted">
            <span>
              {t(
                'Glissez-déposez les vignettes pour réordonner · Les repères indiquent l’appairage en double-page.',
                'Drag & drop thumbnails to reorder · Labels show double-page spread pairing.'
              )}
            </span>
            <span className="font-mono-num font-medium text-ui-accent-text">
              {bookletSummary}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-4 items-start">
            {pages.map((page, idx) => {
              const role = getLocalizedRoleLabel(idx, pages.length);
              const spreadInfo = getSpreadInfo(idx, pages.length, meta.rtl, t);
              const isDragging = dragIndex === idx;
              const isTarget = dragOverIndex === idx && dragIndex !== null && dragIndex !== idx;

              return (
                <div
                  key={page.id}
                  draggable
                  onDragStart={(e) => {
                    setDragIndex(idx);
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', String(idx));
                  }}
                  onDragEnd={() => {
                    setDragIndex(null);
                    setDragOverIndex(null);
                  }}
                  onDragOver={(e) => {
                    if (dragIndex === null) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (dragOverIndex !== idx) setDragOverIndex(idx);
                  }}
                  onDragLeave={() => {
                    if (dragOverIndex === idx) setDragOverIndex(null);
                  }}
                  onDrop={(e) => {
                    if (dragIndex === null) return;
                    e.preventDefault();
                    e.stopPropagation();
                    if (dragIndex !== idx) {
                      onMovePage(dragIndex, idx);
                    }
                    setDragIndex(null);
                    setDragOverIndex(null);
                  }}
                  className={`group rounded-xl border-2 overflow-hidden bg-ui-surface ui-card select-none cursor-grab active:cursor-grabbing transition-transform duration-150 ${
                    isDragging
                      ? 'opacity-40 scale-95 border-ui-border-strong'
                      : isTarget
                        ? 'border-ui-accent scale-[1.03] shadow-lg'
                        : 'border-ui-border hover:border-ui-accent/70'
                  }`}
                >
                  <div
                    onDoubleClick={() => setLightboxIdx(idx)}
                    className="relative w-full aspect-[2/3] bg-ui-surface-muted overflow-hidden"
                  >
                    <img
                      src={page.src}
                      alt={role}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain block pointer-events-none"
                    />
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-slate-950/85 text-white text-[11px] font-bold tracking-wide pointer-events-none">
                      {role}
                    </span>

                    <div className="absolute top-2 right-2 flex items-center gap-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setLightboxIdx(idx);
                        }}
                        title={t('Aperçu en grand', 'Large preview')}
                        aria-label={t(`Aperçu en grand de ${role}`, `Large preview of ${role}`)}
                        className="w-7 h-7 rounded-md bg-slate-950/80 hover:bg-ui-accent hover:text-ui-accent-fg text-white flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemovePage(idx);
                        }}
                        title={t('Retirer cette page', 'Remove this page')}
                        aria-label={t(`Retirer ${role}`, `Remove ${role}`)}
                        className="w-7 h-7 rounded-md bg-slate-950/80 hover:bg-rose-600 text-white flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Repère double-page discret */}
                  <div className="px-2.5 pt-1.5 pb-1 bg-ui-surface-muted border-t border-ui-border flex items-center justify-between gap-1 text-[10px] text-ui-ink-muted">
                    <span className="truncate font-medium">{spreadInfo}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onInsertBlankPage(idx);
                      }}
                      title={t(
                        'Insérer une page blanche juste après celle-ci',
                        'Insert a blank page right after this one'
                      )}
                      className="hover:text-ui-accent-text font-semibold cursor-pointer shrink-0"
                    >
                      {t('+ blanc', '+ blank')}
                    </button>
                  </div>

                  <div className="px-2.5 pb-2 pt-0.5 flex items-center justify-between gap-1.5 bg-ui-surface-muted">
                    <span
                      title={page.name}
                      className="text-xs font-medium text-ui-ink truncate font-mono-num"
                    >
                      #{idx + 1} · {page.name}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={(e) => {
                          e.stopPropagation();
                          onMovePage(idx, idx - 1);
                        }}
                        title={t('Déplacer à gauche', 'Move left')}
                        aria-label={t('Déplacer à gauche', 'Move left')}
                        className="p-1 rounded border border-ui-border-strong bg-ui-surface text-ui-ink hover:border-ui-accent disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === pages.length - 1}
                        onClick={(e) => {
                          e.stopPropagation();
                          onMovePage(idx, idx + 1);
                        }}
                        title={t('Déplacer à droite', 'Move right')}
                        aria-label={t('Déplacer à droite', 'Move right')}
                        className="p-1 rounded border border-ui-border-strong bg-ui-surface text-ui-ink hover:border-ui-accent disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Carte "+ Ajouter" */}
            <button
              type="button"
              onClick={() => addInputRef.current?.click()}
              className="aspect-[2/3] rounded-xl border-2 border-dashed border-ui-border-strong hover:border-ui-accent bg-ui-surface-muted/70 flex flex-col items-center justify-center gap-2 p-4 text-center text-ui-ink-muted hover:text-ui-accent-text transition-colors cursor-pointer"
            >
              <Plus className="w-7 h-7" />
              <span className="text-xs font-semibold">{t('Ajouter des pages', 'Add pages')}</span>
            </button>
          </div>
        </>
      )}

      {/* Lightbox aperçu rapide d'une planche */}
      {lightboxPage && lightboxIdx !== null && (
        <div
          onClick={() => setLightboxIdx(null)}
          className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="fixed top-4 inset-x-4 flex items-center justify-between pointer-events-none">
            <span className="pointer-events-auto px-3 py-1.5 rounded-lg bg-slate-900/90 border border-slate-700 text-xs font-semibold text-slate-100">
              {getLocalizedRoleLabel(lightboxIdx, pages.length)} · {lightboxPage.name} ({lightboxPage.w}×
              {lightboxPage.h})
            </span>
            <button
              type="button"
              onClick={() => setLightboxIdx(null)}
              className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold ui-btn-primary cursor-pointer"
            >
              <X className="w-4 h-4" />
              {t('Fermer', 'Close')}
            </button>
          </div>

          <button
            type="button"
            disabled={lightboxIdx <= 0}
            aria-label={t('Page précédente', 'Previous page')}
            onClick={(e) => {
              e.stopPropagation();
              setLightboxIdx((i) => (i !== null && i > 0 ? i - 1 : i));
            }}
            className="fixed left-4 top-1/2 -translate-y-1/2 w-10 h-14 rounded-xl bg-slate-900/90 border border-slate-700 text-white disabled:opacity-30 flex items-center justify-center cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <img
            src={lightboxPage.src}
            alt={lightboxPage.name}
            onClick={(e) => e.stopPropagation()}
            className="max-w-[84vw] max-h-[84vh] object-contain rounded-md shadow-2xl"
          />

          <button
            type="button"
            disabled={lightboxIdx >= pages.length - 1}
            aria-label={t('Page suivante', 'Next page')}
            onClick={(e) => {
              e.stopPropagation();
              setLightboxIdx((i) => (i !== null && i < pages.length - 1 ? i + 1 : i));
            }}
            className="fixed right-4 top-1/2 -translate-y-1/2 w-10 h-14 rounded-xl bg-slate-900/90 border border-slate-700 text-white disabled:opacity-30 flex items-center justify-center cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      )}
    </div>
  );
}
