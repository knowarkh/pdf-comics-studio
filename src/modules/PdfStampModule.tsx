import { useEffect, useMemo, useRef, useState } from 'react';
import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import type * as pdfjsLib from 'pdfjs-dist';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Hash,
  Loader2,
  Stamp,
  Upload,
} from 'lucide-react';
import type { NotifyFn } from '../types';
import { useI18n } from '../i18n';
import { DropZone } from '../components/DropZone';
import { ProgressBanner } from '../components/ProgressBanner';
import { downloadBlob, formatBytes, isPdfFile, slugifyFilename } from '../utils/fileHelpers';
import {
  closePdfDocument,
  loadPdfDocument,
  parsePageRange,
  pdfBytesToBlob,
  renderPdfPageToBlob,
} from '../utils/pdfWorker';

interface PdfStampModuleProps {
  onNotify: NotifyFn;
}

type NumberFormat = 'n' | 'n-total' | 'page-n' | 'page-n-total' | 'dash-n';
type NumberPosition =
  | 'bottom-center'
  | 'bottom-right'
  | 'bottom-left'
  | 'bottom-mirror'
  | 'top-center'
  | 'top-right'
  | 'top-left';

type ColorKey = 'ink' | 'muted' | 'red' | 'blue' | 'amber' | 'white';

const COLOR_MAP: Record<ColorKey, { label: string; labelEn: string; hex: string; rgb: [number, number, number] }> = {
  ink: { label: 'Encre', labelEn: 'Ink', hex: '#1e293b', rgb: [0.118, 0.161, 0.231] },
  muted: { label: 'Gris', labelEn: 'Gray', hex: '#64748b', rgb: [0.392, 0.455, 0.545] },
  red: { label: 'Rouge', labelEn: 'Red', hex: '#dc2626', rgb: [0.863, 0.149, 0.149] },
  blue: { label: 'Bleu', labelEn: 'Blue', hex: '#1d4ed8', rgb: [0.114, 0.306, 0.847] },
  amber: { label: 'Ambre', labelEn: 'Amber', hex: '#b45309', rgb: [0.706, 0.325, 0.035] },
  white: { label: 'Blanc', labelEn: 'White', hex: '#ffffff', rgb: [1, 1, 1] },
};

const WATERMARK_PRESETS_FR = ['BROUILLON', 'CONFIDENTIEL', 'SPÉCIMEN', 'NE PAS DIFFUSER'];
const WATERMARK_PRESETS_EN = ['DRAFT', 'CONFIDENTIAL', 'SPECIMEN', 'DO NOT DISTRIBUTE'];

/**
 * Normalise une chaîne pour l'encodage WinAnsi des polices standard PDF (pdf-lib).
 */
function toWinAnsiSafe(input: string): string {
  return input
    .replace(/[\u00A0\u202F\u2009]/g, ' ')
    .replace(/[’‘]/g, "'")
    .replace(/[“”«»]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/…/g, '...')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
}

function formatFolio(format: NumberFormat, pageNum: number, totalDisplay: number): string {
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

export function PdfStampModule({ onNotify }: PdfStampModuleProps) {
  const { t, locale } = useI18n();
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [previewPage, setPreviewPage] = useState(1);
  const [previewImg, setPreviewImg] = useState<{ url: string; widthPt: number; heightPt: number } | null>(
    null
  );
  const [renderingPreview, setRenderingPreview] = useState(false);

  // Options Numérotation
  const [enableNumbering, setEnableNumbering] = useState(true);
  const [numberFormat, setNumberFormat] = useState<NumberFormat>('n-total');
  const [numberPosition, setNumberPosition] = useState<NumberPosition>('bottom-mirror');
  const [startNumber, setStartNumber] = useState(1);
  const [skipCover, setSkipCover] = useState(true);
  const [numberFontSize, setNumberFontSize] = useState(11);
  const [numberMarginMm, setNumberMarginMm] = useState(12);
  const [numberColor, setNumberColor] = useState<ColorKey>('muted');

  // Options Filigrane
  const [enableWatermark, setEnableWatermark] = useState(true);
  const [watermarkText, setWatermarkText] = useState(() => t('BROUILLON', 'DRAFT'));
  const watermarkPresets = locale === 'en' ? WATERMARK_PRESETS_EN : WATERMARK_PRESETS_FR;
  const [watermarkLayout, setWatermarkLayout] = useState<'center' | 'tiled'>('center');
  const [watermarkAngle, setWatermarkAngle] = useState(-35);
  const [watermarkSize, setWatermarkSize] = useState(54);
  const [watermarkOpacity, setWatermarkOpacity] = useState(0.18);
  const [watermarkColor, setWatermarkColor] = useState<ColorKey>('red');

  // Plage d'application
  const [pageRangeInput, setPageRangeInput] = useState('');

  // État global
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [statusMsg, setStatusMsg] = useState('');
  const [progress, setProgress] = useState<number | undefined>(undefined);
  const [exporting, setExporting] = useState(false);

  const pdfProxyRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const renderJobRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
      if (pdfProxyRef.current) {
        void closePdfDocument(pdfProxyRef.current);
        pdfProxyRef.current = null;
      }
    };
  }, []);

  const selectedPages = useMemo(() => {
    if (pageCount <= 0) return new Set<number>();
    return new Set(parsePageRange(pageRangeInput, pageCount));
  }, [pageRangeInput, pageCount]);

  const renderPagePreview = async (proxy: pdfjsLib.PDFDocumentProxy, pageNum: number) => {
    const jobId = ++renderJobRef.current;
    setRenderingPreview(true);
    try {
      const page = await proxy.getPage(pageNum);
      const vp1 = page.getViewport({ scale: 1 });
      const widthPt = vp1.width;
      const heightPt = vp1.height;
      page.cleanup();

      const { blob } = await renderPdfPageToBlob(proxy, pageNum, {
        scale: 1.5,
        maxWidth: 900,
        mimeType: 'image/jpeg',
        quality: 0.9,
      });

      if (jobId !== renderJobRef.current) return;

      const url = URL.createObjectURL(blob);
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
      previewUrlRef.current = url;
      setPreviewImg({ url, widthPt, heightPt });
    } catch (err) {
      if (jobId === renderJobRef.current) {
        setStatus('error');
        setStatusMsg(
          err instanceof Error
            ? err.message
            : t(
                "Impossible d'afficher l'aperçu de cette page.",
                'Unable to display the preview for this page.'
              )
        );
      }
    } finally {
      if (jobId === renderJobRef.current) {
        setRenderingPreview(false);
      }
    }
  };

  const handleLoadPdf = async (incoming: FileList | File[]) => {
    const file = Array.from(incoming).find(isPdfFile);
    if (!file) {
      onNotify('error', t('Veuillez sélectionner un fichier PDF.', 'Please select a PDF file.'));
      return;
    }

    setStatus('loading');
    setStatusMsg(t(`Ouverture de ${file.name}…`, `Opening ${file.name}…`));
    setProgress(undefined);

    try {
      const proxy = await loadPdfDocument(file);
      if (pdfProxyRef.current) {
        await closePdfDocument(pdfProxyRef.current);
      }
      pdfProxyRef.current = proxy;
      setPdfFile(file);
      setPageCount(proxy.numPages);
      const initialPreviewPage = proxy.numPages >= 2 ? 2 : 1;
      setPreviewPage(initialPreviewPage);
      setPageRangeInput('');
      setStatus('idle');
      setStatusMsg('');
      if (proxy.numPages > 0) {
        await renderPagePreview(proxy, initialPreviewPage);
      }
    } catch (err) {
      setStatus('error');
      setStatusMsg(
        err instanceof Error
          ? err.message
          : t("Impossible d'ouvrir ce fichier PDF.", 'Unable to open this PDF file.')
      );
    }
  };

  const handleChangePreviewPage = (nextPage: number) => {
    if (!pdfProxyRef.current || nextPage < 1 || nextPage > pageCount) return;
    setPreviewPage(nextPage);
    void renderPagePreview(pdfProxyRef.current, nextPage);
  };

  const handleExportPdf = async () => {
    if (!pdfFile) return;
    if (!enableNumbering && !enableWatermark) {
      onNotify(
        'info',
        t(
          'Activez au moins la numérotation ou le filigrane avant de générer le PDF.',
          'Enable at least page numbering or watermark before generating the PDF.'
        )
      );
      return;
    }

    const safeWatermark = toWinAnsiSafe(watermarkText.trim());
    if (enableWatermark && !safeWatermark && !enableNumbering) {
      onNotify('error', t('Saisissez un texte de filigrane valide.', 'Enter a valid watermark text.'));
      return;
    }

    setExporting(true);
    setStatus('loading');
    setStatusMsg(t('Application des éléments sur le PDF…', 'Applying elements to the PDF…'));
    setProgress(10);

    try {
      const bytes = await pdfFile.arrayBuffer();
      const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
      const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
      const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);

      const pages = doc.getPages();
      const totalPages = pages.length;
      const targetSet = new Set(parsePageRange(pageRangeInput, totalPages));

      const marginPt = (numberMarginMm / 25.4) * 72;
      const numCol = COLOR_MAP[numberColor].rgb;
      const wmCol = COLOR_MAP[watermarkColor].rgb;

      const totalDisplay = Math.max(
        1,
        startNumber + (skipCover ? Math.max(0, totalPages - 2) : totalPages - 1)
      );

      for (let i = 0; i < totalPages; i++) {
        const pageNum1Based = i + 1;
        setProgress(10 + ((i + 1) / Math.max(1, totalPages)) * 80);
        if (!targetSet.has(pageNum1Based)) continue;

        const page = pages[i];
        const { width, height } = page.getSize();

        // 1. Filigrane texte
        if (enableWatermark && safeWatermark) {
          const textWidth = fontBold.widthOfTextAtSize(safeWatermark, watermarkSize);
          const textHeight = fontBold.heightAtSize(watermarkSize);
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
            const stepX = Math.max(150, tileTw + 90);
            const stepY = Math.max(120, textHeight + 95);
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
          const logicalNumber = skipCover ? startNumber + (pageNum1Based - 2) : startNumber + (pageNum1Based - 1);
          const label = toWinAnsiSafe(formatFolio(numberFormat, logicalNumber, totalDisplay));
          const labelWidth = fontRegular.widthOfTextAtSize(label, numberFontSize);

          let resolvedPos: Exclude<NumberPosition, 'bottom-mirror'>;
          if (numberPosition === 'bottom-mirror') {
            // Pages impaires (recto) à droite, pages paires (verso) à gauche
            resolvedPos = pageNum1Based % 2 === 1 ? 'bottom-right' : 'bottom-left';
          } else {
            resolvedPos = numberPosition;
          }

          let x = (width - labelWidth) / 2;
          if (resolvedPos.endsWith('left')) x = marginPt;
          if (resolvedPos.endsWith('right')) x = Math.max(marginPt, width - marginPt - labelWidth);

          const isTop = resolvedPos.startsWith('top');
          const y = isTop ? Math.max(marginPt, height - marginPt - numberFontSize) : marginPt;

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

      setProgress(95);
      const outBytes = await doc.save();
      const blob = pdfBytesToBlob(outBytes);
      const baseName = slugifyFilename(pdfFile.name.replace(/\.pdf$/i, ''), 'document');
      downloadBlob(blob, `${baseName}-${t('annote', 'stamped')}.pdf`);

      setStatus('success');
      setProgress(undefined);
      setStatusMsg(
        t(
          `PDF généré (${targetSet.size} page${targetSet.size > 1 ? 's' : ''} traitée${targetSet.size > 1 ? 's' : ''}, ${formatBytes(blob.size)}).`,
          `PDF generated (${targetSet.size} page${targetSet.size > 1 ? 's' : ''} processed, ${formatBytes(blob.size)}).`
        )
      );
      onNotify(
        'success',
        t('PDF numéroté / filigrané téléchargé.', 'Numbered / watermarked PDF downloaded.')
      );
    } catch (err) {
      setStatus('error');
      setProgress(undefined);
      setStatusMsg(
        err instanceof Error
          ? err.message
          : t('Erreur lors de la génération du PDF.', 'Error while generating the PDF.')
      );
    } finally {
      setExporting(false);
    }
  };

  // Calculs pour l'aperçu WYSIWYG sur la page active
  const previewInRange = selectedPages.has(previewPage);
  const previewShowNumber = enableNumbering && previewInRange && !(skipCover && previewPage === 1);
  const previewTotalDisplay = Math.max(
    1,
    startNumber + (skipCover ? Math.max(0, pageCount - 2) : pageCount - 1)
  );
  const previewFolioLabel = formatFolio(
    numberFormat,
    skipCover ? startNumber + (previewPage - 2) : startNumber + (previewPage - 1),
    previewTotalDisplay
  );

  const resolvedPreviewPos: Exclude<NumberPosition, 'bottom-mirror'> =
    numberPosition === 'bottom-mirror'
      ? previewPage % 2 === 1
        ? 'bottom-right'
        : 'bottom-left'
      : numberPosition;

  const previewHeightPt = previewImg?.heightPt || 842;
  const previewWidthPt = previewImg?.widthPt || 595;
  const marginPt = (numberMarginMm / 25.4) * 72;

  return (
    <div className="h-full flex flex-col">
      {/* Barre supérieure */}
      <div className="px-6 py-4 border-b border-ui-border bg-ui-sidebar flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-extrabold text-ui-ink">
            {t('Numérotation & Filigrane PDF', 'PDF Page Numbers & Watermark')}
          </h1>
          <p className="text-xs text-ui-ink-muted">
            {t(
              'Ajoutez des folios (centrés ou en miroir pour reliure) et un filigrane discret avec aperçu en direct.',
              'Add page numbers (centered or mirrored for binding) and a subtle watermark with live preview.'
            )}
          </p>
        </div>

        {pdfFile && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-ui-border-strong bg-ui-surface-muted hover:bg-ui-surface-hover text-ui-ink cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              {t('Changer de PDF', 'Change PDF')}
            </button>

            <button
              type="button"
              onClick={handleExportPdf}
              disabled={exporting || (!enableNumbering && !enableWatermark)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold ui-btn-primary disabled:opacity-45 cursor-pointer"
            >
              {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              {t('Télécharger le PDF', 'Download PDF')}
            </button>
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,application/pdf"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) void handleLoadPdf(e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      {/* Corps */}
      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-6xl mx-auto space-y-5">
          <ProgressBanner status={status} message={statusMsg} progress={progress} />

          {!pdfFile ? (
            <DropZone
              title={t(
                'Déposez un fichier PDF à numéroter ou filigraner',
                'Drop a PDF file to number or watermark'
              )}
              description={t(
                'Prévisualisez la position des numéros de page (y compris en miroir gauche/droite pour impression reliée) et du filigrane avant export.',
                'Preview the position of page numbers (including left/right mirrored for bound printing) and watermark before export.'
              )}
              accept=".pdf,application/pdf"
              multiple={false}
              primaryButtonLabel={t('Choisir un fichier PDF', 'Choose a PDF file')}
              onFiles={handleLoadPdf}
            />
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-[360px_1fr] gap-6 items-start">
              {/* Panneau de réglages */}
              <div className="space-y-4">
                {/* Carte fichier */}
                <div className="rounded-xl border border-ui-border bg-ui-surface p-3.5 flex items-center gap-3 ui-card">
                  <div className="w-9 h-9 rounded-lg bg-ui-accent-soft text-ui-accent-text flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-ui-ink truncate">{pdfFile.name}</div>
                    <div className="text-[11px] text-ui-ink-muted font-mono-num">
                      {pageCount} page{pageCount > 1 ? 's' : ''} · {formatBytes(pdfFile.size)}
                    </div>
                  </div>
                </div>

                {/* Section 1 : Numérotation */}
                <div className="rounded-xl border border-ui-border bg-ui-surface p-4 space-y-3.5 ui-card">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Hash className="w-4 h-4 text-ui-accent-text" />
                      <h2 className="text-sm font-bold text-ui-ink">
                        {t('Numérotation (Folio)', 'Page numbering (Folio)')}
                      </h2>
                    </div>
                    <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-semibold text-ui-ink-muted">
                      <input
                        type="checkbox"
                        checked={enableNumbering}
                        onChange={(e) => setEnableNumbering(e.target.checked)}
                        className="accent-ui-accent w-4 h-4 cursor-pointer"
                      />
                      {t('Actif', 'Enabled')}
                    </label>
                  </div>

                  {enableNumbering && (
                    <div className="space-y-3 pt-1 border-t border-ui-border">
                      <div className="grid grid-cols-2 gap-2.5">
                        <label className="space-y-1">
                          <span className="text-[11px] font-semibold text-ui-ink-muted">
                            {t('Format', 'Format')}
                          </span>
                          <select
                            value={numberFormat}
                            onChange={(e) => setNumberFormat(e.target.value as NumberFormat)}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-ui-border bg-ui-surface-muted text-xs text-ui-ink"
                          >
                            <option value="n">1</option>
                            <option value="n-total">1 / {pageCount}</option>
                            <option value="page-n">Page 1</option>
                            <option value="page-n-total">Page 1 / {pageCount}</option>
                            <option value="dash-n">- 1 -</option>
                          </select>
                        </label>

                        <label className="space-y-1">
                          <span className="text-[11px] font-semibold text-ui-ink-muted">
                            {t('Position', 'Position')}
                          </span>
                          <select
                            value={numberPosition}
                            onChange={(e) => setNumberPosition(e.target.value as NumberPosition)}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-ui-border bg-ui-surface-muted text-xs text-ui-ink"
                          >
                            <option value="bottom-mirror">{t('Bas miroir (reliure)', 'Bottom mirrored (binding)')}</option>
                            <option value="bottom-center">{t('Bas centre', 'Bottom center')}</option>
                            <option value="bottom-right">{t('Bas droite', 'Bottom right')}</option>
                            <option value="bottom-left">{t('Bas gauche', 'Bottom left')}</option>
                            <option value="top-center">{t('Haut centre', 'Top center')}</option>
                            <option value="top-right">{t('Haut droite', 'Top right')}</option>
                            <option value="top-left">{t('Haut gauche', 'Top left')}</option>
                          </select>
                        </label>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <label className="space-y-1">
                          <span className="text-[11px] font-semibold text-ui-ink-muted">
                            {t('Début', 'Start')}
                          </span>
                          <input
                            type="number"
                            min={0}
                            max={9999}
                            value={startNumber}
                            onChange={(e) => setStartNumber(Math.max(0, Number(e.target.value) || 0))}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-ui-border bg-ui-surface-muted text-xs font-mono-num text-ui-ink"
                          />
                        </label>

                        <label className="space-y-1">
                          <span className="text-[11px] font-semibold text-ui-ink-muted">
                            {t('Taille (pt)', 'Size (pt)')}
                          </span>
                          <input
                            type="number"
                            min={7}
                            max={24}
                            value={numberFontSize}
                            onChange={(e) =>
                              setNumberFontSize(Math.min(24, Math.max(7, Number(e.target.value) || 11)))
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg border border-ui-border bg-ui-surface-muted text-xs font-mono-num text-ui-ink"
                          />
                        </label>

                        <label className="space-y-1">
                          <span className="text-[11px] font-semibold text-ui-ink-muted">
                            {t('Marge (mm)', 'Margin (mm)')}
                          </span>
                          <input
                            type="number"
                            min={4}
                            max={35}
                            value={numberMarginMm}
                            onChange={(e) =>
                              setNumberMarginMm(Math.min(35, Math.max(4, Number(e.target.value) || 12)))
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg border border-ui-border bg-ui-surface-muted text-xs font-mono-num text-ui-ink"
                          />
                        </label>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-2 cursor-pointer text-xs text-ui-ink">
                          <input
                            type="checkbox"
                            checked={skipCover}
                            onChange={(e) => setSkipCover(e.target.checked)}
                            className="accent-ui-accent w-3.5 h-3.5 cursor-pointer"
                          />
                          {t('Ignorer la couverture (p. 1)', 'Skip cover page (p. 1)')}
                        </label>

                        <div className="flex items-center gap-1">
                          {(['ink', 'muted', 'red', 'white'] as ColorKey[]).map((key) => (
                            <button
                              key={key}
                              type="button"
                              title={t(COLOR_MAP[key].label, COLOR_MAP[key].labelEn)}
                              onClick={() => setNumberColor(key)}
                              style={{ backgroundColor: COLOR_MAP[key].hex }}
                              className={`w-5 h-5 rounded-full border cursor-pointer transition-transform ${
                                numberColor === key
                                  ? 'border-ui-accent ring-2 ring-ui-accent/40 scale-110'
                                  : 'border-ui-border-strong'
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Section 2 : Filigrane */}
                <div className="rounded-xl border border-ui-border bg-ui-surface p-4 space-y-3.5 ui-card">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Stamp className="w-4 h-4 text-ui-accent-text" />
                      <h2 className="text-sm font-bold text-ui-ink">
                        {t('Filigrane texte', 'Text watermark')}
                      </h2>
                    </div>
                    <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-semibold text-ui-ink-muted">
                      <input
                        type="checkbox"
                        checked={enableWatermark}
                        onChange={(e) => setEnableWatermark(e.target.checked)}
                        className="accent-ui-accent w-4 h-4 cursor-pointer"
                      />
                      {t('Actif', 'Enabled')}
                    </label>
                  </div>

                  {enableWatermark && (
                    <div className="space-y-3 pt-1 border-t border-ui-border">
                      <input
                        type="text"
                        value={watermarkText}
                        onChange={(e) => setWatermarkText(e.target.value)}
                        placeholder={t('Texte du filigrane…', 'Watermark text…')}
                        maxLength={60}
                        className="w-full px-3 py-2 rounded-lg border border-ui-border bg-ui-surface-muted text-xs font-semibold text-ui-ink"
                      />

                      <div className="flex flex-wrap gap-1.5">
                        {watermarkPresets.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setWatermarkText(preset)}
                            className={`px-2 py-1 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer ${
                              watermarkText === preset
                                ? 'border-ui-accent bg-ui-accent-soft text-ui-accent-text'
                                : 'border-ui-border bg-ui-surface-muted text-ui-ink-muted hover:text-ui-ink'
                            }`}
                          >
                            {preset}
                          </button>
                        ))}
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setWatermarkLayout('center')}
                          className={`py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                            watermarkLayout === 'center'
                              ? 'border-ui-accent bg-ui-accent-soft text-ui-accent-text'
                              : 'border-ui-border bg-ui-surface-muted text-ui-ink-muted'
                          }`}
                        >
                          {t('Centré unique', 'Single centered')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setWatermarkLayout('tiled')}
                          className={`py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                            watermarkLayout === 'tiled'
                              ? 'border-ui-accent bg-ui-accent-soft text-ui-accent-text'
                              : 'border-ui-border bg-ui-surface-muted text-ui-ink-muted'
                          }`}
                        >
                          {t('Mosaïque', 'Tiled')}
                        </button>
                      </div>

                      <div className="space-y-2">
                        <label className="block space-y-1">
                          <div className="flex justify-between text-[11px]">
                            <span className="text-ui-ink-muted font-semibold">
                              {t('Opacité', 'Opacity')}
                            </span>
                            <span className="font-mono-num text-ui-ink font-semibold">
                              {Math.round(watermarkOpacity * 100)} %
                            </span>
                          </div>
                          <input
                            type="range"
                            min={6}
                            max={65}
                            value={Math.round(watermarkOpacity * 100)}
                            onChange={(e) => setWatermarkOpacity(Number(e.target.value) / 100)}
                            className="w-full accent-ui-accent cursor-pointer"
                          />
                        </label>

                        <div className="grid grid-cols-2 gap-3">
                          <label className="block space-y-1">
                            <div className="flex justify-between text-[11px]">
                              <span className="text-ui-ink-muted font-semibold">
                                {t('Taille', 'Size')}
                              </span>
                              <span className="font-mono-num text-ui-ink">{watermarkSize} pt</span>
                            </div>
                            <input
                              type="range"
                              min={20}
                              max={96}
                              value={watermarkSize}
                              onChange={(e) => setWatermarkSize(Number(e.target.value))}
                              className="w-full accent-ui-accent cursor-pointer"
                            />
                          </label>

                          <label className="block space-y-1">
                            <div className="flex justify-between text-[11px]">
                              <span className="text-ui-ink-muted font-semibold">
                                {t('Angle', 'Angle')}
                              </span>
                              <span className="font-mono-num text-ui-ink">{watermarkAngle}°</span>
                            </div>
                            <input
                              type="range"
                              min={-60}
                              max={60}
                              value={watermarkAngle}
                              onChange={(e) => setWatermarkAngle(Number(e.target.value))}
                              className="w-full accent-ui-accent cursor-pointer"
                            />
                          </label>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-0.5">
                        <span className="text-[11px] font-semibold text-ui-ink-muted">
                          {t('Couleur', 'Color')}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {(['red', 'muted', 'blue', 'amber', 'ink'] as ColorKey[]).map((key) => (
                            <button
                              key={key}
                              type="button"
                              title={t(COLOR_MAP[key].label, COLOR_MAP[key].labelEn)}
                              onClick={() => setWatermarkColor(key)}
                              style={{ backgroundColor: COLOR_MAP[key].hex }}
                              className={`w-5 h-5 rounded-full border cursor-pointer transition-transform ${
                                watermarkColor === key
                                  ? 'border-ui-accent ring-2 ring-ui-accent/40 scale-110'
                                  : 'border-ui-border-strong'
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Plage de pages */}
                <div className="rounded-xl border border-ui-border bg-ui-surface p-3.5 space-y-1.5 ui-card">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-ui-ink-muted">
                      {t('Plage d’application', 'Page range')}
                    </span>
                    <span className="font-mono-num text-ui-ink-muted">
                      {selectedPages.size} / {pageCount} p.
                    </span>
                  </div>
                  <input
                    type="text"
                    value={pageRangeInput}
                    onChange={(e) => setPageRangeInput(e.target.value)}
                    placeholder={t(
                      `Toutes les pages (ex : 2-${Math.max(2, pageCount)})`,
                      `All pages (e.g. 2-${Math.max(2, pageCount)})`
                    )}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-ui-border bg-ui-surface-muted text-xs text-ui-ink"
                  />
                </div>
              </div>

              {/* Aperçu temps réel */}
              <div className="rounded-xl border border-ui-border bg-ui-surface p-4 space-y-3 ui-card">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-ui-ink">
                    {t('Aperçu en direct', 'Live preview')}{' '}
                    <span className="text-ui-ink-muted font-normal">
                      — Page {previewPage} / {pageCount}
                      {numberPosition === 'bottom-mirror' && enableNumbering
                        ? previewPage % 2 === 1
                          ? t(' (recto · droite)', ' (odd · right)')
                          : t(' (verso · gauche)', ' (even · left)')
                        : ''}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={previewPage <= 1}
                      onClick={() => handleChangePreviewPage(previewPage - 1)}
                      aria-label={t('Page précédente', 'Previous page')}
                      className="p-1.5 rounded-lg border border-ui-border bg-ui-surface-muted hover:bg-ui-surface-hover disabled:opacity-35 text-ui-ink cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="px-2 text-xs font-mono-num font-semibold text-ui-ink">
                      {previewPage} / {pageCount}
                    </span>
                    <button
                      type="button"
                      disabled={previewPage >= pageCount}
                      onClick={() => handleChangePreviewPage(previewPage + 1)}
                      aria-label={t('Page suivante', 'Next page')}
                      className="p-1.5 rounded-lg border border-ui-border bg-ui-surface-muted hover:bg-ui-surface-hover disabled:opacity-35 text-ui-ink cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="rounded-lg bg-ui-surface-muted border border-ui-border p-4 sm:p-6 flex items-center justify-center min-h-[460px]">
                  {previewImg ? (
                    <div
                      className="relative bg-white shadow-xl border border-black/15 overflow-hidden select-none max-h-[68vh]"
                      style={{
                        aspectRatio: `${previewWidthPt} / ${previewHeightPt}`,
                        width: 'min(100%, 500px)',
                      }}
                    >
                      <img
                        src={previewImg.url}
                        alt={t(`Aperçu page ${previewPage}`, `Page ${previewPage} preview`)}
                        className="w-full h-full object-contain block"
                      />

                      {renderingPreview && (
                        <div className="absolute inset-0 bg-black/25 flex items-center justify-center">
                          <Loader2 className="w-6 h-6 animate-spin text-white" />
                        </div>
                      )}

                      {/* Aperçu vectoriel exact (points PDF) : filigrane + folio */}
                      {previewInRange && ((enableWatermark && watermarkText.trim()) || previewShowNumber) && (
                        <svg
                          viewBox={`0 0 ${previewWidthPt} ${previewHeightPt}`}
                          className="absolute inset-0 w-full h-full pointer-events-none"
                        >
                          {enableWatermark && watermarkText.trim() && (
                            watermarkLayout === 'center' ? (
                              <text
                                x={previewWidthPt / 2}
                                y={previewHeightPt / 2}
                                textAnchor="middle"
                                dominantBaseline="central"
                                fill={COLOR_MAP[watermarkColor].hex}
                                fillOpacity={watermarkOpacity}
                                fontFamily="Helvetica, Arial, sans-serif"
                                fontWeight="700"
                                fontSize={Math.min(
                                  watermarkSize,
                                  (Math.hypot(previewWidthPt, previewHeightPt) * 0.65) /
                                    Math.max(4, watermarkText.trim().length * 0.6)
                                )}
                                transform={`rotate(${-watermarkAngle} ${previewWidthPt / 2} ${previewHeightPt / 2})`}
                              >
                                {watermarkText.trim()}
                              </text>
                            ) : (
                              (() => {
                                const tileSize = Math.max(14, Math.round(watermarkSize * 0.52));
                                const stepX = Math.max(150, watermarkText.trim().length * tileSize * 0.65 + 80);
                                const stepY = Math.max(120, tileSize + 95);
                                const nodes: { x: number; y: number; key: string }[] = [];
                                for (let y = stepY * 0.45; y < previewHeightPt + stepY * 0.4; y += stepY) {
                                  for (let x = stepX * 0.35; x < previewWidthPt + stepX * 0.4; x += stepX) {
                                    nodes.push({ x, y, key: `${Math.round(x)}-${Math.round(y)}` });
                                  }
                                }
                                return nodes.map((n) => (
                                  <text
                                    key={n.key}
                                    x={n.x}
                                    y={n.y}
                                    textAnchor="middle"
                                    dominantBaseline="central"
                                    fill={COLOR_MAP[watermarkColor].hex}
                                    fillOpacity={watermarkOpacity}
                                    fontFamily="Helvetica, Arial, sans-serif"
                                    fontWeight="700"
                                    fontSize={tileSize}
                                    transform={`rotate(${-watermarkAngle} ${n.x} ${n.y})`}
                                  >
                                    {watermarkText.trim()}
                                  </text>
                                ));
                              })()
                            )
                          )}

                          {previewShowNumber && (
                            <text
                              x={
                                resolvedPreviewPos.endsWith('left')
                                  ? marginPt
                                  : resolvedPreviewPos.endsWith('right')
                                    ? Math.max(marginPt, previewWidthPt - marginPt)
                                    : previewWidthPt / 2
                              }
                              y={
                                resolvedPreviewPos.startsWith('top')
                                  ? marginPt + numberFontSize
                                  : Math.max(numberFontSize, previewHeightPt - marginPt)
                              }
                              textAnchor={
                                resolvedPreviewPos.endsWith('left')
                                  ? 'start'
                                  : resolvedPreviewPos.endsWith('right')
                                    ? 'end'
                                    : 'middle'
                              }
                              fill={COLOR_MAP[numberColor].hex}
                              fillOpacity={0.92}
                              fontFamily="Helvetica, Arial, sans-serif"
                              fontSize={numberFontSize}
                            >
                              {previewFolioLabel}
                            </text>
                          )}
                        </svg>
                      )}

                      {!previewInRange && (
                        <div className="absolute top-2.5 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-md bg-black/75 text-white text-[11px] font-semibold">
                          {t('Page hors plage sélectionnée', 'Page outside selected range')}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-xs text-ui-ink-muted">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      {t('Génération de l’aperçu…', 'Generating preview…')}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
