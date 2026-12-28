import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Download,
  Eye,
  RotateCcw,
  RotateCw,
  Scissors,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { PDFDocument, degrees } from 'pdf-lib';
import type { NotifyFn } from '../types';
import { useI18n } from '../i18n';
import { DropZone } from '../components/DropZone';
import { ProgressBanner } from '../components/ProgressBanner';
import {
  createUid,
  downloadBlob,
  formatBytes,
  isPdfFile,
  slugifyFilename,
} from '../utils/fileHelpers';
import {
  closePdfDocument,
  loadPdfDocument,
  parsePageRange,
  pdfBytesToBlob,
  renderPdfPageToBlob,
} from '../utils/pdfWorker';

interface OrganizedPdfPage {
  id: string;
  originalIndex: number; // 0-based index in source PDF
  thumbUrl: string;
  rotation: number; // 0, 90, 180, 270
  selected: boolean;
}

interface OrganizePdfModuleProps {
  incomingPdf?: { file: File; token: number } | null;
  onNotify: NotifyFn;
}

export function OrganizePdfModule({ incomingPdf, onNotify }: OrganizePdfModuleProps) {
  const { t } = useI18n();
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourceBytes, setSourceBytes] = useState<ArrayBuffer | null>(null);
  const [pages, setPages] = useState<OrganizedPdfPage[]>([]);
  const [rangeText, setRangeText] = useState('');
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [statusMsg, setStatusMsg] = useState('');
  const [progress, setProgress] = useState<number | undefined>(undefined);

  // Aperçu agrandi d'une page
  const [previewData, setPreviewData] = useState<{
    url: string;
    label: string;
    rotation: number;
  } | null>(null);

  const replaceInputRef = useRef<HTMLInputElement>(null);
  const pagesRef = useRef<OrganizedPdfPage[]>([]);
  const deletedArchiveRef = useRef<OrganizedPdfPage[]>([]);
  const previewUrlRef = useRef<string | null>(null);
  const docSessionRef = useRef<number>(0);
  const lastTokenRef = useRef<number>(0);

  useEffect(() => {
    pagesRef.current = pages;
  }, [pages]);

  useEffect(() => {
    previewUrlRef.current = previewData?.url ?? null;
  }, [previewData]);

  useEffect(() => {
    if (!previewData) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPreviewData((prev) => {
          if (prev) URL.revokeObjectURL(prev.url);
          return null;
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previewData]);

  useEffect(() => {
    return () => {
      pagesRef.current.forEach((p) => URL.revokeObjectURL(p.thumbUrl));
      deletedArchiveRef.current.forEach((p) => URL.revokeObjectURL(p.thumbUrl));
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  const clearAllThumbs = useCallback(() => {
    pagesRef.current.forEach((p) => URL.revokeObjectURL(p.thumbUrl));
    deletedArchiveRef.current.forEach((p) => URL.revokeObjectURL(p.thumbUrl));
    deletedArchiveRef.current = [];
    setPreviewData((prev) => {
      if (prev) URL.revokeObjectURL(prev.url);
      return null;
    });
  }, []);

  const handleLoadPdf = useCallback(
    async (fileList: FileList | File[]) => {
      const file = Array.from(fileList).find(isPdfFile);
      if (!file) {
        setStatus('error');
        setStatusMsg(t('Veuillez sélectionner un fichier PDF (.pdf).', 'Please select a PDF file (.pdf).'));
        return;
      }

      setStatus('loading');
      setProgress(0);
      setStatusMsg(t(`Ouverture de ${file.name}…`, `Opening ${file.name}…`));

      const rendered: OrganizedPdfPage[] = [];
      try {
        const buffer = await file.arrayBuffer();
        const bufferCopy = buffer.slice(0);
        const pdf = await loadPdfDocument(bufferCopy);
        const total = pdf.numPages;
        try {
          for (let p = 1; p <= total; p++) {
            setStatusMsg(
              t(
                `Génération des miniatures : page ${p} / ${total}…`,
                `Generating thumbnails: page ${p} / ${total}…`
              )
            );
            setProgress((p / total) * 100);
            const { blob } = await renderPdfPageToBlob(pdf, p, {
              scale: 0.75,
              maxWidth: 320,
              mimeType: 'image/jpeg',
              quality: 0.8,
            });
            rendered.push({
              id: createUid('orgp'),
              originalIndex: p - 1,
              thumbUrl: URL.createObjectURL(blob),
              rotation: 0,
              selected: false,
            });
          }
        } finally {
          await closePdfDocument(pdf);
        }

        docSessionRef.current += 1;
        clearAllThumbs();
        setSourceFile(file);
        setSourceBytes(buffer);
        setPages(rendered);
        setRangeText('');
        setStatus('success');
        setProgress(undefined);
        setStatusMsg(
          t(
            `"${file.name}" chargé (${total} page${total > 1 ? 's' : ''} · ${formatBytes(file.size)}).`,
            `"${file.name}" loaded (${total} page${total > 1 ? 's' : ''} · ${formatBytes(file.size)}).`
          )
        );
      } catch (err) {
        rendered.forEach((item) => URL.revokeObjectURL(item.thumbUrl));
        setStatus('error');
        setProgress(undefined);
        setStatusMsg(
          err instanceof Error
            ? err.message
            : t('Impossible de lire ou afficher ce fichier PDF.', 'Unable to read or display this PDF file.')
        );
      }
    },
    [clearAllThumbs, t]
  );

  useEffect(() => {
    if (incomingPdf && incomingPdf.token !== lastTokenRef.current) {
      lastTokenRef.current = incomingPdf.token;
      void handleLoadPdf([incomingPdf.file]);
    }
  }, [incomingPdf, handleLoadPdf]);

  const movePage = (fromIdx: number, toIdx: number) => {
    setPages((prev) => {
      if (fromIdx === toIdx || toIdx < 0 || toIdx >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const rotatePage = (id: string, delta: number) => {
    setPages((prev) =>
      prev.map((p) => (p.id === id ? { ...p, rotation: (p.rotation + delta + 360) % 360 } : p))
    );
  };

  const rotateAllPages = (delta: number) => {
    setPages((prev) =>
      prev.map((p) => ({ ...p, rotation: (p.rotation + delta + 360) % 360 }))
    );
    onNotify(
      'info',
      t(
        `Toutes les pages ont été pivotées de ${delta > 0 ? '+90°' : '-90°'}.`,
        `All pages rotated by ${delta > 0 ? '+90°' : '-90°'}.`
      )
    );
  };

  const removePage = (id: string) => {
    const idx = pages.findIndex((p) => p.id === id);
    if (idx === -1) return;
    const removed = pages[idx];
    const sessionAtDelete = docSessionRef.current;
    deletedArchiveRef.current.push(removed);
    setPages((prev) => prev.filter((p) => p.id !== id));

    // Libère automatiquement l'Object URL après expiration du toast si non annulé
    window.setTimeout(() => {
      const stillArchivedIdx = deletedArchiveRef.current.findIndex((p) => p.id === removed.id);
      if (stillArchivedIdx !== -1) {
        deletedArchiveRef.current.splice(stillArchivedIdx, 1);
        URL.revokeObjectURL(removed.thumbUrl);
      }
    }, 8000);

    onNotify('info', t(`Page #${idx + 1} supprimée.`, `Page #${idx + 1} removed.`), {
      label: t('Annuler', 'Undo'),
      onClick: () => {
        if (docSessionRef.current !== sessionAtDelete) return;
        const archivedIdx = deletedArchiveRef.current.findIndex((p) => p.id === removed.id);
        if (archivedIdx === -1) return;
        deletedArchiveRef.current.splice(archivedIdx, 1);
        setPages((prev) => {
          if (prev.some((p) => p.id === removed.id)) return prev;
          const next = [...prev];
          next.splice(Math.min(idx, next.length), 0, removed);
          return next;
        });
      },
    });
  };

  const toggleSelect = (id: string) => {
    setPages((prev) => prev.map((p) => (p.id === id ? { ...p, selected: !p.selected } : p)));
  };

  const selectParity = (parity: 'odd' | 'even') => {
    setPages((prev) =>
      prev.map((p, idx) => ({
        ...p,
        selected: parity === 'odd' ? (idx + 1) % 2 === 1 : (idx + 1) % 2 === 0,
      }))
    );
  };

  const applyRangeSelection = () => {
    if (!pages.length) return;
    const picked = new Set(parsePageRange(rangeText, pages.length));
    setPages((prev) => prev.map((p, idx) => ({ ...p, selected: picked.has(idx + 1) })));
  };

  const openPagePreview = async (page: OrganizedPdfPage, displayIdx: number) => {
    if (!sourceBytes) return;
    try {
      const pdf = await loadPdfDocument(sourceBytes.slice(0));
      let blob: Blob;
      try {
        const result = await renderPdfPageToBlob(pdf, page.originalIndex + 1, {
          scale: 1.8,
          maxWidth: 1200,
          mimeType: 'image/jpeg',
          quality: 0.9,
        });
        blob = result.blob;
      } finally {
        await closePdfDocument(pdf);
      }
      const url = URL.createObjectURL(blob);
      setPreviewData((prev) => {
        if (prev) URL.revokeObjectURL(prev.url);
        return {
          url,
          label: t(
            `Page #${displayIdx + 1} (originale p.${page.originalIndex + 1})`,
            `Page #${displayIdx + 1} (original p.${page.originalIndex + 1})`
          ),
          rotation: page.rotation,
        };
      });
    } catch {
      onNotify(
        'error',
        t(
          "Impossible d'afficher l'aperçu agrandi de cette page.",
          'Unable to display the enlarged preview for this page.'
        )
      );
    }
  };

  const closePreview = () => {
    setPreviewData((prev) => {
      if (prev) URL.revokeObjectURL(prev.url);
      return null;
    });
  };

  const buildAndDownloadPdf = async (subset: OrganizedPdfPage[], suffix: string) => {
    if (!sourceBytes || !sourceFile || subset.length === 0) return;

    setStatus('loading');
    setProgress(25);
    setStatusMsg(
      t(
        `Construction du PDF (${subset.length} page${subset.length > 1 ? 's' : ''})…`,
        `Building PDF (${subset.length} page${subset.length > 1 ? 's' : ''})…`
      )
    );

    try {
      const srcDoc = await PDFDocument.load(sourceBytes.slice(0), { ignoreEncryption: true });
      const outDoc = await PDFDocument.create();

      const indices = subset.map((p) => p.originalIndex);
      const copied = await outDoc.copyPages(srcDoc, indices);

      copied.forEach((pdfPage, idx) => {
        const extraRot = subset[idx].rotation;
        if (extraRot !== 0) {
          const existingAngle = pdfPage.getRotation().angle;
          pdfPage.setRotation(degrees((existingAngle + extraRot) % 360));
        }
        outDoc.addPage(pdfPage);
      });

      setProgress(85);
      const outBytes = await outDoc.save();
      const blob = pdfBytesToBlob(outBytes);
      const base = slugifyFilename(sourceFile.name.replace(/\.pdf$/i, ''), 'document');
      const filename = `${base}-${suffix}.pdf`;
      downloadBlob(blob, filename);

      setStatus('success');
      setProgress(undefined);
      setStatusMsg(
        t(
          `"${filename}" téléchargé (${subset.length} page${subset.length > 1 ? 's' : ''} · ${formatBytes(blob.size)}).`,
          `"${filename}" downloaded (${subset.length} page${subset.length > 1 ? 's' : ''} · ${formatBytes(blob.size)}).`
        )
      );
      onNotify(
        'success',
        t(
          `PDF généré : ${subset.length} page(s) (${formatBytes(blob.size)}).`,
          `PDF generated: ${subset.length} page(s) (${formatBytes(blob.size)}).`
        )
      );
    } catch (err) {
      setStatus('error');
      setProgress(undefined);
      setStatusMsg(
        err instanceof Error
          ? err.message
          : t('Erreur lors de la génération du PDF.', 'Error while generating the PDF.')
      );
    }
  };

  const selectedPages = pages.filter((p) => p.selected);

  return (
    <div className="flex flex-col gap-5 p-5 sm:p-6 overflow-y-auto h-full">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-ui-border pb-4">
        <div>
          <h2 className="text-xl font-extrabold text-ui-ink">
            {t('Organiser / Découper un PDF', 'Organize / Split PDF')}
          </h2>
          <p className="text-sm text-ui-ink-muted mt-0.5">
            {t(
              'Réordonnez les pages par glisser-déposer, pivotez à 90°, supprimez (avec annulation) ou extrayez une sélection précise.',
              'Reorder pages by drag-and-drop, rotate 90°, remove (with undo), or extract a specific selection.'
            )}
          </p>
        </div>

        {sourceFile && (
          <button
            type="button"
            onClick={() => replaceInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-ui-border-strong bg-ui-surface-muted hover:bg-ui-surface-hover text-ui-ink hover:border-ui-accent cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            {t('Changer de PDF', 'Change PDF')}
          </button>
        )}
        <input
          ref={replaceInputRef}
          type="file"
          accept=".pdf,application/pdf"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) void handleLoadPdf(e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      <ProgressBanner status={status} message={statusMsg} progress={progress} />

      {!sourceFile ? (
        <DropZone
          title={t(
            'Glissez-déposez un fichier PDF à organiser ou découper',
            'Drag and drop a PDF file to organize or split'
          )}
          description={t(
            "Toutes les pages s'affichent en miniatures pour réordonner, pivoter, supprimer ou extraire vers un nouveau PDF.",
            'All pages are displayed as thumbnails so you can reorder, rotate, delete, or extract them into a new PDF.'
          )}
          accept=".pdf,application/pdf"
          multiple={false}
          primaryButtonLabel={t('Importer un PDF', 'Import a PDF')}
          onFiles={handleLoadPdf}
        />
      ) : (
        <>
          {/* Barre d'actions sélection rapide, rotation globale & export */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ui-border bg-ui-surface ui-card p-3.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPages((prev) => prev.map((p) => ({ ...p, selected: true })))}
                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-ui-border-strong bg-ui-surface-muted hover:bg-ui-surface-hover text-ui-ink hover:border-ui-accent cursor-pointer whitespace-nowrap"
              >
                {t('Tout', 'All')}
              </button>
              <button
                type="button"
                onClick={() => selectParity('odd')}
                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-ui-border-strong bg-ui-surface-muted hover:bg-ui-surface-hover text-ui-ink hover:border-ui-accent cursor-pointer whitespace-nowrap"
              >
                {t('Impaires', 'Odd')}
              </button>
              <button
                type="button"
                onClick={() => selectParity('even')}
                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-ui-border-strong bg-ui-surface-muted hover:bg-ui-surface-hover text-ui-ink hover:border-ui-accent cursor-pointer whitespace-nowrap"
              >
                {t('Paires', 'Even')}
              </button>
              <button
                type="button"
                onClick={() =>
                  setPages((prev) => prev.map((p) => ({ ...p, selected: !p.selected })))
                }
                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-ui-border-strong bg-ui-surface-muted hover:bg-ui-surface-hover text-ui-ink hover:border-ui-accent cursor-pointer whitespace-nowrap"
              >
                {t('Inverser', 'Invert')}
              </button>
              <button
                type="button"
                onClick={() => setPages((prev) => prev.map((p) => ({ ...p, selected: false })))}
                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-ui-border-strong bg-ui-surface-muted hover:bg-ui-surface-hover text-ui-ink hover:border-ui-accent cursor-pointer whitespace-nowrap"
              >
                {t('Aucune', 'None')}
              </button>

              <button
                type="button"
                onClick={() => rotateAllPages(90)}
                title={t('Pivoter toutes les pages de +90°', 'Rotate all pages +90°')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-ui-border-strong bg-ui-surface-muted hover:bg-ui-surface-hover text-ui-ink hover:border-ui-accent cursor-pointer whitespace-nowrap"
              >
                <RotateCw className="w-3.5 h-3.5" />
                {t('Tout +90°', 'All +90°')}
              </button>

              <div className="flex items-center gap-1.5 pl-1">
                <input
                  type="text"
                  value={rangeText}
                  onChange={(e) => setRangeText(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && applyRangeSelection()}
                  placeholder={t('Plage ex: 1-3, 5', 'Range e.g. 1-3, 5')}
                  aria-label={t('Plage de pages à sélectionner', 'Page range to select')}
                  className="w-32 px-2.5 py-1.5 text-xs rounded-lg border border-ui-border-strong bg-ui-surface-muted text-ui-ink focus:outline-none focus:border-ui-accent"
                />
                <button
                  type="button"
                  onClick={applyRangeSelection}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-ui-border-strong bg-ui-surface-hover text-ui-ink hover:border-ui-accent cursor-pointer whitespace-nowrap"
                >
                  {t('Appliquer', 'Apply')}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={selectedPages.length === 0 || status === 'loading'}
                onClick={() => buildAndDownloadPdf(selectedPages, t('extrait', 'extracted'))}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold border border-ui-accent text-ui-accent-text bg-ui-accent-soft hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
              >
                <Scissors className="w-3.5 h-3.5" />
                {t('Extraire', 'Extract')} ({selectedPages.length})
              </button>

              <button
                type="button"
                disabled={pages.length === 0 || status === 'loading'}
                onClick={() => buildAndDownloadPdf(pages, t('organise', 'organized'))}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold ui-btn-primary disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                {t(`Télécharger tout (${pages.length} p.)`, `Download all (${pages.length} p.)`)}
              </button>
            </div>
          </div>

          {/* Grille miniatures */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-4">
            {pages.map((page, idx) => {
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
                    if (dragOverIndex !== idx) setDragOverIndex(idx);
                  }}
                  onDrop={(e) => {
                    if (dragIndex === null) return;
                    e.preventDefault();
                    if (dragIndex !== idx) movePage(dragIndex, idx);
                    setDragIndex(null);
                    setDragOverIndex(null);
                  }}
                  className={`rounded-xl border-2 overflow-hidden bg-ui-surface ui-card select-none cursor-grab active:cursor-grabbing transition-all ${
                    isDragging
                      ? 'opacity-40 scale-95 border-ui-border-strong'
                      : isTarget
                        ? 'border-sky-500 scale-[1.03]'
                        : page.selected
                          ? 'border-ui-accent ring-2 ring-ui-accent/20'
                          : 'border-ui-border hover:border-ui-border-strong'
                  }`}
                >
                  <div
                    onClick={() => toggleSelect(page.id)}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      void openPagePreview(page, idx);
                    }}
                    className="relative aspect-[3/4] bg-ui-surface-muted flex items-center justify-center p-2 cursor-pointer overflow-hidden"
                  >
                    <img
                      src={page.thumbUrl}
                      alt={`Page ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      style={{ transform: `rotate(${page.rotation}deg)` }}
                      className="max-w-full max-h-full object-contain transition-transform duration-150 pointer-events-none"
                    />

                    <div
                      className={`absolute top-2 left-2 w-6 h-6 rounded-md border flex items-center justify-center transition-colors ${
                        page.selected
                          ? 'bg-ui-accent border-transparent text-ui-accent-fg'
                          : 'bg-slate-950/70 border-white/30 text-transparent'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void openPagePreview(page, idx);
                      }}
                      title={t('Aperçu agrandi', 'Enlarged preview')}
                      aria-label={t(`Aperçu agrandi page ${idx + 1}`, `Enlarged preview page ${idx + 1}`)}
                      className="absolute top-2 right-2 w-6 h-6 rounded-md bg-slate-950/75 hover:bg-ui-accent hover:text-ui-accent-fg text-white flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>

                    <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-slate-950/80 text-white text-[11px] font-mono-num font-semibold">
                      #{idx + 1}
                    </span>
                  </div>

                  <div className="px-2 py-2 bg-ui-surface-muted border-t border-ui-border flex items-center justify-between gap-1">
                    <span className="text-[11px] text-ui-ink-muted font-mono-num">
                      Orig. p.{page.originalIndex + 1}
                      {page.rotation > 0 ? ` · ${page.rotation}°` : ''}
                    </span>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => rotatePage(page.id, -90)}
                        title={t('Pivoter -90°', 'Rotate -90°')}
                        aria-label={t('Pivoter à gauche', 'Rotate left')}
                        className="p-1 rounded border border-ui-border-strong bg-ui-surface text-ui-ink hover:border-ui-accent cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => rotatePage(page.id, 90)}
                        title={t('Pivoter +90°', 'Rotate +90°')}
                        aria-label={t('Pivoter à droite', 'Rotate right')}
                        className="p-1 rounded border border-ui-border-strong bg-ui-surface text-ui-ink hover:border-ui-accent cursor-pointer"
                      >
                        <RotateCw className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removePage(page.id)}
                        title={t('Supprimer cette page', 'Remove this page')}
                        aria-label={t('Supprimer cette page', 'Remove this page')}
                        className="p-1 rounded border border-ui-border-strong bg-ui-surface text-ui-ink-muted hover:text-rose-500 hover:border-rose-500 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Modale Aperçu agrandi d'une page */}
      {previewData && (
        <div
          onClick={closePreview}
          className="fixed inset-0 z-50 bg-slate-950/88 backdrop-blur-sm flex flex-col items-center justify-center p-4"
        >
          <div className="fixed top-4 inset-x-4 flex items-center justify-between pointer-events-none">
            <span className="pointer-events-auto px-3 py-1.5 rounded-lg bg-slate-900/90 border border-slate-700 text-xs font-semibold text-slate-100">
              {previewData.label}
            </span>
            <button
              type="button"
              onClick={closePreview}
              className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold ui-btn-primary cursor-pointer"
            >
              <X className="w-4 h-4" />
              {t('Fermer', 'Close')}
            </button>
          </div>
          <img
            src={previewData.url}
            alt={previewData.label}
            onClick={(e) => e.stopPropagation()}
            style={{ transform: `rotate(${previewData.rotation}deg)` }}
            className="max-w-[88vw] max-h-[82vh] object-contain rounded-md shadow-2xl bg-white"
          />
        </div>
      )}
    </div>
  );
}
