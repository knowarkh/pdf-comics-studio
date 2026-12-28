import { describe, expect, it } from 'vitest';
import {
  COLOR_MAP,
  computeFolioPdfCoordinates,
  computeFolioSvgPosition,
  computeLogicalPageNumber,
  computeTotalDisplay,
  computeWatermarkTilePositions,
  formatFolio,
  hexToRgb,
  mmToPt,
  resolveNumberPosition,
  toWinAnsiSafe,
} from '../pdfStampEngine';

describe('pdfStampEngine', () => {
  describe('hexToRgb', () => {
    it('converts 6-digit hex strings with or without leading #', () => {
      expect(hexToRgb('#ffffff')).toEqual([1, 1, 1]);
      expect(hexToRgb('000000')).toEqual([0, 0, 0]);
      const [r, g, b] = hexToRgb('#ff8000');
      expect(r).toBeCloseTo(1, 5);
      expect(g).toBeCloseTo(128 / 255, 5);
      expect(b).toBeCloseTo(0, 5);
    });

    it('converts 3-digit shorthand hex strings', () => {
      expect(hexToRgb('#f0f')).toEqual([1, 0, 1]);
      expect(hexToRgb('0f0')).toEqual([0, 1, 0]);
    });

    it('falls back to black for invalid hex inputs', () => {
      expect(hexToRgb('')).toEqual([0, 0, 0]);
      expect(hexToRgb('#zzzzzz')).toEqual([0, 0, 0]);
      expect(hexToRgb('#12345')).toEqual([0, 0, 0]);
    });

    it('matches COLOR_MAP swatch rgb values within rounding tolerance', () => {
      for (const swatch of Object.values(COLOR_MAP)) {
        const [r, g, b] = hexToRgb(swatch.hex);
        expect(r).toBeCloseTo(swatch.rgb[0], 2);
        expect(g).toBeCloseTo(swatch.rgb[1], 2);
        expect(b).toBeCloseTo(swatch.rgb[2], 2);
      }
    });
  });

  describe('toWinAnsiSafe', () => {
    it('normalizes typography punctuation and strips unsupported characters', () => {
      expect(toWinAnsiSafe('«\u00A0Brouillon\u202F—\u2009l’essai…\u00A0»')).toBe(
        '" Brouillon - l\'essai... "'
      );
      expect(toWinAnsiSafe('Spécimen 📄 #1')).toBe('Spécimen  #1');
    });
  });

  describe('formatFolio', () => {
    it('formats all supported folio styles', () => {
      expect(formatFolio('n', 3, 24)).toBe('3');
      expect(formatFolio('n-total', 3, 24)).toBe('3 / 24');
      expect(formatFolio('page-n', 3, 24)).toBe('Page 3');
      expect(formatFolio('page-n-total', 3, 24)).toBe('Page 3 / 24');
      expect(formatFolio('dash-n', 3, 24)).toBe('- 3 -');
    });
  });

  describe('page numbering helpers', () => {
    it('computes total display count with and without cover skipping', () => {
      expect(computeTotalDisplay(10, 1, false)).toBe(10);
      expect(computeTotalDisplay(10, 1, true)).toBe(9);
      expect(computeTotalDisplay(10, 5, true)).toBe(13);
      expect(computeTotalDisplay(1, 1, true)).toBe(1);
    });

    it('computes logical page numbers accurately', () => {
      expect(computeLogicalPageNumber(1, 1, false)).toBe(1);
      expect(computeLogicalPageNumber(2, 1, true)).toBe(1);
      expect(computeLogicalPageNumber(4, 10, true)).toBe(12);
    });

    it('converts millimeters to PDF points', () => {
      expect(mmToPt(25.4)).toBeCloseTo(72, 5);
      expect(mmToPt(12)).toBeCloseTo((12 / 25.4) * 72, 5);
    });
  });

  describe('position helpers', () => {
    it('resolves bottom-mirror for odd (recto/right) and even (verso/left) pages', () => {
      expect(resolveNumberPosition('bottom-mirror', 1)).toBe('bottom-right');
      expect(resolveNumberPosition('bottom-mirror', 2)).toBe('bottom-left');
      expect(resolveNumberPosition('bottom-mirror', 3)).toBe('bottom-right');
      expect(resolveNumberPosition('top-center', 2)).toBe('top-center');
    });

    it('computes PDF folio coordinates for all anchors', () => {
      const base = {
        pageWidthPt: 595,
        pageHeightPt: 842,
        labelWidthPt: 35,
        fontSizePt: 11,
        marginPt: 34,
      };

      expect(computeFolioPdfCoordinates({ ...base, position: 'bottom-left' })).toEqual({
        x: 34,
        y: 34,
      });
      expect(computeFolioPdfCoordinates({ ...base, position: 'bottom-center' })).toEqual({
        x: 280,
        y: 34,
      });
      expect(computeFolioPdfCoordinates({ ...base, position: 'bottom-right' })).toEqual({
        x: 526,
        y: 34,
      });
      expect(computeFolioPdfCoordinates({ ...base, position: 'top-center' })).toEqual({
        x: 280,
        y: 797,
      });
    });

    it('computes SVG preview coordinates and textAnchor', () => {
      const base = {
        pageWidthPt: 595,
        pageHeightPt: 842,
        fontSizePt: 12,
        marginPt: 30,
      };

      expect(computeFolioSvgPosition({ ...base, position: 'bottom-left' })).toEqual({
        x: 30,
        y: 812,
        textAnchor: 'start',
      });
      expect(computeFolioSvgPosition({ ...base, position: 'top-right' })).toEqual({
        x: 565,
        y: 42,
        textAnchor: 'end',
      });
      expect(computeFolioSvgPosition({ ...base, position: 'bottom-center' })).toEqual({
        x: 297.5,
        y: 812,
        textAnchor: 'middle',
      });
    });

    it('generates tiled watermark grid positions', () => {
      const { tileSize, nodes } = computeWatermarkTilePositions({
        pageWidthPt: 595,
        pageHeightPt: 842,
        textLength: 5,
        watermarkSize: 54,
      });

      expect(tileSize).toBe(28);
      expect(nodes.length).toBeGreaterThan(0);
      expect(nodes[0].x).toBeGreaterThan(0);
      expect(nodes[0].y).toBeGreaterThan(0);
    });
  });
});
