import { describe, expect, it } from 'vitest';
import {
  computePixelBufferDiff,
  computePixelDiffDimensions,
  DEFAULT_DIFF_THRESHOLD,
} from '../pixelDiff';

describe('computePixelDiffDimensions', () => {
  it('keeps dimensions when within maxWidth', () => {
    expect(computePixelDiffDimensions(800, 600, 640, 480, 960)).toEqual({
      width: 800,
      height: 600,
    });
  });

  it('scales down proportionally when wider than maxWidth', () => {
    expect(computePixelDiffDimensions(1920, 1080, 1200, 900, 960)).toEqual({
      width: 960,
      height: 540,
    });
  });

  it('enforces a minimum size of 1x1', () => {
    expect(computePixelDiffDimensions(0, 0, 0, 0, 960)).toEqual({
      width: 1,
      height: 1,
    });
  });
});

describe('computePixelBufferDiff', () => {
  it('returns 0% for identical pixel buffers and outputs dimmed grayscale RGBA', () => {
    const bufA = new Uint8ClampedArray([
      100, 150, 200, 255,
      0, 0, 0, 255,
    ]);
    const bufB = new Uint8ClampedArray(bufA);

    const res = computePixelBufferDiff(bufA, bufB);

    expect(res.changedPixels).toBe(0);
    expect(res.totalPixels).toBe(2);
    expect(res.percent).toBe(0);
    expect(res.output.length).toBe(8);

    // Pixel 0: luma = round((100*0.3 + 150*0.59 + 200*0.11)*0.45 + 140) = round(140.5*0.45 + 140) = 203
    expect(Array.from(res.output.slice(0, 4))).toEqual([203, 203, 203, 255]);
    // Pixel 1: luma = round(0*0.45 + 140) = 140
    expect(Array.from(res.output.slice(4, 8))).toEqual([140, 140, 140, 255]);
  });

  it('computes exact percentage and coral-magenta RGBA for differing pixels', () => {
    // 4 pixels: 1 changed (index 1), 3 identical
    const bufA = new Uint8ClampedArray([
      10, 10, 10, 255,
      0, 0, 0, 255,
      255, 255, 255, 255,
      50, 50, 50, 255,
    ]);
    const bufB = new Uint8ClampedArray([
      10, 10, 10, 255,
      200, 200, 200, 255,
      255, 255, 255, 255,
      50, 50, 50, 255,
    ]);

    const res = computePixelBufferDiff(bufA, bufB);

    expect(res.changedPixels).toBe(1);
    expect(res.totalPixels).toBe(4);
    expect(res.percent).toBe(25);
    // Changed pixel highlighted in coral-magenta (244, 45, 92, 255)
    expect(Array.from(res.output.slice(4, 8))).toEqual([244, 45, 92, 255]);
  });

  it('respects the threshold boundary strictly (delta > threshold)', () => {
    // Delta exactly equal to threshold (24) should NOT count as changed
    const bufA = new Uint8ClampedArray([100, 100, 100, 255, 100, 100, 100, 255]);
    const bufB = new Uint8ClampedArray([
      100 + DEFAULT_DIFF_THRESHOLD,
      100 + DEFAULT_DIFF_THRESHOLD,
      100 + DEFAULT_DIFF_THRESHOLD,
      255,
      100 + DEFAULT_DIFF_THRESHOLD + 1,
      100 + DEFAULT_DIFF_THRESHOLD + 1,
      100 + DEFAULT_DIFF_THRESHOLD + 1,
      255,
    ]);

    const res = computePixelBufferDiff(bufA, bufB, DEFAULT_DIFF_THRESHOLD);

    expect(res.changedPixels).toBe(1);
    expect(res.percent).toBe(50);
    // Pixel 0 unchanged (grayscale), pixel 1 changed (magenta)
    expect(res.output[0]).toBe(res.output[1]);
    expect(res.output[1]).toBe(res.output[2]);
    expect(Array.from(res.output.slice(4, 8))).toEqual([244, 45, 92, 255]);
  });

  it('handles empty buffers safely without NaN', () => {
    const res = computePixelBufferDiff(new Uint8ClampedArray(0), new Uint8ClampedArray(0));
    expect(res.changedPixels).toBe(0);
    expect(res.totalPixels).toBe(0);
    expect(res.percent).toBe(0);
    expect(res.output.length).toBe(0);
  });
});
