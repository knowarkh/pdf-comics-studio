import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import { parsePageRange } from './pageRange';

export type NumberFormat = 'n' | 'n-total' | 'page-n' | 'page-n-total' | 'dash-n';

export type NumberPosition =
  | 'bottom-center'
  | 'bottom-right'
  | 'bottom-left'
  | 'bottom-mirror'
  | 'top-center'
  | 'top-right'
  | 'top-left';

export type ResolvedNumberPosition = Exclude<NumberPosition, 'bottom-mirror'>;

export type WatermarkLayout = 'center' | 'tiled';

export type ColorKey = 'ink' | 'muted' | 'red' | 'blue' | 'amber' | 'white';

export interface ColorSwatch {
  label: string;
  labelEn: string;
  hex: string;
  rgb: [number, number, number];
}

export interface StampPdfOptions {
  enableNumbering: boolean;
  numberFormat: NumberFormat;
  numberPosition: NumberPosition;
  startNumber: number;
  skipCover: boolean;
  numberFontSize: number;
  numberMarginMm: number;
  numberColor: ColorKey;
  enableWatermark: boolean;
  watermarkText: string;
  watermarkLayout: WatermarkLayout;
  watermarkAngle: number;
  watermarkSize: number;
  watermarkOpacity: number;
  watermarkColor: ColorKey;
  pageRangeInput: string;
  onProgress?: (percent: number) => void;
}

export interface StampPdfResult {
  bytes: Uint8Array;
  processedPageCount: number;
  totalPages: number;
}

export const COLOR_MAP: Record<ColorKey, ColorSwatch> = {
  ink: { label: 'Encre', labelEn: 'Ink', hex: '#1e293b', rgb: [0.118, 0.161, 0.231] },
  muted: { label: 'Gris', labelEn: 'Gray', hex: '#64748b', rgb: [0.392, 0.455, 0.545] },
  red: { label: 'Rouge', labelEn: 'Red', hex: '#dc2626', rgb: [0.863, 0.149, 0.149] },
  blue: { label: 'Bleu', labelEn: 'Blue', hex: '#1d4ed8', rgb: [0.114, 0.306, 0.847] },
  amber: { label: 'Ambre', labelEn: 'Amber', hex: '#b45309', rgb: [0.706, 0.325, 0.035] },
  white: { label: 'Blanc', labelEn: 'White', hex: '#ffffff', rgb: [1, 1, 1] },
};

export const WATERMARK_PRESETS_FR: readonly string[] = [
  'BROUILLON',
  'CONFIDENTIEL',
  'SPÉCIMEN',
  'NE PAS DIFFUSER',
];

export const WATERMARK_PRESETS_EN: readonly string[] = [
  'DRAFT',
  'CONFIDENTIAL',
  'SPECIMEN',
  'DO NOT DISTRIBUTE',
];

/**
 * Convertit une couleur hexadécimale (#RGB ou #RRGGBB) en triplet RGB normalisé [0..1].
 */
export function hexToRgb(hex: string): [number, number, number] {
  const cleaned = hex.trim().replace(/^#/, '');
  let expanded = cleaned;
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    expanded = cleaned
      .split('')
      .map((ch) => ch + ch)
      .join('');
  }
  if (!/^[0-9a-fA-F]{6}$/.test(expanded)) {
    return [0, 0, 0];
  }
  const r = parseInt(expanded.slice(0, 2), 16) / 255;
  const g = parseInt(expanded.slice(2, 4), 16) / 255;
  const b = parseInt(expanded.slice(4, 6), 16) / 255;
  return [r, g, b];
}

/**
 * Convertit des millimètres en points PDF (72 pt / pouce).
 */
export function mmToPt(mm: number): number {
  return (mm / 25.4) * 72;
}

/**
 * Normalise une chaîne pour l'encodage WinAnsi des polices standard PDF (pdf-lib).
 */
export function toWinAnsiSafe(input: string): string {
  return input
    .replace(/[\u00A0\u202F\u2009]/g, ' ')
    .replace(/[’‘]/g, "'")
    .replace(/[“”«»]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/…/g, '...')
    .replace(/œ/g, 'oe')
    .replace(/Œ/g, 'OE')
    .replace(/€/g, 'EUR')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
}

/**
 * Formate le libellé d'un folio selon le modèle choisi.
 */
export function formatFolio(format: NumberFormat, pageNum: number, totalDisplay: number): string {
  switch (format) {
    case 'n':
      return `${pageNum}`;
    case 'n-total':
      return `${pageNum} / ${totalDisplay}`;
    case 'page-n':
      return `Page ${pageNum}`;
    case 'page-n-total':
      return `Page ${pageNum} / ${totalDisplay}`;
    case 'dash-n':
      return `- ${pageNum} -`;
  }
}

/**
 * Calcule le total affiché pour les formats « X / Total ».
 */
export function computeTotalDisplay(
  totalPages: number,
  startNumber: number,
  skipCover: boolean
): number {
  return Math.max(1, startNumber + (skipCover ? Math.max(0, totalPages - 2) : totalPages - 1));
}

/**
 * Calcule le numéro logique d'une page 1-indexée compte tenu du début et de l'option couverture.
 */
export function computeLogicalPageNumber(
  pageNum1Based: number,
  startNumber: number,
  skipCover: boolean
): number {
  return skipCover ? startNumber + (pageNum1Based - 2) : startNumber + (pageNum1Based - 1);
}

/**
 * Résout la position effective du folio (gère le mode miroir recto/verso pour reliure).
 */
export function resolveNumberPosition(
  position: NumberPosition,
  pageNum1Based: number
): ResolvedNumberPosition {
  if (position === 'bottom-mirror') {
    // Pages impaires (recto) à droite, pages paires (verso) à gauche
    return pageNum1Based % 2 === 1 ? 'bottom-right' : 'bottom-left';
  }
  return position;
}

/**
 * Calcule les coordonnées (x, y) en points PDF (origine en bas à gauche) pour un folio.
 */
export function computeFolioPdfCoordinates(params: {
  position: ResolvedNumberPosition;
  pageWidthPt: number;
  pageHeightPt: number;
  labelWidthPt: number;
  fontSizePt: number;
  marginPt: number;
}): { x: number; y: number } {
  const { position, pageWidthPt, pageHeightPt, labelWidthPt, fontSizePt, marginPt } = params;

  let x = (pageWidthPt - labelWidthPt) / 2;
  if (position.endsWith('left')) x = marginPt;
  if (position.endsWith('right')) x = Math.max(marginPt, pageWidthPt - marginPt - labelWidthPt);

  const isTop = position.startsWith('top');
  const y = isTop ? Math.max(marginPt, pageHeightPt - marginPt - fontSizePt) : marginPt;

  return { x, y };
}

/**
 * Calcule les coordonnées SVG (origine en haut à gauche) et l'ancrage texte pour l'aperçu du folio.
 */
export function computeFolioSvgPosition(params: {
  position: ResolvedNumberPosition;
  pageWidthPt: number;
  pageHeightPt: number;
  fontSizePt: number;
  marginPt: number;
}): { x: number; y: number; textAnchor: 'start' | 'middle' | 'end' } {
  const { position, pageWidthPt, pageHeightPt, fontSizePt, marginPt } = params;

  const x = position.endsWith('left')
    ? marginPt
    : position.endsWith('right')
      ? Math.max(marginPt, pageWidthPt - marginPt)
      : pageWidthPt / 2;

  const y = position.startsWith('top')
    ? marginPt + fontSizePt
    : Math.max(fontSizePt, pageHeightPt - marginPt);

  const textAnchor: 'start' | 'middle' | 'end' = position.endsWith('left')
    ? 'start'
    : position.endsWith('right')
      ? 'end'
      : 'middle';

  return { x, y, textAnchor };
}

/**
 * Calcule la grille de tuiles pour l'aperçu SVG d'un filigrane en mosaïque.
 */
export function computeWatermarkTilePositions(params: {
  pageWidthPt: number;
  pageHeightPt: number;
  textLength: number;
  watermarkSize: number;
}): { tileSize: number; nodes: { x: number; y: number; key: string }[] } {
  const { pageWidthPt, pageHeightPt, textLength, watermarkSize } = params;
  const tileSize = Math.max(14, Math.round(watermarkSize * 0.52));
  const stepX = Math.max(150, textLength * tileSize * 0.65 + 80);
  const stepY = Math.max(120, tileSize + 95);
  const nodes: { x: number; y: number; key: string }[] = [];

  for (let y = stepY * 0.45; y < pageHeightPt + stepY * 0.4; y += stepY) {
    for (let x = stepX * 0.35; x < pageWidthPt + stepX * 0.4; x += stepX) {
      nodes.push({ x, y, key: `${Math.round(x)}-${Math.round(y)}` });
    }
  }

  return { tileSize, nodes };
}

/**
 * Applique la numérotation et/ou le filigrane sur un document PDF via pdf-lib.
 */
export async function stampPdfBytes(
  pdfBytes: ArrayBuffer | Uint8Array,
  options: StampPdfOptions
): Promise<StampPdfResult> {
  const {
    enableNumbering,
    numberFormat,
    numberPosition,
    startNumber,
    skipCover,
    numberFontSize,
    numberMarginMm,
    numberColor,
    enableWatermark,
    watermarkText,
    watermarkLayout,
    watermarkAngle,
    watermarkSize,
    watermarkOpacity,
    watermarkColor,
    pageRangeInput,
    onProgress,
  } = options;

  const safeWatermark = toWinAnsiSafe(watermarkText.trim());
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);

  const pages = doc.getPages();
  const totalPages = pages.length;
  const targetSet = new Set(parsePageRange(pageRangeInput, totalPages));

  const marginPt = mmToPt(numberMarginMm);
  const numCol = COLOR_MAP[numberColor].rgb;
  const wmCol = COLOR_MAP[watermarkColor].rgb;
  const totalDisplay = computeTotalDisplay(totalPages, startNumber, skipCover);

  for (let i = 0; i < totalPages; i++) {
    const pageNum1Based = i + 1;
    onProgress?.(10 + ((i + 1) / Math.max(1, totalPages)) * 80);
    if (!targetSet.has(pageNum1Based)) continue;

    const page = pages[i];
    const { width, height } = page.getSize();

    // 1. Filigrane texte
    if (enableWatermark && safeWatermark) {
      const textWidth = fontBold.widthOfTextAtSize(safeWatermark, watermarkSize);
      const rad = (watermarkAngle * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);

      const drawCenteredWatermark = (cx: number, cy: number, size: number) => {
        const tw = fontBold.widthOfTextAtSize(safeWatermark, size);
        const th = fontBold.heightAtSize(size);
        const x = cx - (tw / 2) * cos + (th / 3) * sin;
        const y = cy - (tw / 2) * sin - (th / 3) * cos;
        page.drawText(safeWatermark, {
          x,
          y,
          size,
          font: fontBold,
          color: rgb(wmCol[0], wmCol[1], wmCol[2]),
          opacity: watermarkOpacity,
          rotate: degrees(watermarkAngle),
        });
      };

      if (watermarkLayout === 'center') {
        // Adapter automatiquement si le texte dépasse la diagonale de la page
        const maxSpan = Math.hypot(width, height) * 0.72;
        const effectiveSize =
          textWidth > maxSpan ? Math.max(14, (watermarkSize * maxSpan) / textWidth) : watermarkSize;
        drawCenteredWatermark(width / 2, height / 2, effectiveSize);
      } else {
        const tileSize = Math.max(14, Math.round(watermarkSize * 0.52));
        const tileTw = fontBold.widthOfTextAtSize(safeWatermark, tileSize);
        const tileTh = fontBold.heightAtSize(tileSize);
        const stepX = Math.max(150, tileTw + 90);
        const stepY = Math.max(120, tileTh + 95);
        for (let y = stepY * 0.45; y < height + stepY * 0.4; y += stepY) {
          for (let x = stepX * 0.35; x < width + stepX * 0.4; x += stepX) {
            drawCenteredWatermark(x, y, tileSize);
          }
        }
      }
    }

    // 2. Numérotation de pages
    if (enableNumbering) {
      if (skipCover && pageNum1Based === 1) continue;
      const logicalNumber = computeLogicalPageNumber(pageNum1Based, startNumber, skipCover);
      const label = toWinAnsiSafe(formatFolio(numberFormat, logicalNumber, totalDisplay));
      const labelWidth = fontRegular.widthOfTextAtSize(label, numberFontSize);

      const resolvedPos = resolveNumberPosition(numberPosition, pageNum1Based);
      const { x, y } = computeFolioPdfCoordinates({
        position: resolvedPos,
        pageWidthPt: width,
        pageHeightPt: height,
        labelWidthPt: labelWidth,
        fontSizePt: numberFontSize,
        marginPt,
      });

      page.drawText(label, {
        x,
        y,
        size: numberFontSize,
        font: fontRegular,
        color: rgb(numCol[0], numCol[1], numCol[2]),
        opacity: 0.92,
      });
    }
  }

  onProgress?.(95);
  const bytes = await doc.save();

  return {
    bytes,
    processedPageCount: targetSet.size,
    totalPages,
  };
}
