import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Download,
  FileText,
  GripVertical,
  Plus,
  Scissors,
  Trash2,
} from 'lucide-react';
import { PDFDocument } from 'pdf-lib';
import type { NotifyFn } from '../types';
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
  pdfBytesToBlob,
  renderPdfPageToBlob,
} from '../utils/pdfWorker';

interface PdfQueueItem {
  id: string;
  file: File;
  name: string;
  size: number;
  pageCount: number;
  thumbUrl?: string;
}

interface MergePdfModuleProps {
  onSendToOrganize: (file: File) => void;
  onNotify: NotifyFn;
}

export function MergePdfModule({ onSendToOrganize, onNotify }: MergePdfModuleProps) {
  const [items, setItems] = useState<PdfQueueItem[]>([]);
  const [outputName, setOutputName] = useState('document-fusionne');
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [statusMsg, setStatusMsg] = useState('');
  const [progress, setProgress] = useState<number | undefined>(undefined);
  const addInputRef = useRef<HTMLInputElement>(null);
  const itemsRef = useRef<PdfQueueItem[]>([]);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    return () => {
      itemsRef.current.forEach((it) => {
        if (it.thumbUrl) URL.revokeObjectURL(it.thumbUrl);
      });
    };
  }, []);

  const handleAddFiles = async (fileList: FileList | File[]) => {
    const pdfs = Array.from(fileList).filter(isPdfFile);
    if (!pdfs.length) {
      setStatus('error');
      setStatusMsg('Veuillez sélectionner uniquement des fichiers PDF (.pdf).');
      return;
    }

    setStatus('loading');
    setProgress(0);
    const added: PdfQueueItem[] = [];
    let failedCount = 0;

    for (let i = 0; i < pdfs.length; i++) {
      const file = pdfs[i];
      setStatusMsg(`Analyse et miniature de ${file.name} (${i + 1}/${pdfs.length})…`);
      setProgress(((i + 1) / pdfs.length) * 100);
      try {
        const bytes = await file.arrayBuffer();
        const doc = await PDFDocument.load(bytes.slice(0), { ignoreEncryption: true });
        if (doc.isEncrypted) {
          onNotify(
            'info',
            `« ${file.name} » est protégé par chiffrement : certaines pages peuvent être restreintes lors de la fusion.`
          );
        }
        let thumbUrl: string | undefined;
        try {
          const pdfProxy = await loadPdfDocument(bytes.slice(0));
          try {
            const { blob } = await renderPdfPageToBlob(pdfProxy, 1, {
              scale: 0.45,
              maxWidth: 120,
              mimeType: 'image/jpeg',
              quality: 0.75,
            });
            thumbUrl = URL.createObjectURL(blob);
          } finally {
            await closePdfDocument(pdfProxy);
          }
        } catch {
          // Si le rendu miniature échoue sur un PDF atypique, on garde l'icône de repli
        }
        added.push({
          id: createUid('pdf'),
          file,
          name: file.name,
          size: file.size,
          pageCount: doc.getPageCount(),
          thumbUrl,
        });
      } catch {
        failedCount++;
      }
    }

    if (added.length > 0) {
      setItems((prev) => [...prev, ...added]);
      setStatus(failedCount > 0 ? 'error' : 'success');
      setProgress(undefined);
      setStatusMsg(
        failedCount > 0
          ? `${added.length} PDF ajouté(s), mais ${failedCount} fichier(s) illisible(s) ou protégé(s).`
          : `${added.length} fichier${added.length > 1 ? 's' : ''} PDF ajouté${added.length > 1 ? 's' : ''}.`
      );
    } else {
      setStatus('error');
      setProgress(undefined);
      setStatusMsg('Impossible de lire ces fichiers PDF (fichiers corrompus ou chiffrés).');
    }
  };

  const moveItem = (fromIdx: number, toIdx: number) => {
    setItems((prev) => {
      if (fromIdx === toIdx || toIdx < 0 || toIdx >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const removeItem = (id: string) => {
    setItems((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.thumbUrl) URL.revokeObjectURL(target.thumbUrl);
      return prev.filter((item) => item.id !== id);
    });
  };

  const clearAll = () => {
    items.forEach((it) => {
      if (it.thumbUrl) URL.revokeObjectURL(it.thumbUrl);
    });
    setItems([]);
    setStatus('idle');
    setStatusMsg('');
  };

  const buildMergedBlob = async (): Promise<{ blob: Blob; filename: string; pageCount: number } | null> => {
    if (items.length < 2) {
      setStatus('error');
      setStatusMsg('Ajoutez au moins 2 fichiers PDF pour les fusionner.');
      return null;
    }

    setStatus('loading');
    setProgress(0);
    const mergedPdf = await PDFDocument.create();

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      setStatusMsg(`Fusion de "${item.name}" (${i + 1} / ${items.length})…`);
      setProgress(((i + 0.5) / items.length) * 90);
      const bytes = await item.file.arrayBuffer();
      const srcDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
      const copiedPages = await mergedPdf.copyPages(srcDoc, srcDoc.getPageIndices());
      copiedPages.forEach((p) => mergedPdf.addPage(p));
    }

    setStatusMsg('Finalisation du fichier PDF…');
    setProgress(95);
    const mergedBytes = await mergedPdf.save();
    const blob = pdfBytesToBlob(mergedBytes);
    const filename = `${slugifyFilename(outputName, 'document-fusionne')}.pdf`;
    return { blob, filename, pageCount: mergedPdf.getPageCount() };
  };

  const handleMerge = async (sendToOrganizeAfter = false) => {
    try {
      const result = await buildMergedBlob();
      if (!result) return;

      if (sendToOrganizeAfter) {
        const mergedFile = new File([result.blob], result.filename, { type: 'application/pdf' });
        setStatus('success');
        setProgress(undefined);
        setStatusMsg(
          `"${result.filename}" fusionné (${result.pageCount} pages) et envoyé dans Organiser / Découper.`
        );
        onSendToOrganize(mergedFile);
      } else {
        downloadBlob(result.blob, result.filename);
        setStatus('success');
        setProgress(undefined);
        setStatusMsg(
          `"${result.filename}" téléchargé (${result.pageCount} pages · ${formatBytes(result.blob.size)}).`
        );
        onNotify('success', `PDF fusionné téléchargé (${result.pageCount} pages).`);
      }
    } catch (err) {
      setStatus('error');
      setProgress(undefined);
      setStatusMsg(
        err instanceof Error ? err.message : 'Erreur lors de la fusion des documents PDF.'
      );
    }
  };

  const totalPages = items.reduce((acc, it) => acc + it.pageCount, 0);
  const totalSize = items.reduce((acc, it) => acc + it.size, 0);

  return (
    <div className="flex flex-col gap-5 p-5 sm:p-6 overflow-y-auto h-full">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-ui-border pb-4">
        <div>
          <h2 className="text-xl font-extrabold text-ui-ink">
            Fusionner des PDF
          </h2>
          <p className="text-sm text-ui-ink-muted mt-0.5">
            Assemblez plusieurs fichiers PDF dans l’ordre de votre choix avec aperçu de la première page.
          </p>
        </div>

        {items.length > 0 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => addInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-ui-border-strong bg-ui-surface-muted hover:bg-ui-surface-hover text-ui-ink hover:border-ui-accent cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Ajouter d’autres PDF
            </button>
            <button
              type="button"
              onClick={clearAll}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-ui-border-strong bg-ui-surface-muted hover:bg-ui-surface-hover text-ui-ink hover:border-rose-500 hover:text-rose-500 cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Tout vider
            </button>
          </div>
        )}
        <input
          ref={addInputRef}
          type="file"
          accept=".pdf,application/pdf"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) handleAddFiles(e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      <ProgressBanner status={status} message={statusMsg} progress={progress} />

      {items.length === 0 ? (
        <DropZone
          title="Glissez-déposez vos fichiers PDF ici"
          description="Sélectionnez plusieurs documents PDF pour vérifier leurs couvertures, les réordonner par glisser-déposer et les fusionner instantanément."
          accept=".pdf,application/pdf"
          multiple
          primaryButtonLabel="Sélectionner des PDF"
          onFiles={handleAddFiles}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* Liste réordonnable avec miniature 1re page */}
          <div className="lg:col-span-2 space-y-2.5">
            <div className="flex items-center justify-between text-xs text-ui-ink-muted">
              <span>Glissez-déposez les lignes pour modifier l’ordre de fusion.</span>
              <span className="font-mono-num">
                {items.length} fichiers · {totalPages} pages · {formatBytes(totalSize)}
              </span>
            </div>

            <div className="space-y-2">
              {items.map((item, idx) => {
                const isDragging = dragIndex === idx;
                const isTarget = dragOverIndex === idx && dragIndex !== null && dragIndex !== idx;

                return (
                  <div
                    key={item.id}
                    draggable
                    onDragStart={(e) => {
                      setDragIndex(idx);
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', String(idx));
                    }}
                    onDragEnd={() => {
                      setDragIndex(null);
                      setDragOverIndex(null);
                    }}
                    onDragOver={(e) => {
                      if (dragIndex === null) return;
                      e.preventDefault();
                      if (dragOverIndex !== idx) setDragOverIndex(idx);
                    }}
                    onDrop={(e) => {
                      if (dragIndex === null) return;
                      e.preventDefault();
                      if (dragIndex !== idx) moveItem(dragIndex, idx);
                      setDragIndex(null);
                      setDragOverIndex(null);
                    }}
                    className={`flex items-center gap-3 p-3 rounded-xl border bg-ui-surface ui-card cursor-grab active:cursor-grabbing transition-all ${
                      isDragging
                        ? 'opacity-40 border-ui-border-strong'
                        : isTarget
                          ? 'border-ui-accent ring-2 ring-ui-accent/25'
                          : 'border-ui-border hover:border-ui-accent/70'
                    }`}
                  >
                    <GripVertical className="w-4 h-4 text-ui-ink-muted shrink-0" />

                    {/* Miniature de la 1re page du PDF */}
                    {item.thumbUrl ? (
                      <div className="w-11 h-14 rounded-md border border-ui-border bg-ui-surface-muted overflow-hidden shrink-0 flex items-center justify-center">
                        <img
                          src={item.thumbUrl}
                          alt={`Aperçu ${item.name}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-contain pointer-events-none"
                        />
                      </div>
                    ) : (
                      <div className="w-11 h-14 rounded-md bg-ui-accent-soft text-ui-accent-text flex items-center justify-center shrink-0">
                        <FileText className="w-5 h-5" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-ui-ink truncate">
                        {item.name}
                      </div>
                      <div className="text-xs text-ui-ink-muted font-mono-num mt-0.5">
                        #{idx + 1} · {item.pageCount} page{item.pageCount > 1 ? 's' : ''} ·{' '}
                        {formatBytes(item.size)}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveItem(idx, idx - 1)}
                        title="Monter"
                        aria-label="Monter"
                        className="p-1.5 rounded-lg border border-ui-border text-ui-ink-muted hover:text-ui-ink hover:border-ui-accent disabled:opacity-35 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === items.length - 1}
                        onClick={() => moveItem(idx, idx + 1)}
                        title="Descendre"
                        aria-label="Descendre"
                        className="p-1.5 rounded-lg border border-ui-border text-ui-ink-muted hover:text-ui-ink hover:border-ui-accent disabled:opacity-35 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        title="Supprimer"
                        aria-label="Supprimer"
                        className="p-1.5 rounded-lg border border-ui-border text-ui-ink-muted hover:text-rose-500 hover:border-rose-500 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-2">
              <DropZone
                compact
                title="Ajouter d’autres fichiers PDF"
                description="Glissez-déposez des PDF supplémentaires ici"
                accept=".pdf,application/pdf"
                multiple
                primaryButtonLabel="Ajouter des PDF"
                onFiles={handleAddFiles}
              />
            </div>
          </div>

          {/* Panneau fusion */}
          <div className="rounded-xl border border-ui-border bg-ui-surface ui-card p-5 space-y-4">
            <h3 className="text-sm font-bold text-ui-ink">
              Résumé de la fusion
            </h3>

            <dl className="space-y-2 text-sm border-y border-ui-border py-3">
              <div className="flex justify-between">
                <dt className="text-ui-ink-muted">Fichiers PDF</dt>
                <dd className="font-mono-num font-semibold text-ui-ink">
                  {items.length}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ui-ink-muted">Pages totales</dt>
                <dd className="font-mono-num font-semibold text-ui-ink">
                  {totalPages}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ui-ink-muted">Poids source</dt>
                <dd className="font-mono-num font-semibold text-ui-ink">
                  {formatBytes(totalSize)}
                </dd>
              </div>
            </dl>

            <div className="space-y-1.5">
              <label
                htmlFor="merge-filename"
                className="text-xs font-semibold text-ui-ink-muted"
              >
                Nom du fichier final
              </label>
              <div className="flex items-center">
                <input
                  id="merge-filename"
                  type="text"
                  value={outputName}
                  onChange={(e) => setOutputName(e.target.value)}
                  className="flex-1 min-w-0 px-3 py-2 text-sm rounded-l-lg border border-r-0 border-ui-border-strong bg-ui-surface-muted text-ui-ink focus:outline-none focus:border-ui-accent"
                />
                <span className="px-3 py-2 text-xs font-mono-num font-semibold rounded-r-lg border border-ui-border-strong bg-ui-surface-hover text-ui-ink-muted">
                  .pdf
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                disabled={items.length < 2 || status === 'loading'}
                onClick={() => handleMerge(false)}
                className="w-full py-2.5 px-4 rounded-lg text-sm font-bold ui-btn-primary disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" />
                Fusionner et télécharger ({totalPages} p.)
              </button>

              <button
                type="button"
                disabled={items.length < 2 || status === 'loading'}
                onClick={() => handleMerge(true)}
                className="w-full py-2 px-3 rounded-lg text-xs font-semibold border border-ui-border-strong bg-ui-surface-muted hover:bg-ui-surface-hover text-ui-ink disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Scissors className="w-3.5 h-3.5" />
                Fusionner et ouvrir dans Organiser / Découper
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
