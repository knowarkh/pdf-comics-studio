import React, { useRef, useState } from 'react';
import { FolderOpen, Upload } from 'lucide-react';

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

export function DropZone({
  title,
  description,
  accept,
  multiple = true,
  allowFolder = false,
  primaryButtonLabel = 'Sélectionner des fichiers',
  compact = false,
  onFiles,
}: DropZoneProps) {
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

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
      className={`rounded-xl border-2 border-dashed transition-colors flex flex-col items-center justify-center text-center ui-card ${
        compact ? 'px-6 py-8 gap-3' : 'px-8 py-14 gap-4 min-h-[280px]'
      } ${
        isDragging
          ? 'border-ui-accent bg-ui-accent-soft'
          : 'border-ui-border-strong bg-ui-surface hover:border-ui-accent/60'
      }`}
    >
      <div className="w-12 h-12 rounded-xl bg-ui-accent-soft text-ui-accent-text flex items-center justify-center">
        <Upload className="w-6 h-6" />
      </div>

      <div className="space-y-1.5 max-w-lg">
        <h3 className="text-base font-bold text-ui-ink">{title}</h3>
        <p className="text-sm text-ui-ink-muted leading-relaxed">{description}</p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold ui-btn-primary cursor-pointer whitespace-nowrap"
        >
          <Upload className="w-4 h-4" />
          {primaryButtonLabel}
        </button>

        {allowFolder && (
          <button
            type="button"
            onClick={() => folderInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold border border-ui-border-strong bg-ui-surface-muted hover:bg-ui-surface-hover text-ui-ink transition-colors cursor-pointer whitespace-nowrap"
          >
            <FolderOpen className="w-4 h-4" />
            Ouvrir un dossier
          </button>
        )}
      </div>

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
