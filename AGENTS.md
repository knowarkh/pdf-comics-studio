# Directives Agents IA — PDF & Comics Studio

> **Classification du dépôt : `PROJET PUBLIC ARKHWORKS`**
> - **Profil de référence :** `../arkhworks-ops/profils/public-arkhworks.md`
> - **Domaine / Hébergement :** `https://pdf-comics.arkhworks.com` *(en ligne sur Vercel)*
> - **Dépôt GitHub :** `knowarkh/pdf-comics-studio` (`Public`)
> - **Licence :** Pas de licence libre (Tous droits réservés) — © 2026 ArkhWorks.

---

## 1. Objectif & Stack
- **Objectif :** Boîte à outils tout-en-un 100 % locale dans le navigateur pour manipuler des PDF et images, organiser, feuilleter en 3D et imprimer en livret A5 des BD/Comics.
- **Stack :** Vite 8 + React 19 + TypeScript (`strict: true`) + Tailwind CSS v4 + `@fontsource/*` + `vite-plugin-pwa` + `pdf-lib` + `pdfjs-dist` + `jszip` + `lucide-react` + Vitest + `@vercel/analytics` + `@vercel/speed-insights`.
- **Architecture :**
  - 100 % client-side (aucun backend, aucune BDD, zéro fichier utilisateur envoyé sur le réseau, polices 100 % auto-hébergées).
  - **Hub d'accueil** (`HomeHubModule`) + **9 modules lazy-loadés** (`React.lazy` + `Suspense` + `ErrorBoundary` par module) montés à la demande dans `src/App.tsx` puis conservés en mémoire pour les passerelles inter-modules.
  - **Moteurs métier purs** isolés dans `src/utils/` (`pdfStampEngine`, `metadataEngine`, `comicInfoXml`, `pixelDiff`, `imageOptimizerEngine`, `flipbookMath`, `pageRange`, `pdfWorker`, `fileHelpers`, `comicExport`) avec gestion explicite de la mémoire (`try/finally`, `URL.revokeObjectURL`, `closePdfDocument`, `canvas.width = 0`, `page.cleanup()`) et couverts par **Vitest** (`src/utils/__tests__/`).
  - **Multilingue FR / EN :** `src/i18n/index.tsx` (`I18nProvider` + `useI18n()`), changelog bilingue `{ fr, en }` dans `src/data/changelog.ts`, et export HTML Flipbook localisé.
- **Commandes clés :** `npm run dev` • `npx tsc --noEmit` • `npm run lint` • `npm test` • `npm run build`

---

## 2. Qualité de Code & TypeScript Strict
- **TypeScript strict obligatoire :** **zéro `any`** (utiliser `unknown` + type guards ou types explicites).
- **Build autonome :** `npm run build` doit toujours réussir **sans** `.env.local` (fallbacks propres).
- **Gestion d'erreurs :** états vides, états de chargement et fallbacks explicites (`ErrorBoundary` global + par module) ; plafonds anti-zip-bomb sur CBZ/XML, blocage des SVG en entrée image, avertissement sur PDF chiffrés et libération systématique des Object URLs / canvas PDF.
- **Bilingue FR / EN :** toute nouvelle chaîne UI doit passer par `t(fr, en)` via `useI18n()` (et `{ fr, en }` dans `src/data/changelog.ts`).
- **Séparation client / serveur :** aucune clé privée ou logique sensible dans un fichier client (`VITE_` réservé aux clés strictement publiques, ex. `VITE_WEB3FORMS_ACCESS_KEY`).

---

## 3. Conventions Git & Versioning
- **Branches :**
  - `main` : production uniquement (protégée par Ruleset `Protect main`, alimentée depuis `dev`).
  - `dev` : intégration continue et déploiements Preview.
- **Conventional Commits obligatoires :** `feat(scope):`, `fix(scope):`, `perf(scope):`, `refactor:`, `docs:`, `chore(deps):`, `test:`.
- **Versioning SemVer :** aligner `package.json`, `README.md` et `src/data/changelog.ts` à chaque release.
- **Identité Git locale (obligatoire pour dépôt Public) :** `knowarkh` / `34766442+knowarkh@users.noreply.github.com`.

---

## 4. Sécurité & Visibilité (`public-arkhworks`)
- **Zéro donnée personnelle** dans le code, la doc et l'historique Git (aucun e-mail perso brut, aucun chemin local personnel, aucune mention de projets privés).
- **SEO & Partage :** `robots.txt` ouvert, `sitemap.xml`, `canonical`, `og:url`/`og:image` absolus, JSON-LD `WebApplication`.
- **Contact & Feature Flags :** Web3Forms privé (honeypot + time-trap `3,5 s` + cooldown `60 s` en `sessionStorage` + contexte technique auto-joint + `Email Subject: [PDF & Comics Studio] Nouveau message`) ; GitHub Issues et Ko-fi pilotés par `src/config/featureFlags.ts`.
- **Infra (`vercel.json`) :** CSP stricte (`script-src 'self'`, `font-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`), HSTS, `nosniff`, `DENY`, `strict-origin-when-cross-origin`, `Permissions-Policy`, `/sw.js` `no-cache`, `/manifest.webmanifest` `max-age=0, must-revalidate`, `/assets/*` `immutable` ; Vercel Authentication sur Preview (`dev`) et moniteur Better Stack sur `status.arkhworks.com`.

---

## 5. Socle UX & PWA
- **Mobile-first (`360px`) & Desktop (`16:9`) :** `100dvh`, `viewport-fit=cover`, `safe-area-inset-*`, cibles tactiles `>= 44×44 px`, zéro scroll horizontal parasite, contraste WCAG AA, `prefers-reduced-motion`, masquage du plein écran si `!document.fullscreenEnabled` ou PWA standalone.
- **PWA :** manifeste complet (`id: "/"`, `icon-512-maskable.png`), Service Worker en mode `prompt` (vérification `1 h` + `visibilitychange` `15 min`, report `24 h`, toast post-MAJ `lastSeenVersion`), exclusion `/_vercel/` dans Workbox.
- **Navigation & Espace À propos :** palette rapide `⌘K` / `Ctrl+K`, sélecteur Apparence + Thème + `FR/EN` unifié (`AppearancePicker`), et modale *À propos / Versions / Contact* (`src/data/changelog.ts` 100 % hors-ligne).
