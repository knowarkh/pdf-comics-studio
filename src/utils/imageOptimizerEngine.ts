import JSZip from 'jszip';
import type { ComicPage } from '../types';
import { convertImageToBlob, createUid, sanitizeFilename } from './fileHelpers';

export type OutputFormat = 'image/webp' | 'image/jpeg' | 'image/png';

export type ResizePreset = '0' | '2560' | '1920' | '1400' | '1080' | 'custom';

export interface OptimizerItem {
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

export interface ReencodeOptions {
  items: OptimizerItem[];
  format: OutputFormat;
  quality: number;
  maxDim: number;
  isCancelled: () => boolean;
  onProgress?: (index: number, total: number, item: OptimizerItem) => void;
}

export function extensionForFormat(mime: OutputFormat): 'png' | 'webp' | 'jpg' {
  if (mime === 'image/png') return 'png';
  if (mime === 'image/webp') return 'webp';
  return 'jpg';
}

export function resolveEffectiveMaxDim(preset: ResizePreset | string, customMaxDim: number): number {
  if (preset === 'custom') {
    return Math.max(64, customMaxDim || 1600);
  }
  return Math.max(0, Number(preset) || 0);
}

export function computeScaledDimensions(
  origW: number,
  origH: number,
  maxDim: number
): { width: number; height: number } {
  if (maxDim > 0 && Math.max(origW, origH) > maxDim) {
    const scale = maxDim / Math.max(origW, origH);
    return {
      width: Math.max(1, Math.round(origW * scale)),
      height: Math.max(1, Math.round(origH * scale)),
    };
  }
  return { width: origW, height: origH };
}

export function buildOptimizedFilename(
  originalName: string,
  format: OutputFormat,
  fallbackIndex = 1
): string {
  const safeOrig = sanitizeFilename(originalName, `image-${fallbackIndex}`);
  const base = safeOrig.replace(/\.[^.]+$/, '') || `image-${fallbackIndex}`;
  return `${base}.${extensionForFormat(format)}`;
}

export function deduplicateFilename(filename: string, usedNames: ReadonlySet<string>): string {
  let candidate = filename;
  let counter = 2;
  while (usedNames.has(candidate)) {
    const dot = filename.lastIndexOf('.');
    candidate =
      dot > 0
        ? `${filename.slice(0, dot)}-${counter}${filename.slice(dot)}`
        : `${filename}-${counter}`;
    counter++;
  }
  return candidate;
}

export function computeSavingsPercent(beforeBytes: number, afterBytes: number): number {
  if (beforeBytes <= 0) return 0;
  return Math.round(((beforeBytes - afterBytes) / beforeBytes) * 100);
}

export function computeBatchTotals(
  items: ReadonlyArray<Pick<OptimizerItem, 'origSize' | 'outSize'>>
): { totalOrig: number; totalOut: number; savedPct: number } {
  const totalOrig = items.reduce((acc, item) => acc + item.origSize, 0);
  const totalOut = items.reduce((acc, item) => acc + (item.outSize ?? item.origSize), 0);
  return {
    totalOrig,
    totalOut,
    savedPct: computeSavingsPercent(totalOrig, totalOut),
  };
}

export async function reencodeOptimizerItems(
  options: ReencodeOptions
): Promise<OptimizerItem[] | null> {
  const { items, format, quality, maxDim, isCancelled, onProgress } = options;
  const updated: OptimizerItem[] = [];
  const createdUrls: string[] = [];

  try {
    for (let i = 0; i < items.length; i++) {
      if (isCancelled()) {
        createdUrls.forEach((u) => URL.revokeObjectURL(u));
        return null;
      }
      const item = items[i];
      onProgress?.(i, items.length, item);

      const { blob, width, height } = await convertImageToBlob(
        item.src,
        format,
        quality / 100,
        maxDim > 0 ? maxDim : undefined
      );

      if (isCancelled()) {
        createdUrls.forEach((u) => URL.revokeObjectURL(u));
        return null;
      }

      const outUrl = URL.createObjectURL(blob);
      createdUrls.push(outUrl);

      updated.push({
        ...item,
        outBlob: blob,
        outUrl,
        outName: buildOptimizedFilename(item.name, format, i + 1),
        outW: width,
        outH: height,
        outSize: blob.size,
      });
    }

    if (isCancelled()) {
      createdUrls.forEach((u) => URL.revokeObjectURL(u));
      return null;
    }

    // Libère les anciennes outUrls avant d'installer les nouvelles
    items.forEach((old) => {
      if (old.outUrl) URL.revokeObjectURL(old.outUrl);
    });

    return updated;
  } catch (err) {
    createdUrls.forEach((u) => URL.revokeObjectURL(u));
    throw err;
  }
}

export async function buildOptimizedZipBlob(items: ReadonlyArray<OptimizerItem>): Promise<Blob> {
  const zip = new JSZip();
  const usedNames = new Set<string>();

  for (const item of items) {
    if (!item.outBlob || !item.outName) continue;
    const fname = deduplicateFilename(item.outName, usedNames);
    usedNames.add(fname);
    zip.file(fname, item.outBlob);
  }

  return zip.generateAsync({ type: 'blob', compression: 'STORE' });
}

export function buildOptimizedFiles(
  items: ReadonlyArray<OptimizerItem>,
  fallbackFormat: OutputFormat
): File[] {
  const files: File[] = [];
  for (const item of items) {
    if (!item.outBlob || !item.outName) continue;
    files.push(
      new File([item.outBlob], item.outName, {
        type: item.outBlob.type || fallbackFormat,
      })
    );
  }
  return files;
}

export function buildOptimizedComicPages(items: ReadonlyArray<OptimizerItem>): ComicPage[] {
  const pages: ComicPage[] = [];
  for (const item of items) {
    if (!item.outBlob || !item.outName) continue;
    pages.push({
      id: createUid('optstudio'),
      src: URL.createObjectURL(item.outBlob),
      name: item.outName,
      w: item.outW ?? item.origW,
      h: item.outH ?? item.origH,
      size: item.outBlob.size,
      file: item.outBlob,
      isObjectUrl: true,
    });
  }
  return pages;
}
