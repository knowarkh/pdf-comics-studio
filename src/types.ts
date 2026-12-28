export type ToolId =
  | 'home'
  | 'comic-studio'
  | 'merge-pdf'
  | 'organize-pdf'
  | 'pdf-stamp'
  | 'images-to-pdf'
  | 'pdf-to-images'
  | 'image-optimizer'
  | 'metadata-editor'
  | 'visual-compare';

export type UiStyle = 'studio' | 'papeterie' | 'comics' | 'pixel';

export type ComicTabId = 'organize' | 'read' | 'print';

export interface ComicPage {
  id: string;
  src: string;
  name: string;
  w: number;
  h: number;
  size?: number;
  file?: File | Blob;
  isObjectUrl?: boolean;
}

export interface ComicMeta {
  title: string;
  badge: string;
  rtl: boolean;
}

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastNotice {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
  action?: ToastAction;
}

export type NotifyFn = (
  type: 'success' | 'error' | 'info',
  message: string,
  action?: ToastAction
) => void;
