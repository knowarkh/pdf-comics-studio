import React, { useEffect, useRef, useState } from 'react';
import {
  Archive,
  BookOpen,
  Download,
  FileCode2,
  FileText,
  LayoutGrid,
  Printer,
  X,
} from 'lucide-react';
import type { ComicMeta, ComicPage, ComicTabId, NotifyFn } from '../../types';
import { useI18n } from '../../i18n';
import { ProgressBanner } from '../../components/ProgressBanner';
import {
  exportComicToCbz,
  exportComicToHtml,
  exportComicToPdf,
  type HtmlExportQuality,
} from '../../utils/comicExport';
import {
  createUid,
  extractImagesFromCbz,
  formatBytes,
  isCbzFile,
  isImageFile,
  isPdfFile,
  loadImageDimensions,
  naturalCompare,
  revokeComicPages,
} from '../../utils/fileHelpers';
import { closePdfDocument, loadPdfDocument, renderPdfPageToBlob } from '../../utils/pdfWorker';
import { BookletPrinter } from './BookletPrinter';
import { ComicOrganizer } from './ComicOrganizer';
import { FlipbookReader } from './FlipbookReader';

interface ComicStudioProps {
  isActive: boolean;
  pages: ComicPage[];
  meta: ComicMeta;
  theme: 'dark' | 'light';
  onPagesChange: React.Dispatch<React.SetStateAction<ComicPage[]>>;
  onMetaChange: (meta: ComicMeta) => void;
  onNotify: NotifyFn;
}

export function ComicStudio({
  isActive,
  pages,
  meta,
  theme,
  onPagesChange,
  onMetaChange,
  onNotify,
}: ComicStudioProps) {
  const { locale, t } = useI18n();
  const [activeTab, setActiveTab] = useState<ComicTabId>('organize');
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [statusMsg, setStatusMsg] = useState('');
  const [progress, setProgress] = useState<number | undefined>(undefined);

  // Modale d'export multi-format
  const [exportOpen, setExportOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState<'html' | 'cbz' | 'pdf'>('html');
  const [htmlQuality, setHtmlQuality] = useState<HtmlExportQuality>('0.86');
  const [exporting, setExporting] = useState(false);
  const [exportStatusMsg, setExportStatusMsg] = useState('');

  // Archive temporaire des pages supprimées pour permettre "Annuler" via le toast
  const undoTrashRef = useRef<ComicPage[]>([]);

  useEffect(() => {
    return () => {
      revokeComicPages(undoTrashRef.current);
      undoTrashRef.current = [];
    };
  }, []);

  const handleAddFiles = async (fileList: FileList | File[]) => {
    if (status === 'loading') {
      onNotify(
        'info',
        t(
          'Une importation est déjà en cours, veuillez patienter.',
          'An import is already in progress, please wait.'
        )
      );
      return;
    }
    const incoming = Array.from(fileList);
    if (!incoming.length) return;

    const imageFiles = incoming.filter(isImageFile).sort((a, b) => naturalCompare(a.name, b.name));
    const cbzFiles = incoming.filter(isCbzFile).sort((a, b) => naturalCompare(a.name, b.name));
    const pdfFiles = incoming.filter(isPdfFile).sort((a, b) => naturalCompare(a.name, b.name));

    if (!imageFiles.length && !cbzFiles.length && !pdfFiles.length) {
      setStatus('error');
      setStatusMsg(
        t(
          'Aucun fichier pris en charge (images PNG/JPG/WebP, archive .cbz ou .pdf).',
          'No supported files found (PNG/JPG/WebP images, .cbz archive, or .pdf).'
        )
      );
      return;
    }

    if (meta.title === 'Ma BD / Comic Book') {
      const firstImg = imageFiles[0] as (File & { webkitRelativePath?: string }) | undefined;
      if (firstImg?.webkitRelativePath) {
        const folder = firstImg.webkitRelativePath.split('/')[0];
        if (folder) onMetaChange({ ...meta, title: folder.replace(/[_-]+/g, ' ') });
      } else if (cbzFiles[0]) {
        onMetaChange({
          ...meta,
          title: cbzFiles[0].name.replace(/\.cbz$/i, '').replace(/[_-]+/g, ' '),
        });
      } else if (pdfFiles[0]) {
        onMetaChange({
          ...meta,
          title: pdfFiles[0].name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' '),
        });
      }
    }

    setStatus('loading');
    setProgress(0);
    const added: ComicPage[] = [];

    try {
      for (let i = 0; i < imageFiles.length; i++) {
        const file = imageFiles[i];
        setStatusMsg(
          t(
            `Chargement de l'image ${i + 1} / ${imageFiles.length}…`,
            `Loading image ${i + 1} / ${imageFiles.length}…`
          )
        );
        setProgress(((i + 1) / Math.max(1, imageFiles.length)) * 100);
        const src = URL.createObjectURL(file);
        const dims = await loadImageDimensions(src);
        if (dims) {
          added.push({
            id: createUid('img'),
            src,
            name: file.name,
            w: dims.w,
            h: dims.h,
            size: file.size,
            file,
            isObjectUrl: true,
          });
        } else {
          URL.revokeObjectURL(src);
        }
      }

      for (const cbz of cbzFiles) {
        setStatusMsg(t(`Extraction de ${cbz.name}…`, `Extracting ${cbz.name}…`));
        const extracted = await extractImagesFromCbz(cbz, (cur, tot) => {
          setStatusMsg(
            t(
              `Extraction ${cbz.name} : page ${cur} / ${tot}…`,
              `Extracting ${cbz.name}: page ${cur} / ${tot}…`
            )
          );
          setProgress((cur / Math.max(1, tot)) * 100);
        });
        added.push(...extracted);
      }

      for (const pdfFile of pdfFiles) {
        setStatusMsg(t(`Ouverture de ${pdfFile.name}…`, `Opening ${pdfFile.name}…`));
        const pdf = await loadPdfDocument(pdfFile);
        try {
          const total = pdf.numPages;
          for (let p = 1; p <= total; p++) {
            setStatusMsg(
              t(
                `Conversion PDF (${pdfFile.name}) : page ${p} / ${total}…`,
                `Converting PDF (${pdfFile.name}): page ${p} / ${total}…`
              )
            );
            setProgress((p / total) * 100);
            const { blob, width, height } = await renderPdfPageToBlob(pdf, p, {
              scale: 1.8,
              mimeType: 'image/jpeg',
              quality: 0.9,
            });
            const src = URL.createObjectURL(blob);
            added.push({
              id: createUid('pdfp'),
              src,
              name: `${pdfFile.name.replace(/\.pdf$/i, '')}-p${String(p).padStart(3, '0')}.jpg`,
              w: width,
              h: height,
              size: blob.size,
              file: blob,
              isObjectUrl: true,
            });
          }
        } finally {
          await closePdfDocument(pdf);
        }
      }

      if (added.length > 0) {
        onPagesChange((prev) => [...prev, ...added]);
        setStatus('success');
        setProgress(undefined);
        setStatusMsg(
          t(
            `${added.length} page${added.length > 1 ? 's' : ''} ajoutée${added.length > 1 ? 's' : ''} au Studio BD.`,
            `${added.length} page${added.length > 1 ? 's' : ''} added to Comic Studio.`
          )
        );
      } else {
        setStatus('error');
        setProgress(undefined);
        setStatusMsg(
          t("Aucune image valide n'a pu être extraite.", 'No valid image could be extracted.')
        );
      }
    } catch (err) {
      revokeComicPages(added);
      setStatus('error');
      setProgress(undefined);
      setStatusMsg(
        err instanceof Error
          ? err.message
          : t("Erreur lors de l'importation des fichiers.", 'Error while importing files.')
      );
    }
  };

  const handleInsertBlankPage = async (afterIndex?: number) => {
    const refPage = pages[0];
    const w = Math.min(4000, Math.max(200, refPage?.w || 1200));
    const h = Math.min(4000, Math.max(200, refPage?.h || 1800));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.92)
    );
    canvas.width = 0;
    canvas.height = 0;
    if (!blob) return;

    const blankPage: ComicPage = {
      id: createUid('blank'),
      src: URL.createObjectURL(blob),
      name: t('page-blanche.jpg', 'blank-page.jpg'),
      w,
      h,
      size: blob.size,
      file: blob,
      isObjectUrl: true,
    };

    onPagesChange((prev) => {
      const next = [...prev];
      if (typeof afterIndex === 'number' && afterIndex >= 0 && afterIndex < next.length) {
        next.splice(afterIndex + 1, 0, blankPage);
      } else {
        next.push(blankPage);
      }
      return next;
    });

    onNotify(
      'info',
      t(
        'Page blanche insérée pour caler vos doubles-pages.',
        'Blank page inserted to align your spreads.'
      )
    );
  };

  const handleMovePage = (fromIdx: number, toIdx: number) => {
    onPagesChange((prev) => {
      if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || toIdx >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const handleRemovePage = (idx: number) => {
    const removed = pages[idx];
    if (!removed) return;
    undoTrashRef.current.push(removed);
    onPagesChange((prev) => prev.filter((p) => p.id !== removed.id));

    window.setTimeout(() => {
      const stillIdx = undoTrashRef.current.findIndex((p) => p.id === removed.id);
      if (stillIdx !== -1) {
        undoTrashRef.current.splice(stillIdx, 1);
        revokeComicPages([removed]);
      }
    }, 8000);

    onNotify(
      'info',
      t(`Page "${removed.name}" retirée.`, `Page "${removed.name}" removed.`),
      {
        label: t('Annuler', 'Undo'),
        onClick: () => {
          const trashIdx = undoTrashRef.current.findIndex((p) => p.id === removed.id);
          if (trashIdx === -1) return;
          undoTrashRef.current.splice(trashIdx, 1);
          onPagesChange((prev) => {
            if (prev.some((p) => p.id === removed.id)) return prev;
            const next = [...prev];
            next.splice(Math.min(idx, next.length), 0, removed);
            return next;
          });
        },
      }
    );
  };

  const handleSortByName = () => {
    onPagesChange((prev) => [...prev].sort((a, b) => naturalCompare(a.name, b.name)));
    onNotify(
      'info',
      t(
        'Pages triées par ordre alphabétique naturel (A→Z).',
        'Pages sorted in natural alphabetical order (A→Z).'
      )
    );
  };

  const handleClearAll = () => {
    const snapshot = [...pages];
    undoTrashRef.current.push(...snapshot);
    onPagesChange([]);
    setStatus('idle');
    setStatusMsg('');

    if (snapshot.length > 0) {
      const ids = new Set(snapshot.map((p) => p.id));
      window.setTimeout(() => {
        const expired = undoTrashRef.current.filter((p) => ids.has(p.id));
        if (expired.length > 0) {
          undoTrashRef.current = undoTrashRef.current.filter((p) => !ids.has(p.id));
          revokeComicPages(expired);
        }
      }, 8000);

      onNotify(
        'info',
        t(
          `${snapshot.length} page(s) retirée(s).`,
          `${snapshot.length} page${snapshot.length > 1 ? 's' : ''} removed.`
        ),
        {
          label: t('Annuler', 'Undo'),
          onClick: () => {
            const restored = undoTrashRef.current.filter((p) => ids.has(p.id));
            if (restored.length === 0) return;
            undoTrashRef.current = undoTrashRef.current.filter((p) => !ids.has(p.id));
            onPagesChange(snapshot);
          },
        }
      );
    }
  };

  const handleExport = async () => {
    if (!pages.length) return;
    setExporting(true);
    setExportStatusMsg(t('Préparation de l’export…', 'Preparing export…'));
    try {
      if (exportFormat === 'html') {
        const res = await exportComicToHtml(
          pages,
          meta,
          theme,
          htmlQuality,
          (cur, tot) => {
            setExportStatusMsg(
              t(`Intégration page ${cur} / ${tot}…`, `Embedding page ${cur} / ${tot}…`)
            );
          },
          locale
        );
        setExportStatusMsg(
          t(
            `"${res.filename}" téléchargé (${formatBytes(res.size)}).`,
            `"${res.filename}" downloaded (${formatBytes(res.size)}).`
          )
        );
        onNotify(
          'success',
          t(
            `Export HTML autonome réussi (${formatBytes(res.size)}).`,
            `Standalone HTML export succeeded (${formatBytes(res.size)}).`
          )
        );
      } else if (exportFormat === 'cbz') {
        const res = await exportComicToCbz(pages, meta, (cur, tot) => {
          setExportStatusMsg(
            t(`Empaquetage CBZ : page ${cur} / ${tot}…`, `Packaging CBZ: page ${cur} / ${tot}…`)
          );
        });
        setExportStatusMsg(
          t(
            `"${res.filename}" téléchargé (${formatBytes(res.size)}).`,
            `"${res.filename}" downloaded (${formatBytes(res.size)}).`
          )
        );
        onNotify(
          'success',
          t(
            `Archive CBZ téléchargée (${formatBytes(res.size)}).`,
            `CBZ archive downloaded (${formatBytes(res.size)}).`
          )
        );
      } else {
        const res = await exportComicToPdf(pages, meta, (cur, tot) => {
          setExportStatusMsg(
            t(`Génération PDF : page ${cur} / ${tot}…`, `Generating PDF: page ${cur} / ${tot}…`)
          );
        });
        setExportStatusMsg(
          t(
            `"${res.filename}" téléchargé (${formatBytes(res.size)}).`,
            `"${res.filename}" downloaded (${formatBytes(res.size)}).`
          )
        );
        onNotify(
          'success',
          t(
            `Document PDF téléchargé (${formatBytes(res.size)}).`,
            `PDF document downloaded (${formatBytes(res.size)}).`
          )
        );
      }
    } catch (err) {
      setExportStatusMsg(
        err instanceof Error
          ? err.message
          : t("Erreur lors de l'exportation de la BD.", 'Error while exporting the comic.')
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* En-tête du Studio BD avec sous-onglets & bouton Exporter */}
      <div className="no-print px-5 py-3 border-b border-ui-border bg-ui-surface flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-ui-surface-muted border border-ui-border">
          <button
            type="button"
            onClick={() => setActiveTab('organize')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'organize'
                ? 'bg-ui-accent text-ui-accent-fg'
                : 'text-ui-ink-muted hover:text-ui-ink'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            {t('Organiser', 'Organize')}
            {pages.length > 0 && (
              <span className="font-mono-num opacity-80">({pages.length})</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('read')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'read'
                ? 'bg-ui-accent text-ui-accent-fg'
                : 'text-ui-ink-muted hover:text-ui-ink'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            {t('Flipbook 3D', '3D Flipbook')}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('print')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'print'
                ? 'bg-ui-accent text-ui-accent-fg'
                : 'text-ui-ink-muted hover:text-ui-ink'
            }`}
          >
            <Printer className="w-3.5 h-3.5" />
            {t('Imprimer Livret', 'Print Booklet')}
          </button>
        </div>

        <button
          type="button"
          disabled={pages.length === 0}
          onClick={() => {
            setExportStatusMsg('');
            setExportOpen(true);
          }}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold ui-btn-primary disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
        >
          <Download className="w-4 h-4" />
          {t('Exporter la BD', 'Export Comic')}
        </button>
      </div>

      {/* Bannière de progression d'import */}
      {status !== 'idle' && activeTab === 'organize' && (
        <div className="no-print px-5 pt-4">
          <ProgressBanner status={status} message={statusMsg} progress={progress} />
        </div>
      )}

      {/* Contenu du sous-onglet actif */}
      {activeTab === 'organize' && (
        <ComicOrganizer
          pages={pages}
          meta={meta}
          onMetaChange={onMetaChange}
          onAddFiles={handleAddFiles}
          onInsertBlankPage={(idx) => void handleInsertBlankPage(idx)}
          onMovePage={handleMovePage}
          onRemovePage={handleRemovePage}
          onSortByName={handleSortByName}
          onClearAll={handleClearAll}
        />
      )}

      {activeTab === 'read' && (
        <FlipbookReader
          isActive={isActive}
          pages={pages}
          meta={meta}
          onGoToOrganize={() => setActiveTab('organize')}
        />
      )}

      {activeTab === 'print' && (
        <BookletPrinter pages={pages} onGoToOrganize={() => setActiveTab('organize')} />
      )}

      {/* Modale Export 3 formats (.html / .cbz / .pdf) */}
      {exportOpen && (
        <div
          onClick={() => !exporting && setExportOpen(false)}
          className="no-print fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl border border-ui-border bg-ui-surface ui-card p-5 flex flex-col gap-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-ui-border pb-3">
              <h3 className="text-base font-bold text-ui-ink">
                {t(
                  `Exporter la BD (${pages.length} page${pages.length > 1 ? 's' : ''})`,
                  `Export Comic (${pages.length} page${pages.length > 1 ? 's' : ''})`
                )}
              </h3>
              <button
                type="button"
                disabled={exporting}
                onClick={() => setExportOpen(false)}
                aria-label={t('Fermer', 'Close')}
                className="p-1.5 rounded-lg text-ui-ink-muted hover:text-ui-ink cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  {
                    id: 'html',
                    label: t('HTML 3D', '3D HTML'),
                    desc: t('Autonome', 'Standalone'),
                    icon: FileCode2,
                  },
                  {
                    id: 'cbz',
                    label: t('Archive CBZ', 'CBZ Archive'),
                    desc: t('Liseuse BD', 'Comic Reader'),
                    icon: Archive,
                  },
                  {
                    id: 'pdf',
                    label: t('Document PDF', 'PDF Document'),
                    desc: t('Universel', 'Universal'),
                    icon: FileText,
                  },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = exportFormat === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setExportFormat(opt.id);
                      setExportStatusMsg('');
                    }}
                    className={`p-3 rounded-lg border text-left flex flex-col gap-1 transition-colors cursor-pointer ${
                      active
                        ? 'border-ui-accent bg-ui-accent-soft text-ui-ink'
                        : 'border-ui-border bg-ui-surface-muted text-ui-ink-muted hover:border-ui-border-strong hover:text-ui-ink'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 ${
                        active ? 'text-ui-accent-text' : ''
                      }`}
                    />
                    <span className="text-xs font-bold">{opt.label}</span>
                    <span className="text-[11px] opacity-80">{opt.desc}</span>
                  </button>
                );
              })}
            </div>

            {exportFormat === 'html' && (
              <div className="space-y-1.5">
                <label
                  htmlFor="html-quality"
                  className="text-xs font-semibold text-ui-ink-muted"
                >
                  {t('Qualité des images embarquées', 'Embedded image quality')}
                </label>
                <select
                  id="html-quality"
                  value={htmlQuality}
                  onChange={(e) => setHtmlQuality(e.target.value as HtmlExportQuality)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-ui-border-strong bg-ui-surface-muted text-ui-ink"
                >
                  <option value="0.86">
                    {t('Équilibrée (JPEG 86 % — recommandé)', 'Balanced (JPEG 86% — recommended)')}
                  </option>
                  <option value="0.93">
                    {t('Haute qualité (JPEG 93 %)', 'High quality (JPEG 93%)')}
                  </option>
                  <option value="original">
                    {t('Originale sans recompression', 'Original without recompression')}
                  </option>
                </select>
                <p className="text-xs text-ui-ink-muted leading-relaxed">
                  {t(
                    'Génère un fichier .html unique qui s’ouvre directement dans n’importe quel navigateur en Flipbook 3D autonome.',
                    'Generates a single .html file that opens directly in any browser as a standalone 3D Flipbook.'
                  )}
                </p>
              </div>
            )}

            {exportFormat === 'cbz' && (
              <p className="text-xs text-ui-ink-muted leading-relaxed">
                {t(
                  'Empaquette toutes les pages dans l’ordre choisi au format archive BD standard (.cbz), compatible avec toutes les liseuses Comics / Manga.',
                  'Packages all pages in your chosen order into a standard comic archive (.cbz), compatible with all Comics / Manga readers.'
                )}
              </p>
            )}

            {exportFormat === 'pdf' && (
              <p className="text-xs text-ui-ink-muted leading-relaxed">
                {t(
                  'Assemble toutes les planches dans un document PDF propre respectant le format de chaque page.',
                  'Assembles all pages into a clean PDF document preserving each page’s dimensions.'
                )}
              </p>
            )}

            <button
              type="button"
              disabled={exporting}
              onClick={handleExport}
              className="w-full py-2.5 px-4 rounded-lg text-sm font-bold ui-btn-primary disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" />
              {exporting
                ? t('Exportation en cours…', 'Exporting…')
                : t(`Télécharger en .${exportFormat}`, `Download as .${exportFormat}`)}
            </button>

            {exportStatusMsg && (
              <div className="text-xs font-medium text-ui-accent-text text-center">
                {exportStatusMsg}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
