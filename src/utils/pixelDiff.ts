export const DEFAULT_DIFF_THRESHOLD = 24;
export const DEFAULT_DIFF_MAX_WIDTH = 960;

export interface PixelDiffResult {
  output: Uint8ClampedArray;
  changedPixels: number;
  totalPixels: number;
  percent: number;
}

export interface ImageDiffOptions {
  maxWidth?: number;
  threshold?: number;
  isCancelled?: () => boolean;
}

export function loadImageElement(
  src: string,
  errorMessage = 'Failed to decode image.'
): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(errorMessage));
    img.src = src;
  });
}

export function computePixelDiffDimensions(
  widthA: number,
  heightA: number,
  widthB: number,
  heightB: number,
  maxWidth = DEFAULT_DIFF_MAX_WIDTH
): { width: number; height: number } {
  const baseW = Math.max(widthA, widthB);
  const baseH = Math.max(heightA, heightB);
  const scale = maxWidth > 0 && baseW > maxWidth ? maxWidth / baseW : 1;
  return {
    width: Math.max(1, Math.round(baseW * scale)),
    height: Math.max(1, Math.round(baseH * scale)),
  };
}

export function computePixelBufferDiff(
  dataA: Uint8ClampedArray,
  dataB: Uint8ClampedArray,
  threshold = DEFAULT_DIFF_THRESHOLD
): PixelDiffResult {
  const rawLen = Math.min(dataA.length, dataB.length);
  const pixelBytes = rawLen - (rawLen % 4);
  const totalPixels = pixelBytes / 4;
  const output = new Uint8ClampedArray(pixelBytes);

  let changedPixels = 0;

  for (let i = 0; i < pixelBytes; i += 4) {
    const dr = Math.abs(dataA[i] - dataB[i]);
    const dg = Math.abs(dataA[i + 1] - dataB[i + 1]);
    const db = Math.abs(dataA[i + 2] - dataB[i + 2]);
    const delta = (dr + dg + db) / 3;

    if (delta > threshold) {
      changedPixels++;
      // Corail-magenta vif pour les pixels modifiés
      output[i] = 244;
      output[i + 1] = 45;
      output[i + 2] = 92;
      output[i + 3] = 255;
    } else {
      // Fond grisé atténué pour situer la zone dans la page
      const luma = Math.round(
        (dataB[i] * 0.3 + dataB[i + 1] * 0.59 + dataB[i + 2] * 0.11) * 0.45 + 140
      );
      output[i] = luma;
      output[i + 1] = luma;
      output[i + 2] = luma;
      output[i + 3] = 255;
    }
  }

  const percent = totalPixels > 0 ? (changedPixels / totalPixels) * 100 : 0;
  return { output, changedPixels, totalPixels, percent };
}

function drawImageContain(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  width: number,
  height: number
): void {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  const fit = Math.min(
    width / Math.max(1, img.naturalWidth),
    height / Math.max(1, img.naturalHeight)
  );
  const dw = img.naturalWidth * fit;
  const dh = img.naturalHeight * fit;
  ctx.drawImage(img, (width - dw) / 2, (height - dh) / 2, dw, dh);
}

export async function computeImageDiffBlob(
  urlA: string,
  urlB: string,
  options: ImageDiffOptions = {}
): Promise<{ blob: Blob; percent: number } | null> {
  const {
    maxWidth = DEFAULT_DIFF_MAX_WIDTH,
    threshold = DEFAULT_DIFF_THRESHOLD,
    isCancelled,
  } = options;

  const [imgA, imgB] = await Promise.all([loadImageElement(urlA), loadImageElement(urlB)]);
  if (isCancelled?.()) return null;

  const { width: w, height: h } = computePixelDiffDimensions(
    imgA.naturalWidth,
    imgA.naturalHeight,
    imgB.naturalWidth,
    imgB.naturalHeight,
    maxWidth
  );

  const canvasA = document.createElement('canvas');
  const canvasB = document.createElement('canvas');
  const canvasOut = document.createElement('canvas');
  canvasA.width = canvasB.width = canvasOut.width = w;
  canvasA.height = canvasB.height = canvasOut.height = h;

  try {
    const ctxA = canvasA.getContext('2d');
    const ctxB = canvasB.getContext('2d');
    const ctxOut = canvasOut.getContext('2d');
    if (!ctxA || !ctxB || !ctxOut) return null;

    drawImageContain(ctxA, imgA, w, h);
    drawImageContain(ctxB, imgB, w, h);

    const dataA = ctxA.getImageData(0, 0, w, h).data;
    const dataB = ctxB.getImageData(0, 0, w, h).data;
    const diff = computePixelBufferDiff(dataA, dataB, threshold);

    const outImg = ctxOut.createImageData(w, h);
    outImg.data.set(diff.output);
    ctxOut.putImageData(outImg, 0, 0);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvasOut.toBlob((b) => resolve(b), 'image/png')
    );

    if (!blob || isCancelled?.()) return null;
    return { blob, percent: diff.percent };
  } finally {
    canvasA.width = canvasB.width = canvasOut.width = 0;
    canvasA.height = canvasB.height = canvasOut.height = 0;
  }
}
