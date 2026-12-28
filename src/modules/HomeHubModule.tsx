import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  FileImage,
  Files,
  Image as ImageIcon,
  Lock,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Stamp,
  Tag,
  X,
  Zap,
} from 'lucide-react';
import { useI18n } from '../i18n';
import type { ComicPage, NotifyFn, ToolId } from '../types';
import {
  createUid,
  extractImagesFromCbz,
  isCbzFile,
  isImageFile,
  isPdfFile,
  loadImageDimensions,
} from '../utils/fileHelpers';
import { DropZone } from '../components/DropZone';

interface HomeHubModuleProps {
  comicPageCount: number;
  onSelectTool: (tool: ToolId) => void;
  onSendPdfToOrganize: (file: File) => void;
  onSendImagesToPdf: (files: File[]) => void;
  onSendPagesToStudio: (pages: ComicPage[], title: string) => void;
  onNotify: NotifyFn;
}

interface HubCard {
  id: ToolId;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  featured?: boolean;
}

interface SmartDropState {
  kind: 'pdf' | 'cbz' | 'images';
  files: File[];
  summary: string;
}

export function HomeHubModule({
  comicPageCount,
  onSelectTool,
  onSendPdfToOrganize,
  onSendImagesToPdf,
  onSendPagesToStudio,
  onNotify,
}: HomeHubModuleProps) {
  const { t } = useI18n();
  const [smartDrop, setSmartDrop] = useState<SmartDropState | null>(null);
  const [busy, setBusy] = useState(false);

  const hubGroups = useMemo<{ title: string; items: HubCard[] }[]>(
    () => [
      {
        title: t('Outils PDF', 'PDF Tools'),
        items: [
          {
            id: 'merge-pdf',
            label: t('Fusionner des PDF', 'Merge PDFs'),
            subtitle: t(
              'Assembler plusieurs fichiers dans l’ordre choisi',
              'Combine multiple PDF files in your preferred order'
            ),
            icon: Files,
          },
          {
            id: 'organize-pdf',
            label: t('Organiser / Découper PDF', 'Organize / Split PDF'),
            subtitle: t(
              'Pivoter, supprimer ou extraire des plages de pages',
              'Rotate, delete, or extract custom page ranges'
            ),
            icon: Scissors,
          },
          {
            id: 'pdf-stamp',
            label: t('Numérotation & Filigrane', 'Page Numbers & Watermark'),
            subtitle: t(
              'Folios reliure, en-têtes et tampons PDF',
              'Binding folios, headers, and custom PDF watermarks'
            ),
            icon: Stamp,
          },
          {
            id: 'metadata-editor',
            label: t('Métadonnées PDF & CBZ', 'PDF & CBZ Metadata'),
            subtitle: t(
              'Éditer propriétés PDF, anonymiser ou ComicInfo.xml',
              'Edit PDF properties, scrub metadata, or ComicInfo.xml'
            ),
            icon: Tag,
          },
        ],
      },
      {
        title: t('Images & Contrôle', 'Images & Inspection'),
        items: [
          {
            id: 'images-to-pdf',
            label: 'Images → PDF',
            subtitle: t(
              'Composer un PDF A4, A5, Comic US ou adapté',
              'Build an A4, A5, US Comic, or fitted PDF'
            ),
            icon: ImageIcon,
          },
          {
            id: 'pdf-to-images',
            label: 'PDF → Images / CBZ',
            subtitle: t(
              'Exporter en PNG, JPG, WebP, archive ZIP ou CBZ',
              'Export as PNG, JPG, WebP, ZIP, or CBZ archive'
            ),
            icon: FileImage,
          },
          {
            id: 'image-optimizer',
            label: t('Optimiseur d’images', 'Image Optimizer'),
            subtitle: t(
              'Convertir, redimensionner et alléger par lot',
              'Batch convert, resize, and compress images'
            ),
            icon: Zap,
          },
          {
            id: 'visual-compare',
            label: t('Comparateur Avant / Après', 'Before / After Compare'),
            subtitle: t(
              'Rideau interactif, fondu et carte de différences',
              'Interactive curtain, blend, and pixel diff map'
            ),
            icon: SlidersHorizontal,
          },
        ],
      },
      {
        title: t('BD, Comics & Manga', 'Comics & Manga'),
        items: [
          {
            id: 'comic-studio',
            label: t('Studio BD & Comics', 'Comic Studio'),
            subtitle: t(
              'Organiser vos planches, feuilleter en Flipbook 3D (LTR/RTL) et imprimer en livret A5',
              'Organize pages, read in a 3D Flipbook (LTR/RTL), and print A5 booklets'
            ),
            icon: BookOpen,
            featured: true,
          },
        ],
      },
    ],
    [t]
  );

  const handleSmartFiles = (incoming: FileList | File[]) => {
    const list = Array.from(incoming);
    if (list.length === 0) return;

    const cbz = list.find((f) => isCbzFile(f));
    if (cbz) {
      setSmartDrop({
        kind: 'cbz',
        files: [cbz],
        summary: t(`Archive BD détectée : ${cbz.name}`, `Comic archive detected: ${cbz.name}`),
      });
      return;
    }

    const pdfs = list.filter((f) => isPdfFile(f));
    if (pdfs.length > 0) {
      setSmartDrop({
        kind: 'pdf',
        files: pdfs,
        summary:
          pdfs.length === 1
            ? t(`PDF détecté : ${pdfs[0].name}`, `PDF detected: ${pdfs[0].name}`)
            : t(`${pdfs.length} fichiers PDF détectés`, `${pdfs.length} PDF files detected`),
      });
      return;
    }

    const images = list.filter((f) => isImageFile(f));
    if (images.length > 0) {
      setSmartDrop({
        kind: 'images',
        files: images,
        summary: t(
          `${images.length} image${images.length > 1 ? 's' : ''} détectée${images.length > 1 ? 's' : ''}`,
          `${images.length} image${images.length > 1 ? 's' : ''} detected`
        ),
      });
      return;
    }

    onNotify(
      'error',
      t(
        'Format non reconnu. Déposez un PDF, une archive .cbz ou des images.',
        'Unsupported format. Drop a PDF, a .cbz archive, or images.'
      )
    );
  };

  const openImagesInStudio = async (files: File[]) => {
    setBusy(true);
    const pages: ComicPage[] = [];
    try {
      for (const file of files) {
        const src = URL.createObjectURL(file);
        const dim = await loadImageDimensions(src);
        if (dim) {
          pages.push({
            id: createUid('hub'),
            src,
            name: file.name,
            w: dim.w,
            h: dim.h,
            size: file.size,
            file,
            isObjectUrl: true,
          });
        } else {
          URL.revokeObjectURL(src);
        }
      }
      if (pages.length === 0) {
        onNotify(
          'error',
          t('Aucune image valide n’a pu être chargée.', 'No valid image could be loaded.')
        );
        return;
      }
      setSmartDrop(null);
      onSendPagesToStudio(pages, t('Ma BD / Comic Book', 'My Comic Book'));
    } catch {
      pages.forEach((p) => URL.revokeObjectURL(p.src));
      onNotify(
        'error',
        t(
          'Erreur lors de l’ouverture des images dans le Studio BD.',
          'Failed to open images in Comic Studio.'
        )
      );
    } finally {
      setBusy(false);
    }
  };

  const openCbzInStudio = async (file: File) => {
    setBusy(true);
    try {
      const pages = await extractImagesFromCbz(file);
      if (pages.length === 0) {
        onNotify(
          'error',
          t(
            'Aucune planche image trouvée dans cette archive CBZ.',
            'No image pages found inside this CBZ archive.'
          )
        );
        return;
      }
      const title = file.name.replace(/\.cbz$/i, '').replace(/[_-]+/g, ' ').trim();
      setSmartDrop(null);
      onSendPagesToStudio(pages, title || t('Ma BD / Comic Book', 'My Comic Book'));
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error
          ? err.message
          : t('Impossible de lire cette archive CBZ.', 'Unable to read this CBZ archive.')
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto">
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-8">
        {/* Hero compact */}
        <section className="space-y-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
              <Lock className="w-3.5 h-3.5" />
              {t(
                '100 % local dans votre navigateur · Zéro upload',
                '100% local in your browser · Zero uploads'
              )}
            </div>
            <h1 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight text-ui-ink">
              {t('Votre atelier PDF, Images & BD', 'Your PDF, Image & Comic Studio')}
            </h1>
            <p className="text-sm text-ui-ink-muted max-w-2xl">
              {t(
                'Manipulez vos PDF, optimisez vos images ou feuilletez vos BD/Comics en 3D et imprimez-les en livret A5 — instantanément et hors-ligne.',
                'Edit PDFs, optimize images, or flip through your comics in 3D and print A5 booklets — instantly and offline.'
              )}
            </p>
          </div>

          <DropZone
            compact
            title={t(
              'Déposez un PDF, une archive .cbz ou des images pour démarrer',
              'Drop a PDF, .cbz archive, or images to get started'
            )}
            description={t(
              'Détection automatique du format pour ouvrir directement le bon outil.',
              'Automatic format detection routes you directly to the right tool.'
            )}
            accept=".pdf,.cbz,application/pdf,image/png,image/jpeg,image/webp,image/avif"
            multiple
            primaryButtonLabel={t('Importer des fichiers', 'Import files')}
            onFiles={handleSmartFiles}
          />

          {smartDrop && (
            <div className="rounded-2xl border border-ui-accent/40 bg-ui-surface p-4 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-2 rounded-xl bg-ui-accent-soft text-ui-accent-text shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-ui-ink truncate">{smartDrop.summary}</p>
                  <p className="text-[11px] text-ui-ink-muted">
                    {t(
                      'Choisissez l’outil dans lequel ouvrir votre sélection :',
                      'Choose which tool to open your selection in:'
                    )}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {smartDrop.kind === 'pdf' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onSendPdfToOrganize(smartDrop.files[0]);
                        setSmartDrop(null);
                      }}
                      className="px-3.5 py-2 min-h-[40px] rounded-xl ui-btn-primary text-xs font-bold cursor-pointer"
                    >
                      {t('Organiser / Découper', 'Organize / Split')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectTool(smartDrop.files.length > 1 ? 'merge-pdf' : 'pdf-to-images');
                        setSmartDrop(null);
                      }}
                      className="px-3.5 py-2 min-h-[40px] rounded-xl border border-ui-border bg-ui-surface-muted hover:bg-ui-surface-hover text-xs font-semibold text-ui-ink cursor-pointer"
                    >
                      {smartDrop.files.length > 1
                        ? t('Fusionner des PDF', 'Merge PDFs')
                        : 'PDF → Images / CBZ'}
                    </button>
                  </>
                )}

                {smartDrop.kind === 'images' && (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        onSendImagesToPdf(smartDrop.files);
                        setSmartDrop(null);
                      }}
                      className="px-3.5 py-2 min-h-[40px] rounded-xl ui-btn-primary text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      Images → PDF
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void openImagesInStudio(smartDrop.files)}
                      className="px-3.5 py-2 min-h-[40px] rounded-xl border border-ui-border bg-ui-surface-muted hover:bg-ui-surface-hover text-xs font-semibold text-ui-ink cursor-pointer disabled:opacity-50"
                    >
                      {busy
                        ? t('Ouverture…', 'Opening…')
                        : t('Ouvrir dans Studio BD', 'Open in Comic Studio')}
                    </button>
                  </>
                )}

                {smartDrop.kind === 'cbz' && (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void openCbzInStudio(smartDrop.files[0])}
                      className="px-3.5 py-2 min-h-[40px] rounded-xl ui-btn-primary text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      {busy
                        ? t('Extraction…', 'Extracting…')
                        : t('Feuilleter dans Studio BD', 'Read in Comic Studio')}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        onSelectTool('metadata-editor');
                        setSmartDrop(null);
                      }}
                      className="px-3.5 py-2 min-h-[40px] rounded-xl border border-ui-border bg-ui-surface-muted hover:bg-ui-surface-hover text-xs font-semibold text-ui-ink cursor-pointer"
                    >
                      {t('Éditer ComicInfo.xml', 'Edit ComicInfo.xml')}
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setSmartDrop(null)}
                  aria-label={t('Fermer la suggestion', 'Dismiss suggestion')}
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-ui-ink-muted hover:text-ui-ink hover:bg-ui-surface-hover cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Grille des 9 outils par catégorie */}
        <div className="space-y-7">
          {hubGroups.map((group) => (
            <section key={group.title} className="space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-ui-ink-muted">
                {group.title}
              </h2>

              <div
                className={
                  group.items.length === 1
                    ? 'grid grid-cols-1'
                    : 'grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5'
                }
              >
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectTool(item.id)}
                      className={`group text-left rounded-2xl border p-4 transition-all duration-150 cursor-pointer ui-card flex flex-col justify-between gap-4 ${
                        item.featured
                          ? 'border-ui-accent/40 bg-ui-surface hover:border-ui-accent sm:flex-row sm:items-center'
                          : 'border-ui-border bg-ui-surface hover:border-ui-accent/60 hover:-translate-y-0.5'
                      }`}
                    >
                      <div
                        className={`flex gap-3.5 min-w-0 ${
                          item.featured ? 'items-start sm:items-center' : 'flex-col'
                        }`}
                      >
                        <div className="w-10 h-10 rounded-xl bg-ui-accent-soft text-ui-accent-text flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105">
                          <Icon className="w-5 h-5" />
                        </div>

                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-display font-bold text-sm text-ui-ink group-hover:text-ui-accent-text transition-colors">
                              {item.label}
                            </h3>
                            {item.id === 'comic-studio' && comicPageCount > 0 && (
                              <span className="text-[11px] font-mono-num font-bold px-2 py-0.5 rounded-full bg-ui-accent-soft text-ui-accent-text">
                                {comicPageCount}{' '}
                                {t(
                                  `page${comicPageCount > 1 ? 's' : ''}`,
                                  `page${comicPageCount > 1 ? 's' : ''}`
                                )}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-ui-ink-muted leading-relaxed">
                            {item.subtitle}
                          </p>
                        </div>
                      </div>

                      <div className="inline-flex items-center gap-1 text-xs font-bold text-ui-accent-text shrink-0">
                        <span>{t('Ouvrir', 'Open')}</span>
                        <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
