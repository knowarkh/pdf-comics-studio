import { useEffect, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  Archive,
  BookOpen,
  Download,
  FileArchive,
  Play,
  Upload,
} from 'lucide-react';
import type { ComicPage } from '../types';
import { DropZone } from '../components/DropZone';
import { ProgressBanner } from '../components/ProgressBanner';
import {
  createUid,
  downloadBlob,
  formatBytes,
  isPdfFile,
  slugifyFilename,
} from '../utils/fileHelpers';
import {
  closePdfDocument,
  loadPdfDocument,
  parsePageRange,
  renderPdfPageToBlob,
  type RenderedPdfPage,
} from '../utils/pdfWorker';

type ImageFormat = 'image/jpeg' | 'image/png' | 'image/webp';

interface PdfToImagesModuleProps {
  onSendToStudio: (pages: ComicPage[], title: string) => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

export function PdfToImagesModule({ onSendToStudio, onNotify }: PdfToImagesModuleProps) {
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [format, setFormat] = useState<ImageFormat>('image/jpeg');
  const [scale, setScale] = useState<number>(2);
  const [quality, setQuality] = useState<number>(90);
  const [rangeMode, setRangeMode] = useState<'all' | 'custom'>('all');
  const [rangeInput, setRangeInput] = useState('');
  const [rendered, setRendered] = useState<RenderedPdfPage[]>([]);
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [statusMsg, setStatusMsg] = useState('');
  const [progress, setProgress] = useState<number | undefined>(undefined);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const renderedRef = useRef<RenderedPdfPage[]>([]);

  useEffect(() => {
    renderedRef.current = rendered;
  }, [rendered]);

  useEffect(() => {
    return () => {
      renderedRef.current.forEach((item) => URL.revokeObjectURL(item.url));
    };
  }, []);

  const clearRendered = () => {
    renderedRef.current.forEach((item) => URL.revokeObjectURL(item.url));
    setRendered([]);
  };

  const handleLoadPdf = async (fileList: FileList | File[]) => {
    const file = Array.from(fileList).find(isPdfFile);
    if (!file) {
      setStatus('error');
      setStatusMsg('Veuillez sélectionner un fichier PDF (.pdf).');
      return;
    }

    setStatus('loading');
    setProgress(20);
    setStatusMsg(`Analyse de "${file.name}"…`);
    try {
      const pdf = await loadPdfDocument(file);
      let count: number;
      try {
        count = pdf.numPages;
      } finally {
        await closePdfDocument(pdf);
      }

      clearRendered();
      setPdfFile(file);
      setNumPages(count);
      setRangeInput(`1-${count}`);
      setStatus('success');
      setProgress(undefined);
      setStatusMsg(
        `"${file.name}" prêt (${count} page${count > 1 ? 's' : ''} · ${formatBytes(file.size)}). Configurez les options et lancez la conversion.`
      );
    } catch (err) {
      setStatus('error');
      setProgress(undefined);
      setStatusMsg(
        err instanceof Error ? err.message : 'Impossible de lire ce fichier PDF.'
      );
    }
  };

  const extForFormat = (mime: ImageFormat) =>
    mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';

  const handleConvert = async () => {
    if (!pdfFile || numPages === 0) return;

    const targetPages =
      rangeMode === 'all'
        ? Array.from({ length: numPages }, (_, i) => i + 1)
        : parsePageRange(rangeInput, numPages);

    if (targetPages.length === 0) {
      setStatus('error');
      setStatusMsg(`Plage de pages invalide. Indiquez des numéros entre 1 et ${numPages}.`);
      return;
    }

    setStatus('loading');
    setProgress(0);
    clearRendered();

    const output: RenderedPdfPage[] = [];
    try {
      const pdf = await loadPdfDocument(pdfFile);
      const ext = extForFormat(format);
      try {
        const baseName = slugifyFilename(pdfFile.name.replace(/\.pdf$/i, ''), 'page');
        const padLen = Math.max(3, String(numPages).length);

        for (let i = 0; i < targetPages.length; i++) {
          const pageNum = targetPages[i];
          setStatusMsg(`Conversion page ${pageNum} (${i + 1} / ${targetPages.length})…`);
          setProgress(((i + 1) / targetPages.length) * 100);

          const { blob, width, height } = await renderPdfPageToBlob(pdf, pageNum, {
            scale,
            mimeType: format,
            quality: quality / 100,
          });

          output.push({
            pageNumber: pageNum,
            blob,
            url: URL.createObjectURL(blob),
            width,
            height,
            name: `${baseName}-${String(pageNum).padStart(padLen, '0')}.${ext}`,
          });
        }
      } finally {
        await closePdfDocument(pdf);
      }

      setRendered(output);
      setStatus('success');
      setProgress(undefined);
      const totalSize = output.reduce((acc, r) => acc + r.blob.size, 0);
      setStatusMsg(
        `${output.length} image${output.length > 1 ? 's' : ''} générée${output.length > 1 ? 's' : ''} (${formatBytes(totalSize)} au total).`
      );
      onNotify('success', `${output.length} page(s) convertie(s) en ${ext.toUpperCase()}.`);
    } catch (err) {
      output.forEach((item) => URL.revokeObjectURL(item.url));
      setStatus('error');
      setProgress(undefined);
      setStatusMsg(
        err instanceof Error ? err.message : 'Erreur pendant la conversion du PDF en images.'
      );
    }
  };

  const handleDownloadArchive = async (extension: 'zip' | 'cbz') => {
    if (!rendered.length || !pdfFile) return;
    setStatus('loading');
    setProgress(50);
    setStatusMsg(`Création de l’archive .${extension}…`);

    try {
      const zip = new JSZip();
      rendered.forEach((item) => {
        zip.file(item.name, item.blob);
      });
      const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
      const base = slugifyFilename(pdfFile.name.replace(/\.pdf$/i, ''), 'pages-pdf');
      const filename = `${base}.${extension}`;
      downloadBlob(blob, filename);

      setStatus('success');
      setProgress(undefined);
      setStatusMsg(`Archive "${filename}" téléchargée (${formatBytes(blob.size)}).`);
      onNotify('success', `Archive .${extension.toUpperCase()} téléchargée.`);
    } catch (err) {
      setStatus('error');
      setProgress(undefined);
      setStatusMsg(err instanceof Error ? err.message : "Erreur lors de la création de l'archive.");
    }
  };

  const handleSendToStudio = () => {
    if (!rendered.length || !pdfFile) return;
    // Crée de nouvelles Object URLs indépendantes afin que le nettoyage de ce module ne casse pas le Studio BD
    const comicPages: ComicPage[] = rendered.map((item) => ({
      id: createUid('studio'),
      src: URL.createObjectURL(item.blob),
      name: item.name,
      w: item.width,
      h: item.height,
      size: item.blob.size,
      file: item.blob,
      isObjectUrl: true,
    }));
    const suggestedTitle = pdfFile.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ');
    onSendToStudio(comicPages, suggestedTitle);
  };

  return (
    <div className="flex flex-col gap-5 p-5 sm:p-6 overflow-y-auto h-full">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-ui-border pb-4">
        <div>
          <h2 className="text-xl font-extrabold text-ui-ink">
            PDF → Images / CBZ
          </h2>
          <p className="text-sm text-ui-ink-muted mt-0.5">
            Convertissez les pages d’un PDF en PNG, JPG ou WebP haute définition, exportez en ZIP / CBZ ou ouvrez dans le Studio BD.
          </p>
        </div>

        {pdfFile && (
          <button
            type="button"
            onClick={() => replaceInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-ui-border-strong bg-ui-surface-muted hover:bg-ui-surface-hover text-ui-ink hover:border-ui-accent cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Changer de PDF
          </button>
        )}
        <input
          ref={replaceInputRef}
          type="file"
          accept=".pdf,application/pdf"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) handleLoadPdf(e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      <ProgressBanner status={status} message={statusMsg} progress={progress} />

      {!pdfFile ? (
        <DropZone
          title="Glissez-déposez un fichier PDF à convertir"
          description="Transformez chaque page en image haute définition, téléchargez en ZIP ou CBZ, ou envoyez directement votre BD dans le lecteur Flipbook 3D."
          accept=".pdf,application/pdf"
          multiple={false}
          primaryButtonLabel="Importer un PDF"
          onFiles={handleLoadPdf}
        />
      ) : (
        <div className="space-y-5">
          {/* Barre de configuration conversion */}
          <div className="rounded-xl border border-ui-border bg-ui-surface ui-card p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4 items-end">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-ui-ink-muted">
                Format de sortie
              </label>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as ImageFormat)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-ui-border-strong bg-ui-surface-muted text-ui-ink"
              >
                <option value="image/jpeg">JPG (léger, recommandé)</option>
                <option value="image/png">PNG (sans perte)</option>
                <option value="image/webp">WebP (très compact)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-ui-ink-muted">
                Résolution / Netteté
              </label>
              <select
                value={scale}
                onChange={(e) => setScale(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm rounded-lg border border-ui-border-strong bg-ui-surface-muted text-ui-ink"
              >
                <option value={1}>1x — Standard (rapide)</option>
                <option value={2}>2x — Haute définition (recommandé)</option>
                <option value={3}>3x — Ultra HD (impression)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between">
                <label className="text-xs font-semibold text-ui-ink-muted">
                  Qualité {format === 'image/png' ? '(PNG sans perte)' : ''}
                </label>
                {format !== 'image/png' && (
                  <span className="text-xs font-mono-num font-bold text-ui-accent-text">
                    {quality} %
                  </span>
                )}
              </div>
              <input
                type="range"
                min={50}
                max={100}
                step={2}
                disabled={format === 'image/png'}
                value={quality}
                onChange={(e) => setQuality(Number(e.target.value))}
                className="w-full accent-ui-accent disabled:opacity-35 cursor-pointer"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-ui-ink-muted">
                Pages ({numPages} au total)
              </label>
              <div className="flex items-center gap-1.5">
                <select
                  value={rangeMode}
                  onChange={(e) => setRangeMode(e.target.value as 'all' | 'custom')}
                  className="px-2.5 py-2 text-sm rounded-lg border border-ui-border-strong bg-ui-surface-muted text-ui-ink"
                >
                  <option value="all">Toutes</option>
                  <option value="custom">Plage</option>
                </select>
                {rangeMode === 'custom' && (
                  <input
                    type="text"
                    value={rangeInput}
                    onChange={(e) => setRangeInput(e.target.value)}
                    placeholder="ex: 1-5, 8"
                    className="flex-1 min-w-0 px-2.5 py-2 text-sm rounded-lg border border-ui-border-strong bg-ui-surface-muted text-ui-ink"
                  />
                )}
              </div>
            </div>

            <button
              type="button"
              disabled={status === 'loading'}
              onClick={handleConvert}
              className="w-full py-2.5 px-4 rounded-lg text-sm font-bold ui-btn-primary disabled:opacity-40 cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <Play className="w-4 h-4" />
              Convertir en images
            </button>
          </div>

          {/* Barre d'export & passerelle directe vers le Studio BD */}
          {rendered.length > 0 && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ui-border bg-ui-surface ui-card p-3.5">
                <div className="text-xs text-ui-ink-muted font-mono-num">
                  {rendered.length} image{rendered.length > 1 ? 's' : ''} prête
                  {rendered.length > 1 ? 's' : ''} ·{' '}
                  {formatBytes(rendered.reduce((a, b) => a + b.blob.size, 0))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleDownloadArchive('zip')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-ui-border-strong bg-ui-surface-muted hover:bg-ui-surface-hover text-ui-ink cursor-pointer whitespace-nowrap"
                  >
                    <FileArchive className="w-4 h-4" />
                    Tout en .ZIP
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDownloadArchive('cbz')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-ui-border-strong bg-ui-surface-muted hover:bg-ui-surface-hover text-ui-ink cursor-pointer whitespace-nowrap"
                  >
                    <Archive className="w-4 h-4" />
                    Archive .CBZ
                  </button>

                  <button
                    type="button"
                    onClick={handleSendToStudio}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold ui-btn-primary cursor-pointer whitespace-nowrap"
                  >
                    <BookOpen className="w-4 h-4" />
                    Envoyer directement dans le Studio BD
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-4">
                {rendered.map((item) => (
                  <div
                    key={item.pageNumber}
                    className="rounded-xl border border-ui-border bg-ui-surface ui-card overflow-hidden flex flex-col"
                  >
                    <div className="aspect-[3/4] bg-ui-surface-muted p-2 flex items-center justify-center">
                      <img
                        src={item.url}
                        alt={`Page ${item.pageNumber}`}
                        referrerPolicy="no-referrer"
                        className="max-w-full max-h-full object-contain"
                      />
                    </div>
                    <div className="px-2.5 py-2 bg-ui-surface-muted border-t border-ui-border flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-ui-ink font-mono-num">
                          Page {item.pageNumber}
                        </div>
                        <div className="text-[11px] text-ui-ink-muted font-mono-num truncate">
                          {item.width}×{item.height} · {formatBytes(item.blob.size)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => downloadBlob(item.blob, item.name)}
                        title={`Télécharger ${item.name}`}
                        aria-label={`Télécharger page ${item.pageNumber}`}
                        className="p-1.5 rounded-lg border border-ui-border-strong bg-ui-surface text-ui-ink hover:border-ui-accent hover:text-ui-accent-text cursor-pointer shrink-0"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
