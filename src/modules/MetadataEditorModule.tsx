import { useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import {
  BookOpen,
  Code2,
  Download,
  Eraser,
  FileCode,
  FileText,
  Loader2,
  Tag,
  Upload,
} from 'lucide-react';
import type { NotifyFn } from '../types';
import { DropZone } from '../components/DropZone';
import { ProgressBanner } from '../components/ProgressBanner';
import {
  IMAGE_EXT_REGEX,
  downloadBlob,
  formatBytes,
  isCbzFile,
  isPdfFile,
  naturalCompare,
  slugifyFilename,
} from '../utils/fileHelpers';
import {
  closePdfDocument,
  loadPdfDocument,
  pdfBytesToBlob,
  renderPdfPageToBlob,
} from '../utils/pdfWorker';

interface MetadataEditorModuleProps {
  onNotify: NotifyFn;
}

interface PdfMetadataForm {
  title: string;
  author: string;
  subject: string;
  keywords: string;
  creator: string;
  producer: string;
}

interface ComicInfoForm {
  title: string;
  series: string;
  number: string;
  volume: string;
  count: string;
  writer: string;
  penciller: string;
  colorist: string;
  publisher: string;
  year: string;
  languageISO: string;
  genre: string;
  manga: 'Unknown' | 'No' | 'Yes' | 'YesAndRightToLeft';
  ageRating: string;
  web: string;
  summary: string;
  pageCount: number;
}

const EMPTY_PDF_META: PdfMetadataForm = {
  title: '',
  author: '',
  subject: '',
  keywords: '',
  creator: '',
  producer: '',
};

const EMPTY_COMIC_INFO: ComicInfoForm = {
  title: '',
  series: '',
  number: '',
  volume: '',
  count: '',
  writer: '',
  penciller: '',
  colorist: '',
  publisher: '',
  year: '',
  languageISO: 'fr',
  genre: '',
  manga: 'No',
  ageRating: '',
  web: '',
  summary: '',
  pageCount: 0,
};

const MAX_CBZ_ARCHIVE_BYTES = 450 * 1024 * 1024;
const MAX_CBZ_ENTRIES = 600;
const MAX_COMIC_INFO_XML_BYTES = 2 * 1024 * 1024;
const MAX_COVER_IMAGE_BYTES = 30 * 1024 * 1024;

function sanitizeArchivePath(rawPath: string): string | null {
  const parts = rawPath
    .replace(/\\/g, '/')
    .split('/')
    .map((seg) => seg.trim())
    .filter((seg) => seg.length > 0 && seg !== '.' && seg !== '..');
  return parts.length > 0 ? parts.join('/') : null;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildComicInfoXml(form: ComicInfoForm): string {
  const lines: string[] = [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<ComicInfo xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">',
  ];

  const pushTag = (tag: string, value: string | number) => {
    const str = String(value).trim();
    if (!str) return;
    lines.push(`  <${tag}>${escapeXml(str)}</${tag}>`);
  };

  pushTag('Title', form.title);
  pushTag('Series', form.series);
  pushTag('Number', form.number);
  pushTag('Count', form.count);
  pushTag('Volume', form.volume);
  pushTag('Summary', form.summary);
  pushTag('Year', form.year);
  pushTag('Writer', form.writer);
  pushTag('Penciller', form.penciller);
  pushTag('Colorist', form.colorist);
  pushTag('Publisher', form.publisher);
  pushTag('Genre', form.genre);
  pushTag('Web', form.web);
  if (form.pageCount > 0) {
    pushTag('PageCount', form.pageCount);
  }
  pushTag('LanguageISO', form.languageISO);
  if (form.manga !== 'Unknown') {
    pushTag('Manga', form.manga);
  }
  pushTag('AgeRating', form.ageRating);

  lines.push('</ComicInfo>');
  return lines.join('\n');
}

function parseComicInfoXml(xmlText: string, detectedPages: number): ComicInfoForm {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  if (doc.querySelector('parsererror')) {
    return { ...EMPTY_COMIC_INFO, pageCount: detectedPages };
  }

  const getTag = (name: string): string => {
    const el = doc.getElementsByTagName(name)[0];
    return el?.textContent?.trim() ?? '';
  };

  const rawManga = getTag('Manga');
  const manga: ComicInfoForm['manga'] =
    rawManga === 'Yes' || rawManga === 'YesAndRightToLeft' || rawManga === 'No'
      ? rawManga
      : 'Unknown';

  return {
    title: getTag('Title'),
    series: getTag('Series'),
    number: getTag('Number'),
    volume: getTag('Volume'),
    count: getTag('Count'),
    writer: getTag('Writer'),
    penciller: getTag('Penciller'),
    colorist: getTag('Colorist'),
    publisher: getTag('Publisher'),
    year: getTag('Year'),
    languageISO: getTag('LanguageISO') || 'fr',
    genre: getTag('Genre'),
    manga,
    ageRating: getTag('AgeRating'),
    web: getTag('Web'),
    summary: getTag('Summary'),
    pageCount: detectedPages || Number(getTag('PageCount')) || 0,
  };
}

export function MetadataEditorModule({ onNotify }: MetadataEditorModuleProps) {
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [fileMode, setFileMode] = useState<'pdf' | 'cbz' | null>(null);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [hasExistingComicInfo, setHasExistingComicInfo] = useState(false);

  const [pdfForm, setPdfForm] = useState<PdfMetadataForm>(EMPTY_PDF_META);
  const [pdfDates, setPdfDates] = useState<{ created?: string; modified?: string }>({});
  const [comicForm, setComicForm] = useState<ComicInfoForm>(EMPTY_COMIC_INFO);
  const [showXmlPreview, setShowXmlPreview] = useState(false);

  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [statusMsg, setStatusMsg] = useState('');
  const [progress, setProgress] = useState<number | undefined>(undefined);
  const [saving, setSaving] = useState(false);

  const coverUrlRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (coverUrlRef.current) {
        URL.revokeObjectURL(coverUrlRef.current);
        coverUrlRef.current = null;
      }
    };
  }, []);

  const setManagedCoverUrl = (nextUrl: string | null) => {
    if (coverUrlRef.current) {
      URL.revokeObjectURL(coverUrlRef.current);
    }
    coverUrlRef.current = nextUrl;
    setCoverUrl(nextUrl);
  };

  const xmlPreview = useMemo(() => buildComicInfoXml(comicForm), [comicForm]);

  const handleLoadFile = async (incoming: FileList | File[]) => {
    const file = Array.from(incoming).find((f) => isPdfFile(f) || isCbzFile(f));
    if (!file) {
      onNotify('error', 'Veuillez sélectionner un fichier .pdf ou .cbz.');
      return;
    }

    setStatus('loading');
    setStatusMsg(`Lecture des métadonnées de ${file.name}…`);
    setProgress(undefined);
    setManagedCoverUrl(null);
    setHasExistingComicInfo(false);

    try {
      if (isPdfFile(file)) {
        const bytes = await file.arrayBuffer();
        const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
        if (doc.isEncrypted) {
          onNotify(
            'info',
            'Ce PDF est protégé par chiffrement : la lecture ou la réécriture des métadonnées peut être limitée.'
          );
        }

        const rawKeywords = doc.getKeywords();
        const keywordsStr = Array.isArray(rawKeywords)
          ? rawKeywords.join(', ')
          : typeof rawKeywords === 'string'
            ? rawKeywords
            : '';

        const createdDate = doc.getCreationDate();
        const modifiedDate = doc.getModificationDate();

        setPdfForm({
          title: doc.getTitle() ?? '',
          author: doc.getAuthor() ?? '',
          subject: doc.getSubject() ?? '',
          keywords: keywordsStr,
          creator: doc.getCreator() ?? '',
          producer: doc.getProducer() ?? '',
        });
        setPdfDates({
          created: createdDate ? createdDate.toLocaleDateString('fr-FR') : undefined,
          modified: modifiedDate ? modifiedDate.toLocaleDateString('fr-FR') : undefined,
        });
        setPageCount(doc.getPageCount());
        setFileMode('pdf');
        setSourceFile(file);

        // Miniature page 1 via PDF.js
        const proxy = await loadPdfDocument(bytes);
        try {
          if (proxy.numPages > 0) {
            const { blob } = await renderPdfPageToBlob(proxy, 1, {
              scale: 1,
              maxWidth: 360,
              mimeType: 'image/jpeg',
              quality: 0.85,
            });
            setManagedCoverUrl(URL.createObjectURL(blob));
          }
        } finally {
          await closePdfDocument(proxy);
        }

        setStatus('idle');
        setStatusMsg('');
      } else {
        // Mode CBZ
        if (file.size > MAX_CBZ_ARCHIVE_BYTES) {
          throw new Error('Archive CBZ trop volumineuse (> 450 Mo).');
        }
        const zip = await JSZip.loadAsync(file);
        const entries = Object.values(zip.files);
        const imageEntries = entries
          .filter((entry) => {
            const norm = entry.name.replace(/\\/g, '/');
            const leaf = norm.split('/').pop() || '';
            return (
              !entry.dir &&
              !norm.startsWith('__MACOSX/') &&
              !leaf.startsWith('.') &&
              IMAGE_EXT_REGEX.test(leaf)
            );
          })
          .sort((a, b) => naturalCompare(a.name, b.name));

        const comicInfoEntry = entries.find(
          (entry) => !entry.dir && /(^|\/)comicinfo\.xml$/i.test(entry.name.replace(/\\/g, '/'))
        );

        let parsed: ComicInfoForm;
        if (comicInfoEntry) {
          const xmlBytes = await comicInfoEntry.async('uint8array');
          if (xmlBytes.byteLength > MAX_COMIC_INFO_XML_BYTES) {
            throw new Error('Fichier ComicInfo.xml anormalement volumineux (> 2 Mo).');
          }
          const xmlText = new TextDecoder('utf-8').decode(xmlBytes);
          parsed = parseComicInfoXml(xmlText, imageEntries.length);
          setHasExistingComicInfo(true);
        } else {
          const cleanBase = file.name.replace(/\.cbz$/i, '').replace(/[_-]+/g, ' ').trim();
          parsed = {
            ...EMPTY_COMIC_INFO,
            title: cleanBase,
            series: cleanBase,
            pageCount: imageEntries.length,
          };
          setHasExistingComicInfo(false);
        }

        if (imageEntries.length > 0) {
          const rawBlob = await imageEntries[0].async('blob');
          if (rawBlob.size <= MAX_COVER_IMAGE_BYTES) {
            setManagedCoverUrl(URL.createObjectURL(rawBlob));
          }
        }

        setComicForm(parsed);
        setPageCount(imageEntries.length);
        setFileMode('cbz');
        setSourceFile(file);
        setStatus('idle');
        setStatusMsg('');
      }
    } catch (err) {
      setStatus('error');
      setStatusMsg(err instanceof Error ? err.message : 'Impossible de lire ce fichier.');
    }
  };

  const handleSavePdf = async () => {
    if (!sourceFile || fileMode !== 'pdf') return;
    setSaving(true);
    setStatus('loading');
    setStatusMsg('Mise à jour des métadonnées PDF…');
    setProgress(40);

    try {
      const bytes = await sourceFile.arrayBuffer();
      const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });

      doc.setTitle(pdfForm.title.trim());
      doc.setAuthor(pdfForm.author.trim());
      doc.setSubject(pdfForm.subject.trim());
      const kwList = pdfForm.keywords
        .split(/[,;]+/)
        .map((k) => k.trim())
        .filter(Boolean);
      doc.setKeywords(kwList);
      doc.setCreator(pdfForm.creator.trim());
      doc.setProducer(pdfForm.producer.trim());
      doc.setModificationDate(new Date());

      setProgress(85);
      const outBytes = await doc.save();
      const blob = pdfBytesToBlob(outBytes);
      const base = slugifyFilename(sourceFile.name.replace(/\.pdf$/i, ''), 'document');
      downloadBlob(blob, `${base}-meta.pdf`);

      setStatus('success');
      setProgress(undefined);
      setStatusMsg(`Métadonnées PDF enregistrées (${formatBytes(blob.size)}).`);
      onNotify('success', 'PDF mis à jour téléchargé.');
    } catch (err) {
      setStatus('error');
      setProgress(undefined);
      setStatusMsg(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde du PDF.');
    } finally {
      setSaving(false);
    }
  };

  const handleClearPdfMetadata = () => {
    setPdfForm(EMPTY_PDF_META);
    onNotify('info', 'Champs vidés. Cliquez sur « Télécharger le PDF » pour anonymiser le fichier.');
  };

  const handleSaveCbz = async () => {
    if (!sourceFile || fileMode !== 'cbz') return;
    setSaving(true);
    setStatus('loading');
    setStatusMsg('Intégration de ComicInfo.xml dans le fichier .cbz…');
    setProgress(10);

    try {
      const sourceZip = await JSZip.loadAsync(sourceFile);
      const outZip = new JSZip();

      const keptEntries = Object.values(sourceZip.files).filter((entry) => {
        const norm = entry.name.replace(/\\/g, '/');
        if (entry.dir) return false;
        if (norm.startsWith('__MACOSX/')) return false;
        if (/(^|\/)comicinfo\.xml$/i.test(norm)) return false;
        return true;
      });

      if (keptEntries.length > MAX_CBZ_ENTRIES) {
        throw new Error(
          `Archive trop volumineuse (${keptEntries.length} fichiers détectés, maximum ${MAX_CBZ_ENTRIES}).`
        );
      }

      let decompressedTotal = 0;
      for (let i = 0; i < keptEntries.length; i++) {
        const entry = keptEntries[i];
        const safePath = sanitizeArchivePath(entry.name);
        if (!safePath) continue;
        const data = await entry.async('uint8array');
        decompressedTotal += data.byteLength;
        if (decompressedTotal > MAX_CBZ_ARCHIVE_BYTES) {
          throw new Error(
            'Taille décompressée excessive (> 450 Mo). Opération interrompue pour protéger le navigateur.'
          );
        }
        outZip.file(safePath, data, { compression: 'STORE' });
        setProgress(10 + ((i + 1) / Math.max(1, keptEntries.length)) * 65);
      }

      outZip.file('ComicInfo.xml', xmlPreview, { compression: 'DEFLATE' });

      const blob = await outZip.generateAsync(
        { type: 'blob', compression: 'STORE' },
        (meta) => setProgress(75 + meta.percent * 0.25)
      );

      const base = slugifyFilename(
        comicForm.series || comicForm.title || sourceFile.name.replace(/\.cbz$/i, ''),
        'comic'
      );
      downloadBlob(blob, `${base}.cbz`);

      setHasExistingComicInfo(true);
      setStatus('success');
      setProgress(undefined);
      setStatusMsg(`Archive .cbz mise à jour avec ComicInfo.xml (${formatBytes(blob.size)}).`);
      onNotify('success', 'Archive .cbz téléchargée avec ComicInfo.xml.');
    } catch (err) {
      setStatus('error');
      setProgress(undefined);
      setStatusMsg(err instanceof Error ? err.message : 'Erreur lors de la mise à jour du .cbz.');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadXmlOnly = () => {
    const blob = new Blob([xmlPreview], { type: 'application/xml;charset=utf-8' });
    downloadBlob(blob, 'ComicInfo.xml');
    onNotify('success', 'Fichier ComicInfo.xml téléchargé.');
  };

  return (
    <div className="h-full flex flex-col">
      {/* Barre supérieure */}
      <div className="px-6 py-4 border-b border-ui-border bg-ui-sidebar flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-extrabold text-ui-ink">Métadonnées PDF &amp; ComicInfo.xml (CBZ)</h1>
          <p className="text-xs text-ui-ink-muted">
            Consultez, nettoyez ou enrichissez les propriétés d’un PDF ou la fiche ComicInfo.xml d’une archive .cbz.
          </p>
        </div>

        {sourceFile && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-ui-border-strong bg-ui-surface-muted hover:bg-ui-surface-hover text-ui-ink cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Autre fichier
            </button>

            {fileMode === 'pdf' && (
              <>
                <button
                  type="button"
                  onClick={handleClearPdfMetadata}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-ui-border-strong bg-ui-surface-muted hover:bg-ui-surface-hover text-ui-ink cursor-pointer"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  Tout effacer
                </button>
                <button
                  type="button"
                  onClick={handleSavePdf}
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold ui-btn-primary disabled:opacity-45 cursor-pointer"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                  Télécharger le PDF
                </button>
              </>
            )}

            {fileMode === 'cbz' && (
              <>
                <button
                  type="button"
                  onClick={handleDownloadXmlOnly}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-ui-border-strong bg-ui-surface-muted hover:bg-ui-surface-hover text-ui-ink cursor-pointer"
                >
                  <FileCode className="w-3.5 h-3.5" />
                  XML seul
                </button>
                <button
                  type="button"
                  onClick={handleSaveCbz}
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold ui-btn-primary disabled:opacity-45 cursor-pointer"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                  Télécharger le .cbz
                </button>
              </>
            )}
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.cbz,application/pdf,application/vnd.comicbook+zip"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) void handleLoadFile(e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      {/* Corps */}
      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-5xl mx-auto space-y-5">
          <ProgressBanner status={status} message={statusMsg} progress={progress} />

          {!sourceFile ? (
            <DropZone
              title="Déposez un fichier .PDF ou une archive .CBZ"
              description="Pour un PDF : éditez ou anonymisez Titre, Auteur, Sujet et Mots-clés. Pour un .cbz : lisez et générez un fichier standard ComicInfo.xml compatible Komga, Kavita, Panels et CDisplayEx."
              accept=".pdf,.cbz,application/pdf,application/vnd.comicbook+zip"
              multiple={false}
              primaryButtonLabel="Choisir un .PDF ou .CBZ"
              onFiles={handleLoadFile}
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-6 items-start">
              {/* Colonne couverture & résumé fichier */}
              <div className="rounded-xl border border-ui-border bg-ui-surface p-4 space-y-3 ui-card">
                <div className="aspect-[3/4] rounded-lg bg-ui-surface-muted border border-ui-border overflow-hidden flex items-center justify-center">
                  {coverUrl ? (
                    <img src={coverUrl} alt="Couverture" className="w-full h-full object-contain" />
                  ) : (
                    <div className="text-ui-ink-muted flex flex-col items-center gap-2">
                      {fileMode === 'cbz' ? (
                        <BookOpen className="w-8 h-8 opacity-40" />
                      ) : (
                        <FileText className="w-8 h-8 opacity-40" />
                      )}
                      <span className="text-[11px]">Sans aperçu</span>
                    </div>
                  )}
                </div>

                <div className="space-y-1">
                  <div className="flex items-center gap-1.5">
                    <span className="px-1.5 py-0.5 rounded bg-ui-accent-soft text-ui-accent-text text-[10px] font-bold uppercase">
                      {fileMode === 'cbz' ? 'CBZ · ComicInfo' : 'PDF'}
                    </span>
                    {fileMode === 'cbz' && (
                      <span className="text-[10px] text-ui-ink-muted font-medium">
                        {hasExistingComicInfo ? 'XML existant' : 'Nouveau XML'}
                      </span>
                    )}
                  </div>
                  <div className="text-xs font-bold text-ui-ink break-words">{sourceFile.name}</div>
                  <div className="text-[11px] text-ui-ink-muted font-mono-num">
                    {pageCount} page{pageCount > 1 ? 's' : ''} · {formatBytes(sourceFile.size)}
                  </div>
                  {fileMode === 'pdf' && (pdfDates.created || pdfDates.modified) && (
                    <div className="pt-1.5 border-t border-ui-border text-[11px] text-ui-ink-muted space-y-0.5">
                      {pdfDates.created && <div>Créé le : {pdfDates.created}</div>}
                      {pdfDates.modified && <div>Modifié le : {pdfDates.modified}</div>}
                    </div>
                  )}
                </div>
              </div>

              {/* Formulaire d'édition */}
              {fileMode === 'pdf' ? (
                <div className="rounded-xl border border-ui-border bg-ui-surface p-5 space-y-4 ui-card">
                  <div className="flex items-center gap-2">
                    <Tag className="w-4 h-4 text-ui-accent-text" />
                    <h2 className="text-sm font-bold text-ui-ink">Propriétés du document PDF</h2>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="space-y-1.5 sm:col-span-2">
                      <span className="text-xs font-semibold text-ui-ink-muted">Titre</span>
                      <input
                        type="text"
                        value={pdfForm.title}
                        onChange={(e) => setPdfForm((p) => ({ ...p, title: e.target.value }))}
                        placeholder="Titre du document…"
                        className="w-full px-3 py-2 rounded-lg border border-ui-border bg-ui-surface-muted text-sm text-ui-ink"
                      />
                    </label>

                    <label className="space-y-1.5">
                      <span className="text-xs font-semibold text-ui-ink-muted">Auteur</span>
                      <input
                        type="text"
                        value={pdfForm.author}
                        onChange={(e) => setPdfForm((p) => ({ ...p, author: e.target.value }))}
                        placeholder="Nom de l’auteur…"
                        className="w-full px-3 py-2 rounded-lg border border-ui-border bg-ui-surface-muted text-sm text-ui-ink"
                      />
                    </label>

                    <label className="space-y-1.5">
                      <span className="text-xs font-semibold text-ui-ink-muted">Sujet / Description</span>
                      <input
                        type="text"
                        value={pdfForm.subject}
                        onChange={(e) => setPdfForm((p) => ({ ...p, subject: e.target.value }))}
                        placeholder="Thème ou résumé court…"
                        className="w-full px-3 py-2 rounded-lg border border-ui-border bg-ui-surface-muted text-sm text-ui-ink"
                      />
                    </label>

                    <label className="space-y-1.5 sm:col-span-2">
                      <span className="text-xs font-semibold text-ui-ink-muted">
                        Mots-clés (séparés par des virgules)
                      </span>
                      <input
                        type="text"
                        value={pdfForm.keywords}
                        onChange={(e) => setPdfForm((p) => ({ ...p, keywords: e.target.value }))}
                        placeholder="ex : facture, 2026, client"
                        className="w-full px-3 py-2 rounded-lg border border-ui-border bg-ui-surface-muted text-sm text-ui-ink"
                      />
                    </label>

                    <label className="space-y-1.5">
                      <span className="text-xs font-semibold text-ui-ink-muted">Logiciel créateur</span>
                      <input
                        type="text"
                        value={pdfForm.creator}
                        onChange={(e) => setPdfForm((p) => ({ ...p, creator: e.target.value }))}
                        placeholder="PDF & Comics Studio"
                        className="w-full px-3 py-2 rounded-lg border border-ui-border bg-ui-surface-muted text-sm text-ui-ink"
                      />
                    </label>

                    <label className="space-y-1.5">
                      <span className="text-xs font-semibold text-ui-ink-muted">Producteur PDF</span>
                      <input
                        type="text"
                        value={pdfForm.producer}
                        onChange={(e) => setPdfForm((p) => ({ ...p, producer: e.target.value }))}
                        placeholder="Optionnel"
                        className="w-full px-3 py-2 rounded-lg border border-ui-border bg-ui-surface-muted text-sm text-ui-ink"
                      />
                    </label>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="rounded-xl border border-ui-border bg-ui-surface p-5 space-y-4 ui-card">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <BookOpen className="w-4 h-4 text-ui-accent-text" />
                        <h2 className="text-sm font-bold text-ui-ink">Fiche ComicInfo.xml (Standard CBZ)</h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowXmlPreview((v) => !v)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-ui-border bg-ui-surface-muted hover:bg-ui-surface-hover text-[11px] font-semibold text-ui-ink cursor-pointer"
                      >
                        <Code2 className="w-3.5 h-3.5" />
                        {showXmlPreview ? 'Masquer XML' : 'Voir le XML'}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-6 gap-3.5">
                      <label className="space-y-1 sm:col-span-3">
                        <span className="text-xs font-semibold text-ui-ink-muted">Série</span>
                        <input
                          type="text"
                          value={comicForm.series}
                          onChange={(e) => setComicForm((p) => ({ ...p, series: e.target.value }))}
                          placeholder="Nom de la série…"
                          className="w-full px-3 py-2 rounded-lg border border-ui-border bg-ui-surface-muted text-sm text-ui-ink"
                        />
                      </label>

                      <label className="space-y-1 sm:col-span-3">
                        <span className="text-xs font-semibold text-ui-ink-muted">Titre de l’album / tome</span>
                        <input
                          type="text"
                          value={comicForm.title}
                          onChange={(e) => setComicForm((p) => ({ ...p, title: e.target.value }))}
                          placeholder="Titre de ce tome…"
                          className="w-full px-3 py-2 rounded-lg border border-ui-border bg-ui-surface-muted text-sm text-ui-ink"
                        />
                      </label>

                      <label className="space-y-1 sm:col-span-2">
                        <span className="text-xs font-semibold text-ui-ink-muted">Numéro / Tome</span>
                        <input
                          type="text"
                          value={comicForm.number}
                          onChange={(e) => setComicForm((p) => ({ ...p, number: e.target.value }))}
                          placeholder="ex : 1"
                          className="w-full px-3 py-2 rounded-lg border border-ui-border bg-ui-surface-muted text-sm font-mono-num text-ui-ink"
                        />
                      </label>

                      <label className="space-y-1 sm:col-span-2">
                        <span className="text-xs font-semibold text-ui-ink-muted">Total tomes</span>
                        <input
                          type="text"
                          value={comicForm.count}
                          onChange={(e) => setComicForm((p) => ({ ...p, count: e.target.value }))}
                          placeholder="ex : 12"
                          className="w-full px-3 py-2 rounded-lg border border-ui-border bg-ui-surface-muted text-sm font-mono-num text-ui-ink"
                        />
                      </label>

                      <label className="space-y-1 sm:col-span-2">
                        <span className="text-xs font-semibold text-ui-ink-muted">Année</span>
                        <input
                          type="text"
                          value={comicForm.year}
                          onChange={(e) => setComicForm((p) => ({ ...p, year: e.target.value }))}
                          placeholder="ex : 2025"
                          className="w-full px-3 py-2 rounded-lg border border-ui-border bg-ui-surface-muted text-sm font-mono-num text-ui-ink"
                        />
                      </label>

                      <label className="space-y-1 sm:col-span-2">
                        <span className="text-xs font-semibold text-ui-ink-muted">Scénariste</span>
                        <input
                          type="text"
                          value={comicForm.writer}
                          onChange={(e) => setComicForm((p) => ({ ...p, writer: e.target.value }))}
                          placeholder="Writer"
                          className="w-full px-3 py-2 rounded-lg border border-ui-border bg-ui-surface-muted text-sm text-ui-ink"
                        />
                      </label>

                      <label className="space-y-1 sm:col-span-2">
                        <span className="text-xs font-semibold text-ui-ink-muted">Dessinateur</span>
                        <input
                          type="text"
                          value={comicForm.penciller}
                          onChange={(e) => setComicForm((p) => ({ ...p, penciller: e.target.value }))}
                          placeholder="Penciller"
                          className="w-full px-3 py-2 rounded-lg border border-ui-border bg-ui-surface-muted text-sm text-ui-ink"
                        />
                      </label>

                      <label className="space-y-1 sm:col-span-2">
                        <span className="text-xs font-semibold text-ui-ink-muted">Coloriste</span>
                        <input
                          type="text"
                          value={comicForm.colorist}
                          onChange={(e) => setComicForm((p) => ({ ...p, colorist: e.target.value }))}
                          placeholder="Colorist"
                          className="w-full px-3 py-2 rounded-lg border border-ui-border bg-ui-surface-muted text-sm text-ui-ink"
                        />
                      </label>

                      <label className="space-y-1 sm:col-span-3">
                        <span className="text-xs font-semibold text-ui-ink-muted">Éditeur</span>
                        <input
                          type="text"
                          value={comicForm.publisher}
                          onChange={(e) => setComicForm((p) => ({ ...p, publisher: e.target.value }))}
                          placeholder="ex : Dargaud, Glénat, Image…"
                          className="w-full px-3 py-2 rounded-lg border border-ui-border bg-ui-surface-muted text-sm text-ui-ink"
                        />
                      </label>

                      <label className="space-y-1 sm:col-span-3">
                        <span className="text-xs font-semibold text-ui-ink-muted">Genres</span>
                        <input
                          type="text"
                          value={comicForm.genre}
                          onChange={(e) => setComicForm((p) => ({ ...p, genre: e.target.value }))}
                          placeholder="ex : Science-Fiction, Aventure"
                          className="w-full px-3 py-2 rounded-lg border border-ui-border bg-ui-surface-muted text-sm text-ui-ink"
                        />
                      </label>

                      <label className="space-y-1 sm:col-span-2">
                        <span className="text-xs font-semibold text-ui-ink-muted">Sens de lecture</span>
                        <select
                          value={comicForm.manga}
                          onChange={(e) =>
                            setComicForm((p) => ({
                              ...p,
                              manga: e.target.value as ComicInfoForm['manga'],
                            }))
                          }
                          className="w-full px-2.5 py-2 rounded-lg border border-ui-border bg-ui-surface-muted text-xs text-ui-ink"
                        >
                          <option value="No">BD / Comic (G → D)</option>
                          <option value="YesAndRightToLeft">Manga (D → G)</option>
                          <option value="Yes">Manga (standard)</option>
                          <option value="Unknown">Non spécifié</option>
                        </select>
                      </label>

                      <label className="space-y-1 sm:col-span-2">
                        <span className="text-xs font-semibold text-ui-ink-muted">Langue (ISO)</span>
                        <input
                          type="text"
                          value={comicForm.languageISO}
                          onChange={(e) => setComicForm((p) => ({ ...p, languageISO: e.target.value }))}
                          placeholder="fr"
                          maxLength={10}
                          className="w-full px-3 py-2 rounded-lg border border-ui-border bg-ui-surface-muted text-sm font-mono-num text-ui-ink"
                        />
                      </label>

                      <label className="space-y-1 sm:col-span-2">
                        <span className="text-xs font-semibold text-ui-ink-muted">Public</span>
                        <select
                          value={comicForm.ageRating}
                          onChange={(e) => setComicForm((p) => ({ ...p, ageRating: e.target.value }))}
                          className="w-full px-2.5 py-2 rounded-lg border border-ui-border bg-ui-surface-muted text-xs text-ui-ink"
                        >
                          <option value="">Non spécifié</option>
                          <option value="Everyone">Tout public (Everyone)</option>
                          <option value="Everyone 10+">10 ans et +</option>
                          <option value="Teen">Adolescent (Teen)</option>
                          <option value="Mature 17+">Adulte (Mature 17+)</option>
                        </select>
                      </label>

                      <label className="space-y-1 sm:col-span-6">
                        <span className="text-xs font-semibold text-ui-ink-muted">Résumé</span>
                        <textarea
                          rows={3}
                          value={comicForm.summary}
                          onChange={(e) => setComicForm((p) => ({ ...p, summary: e.target.value }))}
                          placeholder="Synopsis ou notes de l’album…"
                          className="w-full px-3 py-2 rounded-lg border border-ui-border bg-ui-surface-muted text-sm text-ui-ink resize-y"
                        />
                      </label>
                    </div>
                  </div>

                  {showXmlPreview && (
                    <div className="rounded-xl border border-ui-border bg-ui-surface p-4 ui-card">
                      <div className="text-xs font-bold text-ui-ink mb-2">Aperçu ComicInfo.xml</div>
                      <pre className="p-3 rounded-lg bg-ui-surface-muted border border-ui-border text-[11px] font-mono-num text-ui-ink overflow-x-auto leading-relaxed">
                        {xmlPreview}
                      </pre>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
