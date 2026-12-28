import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export { pdfjsLib };

export interface RenderedPdfPage {
  pageNumber: number;
  blob: Blob;
  url: string;
  width: number;
  height: number;
  name: string;
}

export async function loadPdfDocument(file: File | ArrayBuffer): Promise<pdfjsLib.PDFDocumentProxy> {
  const buffer = file instanceof File ? await file.arrayBuffer() : file;
  const data = new Uint8Array(buffer);
  const loadingTask = pdfjsLib.getDocument({ data });
  return loadingTask.promise;
}

export async function closePdfDocument(pdf: pdfjsLib.PDFDocumentProxy): Promise<void> {
  const maybeDestroy = (pdf as unknown as { destroy?: () => Promise<void> }).destroy;
  if (typeof maybeDestroy === 'function') {
    await maybeDestroy.call(pdf);
  } else {
    await pdf.cleanup();
  }
}

export function pdfBytesToBlob(bytes: Uint8Array): Blob {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy.buffer], { type: 'application/pdf' });
}

export async function renderPdfPageToBlob(
  pdf: pdfjsLib.PDFDocumentProxy,
  pageNumber: number,
  options: {
    scale?: number;
    mimeType?: 'image/png' | 'image/jpeg' | 'image/webp';
    quality?: number;
    maxWidth?: number;
  } = {}
): Promise<{ blob: Blob; width: number; height: number }> {
  const { scale = 1.5, mimeType = 'image/jpeg', quality = 0.9, maxWidth } = options;
  const page = await pdf.getPage(pageNumber);

  let effectiveScale = scale;
  if (maxWidth) {
    const baseVp = page.getViewport({ scale: 1 });
    if (baseVp.width > 0) {
      effectiveScale = Math.min(scale, maxWidth / baseVp.width);
    }
  }

  const viewport = page.getViewport({ scale: effectiveScale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Impossible de créer le contexte 2D pour le rendu PDF.');
  }

  // White background for JPEG/WebP exports so transparent PDFs don't turn black
  if (mimeType !== 'image/png') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  await page.render({
    canvas,
    canvasContext: ctx,
    viewport,
  }).promise;

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error(`Échec de l'encodage de la page ${pageNumber}.`));
      },
      mimeType,
      mimeType === 'image/png' ? undefined : quality
    );
  });

  // Free canvas and PDF.js page memory immediately
  canvas.width = 0;
  canvas.height = 0;
  page.cleanup();

  return { blob, width: Math.round(viewport.width), height: Math.round(viewport.height) };
}

/**
 * Parse une plage de pages de type "1-3, 5, 8-10" en numéros de page triés et uniques (1-indexés).
 */
export function parsePageRange(input: string, maxPages: number): number[] {
  const trimmed = input.trim();
  if (!trimmed) {
    return Array.from({ length: maxPages }, (_, i) => i + 1);
  }
  const set = new Set<number>();
  const parts = trimmed.split(/[,;]+/).slice(0, 500);
  for (const part of parts) {
    const token = part.trim();
    if (!token) continue;
    const rangeMatch = token.match(/^(\d+)\s*-\s*(\d+)$/);
    if (rangeMatch) {
      let start = Number(rangeMatch[1]);
      let end = Number(rangeMatch[2]);
      if (start > end) [start, end] = [end, start];
      for (let p = Math.max(1, start); p <= Math.min(maxPages, end); p++) {
        set.add(p);
      }
    } else if (/^\d+$/.test(token)) {
      const p = Number(token);
      if (p >= 1 && p <= maxPages) set.add(p);
    }
  }
  return Array.from(set).sort((a, b) => a - b);
}
