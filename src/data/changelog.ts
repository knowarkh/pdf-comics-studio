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

export const APP_VERSION = '0.1.0-alpha.1';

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
