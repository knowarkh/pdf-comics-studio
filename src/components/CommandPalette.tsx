import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CornerDownLeft,
  FileImage,
  Files,
  Globe,
  Home,
  Image as ImageIcon,
  Info,
  Moon,
  Palette,
  PanelLeft,
  Scissors,
  Search,
  SlidersHorizontal,
  Stamp,
  Sun,
  Tag,
  X,
  Zap,
} from 'lucide-react';
import { useI18n } from '../i18n';
import type { ToolId, UiStyle } from '../types';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  activeTool: ToolId;
  theme: 'dark' | 'light';
  uiStyle: UiStyle;
  onSelectTool: (tool: ToolId) => void;
  onThemeChange: (theme: 'dark' | 'light') => void;
  onStyleChange: (style: UiStyle) => void;
  onToggleSidebar: () => void;
  onOpenAbout: () => void;
}

interface CommandItem {
  id: string;
  group: string;
  label: string;
  subtitle: string;
  keywords: string;
  icon: React.ComponentType<{ className?: string }>;
  active?: boolean;
  run: () => void;
}

export function CommandPalette({
  open,
  onClose,
  activeTool,
  theme,
  uiStyle,
  onSelectTool,
  onThemeChange,
  onStyleChange,
  onToggleSidebar,
  onOpenAbout,
}: CommandPaletteProps) {
  const { locale, toggleLocale, t } = useI18n();
  const [query, setQuery] = useState('');
  const [rawIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const items = useMemo<CommandItem[]>(() => {
    const toolsGroup = t('Outils', 'Tools');
    const appearanceGroup = t('Apparence', 'Appearance');
    const actionsGroup = t('Actions', 'Actions');

    return [
      {
        id: 'tool-home',
        group: toolsGroup,
        label: t('Accueil — Tous les outils', 'Home — All tools'),
        subtitle: t('Hub rapide et dépôt intelligent', 'Quick hub and smart file drop'),
        keywords: 'home accueil hub depart start',
        icon: Home,
        active: activeTool === 'home',
        run: () => onSelectTool('home'),
      },
      {
        id: 'tool-merge-pdf',
        group: toolsGroup,
        label: t('Fusionner des PDF', 'Merge PDFs'),
        subtitle: t('Assembler plusieurs PDF dans l’ordre', 'Combine multiple PDFs in order'),
        keywords: 'merge fusion assembler combiner pdf',
        icon: Files,
        active: activeTool === 'merge-pdf',
        run: () => onSelectTool('merge-pdf'),
      },
      {
        id: 'tool-organize-pdf',
        group: toolsGroup,
        label: t('Organiser / Découper PDF', 'Organize / Split PDF'),
        subtitle: t('Pivoter, supprimer, extraire des pages', 'Rotate, delete, or extract pages'),
        keywords: 'organize decouper split rotate pivoter supprimer extraire pdf',
        icon: Scissors,
        active: activeTool === 'organize-pdf',
        run: () => onSelectTool('organize-pdf'),
      },
      {
        id: 'tool-pdf-stamp',
        group: toolsGroup,
        label: t('Numérotation & Filigrane', 'Page Numbers & Watermark'),
        subtitle: t('Folios reliure & tampon PDF', 'Binding folios & PDF watermark'),
        keywords: 'stamp watermark filigrane numero folio tampon pdf',
        icon: Stamp,
        active: activeTool === 'pdf-stamp',
        run: () => onSelectTool('pdf-stamp'),
      },
      {
        id: 'tool-images-to-pdf',
        group: toolsGroup,
        label: t('Images → PDF', 'Images → PDF'),
        subtitle: t(
          'Convertir des images en A4, A5 ou Comic US',
          'Convert images to A4, A5, or US Comic PDF'
        ),
        keywords: 'images jpg png webp vers pdf convert',
        icon: ImageIcon,
        active: activeTool === 'images-to-pdf',
        run: () => onSelectTool('images-to-pdf'),
      },
      {
        id: 'tool-pdf-to-images',
        group: toolsGroup,
        label: t('PDF → Images / CBZ', 'PDF → Images / CBZ'),
        subtitle: t('Extraire en PNG, JPG, WebP, ZIP ou CBZ', 'Export as PNG, JPG, WebP, ZIP, or CBZ'),
        keywords: 'pdf images png jpg webp zip cbz export extract',
        icon: FileImage,
        active: activeTool === 'pdf-to-images',
        run: () => onSelectTool('pdf-to-images'),
      },
      {
        id: 'tool-image-optimizer',
        group: toolsGroup,
        label: t('Optimiseur d’images', 'Image Optimizer'),
        subtitle: t(
          'Convertir, redimensionner & alléger par lot',
          'Batch convert, resize, and compress'
        ),
        keywords: 'optimiser compresser webp jpg png resize batch lot',
        icon: Zap,
        active: activeTool === 'image-optimizer',
        run: () => onSelectTool('image-optimizer'),
      },
      {
        id: 'tool-metadata-editor',
        group: toolsGroup,
        label: t('Métadonnées PDF & CBZ', 'PDF & CBZ Metadata'),
        subtitle: t('Propriétés PDF & ComicInfo.xml', 'PDF properties & ComicInfo.xml'),
        keywords: 'metadata metadonnees comicinfo xml author auteur title anonymize',
        icon: Tag,
        active: activeTool === 'metadata-editor',
        run: () => onSelectTool('metadata-editor'),
      },
      {
        id: 'tool-visual-compare',
        group: toolsGroup,
        label: t('Comparateur Avant / Après', 'Before / After Compare'),
        subtitle: t('Rideau, fondu & différences pixels', 'Curtain, blend & pixel diff'),
        keywords: 'compare comparateur diff before after avant apres',
        icon: SlidersHorizontal,
        active: activeTool === 'visual-compare',
        run: () => onSelectTool('visual-compare'),
      },
      {
        id: 'tool-comic-studio',
        group: toolsGroup,
        label: t('Studio BD & Comics', 'Comic Studio'),
        subtitle: t('Organiser, Flipbook 3D, Livret A5', 'Organize, 3D Flipbook, A5 Booklet'),
        keywords: 'bd comics manga flipbook 3d livret booklet a5 print cbz',
        icon: BookOpen,
        active: activeTool === 'comic-studio',
        run: () => onSelectTool('comic-studio'),
      },
      {
        id: 'theme-toggle',
        group: appearanceGroup,
        label:
          theme === 'dark'
            ? t('Passer en thème clair', 'Switch to light theme')
            : t('Passer en thème sombre', 'Switch to dark theme'),
        subtitle: t('Basculer le mode jour / nuit', 'Toggle day / night mode'),
        keywords: 'theme dark light clair sombre nuit jour',
        icon: theme === 'dark' ? Sun : Moon,
        run: () => onThemeChange(theme === 'dark' ? 'light' : 'dark'),
      },
      {
        id: 'locale-toggle',
        group: appearanceGroup,
        label: locale === 'fr' ? 'Switch language to English (EN)' : 'Passer la langue en Français (FR)',
        subtitle: t('Interface bilingue FR / EN', 'Bilingual FR / EN interface'),
        keywords: 'langue language english francais french fr en i18n',
        icon: Globe,
        run: toggleLocale,
      },
      {
        id: 'style-studio',
        group: appearanceGroup,
        label: t('Style visuel : Studio', 'Visual style: Studio'),
        subtitle: t('Épuré et précis', 'Clean and crisp'),
        keywords: 'style studio appearance apparence',
        icon: Palette,
        active: uiStyle === 'studio',
        run: () => onStyleChange('studio'),
      },
      {
        id: 'style-papeterie',
        group: appearanceGroup,
        label: t('Style visuel : Papeterie', 'Visual style: Stationery'),
        subtitle: t('Atelier d’édition chaleureux', 'Warm editorial paper feel'),
        keywords: 'style papeterie stationery paper edition',
        icon: Palette,
        active: uiStyle === 'papeterie',
        run: () => onStyleChange('papeterie'),
      },
      {
        id: 'style-comics',
        group: appearanceGroup,
        label: t('Style visuel : Comics', 'Visual style: Comics'),
        subtitle: t('Encre franche & contraste pop', 'Bold ink & pop contrast'),
        keywords: 'style comics bd pop',
        icon: Palette,
        active: uiStyle === 'comics',
        run: () => onStyleChange('comics'),
      },
      {
        id: 'style-pixel',
        group: appearanceGroup,
        label: t('Style visuel : Pixel', 'Visual style: Pixel'),
        subtitle: t('Grille technique rétro', 'Retro technical grid'),
        keywords: 'style pixel retro grid grille',
        icon: Palette,
        active: uiStyle === 'pixel',
        run: () => onStyleChange('pixel'),
      },
      {
        id: 'action-sidebar',
        group: actionsGroup,
        label: t('Replier / Déplier la barre latérale', 'Collapse / Expand sidebar'),
        subtitle: t('Gagner de la place sur l’espace de travail', 'Free up workspace width'),
        keywords: 'sidebar barre laterale replier deplier collapse',
        icon: PanelLeft,
        run: onToggleSidebar,
      },
      {
        id: 'action-about',
        group: actionsGroup,
        label: t('À propos, Versions & Contact', 'About, Releases & Contact'),
        subtitle: t('Changelog hors-ligne, raccourcis et contact', 'Offline changelog, shortcuts & contact'),
        keywords: 'about a propos versions changelog contact help aide shortcuts',
        icon: Info,
        run: onOpenAbout,
      },
    ];
  }, [
    activeTool,
    theme,
    uiStyle,
    locale,
    t,
    toggleLocale,
    onSelectTool,
    onThemeChange,
    onStyleChange,
    onToggleSidebar,
    onOpenAbout,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.keywords.includes(q)
    );
  }, [items, query]);

  const selectedIndex = filtered.length > 0 ? Math.min(rawIndex, filtered.length - 1) : 0;

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => inputRef.current?.focus(), 10);
    return () => window.clearTimeout(timer);
  }, [open]);

  if (!open) return null;

  const executeItem = (item: CommandItem) => {
    item.run();
    setQuery('');
    setSelectedIndex(0);
    onClose();
  };

  const handleClose = () => {
    setQuery('');
    setSelectedIndex(0);
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      handleClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filtered.length > 0) {
        setSelectedIndex((prev) => (prev + 1) % filtered.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filtered.length > 0) {
        setSelectedIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filtered[selectedIndex];
      if (target) executeItem(target);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('Palette de commandes rapide', 'Quick command palette')}
      onClick={handleClose}
      className="no-print fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-start justify-center pt-[10vh] px-3 sm:px-6 safe-pt"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className="w-full max-w-lg rounded-2xl border border-ui-border bg-ui-surface text-ui-ink shadow-2xl overflow-hidden flex flex-col max-h-[72dvh]"
      >
        <div className="px-4 py-3 border-b border-ui-border flex items-center gap-3 shrink-0">
          <Search className="w-4 h-4 text-ui-ink-muted shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder={t(
              'Aller à un outil, changer de style, langue, thème…',
              'Jump to a tool, switch style, language, or theme…'
            )}
            className="flex-1 bg-transparent text-sm text-ui-ink placeholder:text-ui-ink-muted focus:outline-none"
          />
          <button
            type="button"
            onClick={handleClose}
            aria-label={t('Fermer la palette', 'Close palette')}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-ui-ink-muted hover:text-ui-ink hover:bg-ui-surface-hover cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-ui-ink-muted">
              {t(`Aucun résultat pour « ${query} ».`, `No results for “${query}”.`)}
            </div>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const isSelected = idx === selectedIndex;
              const prevGroup = idx > 0 ? filtered[idx - 1].group : null;
              return (
                <div key={item.id}>
                  {item.group !== prevGroup && (
                    <div className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-ui-ink-muted">
                      {item.group}
                    </div>
                  )}
                  <button
                    type="button"
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => executeItem(item)}
                    className={`w-full px-3 py-2.5 min-h-[44px] rounded-xl flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-ui-accent-soft text-ui-accent-text'
                        : 'text-ui-ink hover:bg-ui-surface-hover'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isSelected ? 'text-ui-accent-text' : 'text-ui-ink-muted'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate flex items-center gap-2">
                          <span>{item.label}</span>
                          {item.active && (
                            <span className="text-[10px] font-mono-num uppercase px-1.5 py-0.2 rounded bg-ui-surface border border-ui-border text-ui-ink-muted">
                              {t('Actif', 'Active')}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-ui-ink-muted truncate">
                          {item.subtitle}
                        </div>
                      </div>
                    </div>
                    {isSelected && <CornerDownLeft className="w-3.5 h-3.5 shrink-0 opacity-75" />}
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-ui-border bg-ui-surface-muted flex items-center justify-between text-[11px] text-ui-ink-muted shrink-0">
          <span>
            {t('↑↓ naviguer · ↵ ouvrir · Échap fermer', '↑↓ navigate · ↵ open · Esc close')}
          </span>
          <span className="font-mono-num">⌘K / Ctrl+K</span>
        </div>
      </div>
    </div>
  );
}
