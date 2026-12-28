/**
 * Parse une plage de pages de type "1-3, 5, 8-10" en numéros de page triés et uniques (1-indexés).
 */
export function parsePageRange(input: string, maxPages: number): number[] {
  if (maxPages <= 0) return [];
  const trimmed = input.trim();
  if (!trimmed) {
    return Array.from({ length: maxPages }, (_, i) => i + 1);
  }
  const set = new Set<number>();
  const parts = trimmed.split(/[,;]+/).slice(0, 500);
  for (const part of parts) {
    const token = part.trim();
    if (!token) continue;
    const rangeMatch = token.match(/^(\d+)\s*-\s*(\d+)$/);
    if (rangeMatch) {
      let start = Number(rangeMatch[1]);
      let end = Number(rangeMatch[2]);
      if (start > end) [start, end] = [end, start];
      for (let p = Math.max(1, start); p <= Math.min(maxPages, end); p++) {
        set.add(p);
      }
    } else if (/^\d+$/.test(token)) {
      const p = Number(token);
      if (p >= 1 && p <= maxPages) set.add(p);
    }
  }
  return Array.from(set).sort((a, b) => a - b);
}
