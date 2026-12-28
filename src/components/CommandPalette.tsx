import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CornerDownLeft,
  FileImage,
  Files,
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
  group: 'Outils' | 'Apparence' | 'Actions';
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
  const [query, setQuery] = useState('');
  const [rawIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const items = useMemo<CommandItem[]>(
    () => [
      {
        id: 'tool-home',
        group: 'Outils',
        label: 'Accueil — Tous les outils',
        subtitle: 'Hub rapide et dépôt intelligent',
        keywords: 'home accueil hub depart',
        icon: Home,
        active: activeTool === 'home',
        run: () => onSelectTool('home'),
      },
      {
        id: 'tool-merge-pdf',
        group: 'Outils',
        label: 'Fusionner des PDF',
        subtitle: 'Assembler plusieurs PDF dans l’ordre',
        keywords: 'merge fusion assembler combiner pdf',
        icon: Files,
        active: activeTool === 'merge-pdf',
        run: () => onSelectTool('merge-pdf'),
      },
      {
        id: 'tool-organize-pdf',
        group: 'Outils',
        label: 'Organiser / Découper PDF',
        subtitle: 'Pivoter, supprimer, extraire des pages',
        keywords: 'organize decouper split rotate pivoter supprimer extraire pdf',
        icon: Scissors,
        active: activeTool === 'organize-pdf',
        run: () => onSelectTool('organize-pdf'),
      },
      {
        id: 'tool-pdf-stamp',
        group: 'Outils',
        label: 'Numérotation & Filigrane',
        subtitle: 'Folios reliure & tampon PDF',
        keywords: 'stamp watermark filigrane numero folio tampon pdf',
        icon: Stamp,
        active: activeTool === 'pdf-stamp',
        run: () => onSelectTool('pdf-stamp'),
      },
      {
        id: 'tool-images-to-pdf',
        group: 'Outils',
        label: 'Images → PDF',
        subtitle: 'Convertir des images en A4, A5 ou Comic US',
        keywords: 'images jpg png webp vers pdf convertir',
        icon: ImageIcon,
        active: activeTool === 'images-to-pdf',
        run: () => onSelectTool('images-to-pdf'),
      },
      {
        id: 'tool-pdf-to-images',
        group: 'Outils',
        label: 'PDF → Images / CBZ',
        subtitle: 'Extraire en PNG, JPG, WebP, ZIP ou CBZ',
        keywords: 'pdf vers images png jpg webp zip cbz extraire',
        icon: FileImage,
        active: activeTool === 'pdf-to-images',
        run: () => onSelectTool('pdf-to-images'),
      },
      {
        id: 'tool-image-optimizer',
        group: 'Outils',
        label: 'Optimiseur d’images',
        subtitle: 'Convertir, redimensionner & alléger par lot',
        keywords: 'optimiser compresser webp jpg png resize lot',
        icon: Zap,
        active: activeTool === 'image-optimizer',
        run: () => onSelectTool('image-optimizer'),
      },
      {
        id: 'tool-metadata-editor',
        group: 'Outils',
        label: 'Métadonnées PDF & CBZ',
        subtitle: 'Propriétés PDF & ComicInfo.xml',
        keywords: 'metadata metadonnees comicinfo xml auteur titre anonymiser',
        icon: Tag,
        active: activeTool === 'metadata-editor',
        run: () => onSelectTool('metadata-editor'),
      },
      {
        id: 'tool-visual-compare',
        group: 'Outils',
        label: 'Comparateur Avant / Après',
        subtitle: 'Rideau, fondu & différences pixels',
        keywords: 'compare comparateur diff avant apres rideau',
        icon: SlidersHorizontal,
        active: activeTool === 'visual-compare',
        run: () => onSelectTool('visual-compare'),
      },
      {
        id: 'tool-comic-studio',
        group: 'Outils',
        label: 'Studio BD & Comics',
        subtitle: 'Organiser, Flipbook 3D, Livret A5',
        keywords: 'bd comics manga flipbook 3d livret a5 impression cbz',
        icon: BookOpen,
        active: activeTool === 'comic-studio',
        run: () => onSelectTool('comic-studio'),
      },
      {
        id: 'theme-toggle',
        group: 'Apparence',
        label: theme === 'dark' ? 'Passer en thème clair' : 'Passer en thème sombre',
        subtitle: 'Basculer le mode jour / nuit',
        keywords: 'theme dark light clair sombre nuit jour',
        icon: theme === 'dark' ? Sun : Moon,
        run: () => onThemeChange(theme === 'dark' ? 'light' : 'dark'),
      },
      {
        id: 'style-studio',
        group: 'Apparence',
        label: 'Style visuel : Studio',
        subtitle: 'Épuré et précis',
        keywords: 'style studio apparence',
        icon: Palette,
        active: uiStyle === 'studio',
        run: () => onStyleChange('studio'),
      },
      {
        id: 'style-papeterie',
        group: 'Apparence',
        label: 'Style visuel : Papeterie',
        subtitle: 'Atelier d’édition chaleureux',
        keywords: 'style papeterie papier edition',
        icon: Palette,
        active: uiStyle === 'papeterie',
        run: () => onStyleChange('papeterie'),
      },
      {
        id: 'style-comics',
        group: 'Apparence',
        label: 'Style visuel : Comics',
        subtitle: 'Encre franche & contraste pop',
        keywords: 'style comics bd pop',
        icon: Palette,
        active: uiStyle === 'comics',
        run: () => onStyleChange('comics'),
      },
      {
        id: 'style-pixel',
        group: 'Apparence',
        label: 'Style visuel : Pixel',
        subtitle: 'Grille technique rétro',
        keywords: 'style pixel retro grille',
        icon: Palette,
        active: uiStyle === 'pixel',
        run: () => onStyleChange('pixel'),
      },
      {
        id: 'action-sidebar',
        group: 'Actions',
        label: 'Replier / Déplier la barre latérale',
        subtitle: 'Gagner de la place sur l’espace de travail',
        keywords: 'sidebar barre laterale replier deplier',
        icon: PanelLeft,
        run: onToggleSidebar,
      },
      {
        id: 'action-about',
        group: 'Actions',
        label: 'À propos, Versions & Contact',
        subtitle: 'Changelog hors-ligne, raccourcis et contact',
        keywords: 'about a propos versions changelog contact aide raccourcis',
        icon: Info,
        run: onOpenAbout,
      },
    ],
    [
      activeTool,
      theme,
      uiStyle,
      onSelectTool,
      onThemeChange,
      onStyleChange,
      onToggleSidebar,
      onOpenAbout,
    ]
  );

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
      aria-label="Palette de commandes rapide"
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
            placeholder="Aller à un outil, changer de style, thème…"
            className="flex-1 bg-transparent text-sm text-ui-ink placeholder:text-ui-ink-muted focus:outline-none"
          />
          <button
            type="button"
            onClick={handleClose}
            aria-label="Fermer la palette"
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-ui-ink-muted hover:text-ui-ink hover:bg-ui-surface-hover cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-ui-ink-muted">
              Aucun résultat pour « {query} ».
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
                              Actif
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
          <span>↑↓ naviguer · ↵ ouvrir · Échap fermer</span>
          <span className="font-mono-num">⌘K / Ctrl+K</span>
        </div>
      </div>
    </div>
  );
}
