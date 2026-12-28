import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import type { ComicMeta, ComicPage } from '../types';
import {
  blobToDataUrl,
  compressImageToDataUrl,
  convertImageToBlob,
  downloadBlob,
  slugifyFilename,
} from './fileHelpers';

function escapeHtml(s: string): string {
  return String(s).replace(/[&<>"']/g, (c) => {
    const map: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return map[c] || c;
  });
}

export type HtmlExportQuality = '0.86' | '0.93' | 'original';

/**
 * Exporte la BD en 1 fichier HTML autonome contenant le lecteur Flipbook 3D
 * complet (mode BD/Manga, son Web Audio, zoom HD, plein écran, thème clair/sombre)
 * et toutes les pages embarquées en Base64.
 */
export async function exportComicToHtml(
  pages: ComicPage[],
  meta: ComicMeta,
  theme: 'dark' | 'light',
  quality: HtmlExportQuality,
  onProgress?: (current: number, total: number) => void,
  locale: 'fr' | 'en' = 'fr'
): Promise<{ filename: string; size: number }> {
  const dataUrls: string[] = [];

  for (let i = 0; i < pages.length; i++) {
    onProgress?.(i + 1, pages.length);
    const p = pages[i];
    if (p.src.startsWith('data:')) {
      if (quality === 'original') {
        dataUrls.push(p.src);
      } else {
        dataUrls.push(await compressImageToDataUrl(p.src, Number(quality)));
      }
    } else if (p.file) {
      const raw = await blobToDataUrl(p.file);
      dataUrls.push(quality === 'original' ? raw : await compressImageToDataUrl(raw, Number(quality)));
    } else {
      dataUrls.push(
        await compressImageToDataUrl(p.src, quality === 'original' ? 0.95 : Number(quality))
      );
    }
  }

  const payload = {
    title: meta.title || (locale === 'en' ? 'My Comic Book' : 'Ma BD / Comic Book'),
    badge: meta.badge || '',
    rtl: Boolean(meta.rtl),
    theme,
    pages: dataUrls,
  };
  const safeJson = JSON.stringify(payload).replace(/[<>&\u2028\u2029]/g, (ch) => {
    const map: Record<string, string> = {
      '<': '\\u003c',
      '>': '\\u003e',
      '&': '\\u0026',
      '\u2028': '\\u2028',
      '\u2029': '\\u2029',
    };
    return map[ch] || ch;
  });

  const html = buildStandaloneFlipbookHtml(meta.title || 'Comic Book', safeJson, locale);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const slug = slugifyFilename(meta.title, 'mon-comic-book');
  const filename = `${slug}.html`;
  downloadBlob(blob, filename);
  return { filename, size: blob.size };
}

/**
 * Exporte la BD au format archive .cbz (ZIP d'images numérotées).
 */
export async function exportComicToCbz(
  pages: ComicPage[],
  meta: ComicMeta,
  onProgress?: (current: number, total: number) => void
): Promise<{ filename: string; size: number }> {
  const zip = new JSZip();
  const padLen = Math.max(3, String(pages.length).length);

  for (let i = 0; i < pages.length; i++) {
    onProgress?.(i + 1, pages.length);
    const p = pages[i];
    const num = String(i + 1).padStart(padLen, '0');
    let blob: Blob;
    let ext: string;

    if (p.file) {
      blob = p.file;
      if (p.file.type === 'image/png' || /\.png$/i.test(p.name)) ext = 'png';
      else if (p.file.type === 'image/webp' || /\.webp$/i.test(p.name)) ext = 'webp';
      else ext = 'jpg';
    } else {
      const converted = await convertImageToBlob(p.src, 'image/jpeg', 0.92);
      blob = converted.blob;
      ext = 'jpg';
    }

    zip.file(`${num}.${ext}`, blob);
  }

  const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
  const slug = slugifyFilename(meta.title, 'mon-comic-book');
  const filename = `${slug}.cbz`;
  downloadBlob(blob, filename);
  return { filename, size: blob.size };
}

/**
 * Exporte la BD au format .pdf (chaque page adaptée aux dimensions de l'image).
 */
export async function exportComicToPdf(
  pages: ComicPage[],
  meta: ComicMeta,
  onProgress?: (current: number, total: number) => void
): Promise<{ filename: string; size: number }> {
  const pdfDoc = await PDFDocument.create();
  if (meta.title) pdfDoc.setTitle(meta.title);

  for (let i = 0; i < pages.length; i++) {
    onProgress?.(i + 1, pages.length);
    const p = pages[i];
    const { blob } = await convertImageToBlob(p.src, 'image/jpeg', 0.9);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const embedded = await pdfDoc.embedJpg(bytes);

    // Normalise vers une largeur standard de ~595pt (A4) en conservant le ratio exact
    const scale = 595.28 / Math.max(1, embedded.width);
    const pageW = embedded.width * scale;
    const pageH = embedded.height * scale;
    const page = pdfDoc.addPage([pageW, pageH]);
    page.drawImage(embedded, { x: 0, y: 0, width: pageW, height: pageH });
  }

  const pdfBytes = await pdfDoc.save();
  const copy = new Uint8Array(pdfBytes.byteLength);
  copy.set(pdfBytes);
  const blob = new Blob([copy.buffer], { type: 'application/pdf' });
  const slug = slugifyFilename(meta.title, 'mon-comic-book');
  const filename = `${slug}.pdf`;
  downloadBlob(blob, filename);
  return { filename, size: blob.size };
}

function buildStandaloneFlipbookHtml(
  title: string,
  safeJson: string,
  locale: 'fr' | 'en' = 'fr'
): string {
  const isEn = locale === 'en';
  const ui = {
    modeTwo: isEn ? '2 pages' : '2 pages',
    modeOne: isEn ? '1 page' : '1 page',
    zoom: 'Zoom',
    sound: isEn ? 'Sound' : 'Son',
    soundTitle: isEn ? 'Page flip sound' : 'Son de page',
    theme: isEn ? 'Theme' : 'Thème',
    themeTitle: isEn ? 'Light / Dark theme' : 'Thème Clair / Sombre',
    fs: isEn ? 'Fullscreen' : 'Plein écran',
    fsTitle: isEn ? 'Fullscreen (F)' : 'Plein écran (F)',
    left: isEn ? 'Left' : 'Gauche',
    right: isEn ? 'Right' : 'Droite',
    pageAlt: isEn ? 'Comic page' : 'Page BD',
    cover: isEn ? 'Cover' : 'Couverture',
    backCover: isEn ? 'Back cover' : '4e de couverture',
    hints: isEn
      ? '← → or click · Z = Zoom · F = Fullscreen'
      : '← → ou clic · Z = Zoom · F = Plein écran',
    closeZoom: isEn ? 'Close (Esc)' : 'Fermer (Échap)',
    spacerHint: isEn
      ? 'Turn the page for the back cover.'
      : 'Tournez la page pour la 4e de couverture.',
  };

  return `<!DOCTYPE html>
<html lang="${locale}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <style>
    :root {
      --bg: #0b0e14;
      --bg-glow-1: rgba(56, 189, 248, 0.08);
      --bg-glow-2: rgba(245, 185, 53, 0.08);
      --panel: rgba(20, 25, 35, 0.96);
      --surface: #18202e;
      --surface-hover: #233046;
      --border: #263247;
      --accent: #f5b935;
      --accent-text: #111111;
      --blue: #38bdf8;
      --text: #e8eef7;
      --muted: #8b9bb4;
      --page-bg: #10141c;
      --flip-ms: 700ms;
    }
    body.light-theme {
      --bg: #e7ebf2;
      --bg-glow-1: rgba(56, 189, 248, 0.12);
      --bg-glow-2: rgba(245, 185, 53, 0.12);
      --panel: rgba(255, 255, 255, 0.96);
      --surface: #f1f5f9;
      --surface-hover: #e2e8f0;
      --border: #cbd5e1;
      --accent: #d97706;
      --accent-text: #ffffff;
      --blue: #0284c7;
      --text: #0f172a;
      --muted: #475569;
      --page-bg: #ffffff;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      height: 100%; height: 100dvh; width: 100%; overflow: hidden;
      background: radial-gradient(circle at 20% 20%, var(--bg-glow-1), transparent 45%),
                  radial-gradient(circle at 80% 80%, var(--bg-glow-2), transparent 45%), var(--bg);
      color: var(--text);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      user-select: none; -webkit-user-select: none;
    }
    #app { display: flex; flex-direction: column; height: 100%; width: 100%; }
    header {
      height: 54px; padding: 0 16px; display: flex; align-items: center;
      justify-content: space-between; gap: 12px; background: var(--panel);
      border-bottom: 1px solid var(--border); flex-shrink: 0;
    }
    .brand { display: flex; align-items: center; gap: 10px; min-width: 0; }
    .badge {
      background: var(--accent); color: var(--accent-text); font-weight: 900;
      font-size: 11px; letter-spacing: 0.08em; padding: 3px 8px; border-radius: 4px;
      text-transform: uppercase; flex-shrink: 0;
    }
    .badge:empty { display: none; }
    .title { font-weight: 800; font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .toolbar { display: flex; align-items: center; gap: 7px; flex-shrink: 0; }
    button {
      appearance: none; border: 1px solid var(--border); background: var(--surface);
      color: var(--text); padding: 6px 11px; border-radius: 7px; font-size: 13px;
      font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; gap: 6px;
      transition: background 0.15s, border-color 0.15s;
    }
    button:hover { background: var(--surface-hover); border-color: var(--blue); }
    button:disabled { opacity: 0.35; cursor: not-allowed; }
    button.active { border-color: var(--accent); color: var(--accent); }
    button.primary { background: var(--accent); color: var(--accent-text); border-color: transparent; font-weight: 800; }
    #stage {
      flex: 1; min-height: 0; position: relative; display: flex;
      align-items: center; justify-content: center; overflow: hidden; padding: 14px 58px;
    }
    .nav-arrow {
      position: absolute; top: 50%; transform: translateY(-50%);
      width: 44px; height: 64px; border-radius: 10px; font-size: 22px;
      justify-content: center; background: var(--panel); z-index: 40;
    }
    #prevBtn { left: 12px; }
    #nextBtn { right: 12px; }
    .book-wrapper { perspective: 2400px; display: flex; align-items: center; justify-content: center; }
    .book { position: relative; transform-style: preserve-3d; transition: transform var(--flip-ms) cubic-bezier(0.645, 0.045, 0.355, 1); }
    .book.closed-front { transform: translateX(-25%); }
    .book.open { transform: translateX(0); }
    .book.closed-back { transform: translateX(25%); }
    .sheet {
      position: absolute; top: 0; left: 50%; width: 50%; height: 100%;
      transform-origin: left center; transform-style: preserve-3d;
      transition: transform var(--flip-ms) cubic-bezier(0.645, 0.045, 0.355, 1); cursor: pointer;
    }
    .sheet.flipped { transform: rotateY(-180deg); }
    .face {
      position: absolute; inset: 0; backface-visibility: hidden; -webkit-backface-visibility: hidden;
      overflow: hidden; background: var(--page-bg); box-shadow: 0 18px 45px rgba(0,0,0,0.55);
    }
    .face.front { border-radius: 0 5px 5px 0; }
    .face.back { transform: rotateY(180deg); border-radius: 5px 0 0 5px; }
    .face img { width: 100%; height: 100%; object-fit: contain; display: block; background: var(--page-bg); pointer-events: none; }
    .face.front::after, .face.back::after { content: ""; position: absolute; top: 0; bottom: 0; width: 22px; pointer-events: none; }
    .face.front::after { left: 0; background: linear-gradient(to right, rgba(0,0,0,0.42), rgba(0,0,0,0.08) 45%, transparent); }
    .face.back::after { right: 0; background: linear-gradient(to left, rgba(0,0,0,0.42), rgba(0,0,0,0.08) 45%, transparent); }
    body.rtl-mode .book.closed-front { transform: translateX(25%); }
    body.rtl-mode .book.closed-back { transform: translateX(-25%); }
    body.rtl-mode .sheet { left: 0; transform-origin: right center; }
    body.rtl-mode .sheet.flipped { transform: rotateY(180deg); }
    body.rtl-mode .face.front { border-radius: 5px 0 0 5px; }
    body.rtl-mode .face.back { border-radius: 0 5px 5px 0; }
    body.rtl-mode .face.front::after { left: auto; right: 0; background: linear-gradient(to left, rgba(0,0,0,0.42), rgba(0,0,0,0.08) 45%, transparent); }
    body.rtl-mode .face.back::after { right: auto; left: 0; background: linear-gradient(to right, rgba(0,0,0,0.42), rgba(0,0,0,0.08) 45%, transparent); }
    .spacer-page {
      width: 100%; height: 100%; display: flex; flex-direction: column; align-items: center;
      justify-content: center; text-align: center; padding: 28px;
      background: radial-gradient(circle at center, var(--surface) 0%, var(--page-bg) 80%);
      border: 6px solid var(--border); color: var(--text); gap: 12px;
    }
    .spacer-tag { color: var(--accent); font-weight: 900; font-size: 13px; letter-spacing: 0.14em; text-transform: uppercase; border: 1px solid var(--accent); padding: 4px 10px; border-radius: 4px; }
    .single-view { display: none; max-width: 100%; max-height: 100%; box-shadow: 0 20px 50px rgba(0,0,0,0.6); border-radius: 6px; overflow: hidden; cursor: pointer; }
    .single-view img { display: block; max-width: calc(100vw - 116px); max-height: calc(100dvh - 130px); object-fit: contain; }
    body.single-mode .book-wrapper { display: none; }
    body.single-mode .single-view { display: block; }
    footer {
      height: 44px; padding: 0 16px; display: flex; align-items: center; justify-content: space-between;
      gap: 12px; background: var(--panel); border-top: 1px solid var(--border); font-size: 13px; color: var(--muted); flex-shrink: 0;
    }
    .nav-center { display: flex; align-items: center; justify-content: center; flex: 1; max-width: 340px; }
    .dots { display: flex; align-items: center; gap: 6px; }
    .dot { width: 8px; height: 8px; border-radius: 999px; background: var(--border); cursor: pointer; transition: all 0.2s; }
    .dot.active { width: 22px; background: var(--accent); }
    #pageSlider { width: 100%; accent-color: var(--accent); cursor: pointer; display: none; }
    .modal-backdrop { position: fixed; inset: 0; background: rgba(6,8,12,0.9); backdrop-filter: blur(4px); z-index: 250; display: none; align-items: center; justify-content: center; padding: 20px; }
    .modal-backdrop.open { display: flex; }
    .zoom-scroll { width: 100%; height: 100%; overflow: auto; display: flex; align-items: flex-start; justify-content: center; flex-wrap: wrap; gap: 16px; padding: 50px 12px 20px; }
    .zoom-scroll img { width: min(92vw, 960px); height: auto; border-radius: 6px; box-shadow: 0 16px 50px rgba(0,0,0,0.8); }
    #closeZoom { position: fixed; top: 14px; right: 18px; z-index: 260; }
    @media (max-width: 760px) {
      .hide-mobile { display: none; }
      #stage { padding: 10px 44px; }
      .nav-arrow { width: 36px; height: 52px; font-size: 18px; }
      #prevBtn { left: 6px; } #nextBtn { right: 6px; }
    }
  </style>
</head>
<body>
  <div id="app">
    <header>
      <div class="brand">
        <span class="badge" id="badgeEl"></span>
        <span class="title" id="titleEl"></span>
      </div>
      <div class="toolbar">
        <button id="modeBtn">${ui.modeTwo}</button>
        <button id="zoomBtn">${ui.zoom}</button>
        <button id="soundBtn" class="active" title="${ui.soundTitle}">${ui.sound}</button>
        <button id="themeBtn" title="${ui.themeTitle}">${ui.theme}</button>
        <button id="fsBtn" class="hide-mobile" title="${ui.fsTitle}">${ui.fs}</button>
      </div>
    </header>
    <main id="stage">
      <button id="prevBtn" class="nav-arrow" aria-label="${ui.left}">‹</button>
      <div class="book-wrapper"><div class="book closed-front" id="book"></div></div>
      <div class="single-view" id="singleView"><img id="singleImg" alt="${ui.pageAlt}" /></div>
      <button id="nextBtn" class="nav-arrow" aria-label="${ui.right}">›</button>
    </main>
    <footer>
      <div id="pageLabel">${ui.cover}</div>
      <div class="nav-center">
        <div class="dots" id="dots"></div>
        <input id="pageSlider" type="range" min="0" max="0" value="0" />
      </div>
      <div class="hide-mobile" style="font-size:12px;">${ui.hints}</div>
    </footer>
    <div id="zoomModal" class="modal-backdrop">
      <button id="closeZoom" class="primary">${ui.closeZoom}</button>
      <div class="zoom-scroll" id="zoomScroll"></div>
    </div>
  </div>
  <script>
    window.__EMBEDDED_COMIC__ = ${safeJson};
    (() => {
      const data = window.__EMBEDDED_COMIC__;
      const SAFE_IMG_RE = /^data:image\\/(png|jpe?g|webp|avif|gif|bmp);base64,/i;
      const state = { title: String(data.title || 'Comic Book'), badge: String(data.badge || ''), rtl: !!data.rtl, theme: data.theme === 'light' ? 'light' : 'dark' };
      const pages = (Array.isArray(data.pages) ? data.pages : [])
        .filter((src) => typeof src === 'string' && SAFE_IMG_RE.test(src))
        .map((src, i) => ({ src, name: 'page-' + (i + 1) }));
      const bookEl = document.getElementById('book');
      const stage = document.getElementById('stage');
      const singleView = document.getElementById('singleView');
      const singleImg = document.getElementById('singleImg');
      const prevBtn = document.getElementById('prevBtn');
      const nextBtn = document.getElementById('nextBtn');
      const modeBtn = document.getElementById('modeBtn');
      const zoomBtn = document.getElementById('zoomBtn');
      const soundBtn = document.getElementById('soundBtn');
      const themeBtn = document.getElementById('themeBtn');
      const fsBtn = document.getElementById('fsBtn');
      const pageLabel = document.getElementById('pageLabel');
      const dotsEl = document.getElementById('dots');
      const pageSlider = document.getElementById('pageSlider');
      const zoomModal = document.getElementById('zoomModal');
      const zoomScroll = document.getElementById('zoomScroll');
      const closeZoom = document.getElementById('closeZoom');

      document.getElementById('titleEl').textContent = state.title;
      document.getElementById('badgeEl').textContent = state.badge;
      document.body.classList.toggle('light-theme', state.theme === 'light');
      document.body.classList.toggle('rtl-mode', state.rtl);

      let bookPages = [...pages];
      if (bookPages.length >= 3 && bookPages.length % 2 === 1) bookPages.splice(bookPages.length - 1, 0, { spacer: true });
      else if (bookPages.length === 1) bookPages.push({ spacer: true });

      let sheets = [], currentSheet = 0, currentSingle = 0, singleMode = window.innerWidth < 768, soundOn = true, pageRatio = 2 / 3, audioCtx = null;

      function playFlipSound() {
        if (!soundOn) return;
        try {
          if (!audioCtx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return; audioCtx = new C(); }
          if (audioCtx.state === 'suspended') audioCtx.resume();
          const dur = 0.18, sr = audioCtx.sampleRate, buf = audioCtx.createBuffer(1, sr * dur, sr), d = buf.getChannelData(0);
          for (let i = 0; i < d.length; i++) { const t = i / d.length; d[i] = (Math.random() * 2 - 1) * Math.sin(t * Math.PI) * Math.pow(1 - t, 0.6) * 0.24; }
          const s = audioCtx.createBufferSource(); s.buffer = buf;
          const f = audioCtx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(1400, audioCtx.currentTime); f.frequency.exponentialRampToValueAtTime(420, audioCtx.currentTime + dur); f.Q.value = 1.2;
          s.connect(f); f.connect(audioCtx.destination); s.start();
        } catch(e) {}
      }

      function createFace(p) {
        if (p.spacer) {
          const div = document.createElement('div');
          div.className = 'spacer-page';
          if (state.badge) {
            const tag = document.createElement('div');
            tag.className = 'spacer-tag';
            tag.textContent = state.badge;
            div.appendChild(tag);
          }
          const h2 = document.createElement('h2');
          h2.textContent = state.title;
          div.appendChild(h2);
          const pEl = document.createElement('p');
          pEl.textContent = ${JSON.stringify(ui.spacerHint)};
          div.appendChild(pEl);
          return div;
        }
        const img = document.createElement('img'); img.src = p.src; img.alt = ${JSON.stringify(ui.pageAlt)}; return img;
      }

      for (let i = 0; i < bookPages.length / 2; i++) {
        const sheet = document.createElement('div'); sheet.className = 'sheet';
        const front = document.createElement('div'); front.className = 'face front'; front.appendChild(createFace(bookPages[i * 2]));
        const back = document.createElement('div'); back.className = 'face back'; back.appendChild(createFace(bookPages[i * 2 + 1]));
        sheet.appendChild(front); sheet.appendChild(back);
        sheet.addEventListener('click', () => { if (i === currentSheet) goNext(); else if (i === currentSheet - 1) goPrev(); });
        bookEl.appendChild(sheet); sheets.push(sheet);
      }

      function resizeBook() {
        const aw = Math.max(240, stage.clientWidth - 116), ah = Math.max(220, stage.clientHeight - 24), r = pageRatio * 2;
        let w, h; if (aw / ah > r) { h = ah; w = h * r; } else { w = aw; h = w / r; }
        bookEl.style.width = Math.floor(w) + 'px'; bookEl.style.height = Math.floor(h) + 'px';
      }

      function updateZ(moving = -1) {
        sheets.forEach((s, i) => { s.style.zIndex = i === moving ? sheets.length + 20 : i < currentSheet ? i + 1 : sheets.length - i; });
      }

      function renderNav(count, active, onSel) {
        if (count <= 16) {
          dotsEl.style.display = 'flex'; pageSlider.style.display = 'none'; dotsEl.innerHTML = '';
          for (let i = 0; i < count; i++) {
            const d = document.createElement('div'); d.className = 'dot' + (i === active ? ' active' : '');
            d.addEventListener('click', () => onSel(i)); dotsEl.appendChild(d);
          }
        } else {
          dotsEl.style.display = 'none'; pageSlider.style.display = 'block'; pageSlider.max = count - 1; pageSlider.value = active;
          pageSlider.oninput = () => onSel(Number(pageSlider.value));
        }
      }

      function render(moving = -1) {
        document.body.classList.toggle('single-mode', singleMode);
        modeBtn.textContent = singleMode ? '1 page' : '2 pages';
        if (singleMode) {
          singleImg.src = pages[currentSingle].src;
          prevBtn.disabled = state.rtl ? currentSingle >= pages.length - 1 : currentSingle <= 0;
          nextBtn.disabled = state.rtl ? currentSingle <= 0 : currentSingle >= pages.length - 1;
          pageLabel.textContent = 'Page ' + (currentSingle + 1) + ' / ' + pages.length;
          renderNav(pages.length, currentSingle, (i) => { if (i !== currentSingle) { playFlipSound(); currentSingle = i; render(); } });
        } else {
          bookEl.classList.remove('closed-front', 'open', 'closed-back');
          bookEl.classList.add(currentSheet === 0 ? 'closed-front' : currentSheet === sheets.length ? 'closed-back' : 'open');
          updateZ(moving);
          sheets.forEach((s, i) => s.classList.toggle('flipped', i < currentSheet));
          if (moving !== -1) setTimeout(() => updateZ(-1), 720);
          prevBtn.disabled = state.rtl ? currentSheet >= sheets.length : currentSheet <= 0;
          nextBtn.disabled = state.rtl ? currentSheet <= 0 : currentSheet >= sheets.length;
          if (currentSheet === 0) pageLabel.textContent = ${JSON.stringify(ui.cover)};
          else if (currentSheet === sheets.length) pageLabel.textContent = ${JSON.stringify(ui.backCover)};
          else { const p1 = currentSheet * 2 - 1, p2 = currentSheet * 2; pageLabel.textContent = bookPages[p2] && bookPages[p2].spacer ? 'Page ' + p1 : 'Pages ' + p1 + ' – ' + p2; }
          renderNav(sheets.length + 1, currentSheet, (i) => { if (i !== currentSheet) { playFlipSound(); const mv = i > currentSheet ? currentSheet : i; currentSheet = i; render(mv); } });
        }
      }

      function goNext() { if (singleMode) { if (currentSingle < pages.length - 1) { playFlipSound(); currentSingle++; render(); } } else if (currentSheet < sheets.length) { const mv = currentSheet; playFlipSound(); currentSheet++; render(mv); } }
      function goPrev() { if (singleMode) { if (currentSingle > 0) { playFlipSound(); currentSingle--; render(); } } else if (currentSheet > 0) { currentSheet--; playFlipSound(); render(currentSheet); } }
      function goLeft() { state.rtl ? goNext() : goPrev(); }
      function goRight() { state.rtl ? goPrev() : goNext(); }

      prevBtn.addEventListener('click', goLeft); nextBtn.addEventListener('click', goRight);
      singleView.addEventListener('click', (e) => { const r = singleView.getBoundingClientRect(); if (e.clientX - r.left < r.width * 0.35) goLeft(); else goRight(); });
      modeBtn.addEventListener('click', () => { singleMode = !singleMode; if (singleMode) currentSingle = Math.min(pages.length - 1, currentSheet === 0 ? 0 : currentSheet * 2 - 1); else currentSheet = Math.min(sheets.length, Math.ceil(currentSingle / 2)); resizeBook(); render(); });
      soundBtn.addEventListener('click', () => { soundOn = !soundOn; soundBtn.classList.toggle('active', soundOn); });
      themeBtn.addEventListener('click', () => { state.theme = state.theme === 'dark' ? 'light' : 'dark'; document.body.classList.toggle('light-theme', state.theme === 'light'); });
      fsBtn.addEventListener('click', () => { if (!document.fullscreenElement) document.documentElement.requestFullscreen?.(); else document.exitFullscreen?.(); });
      zoomBtn.addEventListener('click', () => {
        zoomScroll.innerHTML = ''; let list = [];
        if (singleMode) list = [pages[currentSingle].src];
        else if (currentSheet === 0) list = [bookPages[0].src];
        else if (currentSheet === sheets.length) list = [bookPages[bookPages.length - 1].src];
        else { const a = bookPages[currentSheet * 2 - 1], b = bookPages[currentSheet * 2]; if (state.rtl) { if (b && !b.spacer) list.push(b.src); if (a && !a.spacer) list.push(a.src); } else { if (a && !a.spacer) list.push(a.src); if (b && !b.spacer) list.push(b.src); } }
        list.forEach((src) => { const img = document.createElement('img'); img.src = src; zoomScroll.appendChild(img); });
        zoomModal.classList.add('open');
      });
      closeZoom.addEventListener('click', () => zoomModal.classList.remove('open'));
      zoomModal.addEventListener('click', (e) => { if (e.target === zoomModal || e.target === zoomScroll) zoomModal.classList.remove('open'); });
      window.addEventListener('keydown', (e) => {
        if (zoomModal.classList.contains('open')) { if (e.key === 'Escape' || e.key.toLowerCase() === 'z') zoomModal.classList.remove('open'); return; }
        if (e.key === 'ArrowRight') { e.preventDefault(); goRight(); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); goLeft(); }
        else if (e.key === ' ') { e.preventDefault(); goNext(); }
        else if (e.key.toLowerCase() === 'z') zoomBtn.click();
        else if (e.key.toLowerCase() === 'f') fsBtn.click();
      });
      let tx = null;
      stage.addEventListener('touchstart', (e) => { tx = e.changedTouches[0].clientX; }, { passive: true });
      stage.addEventListener('touchend', (e) => { if (tx === null) return; const dx = e.changedTouches[0].clientX - tx; if (dx < -45) goRight(); else if (dx > 45) goLeft(); tx = null; }, { passive: true });
      window.addEventListener('resize', resizeBook);

      const probe = new Image();
      probe.onload = () => { if (probe.naturalWidth && probe.naturalHeight) pageRatio = probe.naturalWidth / probe.naturalHeight; resizeBook(); render(); };
      probe.onerror = () => { resizeBook(); render(); };
      probe.src = pages[0].src;
    })();
  </script>
</body>
</html>`;
}
