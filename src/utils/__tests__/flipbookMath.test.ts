import { describe, expect, it } from 'vitest';
import type { ComicPage } from '../../types';
import {
  buildBookSlots,
  clampZoomScale,
  computeBookDimensions,
  getBookStateClass,
  getPageRatio,
  getSheetZIndex,
  getSpreadDescriptor,
  getZoomImageSources,
  isSpacerSlot,
  sheetToSingleIndex,
  singleToSheetIndex,
} from '../flipbookMath';

function makePages(count: number, w = 800, h = 1200): ComicPage[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p-${i}`,
    src: `blob:page-${i}`,
    name: `page-${i + 1}.jpg`,
    w,
    h,
  }));
}

describe('getPageRatio', () => {
  it('returns the ratio of the first page when dimensions are positive', () => {
    expect(getPageRatio(makePages(2, 600, 800))).toBeCloseTo(0.75);
  });

  it('falls back to 2/3 when pages are empty or have non-positive dimensions', () => {
    expect(getPageRatio([])).toBeCloseTo(2 / 3);
    expect(getPageRatio(makePages(1, 0, 1200))).toBeCloseTo(2 / 3);
    expect(getPageRatio(makePages(1, 800, 0))).toBeCloseTo(2 / 3);
  });
});

describe('buildBookSlots', () => {
  it('returns empty array for 0 pages', () => {
    expect(buildBookSlots([])).toEqual([]);
  });

  it('appends spacer-end for a single page', () => {
    const pages = makePages(1);
    const slots = buildBookSlots(pages);
    expect(slots).toHaveLength(2);
    expect(slots[0]).toEqual(pages[0]);
    expect(slots[1]).toEqual({ spacer: true, id: 'spacer-end' });
    expect(isSpacerSlot(slots[0])).toBe(false);
    expect(isSpacerSlot(slots[1])).toBe(true);
  });

  it('keeps even page counts unchanged without mutating input', () => {
    const pages = makePages(4);
    const slots = buildBookSlots(pages);
    expect(slots).toEqual(pages);
    expect(slots).not.toBe(pages);
  });

  it('inserts spacer-inner before the last page for odd counts >= 3', () => {
    const pages = makePages(5);
    const slots = buildBookSlots(pages);
    expect(slots).toHaveLength(6);
    expect(slots.slice(0, 4)).toEqual(pages.slice(0, 4));
    expect(slots[4]).toEqual({ spacer: true, id: 'spacer-inner' });
    expect(slots[5]).toEqual(pages[4]);
  });
});

describe('computeBookDimensions', () => {
  it('constrains by height when available aspect ratio is wider than spread', () => {
    // pageRatio = 0.5 => spread ratio = 1.0; avail 800x500 => 500x500
    expect(computeBookDimensions(800, 500, 0.5)).toEqual({ width: 500, height: 500 });
  });

  it('constrains by width when available aspect ratio is narrower than spread', () => {
    // pageRatio = 0.75 => spread ratio = 1.5; avail 600x600 => 600x400
    expect(computeBookDimensions(600, 600, 0.75)).toEqual({ width: 600, height: 400 });
  });

  it('floors fractional dimensions and guards non-positive inputs', () => {
    expect(computeBookDimensions(500, 400, 2 / 3)).toEqual({ width: 500, height: 375 });
    expect(computeBookDimensions(0, 400, 2 / 3)).toEqual({ width: 0, height: 0 });
    expect(computeBookDimensions(500, -10, 2 / 3)).toEqual({ width: 0, height: 0 });
    expect(computeBookDimensions(500, 400, 0)).toEqual({ width: 0, height: 0 });
  });
});

describe('spread and mode index helpers', () => {
  it('converts sheet index to single-page index', () => {
    expect(sheetToSingleIndex(0, 6)).toBe(0);
    expect(sheetToSingleIndex(1, 6)).toBe(1);
    expect(sheetToSingleIndex(2, 6)).toBe(3);
    expect(sheetToSingleIndex(3, 6)).toBe(5);
    expect(sheetToSingleIndex(99, 6)).toBe(5);
    expect(sheetToSingleIndex(0, 0)).toBe(0);
  });

  it('converts single-page index to sheet index', () => {
    expect(singleToSheetIndex(0, 3)).toBe(0);
    expect(singleToSheetIndex(1, 3)).toBe(1);
    expect(singleToSheetIndex(2, 3)).toBe(1);
    expect(singleToSheetIndex(3, 3)).toBe(2);
    expect(singleToSheetIndex(5, 3)).toBe(3);
    expect(singleToSheetIndex(99, 3)).toBe(3);
    expect(singleToSheetIndex(0, 0)).toBe(0);
  });

  it('computes book state class and sheet z-index', () => {
    expect(getBookStateClass(0, 3)).toBe('closed-front');
    expect(getBookStateClass(1, 3)).toBe('open');
    expect(getBookStateClass(3, 3)).toBe('closed-back');

    expect(getSheetZIndex(1, 1, 4, 1)).toBe(24);
    expect(getSheetZIndex(0, 2, 4, -1)).toBe(1);
    expect(getSheetZIndex(1, 2, 4, -1)).toBe(2);
    expect(getSheetZIndex(2, 2, 4, -1)).toBe(2);
    expect(getSheetZIndex(3, 2, 4, -1)).toBe(1);
  });

  it('describes cover, back-cover, double spread, and single-page spread before spacer', () => {
    const slots = buildBookSlots(makePages(5)); // 6 slots => 3 sheets, slot[4] is spacer
    expect(getSpreadDescriptor(0, 3, slots)).toEqual({ kind: 'cover' });
    expect(getSpreadDescriptor(1, 3, slots)).toEqual({ kind: 'spread', first: 1, second: 2 });
    expect(getSpreadDescriptor(2, 3, slots)).toEqual({ kind: 'single-page', page: 3 });
    expect(getSpreadDescriptor(3, 3, slots)).toEqual({ kind: 'back-cover' });
  });
});

describe('zoom helpers', () => {
  it('clamps zoom scale cleanly with floating-point rounding', () => {
    expect(clampZoomScale(1, -0.25)).toBe(1);
    expect(clampZoomScale(1, 0.2)).toBe(1.2);
    expect(clampZoomScale(2.8, 0.5)).toBe(3);
  });

  it('returns correct zoom images for single mode, covers, LTR/RTL spreads, and spacers', () => {
    const pages = makePages(5);
    const bookPages = buildBookSlots(pages);
    const totalSheets = bookPages.length / 2;

    expect(
      getZoomImageSources({
        pages: [],
        bookPages: [],
        singleMode: false,
        currentSingle: 0,
        currentSheet: 0,
        totalSheets: 0,
        rtl: false,
      })
    ).toEqual([]);

    // Single mode
    expect(
      getZoomImageSources({
        pages,
        bookPages,
        singleMode: true,
        currentSingle: 2,
        currentSheet: 0,
        totalSheets,
        rtl: false,
      })
    ).toEqual(['blob:page-2']);

    // Cover & back cover
    expect(
      getZoomImageSources({
        pages,
        bookPages,
        singleMode: false,
        currentSingle: 0,
        currentSheet: 0,
        totalSheets,
        rtl: false,
      })
    ).toEqual(['blob:page-0']);

    expect(
      getZoomImageSources({
        pages,
        bookPages,
        singleMode: false,
        currentSingle: 0,
        currentSheet: totalSheets,
        totalSheets,
        rtl: false,
      })
    ).toEqual(['blob:page-4']);

    // Open spread LTR vs RTL
    expect(
      getZoomImageSources({
        pages,
        bookPages,
        singleMode: false,
        currentSingle: 0,
        currentSheet: 1,
        totalSheets,
        rtl: false,
      })
    ).toEqual(['blob:page-1', 'blob:page-2']);

    expect(
      getZoomImageSources({
        pages,
        bookPages,
        singleMode: false,
        currentSingle: 0,
        currentSheet: 1,
        totalSheets,
        rtl: true,
      })
    ).toEqual(['blob:page-2', 'blob:page-1']);

    // Spread containing spacer-inner skips spacer
    expect(
      getZoomImageSources({
        pages,
        bookPages,
        singleMode: false,
        currentSingle: 0,
        currentSheet: 2,
        totalSheets,
        rtl: false,
      })
    ).toEqual(['blob:page-3']);
  });
});
