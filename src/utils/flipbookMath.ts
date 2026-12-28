import type { ComicPage } from '../types';

export type BookSlot = ComicPage | { spacer: true; id: string };

export interface BookDimensions {
  width: number;
  height: number;
}

export type BookStateClass = 'closed-front' | 'closed-back' | 'open';

export type SpreadDescriptor =
  | { kind: 'cover' }
  | { kind: 'back-cover' }
  | { kind: 'single-page'; page: number }
  | { kind: 'spread'; first: number; second: number };

export function isSpacerSlot(
  slot: BookSlot | undefined
): slot is { spacer: true; id: string } {
  return Boolean(slot && 'spacer' in slot);
}

export function getPageRatio(pages: readonly ComicPage[]): number {
  if (pages[0] && pages[0].w > 0 && pages[0].h > 0) {
    return pages[0].w / pages[0].h;
  }
  return 2 / 3;
}

export function buildBookSlots(pages: readonly ComicPage[]): BookSlot[] {
  if (pages.length === 0) return [];
  const arr: BookSlot[] = [...pages];
  if (arr.length >= 3 && arr.length % 2 === 1) {
    arr.splice(arr.length - 1, 0, { spacer: true, id: 'spacer-inner' });
  } else if (arr.length === 1) {
    arr.push({ spacer: true, id: 'spacer-end' });
  }
  return arr;
}

export function computeBookDimensions(
  availW: number,
  availH: number,
  pageRatio: number
): BookDimensions {
  if (availW <= 0 || availH <= 0 || pageRatio <= 0) {
    return { width: 0, height: 0 };
  }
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
  return { width: Math.floor(w), height: Math.floor(h) };
}

export function sheetToSingleIndex(currentSheet: number, totalPages: number): number {
  if (totalPages <= 0) return 0;
  return Math.min(totalPages - 1, currentSheet <= 0 ? 0 : currentSheet * 2 - 1);
}

export function singleToSheetIndex(currentSingle: number, totalSheets: number): number {
  if (totalSheets <= 0) return 0;
  return Math.min(totalSheets, Math.max(0, Math.ceil(currentSingle / 2)));
}

export function clampZoomScale(scale: number, delta: number, min = 1, max = 3): number {
  return Math.min(max, Math.max(min, Number((scale + delta).toFixed(2))));
}

export function getBookStateClass(
  currentSheet: number,
  totalSheets: number
): BookStateClass {
  if (currentSheet === 0) return 'closed-front';
  if (currentSheet === totalSheets) return 'closed-back';
  return 'open';
}

export function getSheetZIndex(
  sheetIndex: number,
  currentSheet: number,
  totalSheets: number,
  movingSheet: number
): number {
  if (sheetIndex === movingSheet) return totalSheets + 20;
  if (sheetIndex < currentSheet) return sheetIndex + 1;
  return totalSheets - sheetIndex;
}

export function getSpreadDescriptor(
  currentSheet: number,
  totalSheets: number,
  bookPages: readonly BookSlot[]
): SpreadDescriptor {
  if (currentSheet <= 0) return { kind: 'cover' };
  if (currentSheet >= totalSheets) return { kind: 'back-cover' };
  const p1 = currentSheet * 2 - 1;
  const p2 = currentSheet * 2;
  if (isSpacerSlot(bookPages[p2])) {
    return { kind: 'single-page', page: p1 };
  }
  return { kind: 'spread', first: p1, second: p2 };
}

export interface ZoomImageSourcesParams {
  pages: readonly ComicPage[];
  bookPages: readonly BookSlot[];
  singleMode: boolean;
  currentSingle: number;
  currentSheet: number;
  totalSheets: number;
  rtl: boolean;
}

export function getZoomImageSources({
  pages,
  bookPages,
  singleMode,
  currentSingle,
  currentSheet,
  totalSheets,
  rtl,
}: ZoomImageSourcesParams): string[] {
  if (!pages.length) return [];
  if (singleMode) {
    const page = pages[currentSingle];
    return page ? [page.src] : [];
  }
  if (currentSheet === 0) {
    const first = bookPages[0];
    return first && !isSpacerSlot(first) ? [first.src] : [];
  }
  if (currentSheet === totalSheets) {
    const last = bookPages[bookPages.length - 1];
    return last && !isSpacerSlot(last) ? [last.src] : [];
  }
  const a = bookPages[currentSheet * 2 - 1];
  const b = bookPages[currentSheet * 2];
  const list: string[] = [];
  if (rtl) {
    if (b && !isSpacerSlot(b)) list.push(b.src);
    if (a && !isSpacerSlot(a)) list.push(a.src);
  } else {
    if (a && !isSpacerSlot(a)) list.push(a.src);
    if (b && !isSpacerSlot(b)) list.push(b.src);
  }
  return list;
}
