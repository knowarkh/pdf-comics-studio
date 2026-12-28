import { describe, expect, it } from 'vitest';
import { parsePageRange } from '../pageRange';

describe('parsePageRange', () => {
  it('returns all pages when input is empty', () => {
    expect(parsePageRange('', 4)).toEqual([1, 2, 3, 4]);
    expect(parsePageRange('   ', 0)).toEqual([]);
  });

  it('parses mixed single pages, ranges, semicolons and reversed ranges', () => {
    expect(parsePageRange('1-3, 5; 10-8', 12)).toEqual([1, 2, 3, 5, 8, 9, 10]);
  });

  it('clamps out-of-bounds values and deduplicates', () => {
    expect(parsePageRange('0, 2, 2-5, 99', 4)).toEqual([2, 3, 4]);
  });

  it('ignores malformed tokens gracefully', () => {
    expect(parsePageRange('abc, 2, -3, 4-', 5)).toEqual([2]);
  });
});
