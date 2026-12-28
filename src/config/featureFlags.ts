// src/config/featureFlags.ts

export interface FeatureFlags {
  /** Lien vers GitHub Issues (bugs & suggestions) dans l'espace À propos */
  githubIssues: boolean;
  /** Lien de soutien Ko-fi dans l'espace À propos */
  kofi: boolean;
  /** Formulaire de contact privé Web3Forms dans l'espace À propos */
  contactForm: boolean;
}

export const FEATURE_FLAGS: FeatureFlags = {
  githubIssues: false,
  kofi: false,
  contactForm: true,
};

export const APP_LINKS = {
  githubIssues: 'https://github.com/knowarkh/pdf-comics-studio/issues/new/choose',
  kofi: 'https://ko-fi.com/arkhworks',
} as const;

export const WEB3FORMS_CONFIG = {
  endpoint: 'https://api.web3forms.com/submit',
  accessKey: (import.meta.env.VITE_WEB3FORMS_ACCESS_KEY ?? '').trim(),
  subject: '[PDF & Comics Studio] Nouveau message',
  minFillTimeMs: 3500,
  cooldownMs: 60_000,
} as const;
