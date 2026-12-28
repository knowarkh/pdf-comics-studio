import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDownAZ,
  ChevronLeft,
  ChevronRight,
  Download,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { PDFDocument } from 'pdf-lib';
import type { NotifyFn } from '../types';
import { useI18n } from '../i18n';
import { DropZone } from '../components/DropZone';
import { ProgressBanner } from '../components/ProgressBanner';
import {
  convertImageToBlob,
  createUid,
  downloadBlob,
  formatBytes,
  isImageFile,
  loadImageDimensions,
  naturalCompare,
  slugifyFilename,
} from '../utils/fileHelpers';
import { pdfBytesToBlob } from '../utils/pdfWorker';

interface ImageQueueItem {
  id: string;
  file: File;
  src: string;
  name: string;
  size: number;
  w: number;
  h: number;
}

type PageFormat = 'fit' | 'a4' | 'a5' | 'comic-us';
type Orientation = 'auto' | 'portrait' | 'landscape';
type MarginPreset = 'none' | 'small' | 'normal';

const MM_TO_PT = 72 / 25.4;

const FORMAT_DIMENSIONS_MM: Record<Exclude<PageFormat, 'fit'>, [number, number]> = {
  a4: [210, 297],
  a5: [148, 210],
  'comic-us': [165, 240],
};

const MARGIN_MM: Record<MarginPreset, number> = {
  none: 0,
  small: 10,
  normal: 20,
};

interface ImagesToPdfModuleProps {
  incomingFiles?: { files: File[]; token: number } | null;
  onNotify: NotifyFn;
}

export function ImagesToPdfModule({ incomingFiles, onNotify }: ImagesToPdfModuleProps) {
  const { t } = useI18n();
  const [images, setImages] = useState<ImageQueueItem[]>([]);
  const [pageFormat, setPageFormat] = useState<PageFormat>('a4');
  const [orientation, setOrientation] = useState<Orientation>('auto');
  const [margin, setMargin] = useState<MarginPreset>('none');
  const [jpegQuality, setJpegQuality] = useState(88);
  const [outputName, setOutputName] = useState(() => t('images-converties', 'converted-images'));
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [statusMsg, setStatusMsg] = useState('');
  const [progress, setProgress] = useState<number | undefined>(undefined);
  const addInputRef = useRef<HTMLInputElement>(null);
  const imagesRef = useRef<ImageQueueItem[]>([]);
  const lastTokenRef = useRef<number>(0);

  useEffect(() => {
    imagesRef.current = images;
  }, [images]);

  useEffect(() => {
    return () => {
      imagesRef.current.forEach((img) => URL.revokeObjectURL(img.src));
    };
  }, []);

  const handleAddFiles = useCallback(async (fileList: FileList | File[]) => {
    const files = Array.from(fileList)
      .filter(isImageFile)
      .sort((a, b) => naturalCompare(a.name, b.name));

    if (!files.length) {
      setStatus('error');
      setStatusMsg(
        t(
          'Veuillez sélectionner des images (PNG, JPG, WebP, AVIF).',
          'Please select images (PNG, JPG, WebP, AVIF).'
        )
      );
      return;
    }

    setStatus('loading');
    setProgress(0);
    const loaded: ImageQueueItem[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      setStatusMsg(
        t(
          `Chargement de l'image ${i + 1} / ${files.length}…`,
          `Loading image ${i + 1} / ${files.length}…`
        )
      );
      setProgress(((i + 1) / files.length) * 100);
      const src = URL.createObjectURL(file);
      const dims = await loadImageDimensions(src);
      if (dims) {
        loaded.push({
          id: createUid('i2p'),
          file,
          src,
          name: file.name,
          size: file.size,
          w: dims.w,
          h: dims.h,
        });
      } else {
        URL.revokeObjectURL(src);
      }
    }

    if (loaded.length > 0) {
      setImages((prev) => [...prev, ...loaded]);
      setStatus('success');
      setProgress(undefined);
      setStatusMsg(
        t(
          `${loaded.length} image${loaded.length > 1 ? 's' : ''} ajoutée${loaded.length > 1 ? 's' : ''}.`,
          `${loaded.length} image${loaded.length > 1 ? 's' : ''} added.`
        )
      );
    } else {
      setStatus('error');
      setProgress(undefined);
      setStatusMsg(
        t(
          "Aucune image valide n'a pu être chargée.",
          'No valid image could be loaded.'
        )
      );
    }
  }, [t]);

  useEffect(() => {
    if (incomingFiles && incomingFiles.token !== lastTokenRef.current) {
      lastTokenRef.current = incomingFiles.token;
      void handleAddFiles(incomingFiles.files);
    }
  }, [incomingFiles, handleAddFiles]);

  const moveImage = (fromIdx: number, toIdx: number) => {
    setImages((prev) => {
      if (fromIdx === toIdx || toIdx < 0 || toIdx >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const removeImage = (id: string) => {
    setImages((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target) URL.revokeObjectURL(target.src);
      return prev.filter((i) => i.id !== id);
    });
  };

  const clearAll = () => {
    images.forEach((img) => URL.revokeObjectURL(img.src));
    setImages([]);
    setStatus('idle');
    setStatusMsg('');
  };

  const handleGeneratePdf = async () => {
    if (!images.length) return;
    setStatus('loading');
    setProgress(0);

    try {
      const pdfDoc = await PDFDocument.create();
      const marginPt = MARGIN_MM[margin] * MM_TO_PT;
      const qualityRatio = jpegQuality / 100;

      for (let i = 0; i < images.length; i++) {
        const item = images[i];
        setStatusMsg(
          t(
            `Intégration de l'image ${i + 1} / ${images.length}…`,
            `Embedding image ${i + 1} / ${images.length}…`
          )
        );
        setProgress(((i + 0.5) / images.length) * 90);

        const { blob, width: imgW, height: imgH } = await convertImageToBlob(
          item.src,
          'image/jpeg',
          qualityRatio
        );
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const embedded = await pdfDoc.embedJpg(bytes);

        let pageW: number;
        let pageH: number;

        if (pageFormat === 'fit') {
          pageW = imgW * 0.75 + marginPt * 2;
          pageH = imgH * 0.75 + marginPt * 2;
        } else {
          const [baseWmm, baseHmm] = FORMAT_DIMENSIONS_MM[pageFormat];
          let wPt = baseWmm * MM_TO_PT;
          let hPt = baseHmm * MM_TO_PT;

          const isLandscape =
            orientation === 'landscape' || (orientation === 'auto' && imgW > imgH);
          if (isLandscape) {
            [wPt, hPt] = [hPt, wPt];
          }
          pageW = wPt;
          pageH = hPt;
        }

        const page = pdfDoc.addPage([pageW, pageH]);
        const availW = Math.max(10, pageW - marginPt * 2);
        const availH = Math.max(10, pageH - marginPt * 2);
        const scale = Math.min(availW / imgW, availH / imgH);
        const drawW = imgW * scale;
        const drawH = imgH * scale;
        const x = (pageW - drawW) / 2;
        const y = (pageH - drawH) / 2;

        page.drawImage(embedded, { x, y, width: drawW, height: drawH });
      }

      setStatusMsg(t('Finalisation du fichier PDF…', 'Finalizing PDF file…'));
      setProgress(95);
      const pdfBytes = await pdfDoc.save();
      const blob = pdfBytesToBlob(pdfBytes);
      const filename = `${slugifyFilename(outputName, t('images-converties', 'converted-images'))}.pdf`;
      downloadBlob(blob, filename);

      setStatus('success');
      setProgress(undefined);
      setStatusMsg(
        t(
          `"${filename}" généré (${images.length} page${images.length > 1 ? 's' : ''} · ${formatBytes(blob.size)}).`,
          `"${filename}" generated (${images.length} page${images.length > 1 ? 's' : ''} · ${formatBytes(blob.size)}).`
        )
      );
      onNotify(
        'success',
        t(
          `PDF généré (${images.length} page${images.length > 1 ? 's' : ''} · ${formatBytes(blob.size)}).`,
          `PDF generated (${images.length} page${images.length > 1 ? 's' : ''} · ${formatBytes(blob.size)}).`
        )
      );
    } catch (err) {
      setStatus('error');
      setProgress(undefined);
      setStatusMsg(
        err instanceof Error
          ? err.message
          : t('Erreur lors de la création du PDF.', 'Error while creating the PDF.')
      );
    }
  };

  // Calcul des dimensions en direct pour l'aperçu de la 1re page
  const firstImg = images[0];
  let previewRatio = 210 / 297;
  let previewDimsLabel = t('21 × 29,7 cm', '21 × 29.7 cm');
  if (firstImg) {
    if (pageFormat === 'fit') {
      previewRatio = firstImg.w / Math.max(1, firstImg.h);
      previewDimsLabel = `${firstImg.w} × ${firstImg.h} px`;
    } else {
      const [wMm, hMm] = FORMAT_DIMENSIONS_MM[pageFormat];
      const isLandscape =
        orientation === 'landscape' || (orientation === 'auto' && firstImg.w > firstImg.h);
      const effW = isLandscape ? hMm : wMm;
      const effH = isLandscape ? wMm : hMm;
      previewRatio = effW / effH;
      previewDimsLabel = `${(effW / 10).toFixed(1).replace('.0', '')} × ${(effH / 10)
        .toFixed(1)
        .replace('.0', '')} cm`;
    }
  }
  const previewPaddingPct = margin === 'none' ? 0 : margin === 'small' ? 6 : 12;

  return (
    <div className="flex flex-col gap-5 p-5 sm:p-6 overflow-y-auto h-full">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-ui-border pb-4">
        <div>
          <h2 className="text-xl font-extrabold text-ui-ink">
            {t('Images → PDF', 'Images → PDF')}
          </h2>
          <p className="text-sm text-ui-ink-muted mt-0.5">
            {t(
              'Convertissez un lot d’images en un document PDF calibré avec aperçu en direct du cadrage.',
              'Convert a batch of images into a calibrated PDF document with live framing preview.'
            )}
          </p>
        </div>

        {images.length > 0 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => addInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-ui-border-strong bg-ui-surface-muted hover:bg-ui-surface-hover text-ui-ink hover:border-ui-accent cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              {t('Ajouter images', 'Add images')}
            </button>
            <button
              type="button"
              onClick={() =>
                setImages((prev) => [...prev].sort((a, b) => naturalCompare(a.name, b.name)))
              }
              title={t('Trier par nom (A→Z)', 'Sort by name (A→Z)')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-ui-border-strong bg-ui-surface-muted hover:bg-ui-surface-hover text-ui-ink hover:border-ui-accent cursor-pointer whitespace-nowrap"
            >
              <ArrowDownAZ className="w-3.5 h-3.5" />
              A→Z
            </button>
            <button
              type="button"
              onClick={clearAll}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-ui-border-strong bg-ui-surface-muted hover:bg-ui-surface-hover text-ui-ink hover:border-rose-500 hover:text-rose-500 cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {t('Vider', 'Clear')}
            </button>
          </div>
        )}
        <input
          ref={addInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) void handleAddFiles(e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      <ProgressBanner status={status} message={statusMsg} progress={progress} />

      {images.length === 0 ? (
        <DropZone
          title={t('Glissez-déposez vos images ici', 'Drag and drop your images here')}
          description={t(
            'PNG, JPG, WebP ou AVIF. Réorganisez-les librement, ajustez le format de page et la compression, puis générez votre PDF.',
            'PNG, JPG, WebP, or AVIF. Reorder them freely, adjust page size and compression, then generate your PDF.'
          )}
          accept="image/*"
          multiple
          primaryButtonLabel={t('Sélectionner des images', 'Select images')}
          onFiles={handleAddFiles}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
          {/* Grille d'images réordonnables */}
          <div className="lg:col-span-3 space-y-3">
            <div className="flex items-center justify-between text-xs text-ui-ink-muted">
              <span>
                {t(
                  'Glissez-déposez les vignettes pour changer l’ordre des pages.',
                  'Drag and drop thumbnails to change page order.'
                )}
              </span>
              <span className="font-mono-num">
                {images.length} image{images.length > 1 ? 's' : ''} ·{' '}
                {formatBytes(images.reduce((a, b) => a + b.size, 0))}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
              {images.map((img, idx) => {
                const isDragging = dragIndex === idx;
                const isTarget = dragOverIndex === idx && dragIndex !== null && dragIndex !== idx;

                return (
                  <div
                    key={img.id}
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
                      if (dragIndex !== idx) moveImage(dragIndex, idx);
                      setDragIndex(null);
                      setDragOverIndex(null);
                    }}
                    className={`rounded-xl border-2 overflow-hidden bg-ui-surface ui-card select-none cursor-grab active:cursor-grabbing transition-all ${
                      isDragging
                        ? 'opacity-40 scale-95 border-ui-border-strong'
                        : isTarget
                          ? 'border-ui-accent scale-[1.03]'
                          : 'border-ui-border hover:border-ui-accent/70'
                    }`}
                  >
                    <div className="relative aspect-[3/4] bg-ui-surface-muted">
                      <img
                        src={img.src}
                        alt={img.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain pointer-events-none"
                      />
                      <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-slate-950/80 text-white text-[11px] font-mono-num font-bold">
                        #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeImage(img.id)}
                        aria-label={t('Retirer cette image', 'Remove this image')}
                        className="absolute top-2 right-2 w-6 h-6 rounded-md bg-slate-950/80 hover:bg-rose-600 text-white flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="px-2 py-1.5 bg-ui-surface-muted border-t border-ui-border flex items-center justify-between gap-1">
                      <span
                        title={`${img.name} (${img.w}×${img.h})`}
                        className="text-[11px] text-ui-ink-muted truncate font-mono-num"
                      >
                        {img.name}
                      </span>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveImage(idx, idx - 1)}
                          className="p-1 rounded border border-ui-border-strong bg-ui-surface text-ui-ink disabled:opacity-30 cursor-pointer"
                        >
                          <ChevronLeft className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === images.length - 1}
                          onClick={() => moveImage(idx, idx + 1)}
                          className="p-1 rounded border border-ui-border-strong bg-ui-surface text-ui-ink disabled:opacity-30 cursor-pointer"
                        >
                          <ChevronRight className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Panneau paramètres + aperçu live de la 1re page */}
          <div className="rounded-xl border border-ui-border bg-ui-surface ui-card p-5 space-y-4">
            <h3 className="text-sm font-bold text-ui-ink">
              {t('Paramètres du PDF', 'PDF settings')}
            </h3>

            {/* Aperçu temps réel de la mise en page */}
            {firstImg && (
              <div className="rounded-lg bg-ui-surface-muted border border-ui-border p-3 flex flex-col items-center gap-2">
                <div className="w-full flex items-center justify-between text-[11px] text-ui-ink-muted">
                  <span>{t('Aperçu page 1', 'Page 1 preview')}</span>
                  <span className="font-mono-num">{previewDimsLabel}</span>
                </div>
                <div className="h-36 w-full flex items-center justify-center">
                  <div
                    style={{
                      aspectRatio: `${previewRatio}`,
                      padding: `${previewPaddingPct}%`,
                    }}
                    className="h-full max-w-full bg-white shadow-md border border-slate-300 flex items-center justify-center overflow-hidden transition-all duration-150"
                  >
                    <img
                      src={firstImg.src}
                      alt={t('Aperçu mise en page', 'Layout preview')}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain block"
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-ui-ink-muted">
                {t('Format de page', 'Page size')}
              </label>
              <select
                value={pageFormat}
                onChange={(e) => setPageFormat(e.target.value as PageFormat)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-ui-border-strong bg-ui-surface-muted text-ui-ink"
              >
                <option value="fit">{t('Adapté à chaque image', 'Fit to each image')}</option>
                <option value="a4">{t('A4 (21 × 29,7 cm)', 'A4 (21 × 29.7 cm)')}</option>
                <option value="a5">{t('A5 (14,8 × 21 cm)', 'A5 (14.8 × 21 cm)')}</option>
                <option value="comic-us">{t('Comic US (16,5 × 24 cm)', 'US Comic (16.5 × 24 cm)')}</option>
              </select>
            </div>

            {pageFormat !== 'fit' && (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-ui-ink-muted">
                  {t('Orientation', 'Orientation')}
                </label>
                <select
                  value={orientation}
                  onChange={(e) => setOrientation(e.target.value as Orientation)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-ui-border-strong bg-ui-surface-muted text-ui-ink"
                >
                  <option value="auto">{t('Automatique (selon l’image)', 'Automatic (per image)')}</option>
                  <option value="portrait">{t('Portrait', 'Portrait')}</option>
                  <option value="landscape">{t('Paysage', 'Landscape')}</option>
                </select>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-ui-ink-muted">
                {t('Marges', 'Margins')}
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'none', label: t('Aucune', 'None') },
                    { id: 'small', label: t('Petite', 'Small') },
                    { id: 'normal', label: t('Normale', 'Normal') },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMargin(m.id)}
                    className={`py-1.5 px-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      margin === m.id
                        ? 'border-ui-accent bg-ui-accent-soft text-ui-accent-text'
                        : 'border-ui-border-strong bg-ui-surface-muted text-ui-ink-muted hover:text-ui-ink'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-ui-ink-muted">
                  {t('Qualité JPEG', 'JPEG quality')}
                </label>
                <span className="text-xs font-mono-num font-bold text-ui-accent-text">
                  {jpegQuality} %
                </span>
              </div>
              <input
                type="range"
                min={50}
                max={100}
                step={2}
                value={jpegQuality}
                onChange={(e) => setJpegQuality(Number(e.target.value))}
                className="w-full accent-ui-accent cursor-pointer"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-ui-ink-muted">
                {t('Nom du PDF', 'PDF filename')}
              </label>
              <div className="flex items-center">
                <input
                  type="text"
                  value={outputName}
                  onChange={(e) => setOutputName(e.target.value)}
                  className="flex-1 min-w-0 px-3 py-2 text-sm rounded-l-lg border border-r-0 border-ui-border-strong bg-ui-surface-muted text-ui-ink focus:outline-none focus:border-ui-accent"
                />
                <span className="px-2.5 py-2 text-xs font-mono-num font-semibold rounded-r-lg border border-ui-border-strong bg-ui-surface-hover text-ui-ink-muted">
                  .pdf
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={status === 'loading' || images.length === 0}
              onClick={handleGeneratePdf}
              className="w-full py-2.5 px-4 rounded-lg text-sm font-bold ui-btn-primary disabled:opacity-40 cursor-pointer flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" />
              {t('Générer et télécharger le PDF', 'Generate and download PDF')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
