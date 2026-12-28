import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import {
  EMPTY_COMIC_INFO,
  parseComicInfoXml,
  sanitizeArchivePath,
} from './comicInfoXml';
import type { ComicInfoForm } from './comicInfoXml';
import { IMAGE_EXT_REGEX, naturalCompare } from './fileHelpers';

export interface PdfMetadataForm {
  title: string;
  author: string;
  subject: string;
  keywords: string;
  creator: string;
  producer: string;
}

export const EMPTY_PDF_META: PdfMetadataForm = {
  title: '',
  author: '',
  subject: '',
  keywords: '',
  creator: '',
  producer: '',
};

export const MAX_CBZ_ARCHIVE_BYTES = 450 * 1024 * 1024;
export const MAX_CBZ_ENTRIES = 600;
export const MAX_COMIC_INFO_XML_BYTES = 2 * 1024 * 1024;
export const MAX_COVER_IMAGE_BYTES = 30 * 1024 * 1024;

export type MetadataErrorCode =
  | 'CBZ_TOO_LARGE'
  | 'COMIC_INFO_TOO_LARGE'
  | 'CBZ_TOO_MANY_ENTRIES'
  | 'CBZ_DECOMPRESSED_TOO_LARGE';

export class MetadataEngineError extends Error {
  readonly code: MetadataErrorCode;
  readonly count?: number;

  constructor(code: MetadataErrorCode, message: string, count?: number) {
    super(message);
    this.name = 'MetadataEngineError';
    this.code = code;
    this.count = count;
  }
}

export interface PdfMetadataReadResult {
  form: PdfMetadataForm;
  createdDate: Date | undefined;
  modifiedDate: Date | undefined;
  pageCount: number;
  isEncrypted: boolean;
}

export interface CbzMetadataReadResult {
  comicForm: ComicInfoForm;
  pageCount: number;
  hasExistingComicInfo: boolean;
  coverBlob: Blob | null;
}

/**
 * Découpe une chaîne de mots-clés (séparés par virgules ou points-virgules) en tableau propre.
 */
export function parseKeywordsList(keywords: string): string[] {
  return keywords
    .split(/[,;]+/)
    .map((k) => k.trim())
    .filter(Boolean);
}

/**
 * Lit les propriétés d'un document PDF via pdf-lib (avec détection du chiffrement).
 */
export async function readPdfMetadata(
  bytes: ArrayBuffer | Uint8Array
): Promise<PdfMetadataReadResult> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const rawKeywords = doc.getKeywords();
  const keywordsStr = Array.isArray(rawKeywords)
    ? rawKeywords.join(', ')
    : typeof rawKeywords === 'string'
      ? rawKeywords
      : '';

  return {
    form: {
      title: doc.getTitle() ?? '',
      author: doc.getAuthor() ?? '',
      subject: doc.getSubject() ?? '',
      keywords: keywordsStr,
      creator: doc.getCreator() ?? '',
      producer: doc.getProducer() ?? '',
    },
    createdDate: doc.getCreationDate(),
    modifiedDate: doc.getModificationDate(),
    pageCount: doc.getPageCount(),
    isEncrypted: doc.isEncrypted,
  };
}

/**
 * Met à jour les métadonnées d'un document PDF et retourne les octets sérialisés.
 */
export async function writePdfMetadata(
  bytes: ArrayBuffer | Uint8Array,
  form: PdfMetadataForm
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });

  doc.setTitle(form.title.trim());
  doc.setAuthor(form.author.trim());
  doc.setSubject(form.subject.trim());
  doc.setKeywords(parseKeywordsList(form.keywords));
  doc.setCreator(form.creator.trim());
  doc.setProducer(form.producer.trim());
  doc.setModificationDate(new Date());

  return doc.save();
}

/**
 * Lit une archive .cbz : compte les images, extrait ComicInfo.xml et la couverture (avec garde-fous de taille).
 */
export async function readCbzMetadata(file: File): Promise<CbzMetadataReadResult> {
  if (file.size > MAX_CBZ_ARCHIVE_BYTES) {
    throw new MetadataEngineError(
      'CBZ_TOO_LARGE',
      'CBZ archive is too large (> 450 MB).'
    );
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

  let comicForm: ComicInfoForm;
  let hasExistingComicInfo = false;

  if (comicInfoEntry) {
    const xmlBytes = await comicInfoEntry.async('uint8array');
    if (xmlBytes.byteLength > MAX_COMIC_INFO_XML_BYTES) {
      throw new MetadataEngineError(
        'COMIC_INFO_TOO_LARGE',
        'ComicInfo.xml file is abnormally large (> 2 MB).'
      );
    }
    const xmlText = new TextDecoder('utf-8').decode(xmlBytes);
    comicForm = parseComicInfoXml(xmlText, imageEntries.length);
    hasExistingComicInfo = true;
  } else {
    const cleanBase = file.name.replace(/\.cbz$/i, '').replace(/[_-]+/g, ' ').trim();
    comicForm = {
      ...EMPTY_COMIC_INFO,
      title: cleanBase,
      series: cleanBase,
      pageCount: imageEntries.length,
    };
  }

  let coverBlob: Blob | null = null;
  if (imageEntries.length > 0) {
    const rawBlob = await imageEntries[0].async('blob');
    if (rawBlob.size <= MAX_COVER_IMAGE_BYTES) {
      coverBlob = rawBlob;
    }
  }

  return {
    comicForm,
    pageCount: imageEntries.length,
    hasExistingComicInfo,
    coverBlob,
  };
}

/**
 * Réécrit une archive .cbz en y intégrant un fichier ComicInfo.xml mis à jour (avec garde-fous anti-zip-bomb).
 */
export async function writeCbzMetadata(
  file: File,
  comicInfoXml: string,
  onProgress?: (percent: number) => void
): Promise<Blob> {
  const sourceZip = await JSZip.loadAsync(file);
  const outZip = new JSZip();

  const keptEntries = Object.values(sourceZip.files).filter((entry) => {
    const norm = entry.name.replace(/\\/g, '/');
    if (entry.dir) return false;
    if (norm.startsWith('__MACOSX/')) return false;
    if (/(^|\/)comicinfo\.xml$/i.test(norm)) return false;
    return true;
  });

  if (keptEntries.length > MAX_CBZ_ENTRIES) {
    throw new MetadataEngineError(
      'CBZ_TOO_MANY_ENTRIES',
      `Archive has too many entries (${keptEntries.length}, max ${MAX_CBZ_ENTRIES}).`,
      keptEntries.length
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
      throw new MetadataEngineError(
        'CBZ_DECOMPRESSED_TOO_LARGE',
        'Uncompressed archive size exceeds 450 MB limit.'
      );
    }
    outZip.file(safePath, data, { compression: 'STORE' });
    onProgress?.(10 + ((i + 1) / Math.max(1, keptEntries.length)) * 65);
  }

  outZip.file('ComicInfo.xml', comicInfoXml, { compression: 'DEFLATE' });

  return outZip.generateAsync(
    { type: 'blob', compression: 'STORE' },
    (meta) => onProgress?.(75 + meta.percent * 0.25)
  );
}
