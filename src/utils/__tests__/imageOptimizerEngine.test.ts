import { describe, expect, it } from 'vitest';
import {
  buildOptimizedFilename,
  computeBatchTotals,
  computeSavingsPercent,
  computeScaledDimensions,
  deduplicateFilename,
  extensionForFormat,
  resolveEffectiveMaxDim,
} from '../imageOptimizerEngine';

describe('extensionForFormat', () => {
  it('maps MIME types to expected file extensions', () => {
    expect(extensionForFormat('image/webp')).toBe('webp');
    expect(extensionForFormat('image/jpeg')).toBe('jpg');
    expect(extensionForFormat('image/png')).toBe('png');
  });
});

describe('resolveEffectiveMaxDim', () => {
  it('returns numeric preset values or 0 for original size', () => {
    expect(resolveEffectiveMaxDim('0', 1600)).toBe(0);
    expect(resolveEffectiveMaxDim('1920', 1600)).toBe(1920);
    expect(resolveEffectiveMaxDim('1400', 500)).toBe(1400);
  });

  it('clamps custom maxDim to at least 64 and defaults to 1600 when falsy', () => {
    expect(resolveEffectiveMaxDim('custom', 2000)).toBe(2000);
    expect(resolveEffectiveMaxDim('custom', 20)).toBe(64);
    expect(resolveEffectiveMaxDim('custom', 0)).toBe(1600);
  });
});

describe('computeScaledDimensions', () => {
  it('keeps original dimensions when maxDim is 0 or larger than image', () => {
    expect(computeScaledDimensions(1200, 800, 0)).toEqual({ width: 1200, height: 800 });
    expect(computeScaledDimensions(1200, 800, 1920)).toEqual({ width: 1200, height: 800 });
  });

  it('scales down landscape and portrait images proportionally', () => {
    expect(computeScaledDimensions(3000, 1500, 1500)).toEqual({ width: 1500, height: 750 });
    expect(computeScaledDimensions(1000, 2000, 1000)).toEqual({ width: 500, height: 1000 });
  });

  it('clamps very narrow dimensions to at least 1px', () => {
    expect(computeScaledDimensions(10000, 1, 100)).toEqual({ width: 100, height: 1 });
  });
});

describe('buildOptimizedFilename', () => {
  it('replaces extension with target format extension', () => {
    expect(buildOptimizedFilename('planche-01.png', 'image/webp', 1)).toBe('planche-01.webp');
    expect(buildOptimizedFilename('photo.final.jpeg', 'image/png', 2)).toBe('photo.final.png');
    expect(buildOptimizedFilename('cover', 'image/jpeg', 3)).toBe('cover.jpg');
  });

  it('sanitizes unsafe path characters and falls back cleanly', () => {
    expect(buildOptimizedFilename('../folder/bad:name?.png', 'image/webp', 4)).toBe('badname.webp');
    expect(buildOptimizedFilename('...', 'image/jpeg', 5)).toBe('image-5.jpg');
  });
});

describe('deduplicateFilename', () => {
  it('returns the original name if unused, or appends incrementing counters', () => {
    const used = new Set<string>();
    const first = deduplicateFilename('page.webp', used);
    used.add(first);
    const second = deduplicateFilename('page.webp', used);
    used.add(second);
    const third = deduplicateFilename('page.webp', used);

    expect(first).toBe('page.webp');
    expect(second).toBe('page-2.webp');
    expect(third).toBe('page-3.webp');
  });
});

describe('computeSavingsPercent & computeBatchTotals', () => {
  it('computes positive savings, size increases, and zero-byte safely', () => {
    expect(computeSavingsPercent(1000, 250)).toBe(75);
    expect(computeSavingsPercent(1000, 1200)).toBe(-20);
    expect(computeSavingsPercent(0, 100)).toBe(0);
  });

  it('aggregates batch totals and falls back to origSize when outSize is missing', () => {
    const totals = computeBatchTotals([
      { origSize: 1000, outSize: 400 },
      { origSize: 1000, outSize: undefined },
    ]);
    expect(totals).toEqual({ totalOrig: 2000, totalOut: 1400, savedPct: 30 });
  });
});
