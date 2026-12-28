import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

try {
  const savedTheme = localStorage.getItem('bd-pdf-studio-theme');
  if (savedTheme === 'light') {
    document.documentElement.classList.remove('dark');
  } else {
    document.documentElement.classList.add('dark');
  }
  const savedStyle = localStorage.getItem('pdf-comics-ui-style');
  if (savedStyle === 'papeterie' || savedStyle === 'comics' || savedStyle === 'pixel') {
    document.documentElement.dataset.uiStyle = savedStyle;
  } else {
    document.documentElement.dataset.uiStyle = 'studio';
  }
} catch {
  document.documentElement.dataset.uiStyle = 'studio';
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary fullScreen>
    <App />
  </ErrorBoundary>
);
