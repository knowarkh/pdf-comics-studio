import '@fontsource/bricolage-grotesque/600.css';
import '@fontsource/bricolage-grotesque/700.css';
import '@fontsource/bricolage-grotesque/800.css';
import '@fontsource/dm-sans/400.css';
import '@fontsource/dm-sans/500.css';
import '@fontsource/dm-sans/600.css';
import '@fontsource/dm-sans/700.css';
import '@fontsource/fraunces/600.css';
import '@fontsource/fraunces/700.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/600.css';
import '@fontsource/jetbrains-mono/700.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/plus-jakarta-sans/800.css';
import { Analytics } from '@vercel/analytics/react';
import { SpeedInsights } from '@vercel/speed-insights/react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { I18nProvider } from './i18n/index.tsx';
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
    <I18nProvider>
      <App />
    </I18nProvider>
    <Analytics />
    <SpeedInsights />
  </ErrorBoundary>
);
