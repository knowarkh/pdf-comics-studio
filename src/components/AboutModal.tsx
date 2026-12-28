import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  Bug,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Coffee,
  ExternalLink,
  History,
  Info,
  Keyboard,
  Lock,
  Mail,
  Send,
  X,
} from 'lucide-react';
import { APP_LINKS, FEATURE_FLAGS, WEB3FORMS_CONFIG } from '../config/featureFlags';
import { APP_CHANGELOG, APP_VERSION, getReleaseChannel } from '../data/changelog';
import type { ChangelogChangeType } from '../data/changelog';
import { useI18n } from '../i18n';
import { BrandLogo } from './BrandLogo';

export type AboutTab = 'about' | 'changelog' | 'contact';

interface AboutModalProps {
  open: boolean;
  initialTab?: AboutTab;
  onClose: () => void;
}

const CHANGE_BADGE: Record<
  ChangelogChangeType,
  { fr: string; en: string; className: string }
> = {
  feat: {
    fr: 'Nouveau',
    en: 'New',
    className: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  },
  fix: {
    fr: 'Correctif',
    en: 'Fix',
    className: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
  },
  perf: {
    fr: 'Perf',
    en: 'Perf',
    className: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
  },
  docs: {
    fr: 'Socle',
    en: 'Docs',
    className: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  },
};

const COOLDOWN_STORAGE_KEY = 'pdf-comics-contact-last-sent';

function getTechnicalContext(locale: string): string {
  const isPwa =
    typeof window !== 'undefined' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const viewport =
    typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : 'unknown';
  return `v${APP_VERSION} | lang=${locale} | viewport=${viewport} | mode=${isPwa ? 'PWA' : 'Browser'}`;
}

export function AboutModal({ open, initialTab = 'about', onClose }: AboutModalProps) {
  const { locale, t } = useI18n();
  const [selectedTab, setSelectedTab] = useState<AboutTab | null>(null);
  const [showFullHistory, setShowFullHistory] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const openedAtRef = useRef<number>(0);
  const activeTab = selectedTab ?? initialTab;

  useEffect(() => {
    if (!open) return;
    openedAtRef.current = Date.now();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedTab(null);
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleClose = () => {
    setSelectedTab(null);
    onClose();
  };

  const channel = getReleaseChannel(APP_VERSION);
  const contactConfigured = Boolean(WEB3FORMS_CONFIG.accessKey);
  const visibleChangelog = showFullHistory ? APP_CHANGELOG : APP_CHANGELOG.slice(0, 1);

  const shortcuts = [
    {
      keys: '⌘K / Ctrl+K',
      desc: t(
        'Ouvrir la palette rapide (outils, thèmes, langue)',
        'Open quick command palette (tools, themes, language)'
      ),
    },
    {
      keys: '← / →',
      desc: t('Tourner les pages dans le Flipbook 3D', 'Turn pages in the 3D Flipbook'),
    },
    {
      keys: 'F',
      desc: t('Basculer le mode plein écran du lecteur BD', 'Toggle Comic Reader fullscreen'),
    },
    {
      keys: t('Échap', 'Esc'),
      desc: t('Fermer un aperçu, un tiroir ou cette fenêtre', 'Close a preview, drawer, or dialog'),
    },
    {
      keys: t('Molette', 'Wheel'),
      desc: t('Zoomer dans la loupe du lecteur BD', 'Zoom inside the Comic Reader magnifier'),
    },
  ];

  const handleContactSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitStatus(null);

    if (honeypot.trim().length > 0) {
      setSubmitStatus({
        type: 'success',
        text: t('Merci, votre message a bien été transmis.', 'Thank you, your message was sent.'),
      });
      return;
    }

    if (Date.now() - openedAtRef.current < WEB3FORMS_CONFIG.minFillTimeMs) {
      setSubmitStatus({
        type: 'error',
        text: t(
          'Veuillez patienter quelques secondes avant d’envoyer votre message.',
          'Please wait a few seconds before sending your message.'
        ),
      });
      return;
    }

    try {
      const lastSent = Number(sessionStorage.getItem(COOLDOWN_STORAGE_KEY) || '0');
      const remainingMs = WEB3FORMS_CONFIG.cooldownMs - (Date.now() - lastSent);
      if (lastSent > 0 && remainingMs > 0) {
        const secs = Math.ceil(remainingMs / 1000);
        setSubmitStatus({
          type: 'error',
          text: t(
            `Merci de patienter ${secs} s avant un nouvel envoi.`,
            `Please wait ${secs}s before sending another message.`
          ),
        });
        return;
      }
    } catch {
      // ignore storage errors
    }

    if (!contactConfigured) {
      setSubmitStatus({
        type: 'error',
        text: t(
          'Le formulaire de contact n’est pas activé dans cet environnement local.',
          'The contact form is not enabled in this local environment.'
        ),
      });
      return;
    }

    const trimmedMsg = message.trim();
    if (trimmedMsg.length < 10) {
      setSubmitStatus({
        type: 'error',
        text: t(
          'Votre message doit contenir au moins 10 caractères.',
          'Your message must be at least 10 characters long.'
        ),
      });
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(WEB3FORMS_CONFIG.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          access_key: WEB3FORMS_CONFIG.accessKey,
          subject: WEB3FORMS_CONFIG.subject,
          from_name: name.trim() || 'PDF & Comics Studio User',
          email: email.trim() || undefined,
          message: trimmedMsg,
          technical_context: getTechnicalContext(locale),
        }),
      });

      const payload: unknown = await response.json();
      const ok =
        response.ok &&
        typeof payload === 'object' &&
        payload !== null &&
        'success' in payload &&
        Boolean((payload as { success: unknown }).success);

      if (!ok) {
        throw new Error('Invalid contact service response.');
      }

      try {
        sessionStorage.setItem(COOLDOWN_STORAGE_KEY, String(Date.now()));
      } catch {
        // ignore storage errors
      }

      setName('');
      setEmail('');
      setMessage('');
      setSubmitStatus({
        type: 'success',
        text: t(
          'Message envoyé avec succès. Merci pour votre retour !',
          'Message sent successfully. Thank you for your feedback!'
        ),
      });
    } catch {
      setSubmitStatus({
        type: 'error',
        text: t(
          'Impossible d’envoyer le message pour le moment. Réessayez plus tard.',
          'Unable to send the message right now. Please try again later.'
        ),
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="about-modal-title"
      onClick={handleClose}
      className="no-print fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 safe-pt safe-pb"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[88dvh] flex flex-col rounded-2xl border border-ui-border bg-ui-surface text-ui-ink shadow-2xl overflow-hidden"
      >
        {/* En-tête */}
        <div className="px-5 py-4 border-b border-ui-border flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo size="md" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2
                  id="about-modal-title"
                  className="font-display font-extrabold text-base tracking-tight text-ui-ink truncate"
                >
                  PDF &amp; Comics Studio
                </h2>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-mono-num font-bold uppercase tracking-wider bg-ui-accent-soft text-ui-accent-text border border-ui-accent/25">
                  v{APP_VERSION} · {channel}
                </span>
              </div>
              <p className="text-xs text-ui-ink-muted truncate mt-0.5">
                {t(
                  'Boîte à outils PDF, images & BD 100 % locale',
                  '100% local PDF, image & comic toolbox'
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label={t('Fermer la fenêtre À propos', 'Close About dialog')}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-ui-ink-muted hover:text-ui-ink hover:bg-ui-surface-hover transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Onglets */}
        <div className="px-4 pt-3 border-b border-ui-border flex items-center gap-1 shrink-0 overflow-x-auto">
          <button
            type="button"
            onClick={() => setSelectedTab('about')}
            className={`inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[44px] text-xs font-bold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'about'
                ? 'border-ui-accent text-ui-accent-text'
                : 'border-transparent text-ui-ink-muted hover:text-ui-ink'
            }`}
          >
            <Info className="w-4 h-4" />
            {t('À propos & Guide', 'About & Guide')}
          </button>

          <button
            type="button"
            onClick={() => setSelectedTab('changelog')}
            className={`inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[44px] text-xs font-bold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'changelog'
                ? 'border-ui-accent text-ui-accent-text'
                : 'border-transparent text-ui-ink-muted hover:text-ui-ink'
            }`}
          >
            <History className="w-4 h-4" />
            {t('Versions', 'Releases')} ({APP_CHANGELOG.length})
          </button>

          {FEATURE_FLAGS.contactForm && (
            <button
              type="button"
              onClick={() => setSelectedTab('contact')}
              className={`inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[44px] text-xs font-bold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'contact'
                  ? 'border-ui-accent text-ui-accent-text'
                  : 'border-transparent text-ui-ink-muted hover:text-ui-ink'
              }`}
            >
              <Mail className="w-4 h-4" />
              {t('Contact', 'Contact')}
            </button>
          )}
        </div>

        {/* Contenu scrollable */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {activeTab === 'about' && (
            <>
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 flex items-start gap-3">
                <Lock className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div className="text-xs leading-relaxed text-ui-ink">
                  <strong className="font-bold">
                    {t('Confidentialité totale :', 'Full privacy:')}
                  </strong>{' '}
                  {t(
                    'tous vos PDF, images et planches BD sont traités localement dans votre navigateur. Aucun fichier n’est envoyé sur un serveur externe.',
                    'all your PDFs, images, and comic pages are processed locally in your browser. No file is ever uploaded to a remote server.'
                  )}
                </div>
              </div>

              <div className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-ui-ink-muted flex items-center gap-2">
                  <Keyboard className="w-3.5 h-3.5" />
                  {t('Raccourcis utiles', 'Useful shortcuts')}
                </h3>
                <div className="rounded-xl border border-ui-border bg-ui-surface-muted divide-y divide-ui-border">
                  {shortcuts.map((item) => (
                    <div
                      key={item.keys}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <span className="text-ui-ink-muted">{item.desc}</span>
                      <kbd className="px-2 py-1 rounded-md border border-ui-border-strong bg-ui-surface font-mono-num text-[11px] font-bold text-ui-ink shrink-0">
                        {item.keys}
                      </kbd>
                    </div>
                  ))}
                </div>
              </div>

              {(FEATURE_FLAGS.githubIssues || FEATURE_FLAGS.kofi) && (
                <div className="flex flex-wrap gap-2.5">
                  {FEATURE_FLAGS.githubIssues && (
                    <a
                      href={APP_LINKS.githubIssues}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[44px] rounded-xl border border-ui-border bg-ui-surface-muted hover:bg-ui-surface-hover text-xs font-bold text-ui-ink transition-colors"
                    >
                      <Bug className="w-4 h-4 text-ui-accent-text" />
                      {t('Signaler un bug / Idée', 'Report a bug / Idea')}
                      <ExternalLink className="w-3.5 h-3.5 text-ui-ink-muted" />
                    </a>
                  )}

                  {FEATURE_FLAGS.kofi && (
                    <a
                      href={APP_LINKS.kofi}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[44px] rounded-xl border border-ui-border bg-ui-surface-muted hover:bg-ui-surface-hover text-xs font-bold text-ui-ink transition-colors"
                    >
                      <Coffee className="w-4 h-4 text-ui-accent-text" />
                      {t('Soutenir ArkhWorks', 'Support ArkhWorks')}
                      <ExternalLink className="w-3.5 h-3.5 text-ui-ink-muted" />
                    </a>
                  )}
                </div>
              )}

              <p className="text-[11px] text-ui-ink-muted pt-2 border-t border-ui-border">
                {t(
                  '© 2026 ArkhWorks — Tous droits réservés.',
                  '© 2026 ArkhWorks — All rights reserved.'
                )}
              </p>
            </>
          )}

          {activeTab === 'changelog' && (
            <div className="space-y-4">
              {visibleChangelog.map((entry) => (
                <article
                  key={entry.version}
                  className="rounded-xl border border-ui-border bg-ui-surface-muted p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num font-bold text-xs px-2 py-0.5 rounded-md bg-ui-accent-soft text-ui-accent-text">
                        v{entry.version}
                      </span>
                      <h3 className="font-display font-bold text-sm text-ui-ink">
                        {entry.title[locale]}
                      </h3>
                    </div>
                    <time className="text-[11px] font-mono-num text-ui-ink-muted">
                      {entry.date}
                    </time>
                  </div>

                  <ul className="space-y-2">
                    {entry.changes.map((item, idx) => {
                      const badge = CHANGE_BADGE[item.type];
                      return (
                        <li key={idx} className="flex items-start gap-2.5 text-xs leading-relaxed">
                          <span
                            className={`px-1.5 py-0.5 rounded border text-[10px] font-bold uppercase tracking-wide shrink-0 mt-0.5 ${badge.className}`}
                          >
                            {badge[locale]}
                          </span>
                          <span className="text-ui-ink">{item.text[locale]}</span>
                        </li>
                      );
                    })}
                  </ul>
                </article>
              ))}

              {APP_CHANGELOG.length > 1 && (
                <button
                  type="button"
                  onClick={() => setShowFullHistory((v) => !v)}
                  className="w-full py-2.5 min-h-[40px] rounded-xl border border-ui-border bg-ui-surface-muted hover:bg-ui-surface-hover text-xs font-semibold text-ui-ink-muted hover:text-ui-ink inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  {showFullHistory ? (
                    <>
                      <ChevronUp className="w-4 h-4" />
                      {t('Masquer l’historique', 'Hide full history')}
                    </>
                  ) : (
                    <>
                      <ChevronDown className="w-4 h-4" />
                      {t(
                        `Afficher l’historique complet (${APP_CHANGELOG.length} versions)`,
                        `Show full history (${APP_CHANGELOG.length} releases)`
                      )}
                    </>
                  )}
                </button>
              )}
            </div>
          )}

          {activeTab === 'contact' && FEATURE_FLAGS.contactForm && (
            <form onSubmit={(e) => void handleContactSubmit(e)} className="space-y-3.5">
              <p className="text-xs text-ui-ink-muted leading-relaxed">
                {t(
                  'Une question, un retour ou un bug ? Envoyez un message privé à l’équipe ArkhWorks (contexte technique joint automatiquement).',
                  'Have a question, feedback, or bug? Send a private message to the ArkhWorks team (technical context attached automatically).'
                )}
              </p>

              <div className="hidden" aria-hidden="true">
                <label htmlFor="contact-website">Do not fill</label>
                <input
                  id="contact-website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-ui-ink">
                    {t('Nom ou pseudo (optionnel)', 'Name or handle (optional)')}
                  </span>
                  <input
                    type="text"
                    maxLength={80}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Alex"
                    className="w-full px-3 py-2.5 min-h-[44px] rounded-xl border border-ui-border bg-ui-surface-muted text-xs text-ui-ink focus:outline-none focus:border-ui-accent"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-ui-ink">
                    {t('E-mail de réponse (optionnel)', 'Reply email (optional)')}
                  </span>
                  <input
                    type="email"
                    maxLength={120}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t('vous@exemple.fr', 'you@example.com')}
                    className="w-full px-3 py-2.5 min-h-[44px] rounded-xl border border-ui-border bg-ui-surface-muted text-xs text-ui-ink focus:outline-none focus:border-ui-accent"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-ui-ink">
                  {t('Message *', 'Message *')}
                </span>
                <textarea
                  required
                  minLength={10}
                  maxLength={2000}
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={t(
                    'Décrivez votre retour ou suggestion...',
                    'Describe your feedback or suggestion...'
                  )}
                  className="w-full px-3 py-2.5 rounded-xl border border-ui-border bg-ui-surface-muted text-xs text-ui-ink focus:outline-none focus:border-ui-accent resize-y"
                />
              </label>

              {!contactConfigured && (
                <p className="text-[11px] text-ui-ink-muted bg-ui-surface-muted border border-ui-border rounded-xl px-3 py-2">
                  {t('Mode local : définissez ', 'Local mode: set ')}
                  <code className="font-mono-num">VITE_WEB3FORMS_ACCESS_KEY</code>
                  {t(
                    ' dans .env.local pour activer l’envoi.',
                    ' in .env.local to enable submissions.'
                  )}
                </p>
              )}

              {submitStatus && (
                <div
                  role="status"
                  className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-semibold ${
                    submitStatus.type === 'success'
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {submitStatus.type === 'success' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                  <span>{submitStatus.text}</span>
                </div>
              )}

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={submitting || !contactConfigured}
                  className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl ui-btn-primary text-xs font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Send className="w-4 h-4" />
                  {submitting
                    ? t('Envoi en cours…', 'Sending…')
                    : t('Envoyer le message', 'Send message')}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
