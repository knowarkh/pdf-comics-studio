import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  Bug,
  CheckCircle2,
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
import { BrandLogo } from './BrandLogo';

interface AboutModalProps {
  open: boolean;
  onClose: () => void;
}

type AboutTab = 'about' | 'changelog' | 'contact';

const CHANGE_BADGE: Record<ChangelogChangeType, { label: string; className: string }> = {
  feat: {
    label: 'Nouveau',
    className: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  },
  fix: {
    label: 'Correctif',
    className: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
  },
  perf: {
    label: 'Perf',
    className: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
  },
  docs: {
    label: 'Socle',
    className: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  },
};

const SHORTCUTS = [
  { keys: '⌘K / Ctrl+K', desc: 'Ouvrir la palette rapide (outils, thèmes, actions)' },
  { keys: '← / →', desc: 'Tourner les pages dans le Flipbook 3D' },
  { keys: 'F', desc: 'Basculer le mode plein écran du lecteur BD' },
  { keys: 'Échap', desc: 'Fermer un aperçu, un tiroir ou cette fenêtre' },
  { keys: 'Molette', desc: 'Zoomer dans la loupe du lecteur BD' },
];

const COOLDOWN_STORAGE_KEY = 'pdf-comics-contact-last-sent';

export function AboutModal({ open, onClose }: AboutModalProps) {
  const [activeTab, setActiveTab] = useState<AboutTab>('about');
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

  useEffect(() => {
    if (!open) return;
    openedAtRef.current = Date.now();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const channel = getReleaseChannel(APP_VERSION);
  const contactConfigured = Boolean(WEB3FORMS_CONFIG.accessKey);

  const handleContactSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitStatus(null);

    // Honeypot anti-bot
    if (honeypot.trim().length > 0) {
      setSubmitStatus({ type: 'success', text: 'Merci, votre message a bien été transmis.' });
      return;
    }

    // Time-trap minimal (3,5 s)
    if (Date.now() - openedAtRef.current < WEB3FORMS_CONFIG.minFillTimeMs) {
      setSubmitStatus({
        type: 'error',
        text: 'Veuillez patienter quelques secondes avant d’envoyer votre message.',
      });
      return;
    }

    // Cooldown 60 s
    try {
      const lastSent = Number(localStorage.getItem(COOLDOWN_STORAGE_KEY) || '0');
      const remainingMs = WEB3FORMS_CONFIG.cooldownMs - (Date.now() - lastSent);
      if (lastSent > 0 && remainingMs > 0) {
        const secs = Math.ceil(remainingMs / 1000);
        setSubmitStatus({
          type: 'error',
          text: `Merci de patienter ${secs} s avant un nouvel envoi.`,
        });
        return;
      }
    } catch {
      // ignore storage errors
    }

    if (!contactConfigured) {
      setSubmitStatus({
        type: 'error',
        text: 'Le formulaire de contact n’est pas activé dans cet environnement local.',
      });
      return;
    }

    const trimmedMsg = message.trim();
    if (trimmedMsg.length < 10) {
      setSubmitStatus({
        type: 'error',
        text: 'Votre message doit contenir au moins 10 caractères.',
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
          from_name: name.trim() || 'Utilisateur PDF & Comics Studio',
          email: email.trim() || undefined,
          message: trimmedMsg,
          app_version: `v${APP_VERSION}`,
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
        throw new Error('Réponse invalide du service de contact.');
      }

      try {
        localStorage.setItem(COOLDOWN_STORAGE_KEY, String(Date.now()));
      } catch {
        // ignore storage errors
      }

      setName('');
      setEmail('');
      setMessage('');
      setSubmitStatus({
        type: 'success',
        text: 'Message envoyé avec succès. Merci pour votre retour !',
      });
    } catch {
      setSubmitStatus({
        type: 'error',
        text: 'Impossible d’envoyer le message pour le moment. Réessayez plus tard.',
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
      onClick={onClose}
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
                Boîte à outils PDF, images &amp; BD 100 % locale
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fenêtre À propos"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-ui-ink-muted hover:text-ui-ink hover:bg-ui-surface-hover transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Onglets */}
        <div className="px-4 pt-3 border-b border-ui-border flex items-center gap-1 shrink-0 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('about')}
            className={`inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[44px] text-xs font-bold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'about'
                ? 'border-ui-accent text-ui-accent-text'
                : 'border-transparent text-ui-ink-muted hover:text-ui-ink'
            }`}
          >
            <Info className="w-4 h-4" />
            À propos &amp; Guide
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('changelog')}
            className={`inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[44px] text-xs font-bold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'changelog'
                ? 'border-ui-accent text-ui-accent-text'
                : 'border-transparent text-ui-ink-muted hover:text-ui-ink'
            }`}
          >
            <History className="w-4 h-4" />
            Versions ({APP_CHANGELOG.length})
          </button>

          {FEATURE_FLAGS.contactForm && (
            <button
              type="button"
              onClick={() => setActiveTab('contact')}
              className={`inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[44px] text-xs font-bold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'contact'
                  ? 'border-ui-accent text-ui-accent-text'
                  : 'border-transparent text-ui-ink-muted hover:text-ui-ink'
              }`}
            >
              <Mail className="w-4 h-4" />
              Contact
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
                  <strong className="font-bold">Confidentialité totale :</strong> tous vos PDF,
                  images et planches BD sont traités localement dans votre navigateur. Aucun
                  fichier n’est envoyé sur un serveur externe.
                </div>
              </div>

              <div className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-ui-ink-muted flex items-center gap-2">
                  <Keyboard className="w-3.5 h-3.5" />
                  Raccourcis utiles
                </h3>
                <div className="rounded-xl border border-ui-border bg-ui-surface-muted divide-y divide-ui-border">
                  {SHORTCUTS.map((item) => (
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
                      Signaler un bug / Idée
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
                      Soutenir ArkhWorks
                      <ExternalLink className="w-3.5 h-3.5 text-ui-ink-muted" />
                    </a>
                  )}
                </div>
              )}

              <p className="text-[11px] text-ui-ink-muted pt-2 border-t border-ui-border">
                © 2026 ArkhWorks — Tous droits réservés.
              </p>
            </>
          )}

          {activeTab === 'changelog' && (
            <div className="space-y-4">
              {APP_CHANGELOG.map((entry) => (
                <article
                  key={entry.version}
                  className="rounded-xl border border-ui-border bg-ui-surface-muted p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num font-bold text-xs px-2 py-0.5 rounded-md bg-ui-accent-soft text-ui-accent-text">
                        v{entry.version}
                      </span>
                      <h3 className="font-display font-bold text-sm text-ui-ink">{entry.title}</h3>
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
                            {badge.label}
                          </span>
                          <span className="text-ui-ink">{item.text}</span>
                        </li>
                      );
                    })}
                  </ul>
                </article>
              ))}
            </div>
          )}

          {activeTab === 'contact' && FEATURE_FLAGS.contactForm && (
            <form onSubmit={(e) => void handleContactSubmit(e)} className="space-y-3.5">
              <p className="text-xs text-ui-ink-muted leading-relaxed">
                Une question, un retour ou un bug ? Envoyez un message privé à l’équipe ArkhWorks.
              </p>

              {/* Champ honeypot anti-spam invisible */}
              <div className="hidden" aria-hidden="true">
                <label htmlFor="contact-website">Ne pas remplir</label>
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
                  <span className="text-xs font-semibold text-ui-ink">Nom ou pseudo (optionnel)</span>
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
                  <span className="text-xs font-semibold text-ui-ink">E-mail de réponse (optionnel)</span>
                  <input
                    type="email"
                    maxLength={120}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="vous@exemple.fr"
                    className="w-full px-3 py-2.5 min-h-[44px] rounded-xl border border-ui-border bg-ui-surface-muted text-xs text-ui-ink focus:outline-none focus:border-ui-accent"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-ui-ink">Message *</span>
                <textarea
                  required
                  minLength={10}
                  maxLength={2000}
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Décrivez votre retour ou suggestion..."
                  className="w-full px-3 py-2.5 rounded-xl border border-ui-border bg-ui-surface-muted text-xs text-ui-ink focus:outline-none focus:border-ui-accent resize-y"
                />
              </label>

              {!contactConfigured && (
                <p className="text-[11px] text-ui-ink-muted bg-ui-surface-muted border border-ui-border rounded-xl px-3 py-2">
                  Mode local : définissez <code className="font-mono-num">VITE_WEB3FORMS_ACCESS_KEY</code>{' '}
                  dans <code className="font-mono-num">.env.local</code> pour activer l’envoi.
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
                  {submitting ? 'Envoi en cours…' : 'Envoyer le message'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
