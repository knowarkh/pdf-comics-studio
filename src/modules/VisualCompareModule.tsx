import React, { useEffect, useRef, useState } from 'react';
import type * as pdfjsLib from 'pdfjs-dist';
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Diff,
  Layers,
  Loader2,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import type { NotifyFn } from '../types';
import { useI18n } from '../i18n';
import { formatBytes, isImageFile, isPdfFile, loadImageDimensions } from '../utils/fileHelpers';
import { closePdfDocument, loadPdfDocument, renderPdfPageToBlob } from '../utils/pdfWorker';

interface VisualCompareModuleProps {
  onNotify: NotifyFn;
}

type CompareMode = 'curtain' | 'side-by-side' | 'overlay' | 'diff';

interface SlotMeta {
  file: File;
  kind: 'pdf' | 'image';
  pageCount: number;
  staticUrl?: string;
}

interface RenderedSlot {
  url: string;
  width: number;
  height: number;
  isTempBlob: boolean;
}

function loadImageElement(src: string, errorMessage = 'Failed to decode image.'): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(errorMessage));
    img.src = src;
  });
}

export function VisualCompareModule({ onNotify }: VisualCompareModuleProps) {
  const { t } = useI18n();
  const [slotA, setSlotA] = useState<SlotMeta | null>(null);
  const [slotB, setSlotB] = useState<SlotMeta | null>(null);

  const [renderA, setRenderA] = useState<RenderedSlot | null>(null);
  const [renderB, setRenderB] = useState<RenderedSlot | null>(null);
  const [loadingRender, setLoadingRender] = useState(false);

  const [pageIndex, setPageIndex] = useState(1);
  const [offsetB, setOffsetB] = useState(0);
  const [mode, setMode] = useState<CompareMode>('curtain');
  const [splitPct, setSplitPct] = useState(50);
  const [overlayOpacity, setOverlayOpacity] = useState(0.5);
  const [zoomPct, setZoomPct] = useState<number>(100);

  const [rawDiffResult, setDiffResult] = useState<{ url: string; percent: number } | null>(null);
  const [computingDiff, setComputingDiff] = useState(false);

  const proxyARef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);
  const proxyBRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);
  const staticUrlARef = useRef<string | null>(null);
  const staticUrlBRef = useRef<string | null>(null);
  const tempRenderARef = useRef<string | null>(null);
  const tempRenderBRef = useRef<string | null>(null);
  const diffUrlRef = useRef<string | null>(null);
  const renderJobRef = useRef(0);

  const stageRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const inputARef = useRef<HTMLInputElement>(null);
  const inputBRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (staticUrlARef.current) URL.revokeObjectURL(staticUrlARef.current);
      if (staticUrlBRef.current) URL.revokeObjectURL(staticUrlBRef.current);
      if (tempRenderARef.current) URL.revokeObjectURL(tempRenderARef.current);
      if (tempRenderBRef.current) URL.revokeObjectURL(tempRenderBRef.current);
      if (diffUrlRef.current) URL.revokeObjectURL(diffUrlRef.current);
      if (proxyARef.current) void closePdfDocument(proxyARef.current);
      if (proxyBRef.current) void closePdfDocument(proxyBRef.current);
    };
  }, []);

  const loadSlotFile = async (side: 'A' | 'B', files: FileList | File[]) => {
    const file = Array.from(files).find((f) => isPdfFile(f) || isImageFile(f));
    if (!file) {
      onNotify(
        'error',
        t(
          'Déposez un fichier PDF ou une image (PNG, JPG, WebP…).',
          'Drop a PDF file or an image (PNG, JPG, WebP…).'
        )
      );
      return;
    }

    const proxyRef = side === 'A' ? proxyARef : proxyBRef;
    const staticRef = side === 'A' ? staticUrlARef : staticUrlBRef;

    try {
      if (isPdfFile(file)) {
        const proxy = await loadPdfDocument(file);
        if (proxyRef.current) await closePdfDocument(proxyRef.current);
        proxyRef.current = proxy;
        if (staticRef.current) {
          URL.revokeObjectURL(staticRef.current);
          staticRef.current = null;
        }
        const meta: SlotMeta = { file, kind: 'pdf', pageCount: proxy.numPages };
        if (side === 'A') setSlotA(meta);
        else setSlotB(meta);
        setPageIndex(1);
        setOffsetB(0);
      } else {
        const url = URL.createObjectURL(file);
        const dims = await loadImageDimensions(url);
        if (!dims) {
          URL.revokeObjectURL(url);
          onNotify(
            'error',
            t('Impossible de décoder cette image.', 'Unable to decode this image.')
          );
          return;
        }
        if (proxyRef.current) {
          await closePdfDocument(proxyRef.current);
          proxyRef.current = null;
        }
        if (staticRef.current) URL.revokeObjectURL(staticRef.current);
        staticRef.current = url;
        const meta: SlotMeta = { file, kind: 'image', pageCount: 1, staticUrl: url };
        if (side === 'A') setSlotA(meta);
        else setSlotB(meta);
        setPageIndex(1);
        setOffsetB(0);
      }
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error
          ? err.message
          : t("Erreur d'ouverture du fichier.", 'Error opening the file.')
      );
    }
  };

  const clearSlot = async (side: 'A' | 'B') => {
    const proxyRef = side === 'A' ? proxyARef : proxyBRef;
    const staticRef = side === 'A' ? staticUrlARef : staticUrlBRef;
    const tempRef = side === 'A' ? tempRenderARef : tempRenderBRef;

    if (proxyRef.current) {
      await closePdfDocument(proxyRef.current);
      proxyRef.current = null;
    }
    if (staticRef.current) {
      URL.revokeObjectURL(staticRef.current);
      staticRef.current = null;
    }
    if (tempRef.current) {
      URL.revokeObjectURL(tempRef.current);
      tempRef.current = null;
    }
    if (side === 'A') {
      setSlotA(null);
      setRenderA(null);
    } else {
      setSlotB(null);
      setRenderB(null);
    }
  };

  const handleSwapSlots = () => {
    const tmpProxy = proxyARef.current;
    proxyARef.current = proxyBRef.current;
    proxyBRef.current = tmpProxy;

    const tmpStatic = staticUrlARef.current;
    staticUrlARef.current = staticUrlBRef.current;
    staticUrlBRef.current = tmpStatic;

    if (tempRenderARef.current) {
      URL.revokeObjectURL(tempRenderARef.current);
      tempRenderARef.current = null;
    }
    if (tempRenderBRef.current) {
      URL.revokeObjectURL(tempRenderBRef.current);
      tempRenderBRef.current = null;
    }

    const tmpA = slotA;
    setSlotA(slotB);
    setSlotB(tmpA);
    setOffsetB((prev) => -prev);
  };

  // Rendu synchronisé de la page active pour A et B
  useEffect(() => {
    const jobId = ++renderJobRef.current;
    const run = async () => {
      if (!slotA && !slotB) {
        setRenderA(null);
        setRenderB(null);
        return;
      }

      setLoadingRender(true);
      try {
        const renderOne = async (
          slot: SlotMeta | null,
          proxy: pdfjsLib.PDFDocumentProxy | null,
          targetPage: number,
          tempRef: React.MutableRefObject<string | null>
        ): Promise<RenderedSlot | null> => {
          if (!slot) return null;
          if (slot.kind === 'image' && slot.staticUrl) {
            const dims = await loadImageDimensions(slot.staticUrl);
            if (!dims) return null;
            return { url: slot.staticUrl, width: dims.w, height: dims.h, isTempBlob: false };
          }
          if (slot.kind === 'pdf' && proxy) {
            const clamped = Math.min(slot.pageCount, Math.max(1, targetPage));
            const { blob, width, height } = await renderPdfPageToBlob(proxy, clamped, {
              scale: 1.6,
              maxWidth: 1200,
              mimeType: 'image/jpeg',
              quality: 0.92,
            });
            const url = URL.createObjectURL(blob);
            if (jobId !== renderJobRef.current) {
              URL.revokeObjectURL(url);
              return null;
            }
            if (tempRef.current) URL.revokeObjectURL(tempRef.current);
            tempRef.current = url;
            return { url, width, height, isTempBlob: true };
          }
          return null;
        };

        const [nextA, nextB] = await Promise.all([
          renderOne(slotA, proxyARef.current, pageIndex, tempRenderARef),
          renderOne(slotB, proxyBRef.current, pageIndex + offsetB, tempRenderBRef),
        ]);

        if (jobId === renderJobRef.current) {
          setRenderA(nextA);
          setRenderB(nextB);
        }
      } catch (err) {
        if (jobId === renderJobRef.current) {
          onNotify(
            'error',
            err instanceof Error ? err.message : t('Erreur de rendu.', 'Rendering error.')
          );
        }
      } finally {
        if (jobId === renderJobRef.current) {
          setLoadingRender(false);
        }
      }
    };

    void run();
  }, [slotA, slotB, pageIndex, offsetB, onNotify, t]);

  const diffResult = renderA && renderB ? rawDiffResult : null;

  // Calcul du mode Différence pixels uniquement lorsque demandé
  useEffect(() => {
    if (!renderA || !renderB) {
      if (diffUrlRef.current) {
        URL.revokeObjectURL(diffUrlRef.current);
        diffUrlRef.current = null;
      }
      return;
    }
    if (mode !== 'diff') {
      return;
    }

    let cancelled = false;

    const compute = async () => {
      await Promise.resolve();
      if (cancelled) return;
      setComputingDiff(true);
      try {
        const [imgA, imgB] = await Promise.all([
          loadImageElement(renderA.url),
          loadImageElement(renderB.url),
        ]);
        if (cancelled) return;

        const maxW = 960;
        const baseW = Math.max(imgA.naturalWidth, imgB.naturalWidth);
        const baseH = Math.max(imgA.naturalHeight, imgB.naturalHeight);
        const scale = baseW > maxW ? maxW / baseW : 1;
        const w = Math.max(1, Math.round(baseW * scale));
        const h = Math.max(1, Math.round(baseH * scale));

        const canvasA = document.createElement('canvas');
        const canvasB = document.createElement('canvas');
        const canvasOut = document.createElement('canvas');
        canvasA.width = canvasB.width = canvasOut.width = w;
        canvasA.height = canvasB.height = canvasOut.height = h;

        const ctxA = canvasA.getContext('2d');
        const ctxB = canvasB.getContext('2d');
        const ctxOut = canvasOut.getContext('2d');
        if (!ctxA || !ctxB || !ctxOut) return;

        // Dessin centré à l'échelle (object-contain) pour éviter toute déformation si ratios différents
        const drawContain = (ctx: CanvasRenderingContext2D, img: HTMLImageElement) => {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          const fit = Math.min(w / Math.max(1, img.naturalWidth), h / Math.max(1, img.naturalHeight));
          const dw = img.naturalWidth * fit;
          const dh = img.naturalHeight * fit;
          ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
        };

        drawContain(ctxA, imgA);
        drawContain(ctxB, imgB);

        const dataA = ctxA.getImageData(0, 0, w, h).data;
        const dataB = ctxB.getImageData(0, 0, w, h).data;
        const outImg = ctxOut.createImageData(w, h);
        const out = outImg.data;

        let changedPixels = 0;
        const totalPixels = w * h;
        const threshold = 24;

        for (let i = 0; i < dataA.length; i += 4) {
          const dr = Math.abs(dataA[i] - dataB[i]);
          const dg = Math.abs(dataA[i + 1] - dataB[i + 1]);
          const db = Math.abs(dataA[i + 2] - dataB[i + 2]);
          const delta = (dr + dg + db) / 3;

          if (delta > threshold) {
            changedPixels++;
            // Corail-magenta vif proportionnel à l'écart
            out[i] = 244;
            out[i + 1] = 45;
            out[i + 2] = 92;
            out[i + 3] = 255;
          } else {
            // Fond grisé atténué pour situer la zone dans la page
            const luma = Math.round((dataB[i] * 0.3 + dataB[i + 1] * 0.59 + dataB[i + 2] * 0.11) * 0.45 + 140);
            out[i] = luma;
            out[i + 1] = luma;
            out[i + 2] = luma;
            out[i + 3] = 255;
          }
        }

        ctxOut.putImageData(outImg, 0, 0);
        const blob = await new Promise<Blob | null>((resolve) =>
          canvasOut.toBlob((b) => resolve(b), 'image/png')
        );

        canvasA.width = canvasB.width = canvasOut.width = 0;
        canvasA.height = canvasB.height = canvasOut.height = 0;

        if (!blob || cancelled) return;
        const url = URL.createObjectURL(blob);
        if (diffUrlRef.current) URL.revokeObjectURL(diffUrlRef.current);
        diffUrlRef.current = url;
        setDiffResult({ url, percent: (changedPixels / Math.max(1, totalPixels)) * 100 });
      } finally {
        if (!cancelled) setComputingDiff(false);
      }
    };

    void compute();
    return () => {
      cancelled = true;
    };
  }, [mode, renderA, renderB]);

  const updateSplitFromClientX = (clientX: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplitPct(Math.min(100, Math.max(0, pct)));
  };

  const handleDropSlot = (side: 'A' | 'B') => (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files?.length) {
      void loadSlotFile(side, e.dataTransfer.files);
    }
  };

  const maxPages = Math.max(slotA?.pageCount || 1, slotB?.pageCount || 1);
  const pageBEffective = Math.min(slotB?.pageCount || 1, Math.max(1, pageIndex + offsetB));
  const ready = Boolean(renderA && renderB);

  const renderSlotPicker = (side: 'A' | 'B', slot: SlotMeta | null) => (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDropSlot(side)}
      className="rounded-xl border border-dashed border-ui-border-strong bg-ui-surface p-3.5 flex items-center justify-between gap-3 ui-card"
    >
      <div className="flex items-center gap-3 min-w-0">
        <span
          className={`w-7 h-7 rounded-lg text-xs font-extrabold flex items-center justify-center shrink-0 ${
            side === 'A'
              ? 'bg-ui-surface-muted border border-ui-border-strong text-ui-ink'
              : 'bg-ui-accent text-ui-accent-fg'
          }`}
        >
          {side}
        </span>
        <div className="min-w-0">
          <div className="text-xs font-bold text-ui-ink truncate">
            {slot
              ? slot.file.name
              : side === 'A'
                ? t('Version A (Avant)', 'Version A (Before)')
                : t('Version B (Après)', 'Version B (After)')}
          </div>
          <div className="text-[11px] text-ui-ink-muted font-mono-num">
            {slot
              ? `${slot.kind === 'pdf' ? `${slot.pageCount} p.` : t('Image', 'Image')} · ${formatBytes(slot.file.size)}`
              : t('Glissez un PDF ou une image', 'Drop a PDF or an image')}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => (side === 'A' ? inputARef : inputBRef).current?.click()}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-ui-border bg-ui-surface-muted hover:bg-ui-surface-hover text-ui-ink cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5" />
          {slot ? t('Changer', 'Change') : t('Choisir', 'Choose')}
        </button>
        {slot && (
          <button
            type="button"
            onClick={() => void clearSlot(side)}
            aria-label={t(`Retirer le fichier ${side}`, `Remove file ${side}`)}
            className="p-1.5 rounded-lg border border-ui-border bg-ui-surface-muted hover:bg-rose-500/15 hover:text-rose-500 text-ui-ink-muted cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="h-full flex flex-col">
      {/* Barre supérieure */}
      <div className="px-6 py-4 border-b border-ui-border bg-ui-sidebar flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-extrabold text-ui-ink">
            {t('Comparateur visuel Avant / Après', 'Visual Before / After Comparator')}
          </h1>
          <p className="text-xs text-ui-ink-muted">
            {t(
              'Comparez deux versions d’un PDF (page par page) ou deux planches avec rideau interactif, fondu ou détection des différences.',
              'Compare two versions of a PDF (page by page) or two pages with an interactive curtain, fade overlay, or pixel diff detection.'
            )}
          </p>
        </div>

        {(slotA || slotB) && (
          <button
            type="button"
            onClick={handleSwapSlots}
            disabled={!slotA && !slotB}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-ui-border-strong bg-ui-surface-muted hover:bg-ui-surface-hover text-ui-ink cursor-pointer"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            {t('Inverser A ↔ B', 'Swap A ↔ B')}
          </button>
        )}

        <input
          ref={inputARef}
          type="file"
          accept=".pdf,application/pdf,image/png,image/jpeg,image/webp,image/avif,image/gif,image/bmp"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) void loadSlotFile('A', e.target.files);
            e.target.value = '';
          }}
        />
        <input
          ref={inputBRef}
          type="file"
          accept=".pdf,application/pdf,image/png,image/jpeg,image/webp,image/avif,image/gif,image/bmp"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) void loadSlotFile('B', e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      {/* Corps */}
      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-6xl mx-auto space-y-4">
          {/* Sélecteurs A et B */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {renderSlotPicker('A', slotA)}
            {renderSlotPicker('B', slotB)}
          </div>

          {/* Barre de contrôles de comparaison */}
          {ready && (
            <div className="rounded-xl border border-ui-border bg-ui-surface p-3 flex flex-wrap items-center justify-between gap-3 ui-card">
              {/* Modes */}
              <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-ui-surface-muted border border-ui-border">
                {(
                  [
                    { id: 'curtain', label: t('Rideau', 'Curtain'), icon: SlidersHorizontal },
                    { id: 'side-by-side', label: t('Côte à côte', 'Side by side'), icon: Columns2 },
                    { id: 'overlay', label: t('Fondu', 'Overlay'), icon: Layers },
                    { id: 'diff', label: t('Différences', 'Differences'), icon: Diff },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const active = mode === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setMode(item.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-ui-surface text-ui-accent-text shadow-xs'
                          : 'text-ui-ink-muted hover:text-ui-ink'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {item.label}
                    </button>
                  );
                })}
              </div>

              {/* Navigation pages si PDF multi-pages */}
              {maxPages > 1 && (
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      disabled={pageIndex <= 1}
                      onClick={() => setPageIndex((p) => Math.max(1, p - 1))}
                      aria-label={t('Page précédente', 'Previous page')}
                      className="p-1.5 rounded-lg border border-ui-border bg-ui-surface-muted hover:bg-ui-surface-hover disabled:opacity-35 text-ui-ink cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="px-2 text-xs font-mono-num font-semibold text-ui-ink">
                      A: p.{Math.min(slotA?.pageCount || 1, pageIndex)} · B: p.{pageBEffective}
                    </span>
                    <button
                      type="button"
                      disabled={pageIndex >= maxPages}
                      onClick={() => setPageIndex((p) => Math.min(maxPages, p + 1))}
                      aria-label={t('Page suivante', 'Next page')}
                      className="p-1.5 rounded-lg border border-ui-border bg-ui-surface-muted hover:bg-ui-surface-hover disabled:opacity-35 text-ui-ink cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>

                  {slotB?.kind === 'pdf' && slotB.pageCount > 1 && (
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-ui-ink-muted">
                      {t('Décalage B', 'Offset B')}
                      <select
                        value={offsetB}
                        onChange={(e) => setOffsetB(Number(e.target.value))}
                        className="px-1.5 py-1 rounded-md border border-ui-border bg-ui-surface-muted text-xs font-mono-num text-ui-ink"
                      >
                        <option value={-2}>-2</option>
                        <option value={-1}>-1</option>
                        <option value={0}>0</option>
                        <option value={1}>+1</option>
                        <option value={2}>+2</option>
                      </select>
                    </label>
                  )}
                </div>
              )}

              {/* Réglage contextuel + Zoom */}
              <div className="flex items-center gap-3">
                {mode === 'overlay' && (
                  <label className="inline-flex items-center gap-2 text-xs text-ui-ink-muted">
                    <span>{t('Opacité B', 'Opacity B')}</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(overlayOpacity * 100)}
                      onChange={(e) => setOverlayOpacity(Number(e.target.value) / 100)}
                      className="w-24 accent-ui-accent cursor-pointer"
                    />
                    <span className="font-mono-num w-8 text-right text-ui-ink font-semibold">
                      {Math.round(overlayOpacity * 100)}%
                    </span>
                  </label>
                )}

                {mode === 'diff' && diffResult && !computingDiff && (
                  <span className="px-2.5 py-1 rounded-md bg-rose-500/15 text-rose-600 dark:text-rose-300 text-xs font-mono-num font-bold">
                    {t(
                      `${diffResult.percent.toFixed(2)} % modifiés`,
                      `${diffResult.percent.toFixed(2)}% changed`
                    )}
                  </span>
                )}

                <div className="inline-flex items-center gap-1 rounded-lg border border-ui-border bg-ui-surface-muted p-0.5">
                  {[100, 150, 200].map((z) => (
                    <button
                      key={z}
                      type="button"
                      onClick={() => setZoomPct(z)}
                      className={`px-2 py-1 rounded-md text-[11px] font-mono-num font-semibold cursor-pointer ${
                        zoomPct === z
                          ? 'bg-ui-surface text-ui-ink shadow-xs'
                          : 'text-ui-ink-muted hover:text-ui-ink'
                      }`}
                    >
                      {z}%
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Zone de visualisation */}
          {!renderA || !renderB ? (
            <div className="rounded-xl border border-ui-border bg-ui-surface p-10 text-center space-y-2 ui-card min-h-[360px] flex flex-col items-center justify-center">
              <div className="w-12 h-12 rounded-xl bg-ui-accent-soft text-ui-accent-text flex items-center justify-center mb-1">
                <SlidersHorizontal className="w-6 h-6" />
              </div>
              <h2 className="text-base font-bold text-ui-ink">
                {t(
                  'Chargez une version A et une version B pour lancer la comparaison',
                  'Load a Version A and a Version B to start comparing'
                )}
              </h2>
              <p className="text-sm text-ui-ink-muted max-w-md">
                {t(
                  'Idéal pour comparer deux versions d’un contrat PDF, un crayonné face à une planche encrée ou un export avant/après compression.',
                  'Ideal for comparing two versions of a PDF contract, a pencil sketch vs. an inked page, or a before/after compression export.'
                )}
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-ui-border bg-ui-surface p-4 overflow-auto min-h-[480px] flex items-center justify-center relative ui-card">
              {loadingRender && (
                <div className="absolute inset-0 z-20 bg-ui-surface/70 backdrop-blur-[1px] flex items-center justify-center">
                  <div className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-ui-surface border border-ui-border text-xs font-semibold text-ui-ink shadow-lg">
                    <Loader2 className="w-4 h-4 animate-spin text-ui-accent-text" />
                    {t('Rendu de la page…', 'Rendering page…')}
                  </div>
                </div>
              )}

              {mode === 'curtain' && (
                <div
                  ref={stageRef}
                  tabIndex={0}
                  role="slider"
                  aria-label={t('Position du rideau Avant / Après', 'Before / After curtain position')}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(splitPct)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowLeft') {
                      e.preventDefault();
                      setSplitPct((v) => Math.max(0, v - 2));
                    } else if (e.key === 'ArrowRight') {
                      e.preventDefault();
                      setSplitPct((v) => Math.min(100, v + 2));
                    }
                  }}
                  onPointerDown={(e) => {
                    draggingRef.current = true;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    updateSplitFromClientX(e.clientX);
                  }}
                  onPointerMove={(e) => {
                    if (!draggingRef.current) return;
                    updateSplitFromClientX(e.clientX);
                  }}
                  onPointerUp={() => {
                    draggingRef.current = false;
                  }}
                  onPointerCancel={() => {
                    draggingRef.current = false;
                  }}
                  className="relative bg-white shadow-xl border border-black/15 overflow-hidden select-none touch-none cursor-ew-resize"
                  style={{
                    width: `${Math.round(6.8 * zoomPct)}px`,
                    maxWidth: zoomPct === 100 ? '100%' : 'none',
                    aspectRatio: `${renderA.width} / ${renderA.height}`,
                  }}
                >
                  {/* Couche B (droite / fond) */}
                  <img
                    src={renderB.url}
                    alt="Version B"
                    draggable={false}
                    className="absolute inset-0 w-full h-full object-contain block pointer-events-none"
                  />

                  {/* Couche A (gauche / découpée par clip-path) */}
                  <img
                    src={renderA.url}
                    alt="Version A"
                    draggable={false}
                    style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
                    className="absolute inset-0 w-full h-full object-contain block pointer-events-none"
                  />

                  {/* Badges */}
                  <span className="absolute top-3 left-3 px-2 py-0.5 rounded bg-black/75 text-white text-[11px] font-bold pointer-events-none">
                    {t('A · Avant', 'A · Before')}
                  </span>
                  <span className="absolute top-3 right-3 px-2 py-0.5 rounded bg-ui-accent text-ui-accent-fg text-[11px] font-bold pointer-events-none">
                    {t('B · Après', 'B · After')}
                  </span>

                  {/* Ligne & poignée centrale */}
                  <div
                    style={{ left: `${splitPct}%` }}
                    className="absolute top-0 bottom-0 w-0.5 bg-ui-accent shadow-[0_0_0_1px_rgba(0,0,0,0.4)] pointer-events-none"
                  >
                    <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-ui-accent text-ui-accent-fg shadow-lg border-2 border-white flex items-center justify-center">
                      <ArrowLeftRight className="w-4 h-4" />
                    </div>
                  </div>
                </div>
              )}

              {mode === 'side-by-side' && (
                <div
                  className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full"
                  style={{
                    width: zoomPct === 100 ? '100%' : `${zoomPct}%`,
                  }}
                >
                  <div className="space-y-1.5">
                    <div className="text-xs font-bold text-ui-ink flex items-center justify-between">
                      <span>{t('A · Avant', 'A · Before')}</span>
                      <span className="text-[11px] font-mono-num text-ui-ink-muted">
                        {renderA.width} × {renderA.height}
                      </span>
                    </div>
                    <div className="bg-white rounded-lg border border-ui-border overflow-hidden shadow-md">
                      <img src={renderA.url} alt="Version A" className="w-full h-auto block" />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-xs font-bold text-ui-accent-text flex items-center justify-between">
                      <span>{t('B · Après', 'B · After')}</span>
                      <span className="text-[11px] font-mono-num text-ui-ink-muted">
                        {renderB.width} × {renderB.height}
                      </span>
                    </div>
                    <div className="bg-white rounded-lg border border-ui-border overflow-hidden shadow-md">
                      <img src={renderB.url} alt="Version B" className="w-full h-auto block" />
                    </div>
                  </div>
                </div>
              )}

              {mode === 'overlay' && (
                <div
                  className="relative bg-white shadow-xl border border-black/15 overflow-hidden select-none"
                  style={{
                    width: `${Math.round(6.8 * zoomPct)}px`,
                    maxWidth: zoomPct === 100 ? '100%' : 'none',
                    aspectRatio: `${renderA.width} / ${renderA.height}`,
                  }}
                >
                  <img
                    src={renderA.url}
                    alt="Version A"
                    className="absolute inset-0 w-full h-full object-contain block"
                  />
                  <img
                    src={renderB.url}
                    alt={t('Version B superposée', 'Overlaid Version B')}
                    style={{ opacity: overlayOpacity }}
                    className="absolute inset-0 w-full h-full object-contain block"
                  />
                </div>
              )}

              {mode === 'diff' && (
                <div className="flex flex-col items-center gap-3 w-full">
                  {computingDiff ? (
                    <div className="inline-flex items-center gap-2 text-xs text-ui-ink-muted py-16">
                      <Loader2 className="w-4 h-4 animate-spin text-ui-accent-text" />
                      {t('Analyse des différences pixel par pixel…', 'Analyzing pixel-by-pixel differences…')}
                    </div>
                  ) : diffResult ? (
                    <>
                      <div
                        className="bg-white shadow-xl border border-black/15 overflow-hidden"
                        style={{
                          width: `${Math.round(6.8 * zoomPct)}px`,
                          maxWidth: zoomPct === 100 ? '100%' : 'none',
                        }}
                      >
                        <img
                          src={diffResult.url}
                          alt={t('Carte des différences A vs B', 'Difference map A vs B')}
                          className="w-full h-auto block"
                        />
                      </div>
                      <p className="text-[11px] text-ui-ink-muted text-center">
                        {t(
                          'Les zones surlignées en rouge-magenta indiquent les pixels modifiés entre la version A et la version B.',
                          'Areas highlighted in red-magenta indicate pixels that changed between Version A and Version B.'
                        )}
                      </p>
                    </>
                  ) : null}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
