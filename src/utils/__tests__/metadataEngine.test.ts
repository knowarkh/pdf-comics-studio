import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import {
  MetadataEngineError,
  parseKeywordsList,
  readPdfMetadata,
  writePdfMetadata,
} from '../metadataEngine';

describe('metadataEngine', () => {
  it('parses comma and semicolon separated keyword lists', () => {
    expect(parseKeywordsList('bd, comics ;  manga,  , 2026')).toEqual([
      'bd',
      'comics',
      'manga',
      '2026',
    ]);
    expect(parseKeywordsList('   ')).toEqual([]);
  });

  it('constructs typed MetadataEngineError instances', () => {
    const err = new MetadataEngineError('CBZ_TOO_MANY_ENTRIES', 'Too many entries', 750);
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('MetadataEngineError');
    expect(err.code).toBe('CBZ_TOO_MANY_ENTRIES');
    expect(err.count).toBe(750);
  });

  it('writes and reads back PDF metadata cleanly', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([400, 600]);
    const initialBytes = await doc.save();

    const updatedBytes = await writePdfMetadata(initialBytes, {
      title: '  Mon Album  ',
      author: 'ArkhWorks',
      subject: 'BD Test',
      keywords: 'bd, test; 2026',
      creator: 'PDF & Comics Studio',
      producer: 'ArkhWorks',
    });

    const result = await readPdfMetadata(updatedBytes);
    expect(result.pageCount).toBe(1);
    expect(result.isEncrypted).toBe(false);
    expect(result.form.title).toBe('Mon Album');
    expect(result.form.author).toBe('ArkhWorks');
    expect(result.form.subject).toBe('BD Test');
    expect(result.form.keywords).toContain('bd');
    expect(result.form.keywords).toContain('2026');
  });
});
