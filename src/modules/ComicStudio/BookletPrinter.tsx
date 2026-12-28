import { useEffect, useMemo, useState } from 'react';
import { Printer } from 'lucide-react';
import type { ComicPage } from '../../types';
import { getRoleLabel } from '../../utils/fileHelpers';

interface BookletPrinterProps {
  pages: ComicPage[];
  onGoToOrganize: () => void;
}

type LayoutMode = 'booklet' | 'full';
type SideFilter = 'all' | 'recto' | 'verso';

interface PrintSlot {
  blank?: boolean;
  src?: string;
  role: string;
}

interface BookletSheetData {
  key: string;
  caption: string;
  left: PrintSlot;
  right: PrintSlot;
}

export function BookletPrinter({ pages, onGoToOrganize }: BookletPrinterProps) {
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('booklet');
  const [sideFilter, setSideFilter] = useState<SideFilter>('all');
  const [safeMargin, setSafeMargin] = useState(true);
  const [foldMarks, setFoldMarks] = useState(true);

  useEffect(() => {
    const styleEl = document.getElementById('print-page-style');
    if (!styleEl) return;
    styleEl.textContent =
      layoutMode === 'booklet'
        ? '@page { size: A4 landscape; margin: 0; }'
        : '@page { size: A4 portrait; margin: 0; }';
  }, [layoutMode]);

  const bookletData = useMemo(() => {
    if (pages.length === 0) return { paddedCount: 0, sheetsCount: 0, sheets: [] as BookletSheetData[] };

    const arr: PrintSlot[] = pages.map((p, idx) => ({
      src: p.src,
      role: getRoleLabel(idx, pages.length),
    }));
    const rem = arr.length % 4;
    if (rem !== 0) {
      const needed = 4 - rem;
      const pos = arr.length >= 2 ? arr.length - 1 : arr.length;
      for (let i = 0; i < needed; i++) {
        arr.splice(pos, 0, { blank: true, role: 'Page blanche' });
      }
    }

    const N = arr.length;
    const sheetsCount = N / 4;
    const sheets: BookletSheetData[] = [];

    for (let s = 0; s < sheetsCount; s++) {
      const rL = arr[N - 1 - 2 * s];
      const rR = arr[2 * s];
      const vL = arr[2 * s + 1];
      const vR = arr[N - 2 - 2 * s];

      if (sideFilter === 'all' || sideFilter === 'recto') {
        sheets.push({
          key: `sheet-${s}-recto`,
          caption: `Feuille ${s + 1} — RECTO (${rL.role} | ${rR.role})`,
          left: rL,
          right: rR,
        });
      }
      if (sideFilter === 'all' || sideFilter === 'verso') {
        sheets.push({
          key: `sheet-${s}-verso`,
          caption: `Feuille ${s + 1} — VERSO (${vL.role} | ${vR.role})`,
          left: vL,
          right: vR,
        });
      }
    }

    return { paddedCount: N, sheetsCount, sheets };
  }, [pages, sideFilter]);

  const handlePrint = () => {
    const styleEl = document.getElementById('print-page-style');
    if (styleEl) {
      styleEl.textContent =
        layoutMode === 'booklet'
          ? '@page { size: A4 landscape; margin: 0; }'
          : '@page { size: A4 portrait; margin: 0; }';
    }
    window.print();
  };

  if (pages.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center gap-4 no-print">
        <Printer className="w-12 h-12 text-ui-ink-muted/60" />
        <div className="space-y-1">
          <h3 className="text-base font-bold text-ui-ink">
            Aucune page à imprimer
          </h3>
          <p className="text-sm text-ui-ink-muted max-w-md">
            Chargez d’abord des pages dans l’onglet Organiser pour préparer l’imposition Livret A5 ou Pleine page A4.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoToOrganize}
          className="px-4 py-2 rounded-lg text-sm font-semibold ui-btn-primary cursor-pointer"
        >
          Aller dans Organiser
        </button>
      </div>
    );
  }

  return (
    <div className={`flex-1 overflow-y-auto ${safeMargin ? '' : 'no-print-margin'}`}>
      {/* Barre d'options impression */}
      <div className="no-print sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 px-5 py-3 bg-ui-surface border-b border-ui-border">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={layoutMode}
            onChange={(e) => setLayoutMode(e.target.value as LayoutMode)}
            aria-label="Format d'impression"
            className="px-3 py-2 text-sm font-medium rounded-lg border border-ui-border-strong bg-ui-surface-muted text-ui-ink cursor-pointer"
          >
            <option value="booklet">Livret A5 plié (A4 Paysage recto-verso)</option>
            <option value="full">Pleine page A4 (1 page / feuille)</option>
          </select>

          {layoutMode === 'booklet' && (
            <select
              value={sideFilter}
              onChange={(e) => setSideFilter(e.target.value as SideFilter)}
              aria-label="Filtrer les faces"
              className="px-3 py-2 text-sm font-medium rounded-lg border border-ui-border-strong bg-ui-surface-muted text-ui-ink cursor-pointer"
            >
              <option value="all">Toutes les faces (Recto + Verso)</option>
              <option value="recto">Rectos seuls (passe 1)</option>
              <option value="verso">Versos seuls (passe 2)</option>
            </select>
          )}

          <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium border border-ui-border-strong bg-ui-surface-muted text-ui-ink cursor-pointer">
            <input
              type="checkbox"
              checked={safeMargin}
              onChange={(e) => setSafeMargin(e.target.checked)}
              className="accent-ui-accent"
            />
            Marge imprimante (4 mm)
          </label>

          {layoutMode === 'booklet' && (
            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium border border-ui-border-strong bg-ui-surface-muted text-ui-ink cursor-pointer">
              <input
                type="checkbox"
                checked={foldMarks}
                onChange={(e) => setFoldMarks(e.target.checked)}
                className="accent-ui-accent"
              />
              Repères de pliure
            </label>
          )}
        </div>

        <button
          type="button"
          onClick={handlePrint}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold ui-btn-primary cursor-pointer whitespace-nowrap"
        >
          <Printer className="w-4 h-4" />
          Imprimer / Sauver en PDF
        </button>
      </div>

      {/* Conseils d'impression */}
      <div className="no-print px-5 py-2.5 text-xs bg-ui-accent-soft border-b border-ui-border text-ui-ink">
        {layoutMode === 'booklet' ? (
          <>
            <strong className="text-ui-accent-text">
              Livret A5 ({bookletData.paddedCount} pages = {bookletData.sheetsCount} feuille
              {bookletData.sheetsCount > 1 ? 's' : ''} A4 recto-verso) :
            </strong>{' '}
            Paysage · Recto-verso <strong>bords courts</strong> · Marges <strong>Aucune</strong> ·
            Échelle <strong>100 %</strong>.
          </>
        ) : (
          <>
            <strong className="text-ui-accent-text">
              Pleine page A4 ({pages.length} pages) :
            </strong>{' '}
            Portrait · Marges <strong>Aucune</strong> · Échelle <strong>100 %</strong>. Astuce :
            choisissez « Enregistrer au format PDF ».
          </>
        )}
      </div>

      {/* Zone de feuilles (seule zone visible à l'impression via print-only-container) */}
      <div className="print-only-container py-7 px-4 pb-16 flex flex-col items-center gap-7">
        {layoutMode === 'booklet'
          ? bookletData.sheets.map((sheet) => (
              <div key={sheet.key} className="sheet-block flex flex-col items-center gap-2 w-full">
                <div className="no-print text-xs font-bold text-ui-accent-text font-mono-num">
                  {sheet.caption}
                </div>
                <div className="print-sheet booklet-sheet">
                  {[sheet.left, sheet.right].map((slot, idx) => (
                    <div key={idx} className="print-half">
                      {slot.blank ? (
                        <div className="blank-slot w-full h-full flex items-center justify-center text-slate-500 border border-dashed border-slate-300 text-xs text-center p-3">
                          Page intérieure blanche (auto-ajoutée)
                        </div>
                      ) : (
                        <img src={slot.src} alt={slot.role} referrerPolicy="no-referrer" />
                      )}
                    </div>
                  ))}
                  {foldMarks && (
                    <>
                      <div className="fold-mark-top" />
                      <div className="fold-mark-bottom" />
                    </>
                  )}
                </div>
              </div>
            ))
          : pages.map((page, idx) => (
              <div key={page.id} className="sheet-block flex flex-col items-center gap-2 w-full">
                <div className="no-print text-xs font-bold text-ui-accent-text font-mono-num">
                  Feuille {idx + 1} — {getRoleLabel(idx, pages.length)}
                </div>
                <div className="print-sheet full-sheet">
                  <img
                    src={page.src}
                    alt={getRoleLabel(idx, pages.length)}
                    referrerPolicy="no-referrer"
                  />
                </div>
              </div>
            ))}
      </div>
    </div>
  );
}
