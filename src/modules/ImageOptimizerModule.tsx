import { useCallback, useEffect, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  BookOpen,
  Columns2,
  Download,
  FileArchive,
  Image as ImageIcon,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import type { ComicPage, NotifyFn } from '../types';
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
  sanitizeFilename,
} from '../utils/fileHelpers';

type TargetFormat = 'image/webp' | 'image/jpeg' | 'image/png';

interface OptimizerItem {
  id: string;
  file: File;
  src: string;
  name: string;
  origW: number;
  origH: number;
  origSize: number;
  outBlob?: Blob;
  outUrl?: string;
  outName?: string;
  outW?: number;
  outH?: number;
  outSize?: number;
}

interface ImageOptimizerModuleProps {
  onSendToImagesPdf: (files: File[]) => void;
  onSendToStudio: (pages: ComicPage[], title: string) => void;
  onNotify: NotifyFn;
}

export function ImageOptimizerModule({
  onSendToImagesPdf,
  onSendToStudio,
  onNotify,
}: ImageOptimizerModuleProps) {
  const { t } = useI18n();
  const [items, setItems] = useState<OptimizerItem[]>([]);
  const [targetFormat, setTargetFormat] = useState<TargetFormat>('image/webp');
  const [quality, setQuality] = useState(82);
  const [maxDimPreset, setMaxDimPreset] = useState<string>('0');
  const [customMaxDim, setCustomMaxDim] = useState<number>(1600);
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [statusMsg, setStatusMsg] = useState('');
  const [progress, setProgress] = useState<number | undefined>(undefined);

  // Modale Comparateur Avant / Après
  const [compareId, setCompareId] = useState<string | null>(null);
  const [splitPos, setSplitPos] = useState(50);

  const addInputRef = useRef<HTMLInputElement>(null);
  const itemsRef = useRef<OptimizerItem[]>([]);
  const runIdRef = useRef(0);
  const mountedSettingsRef = useRef(false);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    return () => {
      itemsRef.current.forEach((it) => {
        URL.revokeObjectURL(it.src);
        if (it.outUrl) URL.revokeObjectURL(it.outUrl);
      });
    };
  }, []);

  useEffect(() => {
    if (!compareId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCompareId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [compareId]);

  const getEffectiveMaxDim = useCallback((): number => {
    if (maxDimPreset === 'custom') return Math.max(64, customMaxDim || 1600);
    return Number(maxDimPreset) || 0;
  }, [maxDimPreset, customMaxDim]);

  const extFor = (mime: TargetFormat) =>
    mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';

  const optimizeList = useCallback(
    async (
      sourceItems: OptimizerItem[],
      fmt: TargetFormat,
      qual: number,
      maxDim: number
    ) => {
      if (!sourceItems.length) return;
      const myRun = ++runIdRef.current;
      setStatus('loading');
      setProgress(0);

      const ext = extFor(fmt);
      const updated: OptimizerItem[] = [];
      const createdUrls: string[] = [];

      try {
        for (let i = 0; i < sourceItems.length; i++) {
          if (runIdRef.current !== myRun) {
            createdUrls.forEach((u) => URL.revokeObjectURL(u));
            return;
          }
          const it = sourceItems[i];
          setStatusMsg(
            t(
              `Optimisation ${i + 1} / ${sourceItems.length} : ${it.name}…`,
              `Optimizing ${i + 1} / ${sourceItems.length}: ${it.name}…`
            )
          );
          setProgress(((i + 1) / sourceItems.length) * 100);
          const { blob, width, height } = await convertImageToBlob(
            it.src,
            fmt,
            qual / 100,
            maxDim > 0 ? maxDim : undefined
          );
          if (runIdRef.current !== myRun) {
            createdUrls.forEach((u) => URL.revokeObjectURL(u));
            return;
          }
          const outUrl = URL.createObjectURL(blob);
          createdUrls.push(outUrl);
          const safeOrig = sanitizeFilename(it.name, `image-${i + 1}`);
          const base = safeOrig.replace(/\.[^.]+$/, '') || `image-${i + 1}`;
          updated.push({
            ...it,
            outBlob: blob,
            outUrl,
            outName: `${base}.${ext}`,
            outW: width,
            outH: height,
            outSize: blob.size,
          });
        }

        if (runIdRef.current !== myRun) {
          createdUrls.forEach((u) => URL.revokeObjectURL(u));
          return;
        }

        // Libère les anciennes outUrls avant d'installer les nouvelles
        sourceItems.forEach((old) => {
          if (old.outUrl) URL.revokeObjectURL(old.outUrl);
        });

        setItems(updated);
        const before = updated.reduce((a, b) => a + b.origSize, 0);
        const after = updated.reduce((a, b) => a + (b.outSize || 0), 0);
        const diffPct = before > 0 ? Math.round(((before - after) / before) * 100) : 0;

        setStatus('success');
        setProgress(undefined);
        setStatusMsg(
          t(
            `${updated.length} image${updated.length > 1 ? 's' : ''} optimisée${updated.length > 1 ? 's' : ''} : ${formatBytes(before)} → ${formatBytes(after)} (${diffPct >= 0 ? `-${diffPct}` : `+${Math.abs(diffPct)}`} %).`,
            `${updated.length} image${updated.length > 1 ? 's' : ''} optimized: ${formatBytes(before)} → ${formatBytes(after)} (${diffPct >= 0 ? `-${diffPct}` : `+${Math.abs(diffPct)}`}%).`
          )
        );
      } catch (err) {
        createdUrls.forEach((u) => URL.revokeObjectURL(u));
        if (runIdRef.current === myRun) {
          setStatus('error');
          setProgress(undefined);
          setStatusMsg(
            err instanceof Error
              ? err.message
              : t(
                  "Erreur pendant l'optimisation des images.",
                  'Error while optimizing images.'
                )
          );
        }
      }
    },
    [t]
  );

  // Recalcul automatique avec debounce (350ms) quand l'utilisateur ajuste un paramètre
  useEffect(() => {
    if (!mountedSettingsRef.current) {
      mountedSettingsRef.current = true;
      return;
    }
    if (itemsRef.current.length === 0) return;

    const timer = window.setTimeout(() => {
      void optimizeList(itemsRef.current, targetFormat, quality, getEffectiveMaxDim());
    }, 350);

    return () => window.clearTimeout(timer);
  }, [targetFormat, quality, maxDimPreset, customMaxDim, getEffectiveMaxDim, optimizeList]);

  const handleAddFiles = async (fileList: FileList | File[]) => {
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
    const loaded: OptimizerItem[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      setStatusMsg(
        t(`Chargement ${i + 1} / ${files.length}…`, `Loading ${i + 1} / ${files.length}…`)
      );
      setProgress(((i + 1) / files.length) * 50);
      const src = URL.createObjectURL(file);
      const dims = await loadImageDimensions(src);
      if (dims) {
        loaded.push({
          id: createUid('opt'),
          file,
          src,
          name: file.name,
          origW: dims.w,
          origH: dims.h,
          origSize: file.size,
        });
      } else {
        URL.revokeObjectURL(src);
      }
    }

    if (loaded.length > 0) {
      const nextAll = [...itemsRef.current, ...loaded];
      await optimizeList(nextAll, targetFormat, quality, getEffectiveMaxDim());
    } else {
      setStatus('error');
      setProgress(undefined);
      setStatusMsg(
        t("Aucune image valide n'a pu être chargée.", 'No valid image could be loaded.')
      );
    }
  };

  const removeItem = (id: string) => {
    // Annule toute optimisation en cours pour empêcher la résurrection d'un fichier supprimé
    runIdRef.current++;
    setItems((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target) {
        URL.revokeObjectURL(target.src);
        if (target.outUrl) URL.revokeObjectURL(target.outUrl);
      }
      return prev.filter((i) => i.id !== id);
    });
    if (compareId === id) setCompareId(null);
  };

  const clearAll = () => {
    runIdRef.current++;
    items.forEach((it) => {
      URL.revokeObjectURL(it.src);
      if (it.outUrl) URL.revokeObjectURL(it.outUrl);
    });
    setItems([]);
    setCompareId(null);
    setStatus('idle');
    setStatusMsg('');
  };

  const handleDownloadZip = async () => {
    const ready = items.filter((it) => it.outBlob && it.outName);
    if (!ready.length) return;

    setStatus('loading');
    setProgress(50);
    setStatusMsg(t('Empaquetage de l’archive ZIP…', 'Packaging ZIP archive…'));
    try {
      const zip = new JSZip();
      const usedNames = new Set<string>();
      ready.forEach((it) => {
        let fname = it.outName!;
        let counter = 2;
        while (usedNames.has(fname)) {
          const dot = fname.lastIndexOf('.');
          fname = `${fname.slice(0, dot)}-${counter}${fname.slice(dot)}`;
          counter++;
        }
        usedNames.add(fname);
        zip.file(fname, it.outBlob!);
      });
      const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
      const zipName = t('images-optimisees.zip', 'optimized-images.zip');
      downloadBlob(blob, zipName);
      setStatus('success');
      setProgress(undefined);
      setStatusMsg(
        t(
          `Archive "${zipName}" téléchargée (${formatBytes(blob.size)}).`,
          `Archive "${zipName}" downloaded (${formatBytes(blob.size)}).`
        )
      );
      onNotify(
        'success',
        t(
          `ZIP d'images optimisées téléchargé (${formatBytes(blob.size)}).`,
          `Optimized images ZIP downloaded (${formatBytes(blob.size)}).`
        )
      );
    } catch (err) {
      setStatus('error');
      setProgress(undefined);
      setStatusMsg(
        err instanceof Error
          ? err.message
          : t('Erreur lors de la création du ZIP.', 'Error while creating the ZIP.')
      );
    }
  };

  const handleSendToImagesPdf = () => {
    const ready = items.filter((it) => it.outBlob && it.outName);
    if (!ready.length) return;
    const files = ready.map(
      (it) => new File([it.outBlob!], it.outName!, { type: it.outBlob!.type || targetFormat })
    );
    onSendToImagesPdf(files);
  };

  const handleSendToStudio = () => {
    const ready = items.filter((it) => it.outBlob && it.outName);
    if (!ready.length) return;
    const comicPages: ComicPage[] = ready.map((it) => ({
      id: createUid('optstudio'),
      src: URL.createObjectURL(it.outBlob!),
      name: it.outName!,
      w: it.outW ?? it.origW,
      h: it.outH ?? it.origH,
      size: it.outBlob!.size,
      file: it.outBlob!,
      isObjectUrl: true,
    }));
    onSendToStudio(comicPages, t('BD optimisée', 'Optimized comic'));
  };

  const totalOrig = items.reduce((a, b) => a + b.origSize, 0);
  const totalOut = items.reduce((a, b) => a + (b.outSize ?? b.origSize), 0);
  const totalSavedPct =
    totalOrig > 0 ? Math.round(((totalOrig - totalOut) / totalOrig) * 100) : 0;

  const compareItem = compareId ? items.find((it) => it.id === compareId) || null : null;

  return (
    <div className="flex flex-col gap-5 p-5 sm:p-6 overflow-y-auto h-full">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-ui-border pb-4">
        <div>
          <h2 className="text-xl font-extrabold text-ui-ink">
            {t('Optimiseur d’images', 'Image Optimizer')}
          </h2>
          <p className="text-sm text-ui-ink-muted mt-0.5">
            {t(
              'Conversion par lot en direct (PNG ↔ JPG ↔ WebP), comparateur visuel avant/après et envoi vers Images → PDF ou Studio BD.',
              'Live batch conversion (PNG ↔ JPG ↔ WebP), before/after visual comparator, and direct export to Images → PDF or Comics Studio.'
            )}
          </p>
        </div>

        {items.length > 0 && (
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

      {/* Contrôles de conversion (recalcul automatique en direct) */}
      <div className="rounded-xl border border-ui-border bg-ui-surface ui-card p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-end">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-ui-ink-muted">
            {t('Format cible', 'Target format')}
          </label>
          <select
            value={targetFormat}
            onChange={(e) => setTargetFormat(e.target.value as TargetFormat)}
            className="w-full px-3 py-2 text-sm rounded-lg border border-ui-border-strong bg-ui-surface-muted text-ui-ink"
          >
            <option value="image/webp">
              {t('WebP (meilleur ratio poids/qualité)', 'WebP (best size/quality ratio)')}
            </option>
            <option value="image/jpeg">
              {t('JPG (compatibilité universelle)', 'JPG (universal compatibility)')}
            </option>
            <option value="image/png">
              {t('PNG (sans perte / transparence)', 'PNG (lossless / transparency)')}
            </option>
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-ui-ink-muted">
            {t('Redimensionnement max (optionnel)', 'Max resize (optional)')}
          </label>
          <div className="flex items-center gap-1.5">
            <select
              value={maxDimPreset}
              onChange={(e) => setMaxDimPreset(e.target.value)}
              className="flex-1 min-w-0 px-3 py-2 text-sm rounded-lg border border-ui-border-strong bg-ui-surface-muted text-ui-ink"
            >
              <option value="0">{t('Taille originale', 'Original size')}</option>
              <option value="2560">Max 2560 px</option>
              <option value="1920">Max 1920 px (Full HD)</option>
              <option value="1400">{t('Max 1400 px (BD / Web)', 'Max 1400 px (Comics / Web)')}</option>
              <option value="1080">Max 1080 px</option>
              <option value="custom">{t('Personnalisé…', 'Custom…')}</option>
            </select>
            {maxDimPreset === 'custom' && (
              <input
                type="number"
                min={64}
                max={10000}
                value={customMaxDim}
                onChange={(e) => setCustomMaxDim(Number(e.target.value))}
                className="w-24 px-2.5 py-2 text-sm font-mono-num rounded-lg border border-ui-border-strong bg-ui-surface-muted text-ui-ink"
              />
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-ui-ink-muted">
              {t('Compression', 'Compression')}{' '}
              {targetFormat === 'image/png' ? t('(PNG sans perte)', '(lossless PNG)') : '(auto)'}
            </label>
            {targetFormat !== 'image/png' && (
              <span className="text-xs font-mono-num font-bold text-ui-accent-text">
                {quality} %
              </span>
            )}
          </div>
          <input
            type="range"
            min={10}
            max={100}
            step={2}
            disabled={targetFormat === 'image/png'}
            value={quality}
            onChange={(e) => setQuality(Number(e.target.value))}
            className="w-full accent-ui-accent disabled:opacity-35 cursor-pointer"
          />
        </div>

        <button
          type="button"
          disabled={items.length === 0 || status === 'loading'}
          onClick={() => void optimizeList(items, targetFormat, quality, getEffectiveMaxDim())}
          className="w-full py-2.5 px-4 rounded-lg text-xs font-semibold border border-ui-border-strong bg-ui-surface-muted hover:bg-ui-surface-hover text-ui-ink disabled:opacity-40 transition-colors cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${status === 'loading' ? 'animate-spin' : ''}`} />
          {t('Recalculer maintenant', 'Recalculate now')}
        </button>
      </div>

      {items.length === 0 ? (
        <DropZone
          title={t(
            'Glissez-déposez vos images à convertir ou alléger',
            'Drag and drop your images to convert or compress'
          )}
          description={t(
            'Recalcul automatique en temps réel du poids avant / après, comparateur visuel coulissant et export ZIP.',
            'Real-time before/after file size calculation, sliding visual comparator, and ZIP export.'
          )}
          accept="image/*"
          multiple
          primaryButtonLabel={t('Sélectionner des images', 'Select images')}
          onFiles={handleAddFiles}
        />
      ) : (
        <div className="space-y-4">
          {/* Barre récapitulatif & Passerelles / ZIP */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ui-border bg-ui-surface ui-card px-4 py-3">
            <div className="flex flex-wrap items-center gap-3 text-xs font-mono-num">
              <span className="text-ui-ink-muted">
                {t('Avant :', 'Before:')}{' '}
                <strong className="text-ui-ink">
                  {formatBytes(totalOrig)}
                </strong>
              </span>
              <span className="text-ui-ink-muted">/</span>
              <span className="text-ui-ink-muted">
                {t('Après :', 'After:')}{' '}
                <strong className="text-ui-ink">
                  {formatBytes(totalOut)}
                </strong>
              </span>
              <span className="text-ui-ink-muted">/</span>
              <span
                className={`font-bold ${
                  totalSavedPct >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {totalSavedPct >= 0
                  ? t(`Gain : -${totalSavedPct} %`, `Saved: -${totalSavedPct}%`)
                  : t(
                      `Variation : +${Math.abs(totalSavedPct)} %`,
                      `Change: +${Math.abs(totalSavedPct)}%`
                    )}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={status === 'loading'}
                onClick={handleSendToImagesPdf}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-ui-border-strong bg-ui-surface-muted hover:bg-ui-surface-hover text-ui-ink disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                {t('Envoyer dans Images → PDF', 'Send to Images → PDF')}
              </button>

              <button
                type="button"
                disabled={status === 'loading'}
                onClick={handleSendToStudio}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-ui-border-strong bg-ui-surface-muted hover:bg-ui-surface-hover text-ui-ink disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <BookOpen className="w-3.5 h-3.5" />
                {t('Envoyer dans Studio BD', 'Send to Comics Studio')}
              </button>

              <button
                type="button"
                disabled={status === 'loading'}
                onClick={handleDownloadZip}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold ui-btn-primary disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <FileArchive className="w-4 h-4" />
                {t(`Télécharger .ZIP (${items.length})`, `Download .ZIP (${items.length})`)}
              </button>
            </div>
          </div>

          {/* Tableau comparatif avant / après */}
          <div className="rounded-xl border border-ui-border bg-ui-surface ui-card overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-ui-border text-xs text-ui-ink-muted bg-ui-surface-muted">
                  <th className="py-2.5 px-4 font-semibold">{t('Image', 'Image')}</th>
                  <th className="py-2.5 px-3 font-semibold">{t('Dimensions', 'Dimensions')}</th>
                  <th className="py-2.5 px-3 font-semibold text-right">{t('Avant', 'Before')}</th>
                  <th className="py-2.5 px-3 font-semibold text-right">{t('Après', 'After')}</th>
                  <th className="py-2.5 px-3 font-semibold text-right">{t('Gain', 'Savings')}</th>
                  <th className="py-2.5 px-4 font-semibold text-right">{t('Actions', 'Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ui-border">
                {items.map((it) => {
                  const after = it.outSize ?? it.origSize;
                  const pct =
                    it.origSize > 0 ? Math.round(((it.origSize - after) / it.origSize) * 100) : 0;

                  return (
                    <tr
                      key={it.id}
                      className="hover:bg-ui-surface-muted/70 transition-colors"
                    >
                      <td className="py-2.5 px-4">
                        <div className="flex items-center gap-3 min-w-[200px]">
                          <button
                            type="button"
                            disabled={!it.outUrl}
                            onClick={() => {
                              setSplitPos(50);
                              setCompareId(it.id);
                            }}
                            title={t('Comparer Avant / Après', 'Compare Before / After')}
                            className="w-10 h-10 rounded overflow-hidden bg-ui-surface-muted shrink-0 cursor-pointer border border-transparent hover:border-ui-accent"
                          >
                            <img
                              src={it.src}
                              alt={it.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          </button>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-ui-ink truncate max-w-[240px]">
                              {it.outName || it.name}
                            </div>
                            <div className="text-[11px] text-ui-ink-muted truncate max-w-[240px]">
                              {t('Source :', 'Source:')} {it.name}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-xs font-mono-num text-ui-ink-muted whitespace-nowrap">
                        {it.outW ?? it.origW} × {it.outH ?? it.origH} px
                      </td>
                      <td className="py-2.5 px-3 text-xs font-mono-num text-ui-ink-muted text-right whitespace-nowrap">
                        {formatBytes(it.origSize)}
                      </td>
                      <td className="py-2.5 px-3 text-xs font-mono-num font-semibold text-ui-ink text-right whitespace-nowrap">
                        {formatBytes(after)}
                      </td>
                      <td className="py-2.5 px-3 text-xs font-mono-num font-bold text-right whitespace-nowrap">
                        <span
                          className={
                            pct >= 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }
                        >
                          {pct >= 0 ? `-${pct} %` : `+${Math.abs(pct)} %`}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={!it.outUrl}
                            onClick={() => {
                              setSplitPos(50);
                              setCompareId(it.id);
                            }}
                            title={t('Comparer Avant / Après', 'Compare Before / After')}
                            aria-label={t(`Comparer ${it.name}`, `Compare ${it.name}`)}
                            className="p-1.5 rounded-lg border border-ui-border-strong bg-ui-surface-muted text-ui-ink hover:border-ui-accent hover:text-ui-accent-text disabled:opacity-40 cursor-pointer"
                          >
                            <Columns2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={!it.outBlob}
                            onClick={() =>
                              it.outBlob && downloadBlob(it.outBlob, it.outName || it.name)
                            }
                            title={t('Télécharger cette image', 'Download this image')}
                            aria-label={t(`Télécharger ${it.name}`, `Download ${it.name}`)}
                            className="p-1.5 rounded-lg border border-ui-border-strong bg-ui-surface-muted text-ui-ink hover:border-ui-accent hover:text-ui-accent-text cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeItem(it.id)}
                            title={t('Retirer', 'Remove')}
                            aria-label={t(`Retirer ${it.name}`, `Remove ${it.name}`)}
                            className="p-1.5 rounded-lg border border-ui-border-strong bg-ui-surface-muted text-ui-ink-muted hover:border-rose-500 hover:text-rose-500 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modale Comparateur Visuel Avant / Après */}
      {compareItem && compareItem.outUrl && (
        <div
          onClick={() => setCompareId(null)}
          className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl rounded-xl border border-ui-border bg-ui-surface overflow-hidden shadow-2xl flex flex-col max-h-[90vh]"
          >
            <div className="px-4 py-3 border-b border-ui-border flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-ui-ink truncate">
                  {t('Comparateur Avant / Après', 'Before / After Comparator')} — {compareItem.outName}
                </h3>
                <p className="text-xs text-ui-ink-muted font-mono-num">
                  {t('Original :', 'Original:')} {formatBytes(compareItem.origSize)} ({compareItem.origW}×
                  {compareItem.origH}) · {t('Optimisé :', 'Optimized:')} {formatBytes(compareItem.outSize || 0)} (
                  {compareItem.outW}×{compareItem.outH})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCompareId(null)}
                aria-label={t('Fermer', 'Close')}
                className="p-1.5 rounded-lg text-ui-ink-muted hover:text-ui-ink cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="relative flex-1 min-h-[320px] bg-slate-950 flex items-center justify-center p-4 overflow-hidden select-none">
              <div className="relative inline-block max-w-full max-h-[65vh]">
                {/* Image Optimisée (couche de fond - côté droit) */}
                <img
                  src={compareItem.outUrl}
                  alt={t('Version optimisée', 'Optimized version')}
                  referrerPolicy="no-referrer"
                  className="block max-w-full max-h-[65vh] object-contain"
                />

                {/* Image Originale (couche découpée - côté gauche) */}
                <div
                  style={{ clipPath: `inset(0 ${100 - splitPos}% 0 0)` }}
                  className="absolute inset-0"
                >
                  <img
                    src={compareItem.src}
                    alt={t('Version originale', 'Original version')}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain"
                  />
                </div>

                {/* Ligne verticale de séparation */}
                <div
                  style={{ left: `${splitPos}%` }}
                  className="absolute top-0 bottom-0 w-0.5 bg-ui-accent shadow-[0_0_8px_rgba(0,0,0,0.8)] pointer-events-none"
                >
                  <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-7 h-7 rounded-full bg-ui-accent text-ui-accent-fg flex items-center justify-center shadow-lg">
                    <Columns2 className="w-3.5 h-3.5" />
                  </div>
                </div>

                {/* Étiquettes gauche / droite */}
                <span className="absolute top-2.5 left-2.5 px-2 py-1 rounded bg-slate-950/85 text-white text-[11px] font-mono-num font-semibold pointer-events-none">
                  {t('Original', 'Original')} · {formatBytes(compareItem.origSize)}
                </span>
                <span className="absolute top-2.5 right-2.5 px-2 py-1 rounded bg-ui-accent text-ui-accent-fg text-[11px] font-mono-num font-bold pointer-events-none">
                  {t('Optimisé', 'Optimized')} · {formatBytes(compareItem.outSize || 0)}
                </span>

                {/* Contrôle transparent par-dessus l'image pour glisser directement */}
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={splitPos}
                  onChange={(e) => setSplitPos(Number(e.target.value))}
                  aria-label={t('Position du curseur avant/après', 'Before/after slider position')}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize"
                />
              </div>
            </div>

            <div className="px-4 py-3 border-t border-ui-border flex items-center justify-between gap-4 bg-ui-surface-muted">
              <span className="text-xs text-ui-ink-muted">
                {t(
                  'Glissez sur l’image ou utilisez le curseur pour comparer la netteté.',
                  'Drag across the image or use the slider to compare sharpness.'
                )}
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={splitPos}
                onChange={(e) => setSplitPos(Number(e.target.value))}
                className="w-44 accent-ui-accent cursor-pointer"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
