import React, { useMemo, useRef, useState } from 'react';
import { FolderOpen, Sparkles, Upload } from 'lucide-react';
import { useI18n } from '../i18n';

interface DropZoneProps {
  title: string;
  description: string;
  accept: string;
  multiple?: boolean;
  allowFolder?: boolean;
  primaryButtonLabel?: string;
  compact?: boolean;
  onFiles: (files: FileList | File[]) => void;
}

function parseFormatBadges(accept: string): string[] {
  const badges = new Set<string>();
  const tokens = accept
    .split(',')
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);

  for (const token of tokens) {
    if (token === 'application/pdf' || token === '.pdf') {
      badges.add('PDF');
    } else if (token === '.cbz' || token === 'application/vnd.comicbook+zip') {
      badges.add('CBZ');
    } else if (token === 'image/*') {
      badges.add('PNG');
      badges.add('JPG');
      badges.add('WebP');
    } else if (token.startsWith('image/')) {
      const sub = token.slice('image/'.length).toUpperCase();
      badges.add(sub === 'JPEG' ? 'JPG' : sub);
    } else if (token.startsWith('.')) {
      badges.add(token.slice(1).toUpperCase());
    }
  }
  return Array.from(badges).slice(0, 6);
}

export function DropZone({
  title,
  description,
  accept,
  multiple = true,
  allowFolder = false,
  primaryButtonLabel,
  compact = false,
  onFiles,
}: DropZoneProps) {
  const { t } = useI18n();
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const formatBadges = useMemo(() => parseFormatBadges(accept), [accept]);
  const resolvedPrimaryLabel = primaryButtonLabel ?? t('Sélectionner des fichiers', 'Select files');

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.types.includes('Files')) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onFiles(e.dataTransfer.files);
    }
  };

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`group relative overflow-hidden rounded-2xl border-2 border-dashed transition-all duration-200 flex flex-col items-center justify-center text-center ui-card ${
        compact ? 'px-6 py-7 gap-3' : 'px-6 sm:px-10 py-12 sm:py-14 gap-4 min-h-[260px]'
      } ${
        isDragging
          ? 'border-ui-accent bg-ui-accent-soft scale-[1.005] shadow-lg'
          : 'border-ui-border-strong bg-ui-surface hover:border-ui-accent/70'
      }`}
    >
      {/* Halo ambiant discret au survol / drag */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 transition-opacity duration-300 ${
          isDragging ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
        }`}
        style={{
          background:
            'radial-gradient(circle at 50% 0%, var(--ui-accent-soft) 0%, transparent 65%)',
        }}
      />

      <div
        className={`relative z-10 w-13 h-13 rounded-2xl bg-ui-accent-soft text-ui-accent-text border border-ui-accent/20 flex items-center justify-center transition-transform duration-200 ${
          isDragging ? 'scale-110' : 'group-hover:scale-105'
        }`}
      >
        {isDragging ? <Sparkles className="w-6 h-6" /> : <Upload className="w-6 h-6" />}
      </div>

      <div className="relative z-10 space-y-1.5 max-w-lg">
        <h3 className="font-display text-base font-bold text-ui-ink">
          {isDragging ? t('Relâchez pour importer vos fichiers', 'Drop to import your files') : title}
        </h3>
        <p className="text-sm text-ui-ink-muted leading-relaxed">{description}</p>
      </div>

      <div className="relative z-10 flex flex-wrap items-center justify-center gap-2.5 pt-1">
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold ui-btn-primary cursor-pointer whitespace-nowrap"
        >
          <Upload className="w-4 h-4" />
          {resolvedPrimaryLabel}
        </button>

        {allowFolder && (
          <button
            type="button"
            onClick={() => folderInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold border border-ui-border-strong bg-ui-surface-muted hover:bg-ui-surface-hover text-ui-ink transition-colors cursor-pointer whitespace-nowrap"
          >
            <FolderOpen className="w-4 h-4" />
            {t('Ouvrir un dossier', 'Open folder')}
          </button>
        )}
      </div>

      {formatBadges.length > 0 && (
        <div className="relative z-10 flex flex-wrap items-center justify-center gap-1.5 pt-1">
          {formatBadges.map((fmt) => (
            <span
              key={fmt}
              className="px-2 py-0.5 rounded-md border border-ui-border bg-ui-surface-muted text-[10px] font-mono-num font-bold tracking-wider text-ui-ink-muted"
            >
              {fmt}
            </span>
          ))}
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onFiles(e.target.files);
          }
          e.target.value = '';
        }}
      />

      {allowFolder && (
        <input
          ref={folderInputRef}
          type="file"
          multiple
          className="hidden"
          {...({ webkitdirectory: '', directory: '' } as React.InputHTMLAttributes<HTMLInputElement>)}
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              onFiles(e.target.files);
            }
            e.target.value = '';
          }}
        />
      )}
    </div>
  );
}
