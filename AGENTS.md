# Directives Agents IA — PDF & Comics Studio

> **Classification du dépôt : `PROJET PUBLIC ARKHWORKS`**
> - **Profil de référence :** `../arkhworks-ops/profils/public-arkhworks.md`
> - **Domaine / Hébergement :** `pdf-comics.arkhworks.com` *(cible Vercel)*
> - **Dépôt GitHub :** `knowarkh/pdf-comics-studio` (`Public`)
> - **Licence :** Pas de licence libre (Tous droits réservés) — © 2026 ArkhWorks.

---

## 1. Objectif & Stack
- **Objectif :** Boîte à outils tout-en-un 100 % locale dans le navigateur pour manipuler des PDF et images, organiser, feuilleter en 3D et imprimer en livret A5 des BD/Comics.
- **Stack :** Vite 8 + React 19 + TypeScript + Tailwind CSS v4 + `pdf-lib` + `pdfjs-dist` + `jszip` + `lucide-react`.
- **Architecture :** 100 % client-side (aucun backend ni appel Gemini requis ; aucun fichier utilisateur n'est transmis sur le réseau). 9 modules montés en parallèle dans `src/App.tsx` avec passerelles directes entre modules et gestion explicite de la mémoire (`URL.revokeObjectURL`, `page.cleanup()`).
- **Commandes clés :** `npm run dev` • `npx tsc --noEmit` • `npm run lint` • `npm run build`

---

## 2. Qualité de Code & TypeScript Strict
- **TypeScript strict obligatoire :** **zéro `any`** (utiliser `unknown` + type guards ou types explicites).
- **Build autonome :** `npm run build` doit toujours réussir **sans** `.env.local` (fallbacks propres).
- **Gestion d'erreurs :** états vides, états de chargement et fallbacks explicites (ErrorBoundary) ; gestion propre des fichiers corrompus ou trop volumineux et libération systématique des Object URLs / canvas PDF.
- **Séparation client / serveur :** aucune clé privée ou logique sensible dans un fichier client (`VITE_` réservé aux clés strictement publiques).

---

## 3. Conventions Git & Versioning
- **Branches :**
  - `main` : production uniquement (alimentée depuis `dev` via PR ou merge propre).
  - `dev` : intégration continue et déploiements Preview.
- **Conventional Commits obligatoires :** `feat(scope):`, `fix(scope):`, `perf(scope):`, `refactor:`, `docs:`, `chore(deps):`, `test:`.
- **Versioning SemVer :** aligner `package.json` et `src/data/changelog.ts` à chaque release.
- **Identité Git locale (obligatoire pour dépôt Public) :** `knowarkh` / `34766442+knowarkh@users.noreply.github.com`.

---

## 4. Sécurité & Visibilité (`public-arkhworks`)
- **Zéro donnée personnelle** dans le code, la doc et l'historique Git (aucun e-mail perso brut, aucun chemin local personnel, aucune mention de projets privés).
- **SEO & Partage :** `robots.txt` ouvert, `sitemap.xml`, `canonical`, `og:url`/`og:image` absolus, JSON-LD `WebApplication`.
- **Contact & Feature Flags :** Web3Forms privé (honeypot + time-trap `3,5 s` + cooldown `60 s` + `Email Subject: [PDF & Comics Studio] Nouveau message`) ; GitHub Issues et Ko-fi pilotés par `FEATURE_FLAGS`.
- **Infra :** en-têtes HTTP de sécurité (`nosniff`, `DENY`, `strict-origin-when-cross-origin`, `Permissions-Policy`, `/sw.js` `no-cache`), Vercel Authentication sur Preview (`dev`), moniteur Better Stack public sur `status.arkhworks.com`.

---

## 5. Socle UX & PWA
- **Mobile-first (`360px`) & Desktop (`16:9`) :** `100dvh`, `viewport-fit=cover`, `safe-area-inset-*`, cibles tactiles `>= 44×44 px`, zéro scroll horizontal parasite, contraste WCAG AA, `prefers-reduced-motion`.
- **PWA :** manifeste complet (`icon-512-maskable.png`), Service Worker en mode `prompt` (report 24 h, zéro reload brutal), `/sw.js` en `no-cache`, exclusion `/_vercel/` dans Workbox.
- **Espace Paramètres / À propos :** version SemVer + `src/data/changelog.ts` hors-ligne, guide rapide / raccourcis, et export/import de configuration si pertinent.
