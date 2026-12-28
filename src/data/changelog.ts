// src/data/changelog.ts
export type ReleaseChannel = 'alpha' | 'beta' | 'rc' | 'stable';
export type ChangelogChangeType = 'feat' | 'fix' | 'perf' | 'docs';

export interface ChangelogItem {
  type: ChangelogChangeType;
  text: string;
}

export interface ChangelogEntry {
  version: string;
  date: string;
  channel: ReleaseChannel;
  title: string;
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
    title: 'Bêta — Hub Accueil, PWA hors-ligne & Sécurité',
    changes: [
      {
        type: 'feat',
        text: 'Nouvel écran d’accueil avec dépôt intelligent (.pdf, .cbz, images), palette rapide ⌘K / Ctrl+K et espace À propos / Versions / Contact.',
      },
      {
        type: 'feat',
        text: 'PWA complète hors-ligne (mode prompt avec report 24 h), polices 100 % auto-hébergées (0 requête tierce) et SEO complet.',
      },
      {
        type: 'perf',
        text: 'Code-splitting React.lazy des 9 modules (-76 % sur le bundle initial) et ErrorBoundary global + par module.',
      },
      {
        type: 'fix',
        text: 'Durcissement CSP/HSTS, plafonds décompressés CBZ/XML, fermeture PDF garantie en try/finally et suite de tests unitaires Vitest.',
      },
    ],
  },
  {
    version: '0.1.0-alpha.1',
    date: '2026-12-28',
    channel: getReleaseChannel('0.1.0-alpha.1'),
    title: 'Initialisation — PDF & Comics Studio',
    changes: [
      {
        type: 'feat',
        text: 'Reprise du POC 100 % local (9 modules PDF, images et Studio BD/Comics) hors Google AI Studio.',
      },
      {
        type: 'docs',
        text: 'Mise au standard ArkhWorks (profil public-arkhworks, CI/Dependabot, templates Issues et changelog hors-ligne).',
      },
    ],
  },
];
