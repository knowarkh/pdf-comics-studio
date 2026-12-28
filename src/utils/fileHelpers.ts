import JSZip from 'jszip';
import type { ComicPage } from '../types';

let uidSeq = 1;
export function createUid(prefix = 'item'): string {
  return `${prefix}-${Date.now()}-${uidSeq++}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 o';
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
}

export function slugifyFilename(name: string, fallback = 'document'): string {
  const slug = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return slug || fallback;
}

export function naturalCompare(a: string, b: string): number {
  return a.localeCompare(b, 'fr', { numeric: true, sensitivity: 'base' });
}

export function getRoleLabel(idx: number, total: number): string {
  if (idx === 0) return 'Couverture';
  if (idx === total - 1 && total >= 3) return '4e de couv.';
  return `Page ${idx}`;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function loadImageDimensions(url: string): Promise<{ w: number; h: number } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Erreur de lecture du fichier.'));
    reader.readAsDataURL(blob);
  });
}

export function compressImageToDataUrl(
  src: string,
  quality: number,
  maxDim = 2000
): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      try {
        let w = img.naturalWidth;
        let h = img.naturalHeight;
        if (maxDim > 0 && Math.max(w, h) > maxDim) {
          const sc = maxDim / Math.max(w, h);
          w = Math.round(w * sc);
          h = Math.round(h * sc);
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Contexte 2D indisponible');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const out = canvas.toDataURL('image/jpeg', quality);
        canvas.width = 0;
        canvas.height = 0;
        resolve(out);
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error("Impossible de charger l'image."));
    img.src = src;
  });
}

export function convertImageToBlob(
  src: string,
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp',
  quality: number,
  maxDim?: number
): Promise<{ blob: Blob; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      let w = img.naturalWidth;
      let h = img.naturalHeight;
      if (maxDim && maxDim > 0 && Math.max(w, h) > maxDim) {
        const sc = maxDim / Math.max(w, h);
        w = Math.max(1, Math.round(w * sc));
        h = Math.max(1, Math.round(h * sc));
      }
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Contexte 2D indisponible.'));
        return;
      }
      if (mimeType === 'image/jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
      }
      ctx.drawImage(img, 0, 0, w, h);
      canvas.toBlob(
        (blob) => {
          canvas.width = 0;
          canvas.height = 0;
          if (!blob) {
            reject(new Error('Échec de conversion de l’image.'));
            return;
          }
          resolve({ blob, width: w, height: h });
        },
        mimeType,
        mimeType === 'image/png' ? undefined : quality
      );
    };
    img.onerror = () => reject(new Error("Impossible de décoder l'image."));
    img.src = src;
  });
}

export const IMAGE_EXT_REGEX = /\.(png|jpe?g|webp|avif|gif|bmp)$/i;
const SAFE_RASTER_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/avif',
  'image/gif',
  'image/bmp',
]);

const MAX_CBZ_PAGES = 500;
const MAX_CBZ_TOTAL_BYTES = 400 * 1024 * 1024; // 400 Mo décompressés max

export function sanitizeFilename(rawName: string, fallback = 'fichier'): string {
  const leaf = rawName.replace(/\\/g, '/').split('/').pop() || '';
  const cleaned = Array.from(leaf)
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 0x20 && code !== 0x7f && !'<>:"|?*'.includes(ch);
    })
    .join('')
    .replace(/^\.+/, '')
    .trim();
  return cleaned || fallback;
}

export function isImageFile(file: File): boolean {
  if (file.type === 'image/svg+xml' || /\.svgz?$/i.test(file.name)) {
    return false;
  }
  return SAFE_RASTER_MIMES.has(file.type) || IMAGE_EXT_REGEX.test(file.name);
}

export function isCbzFile(file: File): boolean {
  return /\.cbz$/i.test(file.name) || file.type === 'application/vnd.comicbook+zip';
}

export function isPdfFile(file: File): boolean {
  return file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
}

export async function extractImagesFromCbz(
  file: File,
  onProgress?: (current: number, total: number) => void
): Promise<ComicPage[]> {
  const zip = await JSZip.loadAsync(file);
  const imageEntries = Object.values(zip.files)
    .filter((entry) => {
      const normalized = entry.name.replace(/\\/g, '/');
      const leaf = normalized.split('/').pop() || '';
      return (
        !entry.dir &&
        !normalized.startsWith('__MACOSX/') &&
        !leaf.startsWith('.') &&
        IMAGE_EXT_REGEX.test(leaf)
      );
    })
    .sort((a, b) => naturalCompare(a.name, b.name));

  if (imageEntries.length > MAX_CBZ_PAGES) {
    throw new Error(
      `Archive trop volumineuse (${imageEntries.length} images détectées, maximum ${MAX_CBZ_PAGES} pages par archive).`
    );
  }

  const pages: ComicPage[] = [];
  let accumulatedBytes = 0;

  try {
    for (let i = 0; i < imageEntries.length; i++) {
      onProgress?.(i + 1, imageEntries.length);
      const entry = imageEntries[i];
      const ext = entry.name.split('.').pop()?.toLowerCase() || 'jpg';
      const mime =
        ext === 'png'
          ? 'image/png'
          : ext === 'webp'
            ? 'image/webp'
            : ext === 'avif'
              ? 'image/avif'
              : 'image/jpeg';
      const rawBlob = await entry.async('blob');
      accumulatedBytes += rawBlob.size;
      if (accumulatedBytes > MAX_CBZ_TOTAL_BYTES) {
        throw new Error(
          `Taille décompressée excessive (> ${Math.round(MAX_CBZ_TOTAL_BYTES / (1024 * 1024))} Mo). Extraction interrompue pour protéger votre navigateur.`
        );
      }

      const typedBlob = new Blob([rawBlob], { type: mime });
      const src = URL.createObjectURL(typedBlob);
      const meta = await loadImageDimensions(src);
      if (meta) {
        const cleanName = sanitizeFilename(entry.name, `page-${i + 1}.${ext}`);
        pages.push({
          id: createUid('cbz'),
          src,
          name: cleanName,
          w: meta.w,
          h: meta.h,
          size: typedBlob.size,
          file: typedBlob,
          isObjectUrl: true,
        });
      } else {
        URL.revokeObjectURL(src);
      }
    }
    return pages;
  } catch (err) {
    revokeComicPages(pages);
    throw err;
  }
}

export function revokeComicPages(pages: ComicPage[]): void {
  for (const p of pages) {
    if (p.isObjectUrl && p.src.startsWith('blob:')) {
      URL.revokeObjectURL(p.src);
    }
  }
}
