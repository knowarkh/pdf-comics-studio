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

export { parsePageRange } from './pageRange';
