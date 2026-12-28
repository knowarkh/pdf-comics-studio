import { describe, expect, it } from 'vitest';
import {
  formatBytes,
  getRoleLabel,
  isCbzFile,
  isImageFile,
  isPdfFile,
  naturalCompare,
  sanitizeFilename,
  slugifyFilename,
} from '../fileHelpers';

describe('fileHelpers', () => {
  it('formats byte sizes cleanly', () => {
    expect(formatBytes(0)).toBe('0 o');
    expect(formatBytes(-5)).toBe('0 o');
    expect(formatBytes(512)).toBe('512 o');
    expect(formatBytes(2048)).toBe('2.0 Ko');
    expect(formatBytes(2 * 1024 * 1024)).toBe('2.00 Mo');
  });

  it('slugifies accented titles and handles fallbacks', () => {
    expect(slugifyFilename("L'Atelier BD — Édition #1")).toBe('l-atelier-bd-edition-1');
    expect(slugifyFilename('!!!', 'fallback')).toBe('fallback');
  });

  it('sorts filenames in natural numeric order', () => {
    const names = ['page-10.png', 'page-2.png', 'page-1.png'];
    expect([...names].sort(naturalCompare)).toEqual(['page-1.png', 'page-2.png', 'page-10.png']);
  });

  it('sanitizes filenames against traversal, control chars, and leading dots', () => {
    expect(sanitizeFilename('../../etc/passwd')).toBe('passwd');
    expect(sanitizeFilename('..\\..\\secret<file>.png')).toBe('secretfile.png');
    expect(sanitizeFilename('...hidden\u0000name.jpg')).toBe('hiddenname.jpg');
    expect(sanitizeFilename('...', 'defaut')).toBe('defaut');
  });

  it('blocks SVG files in isImageFile while accepting safe raster formats', () => {
    const svg = new File(['<svg></svg>'], 'vector.svg', { type: 'image/svg+xml' });
    const png = new File([''], 'planche.png', { type: 'image/png' });
    const webp = new File([''], 'planche.webp', { type: '' });

    expect(isImageFile(svg)).toBe(false);
    expect(isImageFile(png)).toBe(true);
    expect(isImageFile(webp)).toBe(true);
  });

  it('detects PDF and CBZ files by mime or extension', () => {
    expect(isPdfFile(new File([''], 'doc.pdf', { type: 'application/pdf' }))).toBe(true);
    expect(isPdfFile(new File([''], 'doc.PDF', { type: '' }))).toBe(true);
    expect(isPdfFile(new File([''], 'doc.txt', { type: 'text/plain' }))).toBe(false);

    expect(isCbzFile(new File([''], 'tome1.cbz', { type: '' }))).toBe(true);
    expect(isCbzFile(new File([''], 'tome1.zip', { type: 'application/zip' }))).toBe(false);
  });

  it('computes comic page role labels', () => {
    expect(getRoleLabel(0, 8)).toBe('Couverture');
    expect(getRoleLabel(1, 8)).toBe('Page 1');
    expect(getRoleLabel(7, 8)).toBe('4e de couv.');
    expect(getRoleLabel(1, 2)).toBe('Page 1');
  });
});
