import { describe, expect, it } from 'vitest';
import {
  EMPTY_COMIC_INFO,
  buildComicInfoXml,
  escapeXml,
  sanitizeArchivePath,
} from '../comicInfoXml';

describe('comicInfoXml', () => {
  it('sanitizes archive paths and strips traversal segments', () => {
    expect(sanitizeArchivePath('folder/../ch1/001.jpg')).toBe('folder/ch1/001.jpg');
    expect(sanitizeArchivePath('..\\..\\evil.png')).toBe('evil.png');
    expect(sanitizeArchivePath('../../../')).toBeNull();
  });

  it('escapes XML special characters', () => {
    expect(escapeXml(`Tom & Jerry <"Vol. 1"> 'FR'`)).toBe(
      'Tom &amp; Jerry &lt;&quot;Vol. 1&quot;&gt; &apos;FR&apos;'
    );
  });

  it('builds valid ComicInfo.xml with escaped values and omits empty tags', () => {
    const xml = buildComicInfoXml({
      ...EMPTY_COMIC_INFO,
      title: 'Tome 1 & <Bonus>',
      series: 'ArkhWorks',
      pageCount: 24,
      manga: 'YesAndRightToLeft',
    });

    expect(xml).toContain('<Title>Tome 1 &amp; &lt;Bonus&gt;</Title>');
    expect(xml).toContain('<Series>ArkhWorks</Series>');
    expect(xml).toContain('<PageCount>24</PageCount>');
    expect(xml).toContain('<Manga>YesAndRightToLeft</Manga>');
    expect(xml).not.toContain('<Writer>');
  });
});
