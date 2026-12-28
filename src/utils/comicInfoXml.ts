export interface ComicInfoForm {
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

export const EMPTY_COMIC_INFO: ComicInfoForm = {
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

export function sanitizeArchivePath(rawPath: string): string | null {
  const parts = rawPath
    .replace(/\\/g, '/')
    .split('/')
    .map((seg) => seg.trim())
    .filter((seg) => seg.length > 0 && seg !== '.' && seg !== '..');
  return parts.length > 0 ? parts.join('/') : null;
}

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildComicInfoXml(form: ComicInfoForm): string {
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

export function parseComicInfoXml(xmlText: string, detectedPages: number): ComicInfoForm {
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
