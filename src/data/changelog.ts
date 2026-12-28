// src/data/changelog.ts
export type ReleaseChannel = 'alpha' | 'beta' | 'rc' | 'stable';
export type ChangelogChangeType = 'feat' | 'fix' | 'perf' | 'docs';

export interface LocalizedText {
  fr: string;
  en: string;
}

export interface ChangelogItem {
  type: ChangelogChangeType;
  text: LocalizedText;
}

export interface ChangelogEntry {
  version: string;
  date: string;
  channel: ReleaseChannel;
  title: LocalizedText;
  changes: ChangelogItem[];
}

export const APP_VERSION = '0.2.0-beta.1';

/**
 * Déduit automatiquement le canal de publication à partir du numéro SemVer.
 */
export function getReleaseChannel(version: string): ReleaseChannel {
  const normalized = version.toLowerCase();
  if (normalized.includes('-alpha')) return 'alpha';
  if (normalized.includes('-beta')) return 'beta';
  if (normalized.includes('-rc')) return 'rc';
  return 'stable';
}

/**
 * Journal des versions embarqué (100 % disponible hors ligne dans l'espace À propos / Versions).
 * Classé de la version la plus récente à la plus ancienne.
 */
export const APP_CHANGELOG: ChangelogEntry[] = [
  {
    version: '0.2.0-beta.1',
    date: '2026-12-28',
    channel: getReleaseChannel('0.2.0-beta.1'),
    title: {
      fr: 'Bêta — Hub Accueil, PWA hors-ligne, FR/EN & Sécurité',
      en: 'Beta — Home Hub, Offline PWA, FR/EN & Security',
    },
    changes: [
      {
        type: 'feat',
        text: {
          fr: 'Nouvel écran d’accueil avec dépôt intelligent (.pdf, .cbz, images), palette rapide ⌘K / Ctrl+K, interface bilingue FR/EN et espace À propos / Versions / Contact.',
          en: 'New Home Hub with smart drop (.pdf, .cbz, images), ⌘K / Ctrl+K command palette, bilingual FR/EN shell, and About / Versions / Contact modal.',
        },
      },
      {
        type: 'feat',
        text: {
          fr: 'PWA complète hors-ligne (mode prompt avec report 24 h), polices 100 % auto-hébergées (0 requête tierce) et SEO complet.',
          en: 'Full offline PWA (prompt mode with 24h snooze), 100% self-hosted fonts (zero third-party requests), and complete SEO metadata.',
        },
      },
      {
        type: 'perf',
        text: {
          fr: 'Code-splitting React.lazy des 9 modules (-76 % sur le bundle initial) et ErrorBoundary global + par module.',
          en: 'React.lazy code-splitting across all 9 modules (-76% initial bundle size) plus global and per-module ErrorBoundary.',
        },
      },
      {
        type: 'fix',
        text: {
          fr: 'Durcissement CSP/HSTS, plafonds décompressés CBZ/XML, fermeture PDF garantie en try/finally et suite de tests unitaires Vitest.',
          en: 'Hardened CSP/HSTS headers, CBZ/XML decompression limits, guaranteed PDF cleanup in try/finally, and Vitest unit test suite.',
        },
      },
    ],
  },
  {
    version: '0.1.0-alpha.1',
    date: '2026-12-28',
    channel: getReleaseChannel('0.1.0-alpha.1'),
    title: {
      fr: 'Initialisation — PDF & Comics Studio',
      en: 'Initial Setup — PDF & Comics Studio',
    },
    changes: [
      {
        type: 'feat',
        text: {
          fr: 'Première version 100 % locale (9 modules PDF, images et Studio BD/Comics) dans le navigateur.',
          en: 'Initial 100% local release with 9 PDF, image, and Comic Studio modules in the browser.',
        },
      },
      {
        type: 'docs',
        text: {
          fr: 'Mise au standard ArkhWorks (profil public-arkhworks, CI/Dependabot, templates Issues et changelog hors-ligne).',
          en: 'Aligned with ArkhWorks standards (public-arkhworks profile, CI/Dependabot, Issue templates, and offline changelog).',
        },
      },
    ],
  },
];
