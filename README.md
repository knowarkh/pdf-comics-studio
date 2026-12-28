# PDF & Comics Studio

> **Boîte à outils tout-en-un 100 % locale pour manipuler vos PDF et images, organiser, feuilleter en 3D et imprimer en livret A5 vos BD/Comics.**  
> Traitement intégral dans le navigateur, sans envoi de fichiers vers un serveur externe, utilisable hors-ligne (PWA) et bilingue **FR / EN**.

[![Version](https://img.shields.io/badge/Version-0.2.0--beta.1-emerald?style=flat-square)](package.json)
[![CI](https://github.com/knowarkh/pdf-comics-studio/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/knowarkh/pdf-comics-studio/actions/workflows/ci.yml)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-blue?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)
[![Stack](https://img.shields.io/badge/Stack-Vite%208%20%2B%20React%2019-black?style=flat-square)](#stack-technique)
[![Deploy](https://img.shields.io/badge/Deploy-Vercel-black?style=flat-square)](https://pdf-comics.arkhworks.com)
[![Licence](https://img.shields.io/badge/Licence-Tous%20droits%20r%C3%A9serv%C3%A9s-slate?style=flat-square)](#licence)

**Production (Bêta) :** https://pdf-comics.arkhworks.com

---

## Présentation & Fonctionnalités Clés

- **Hub d'accueil & dépôt intelligent :** détecte automatiquement les fichiers déposés (`.pdf`, `.cbz`, images) pour router vers l'outil adapté, complété par une palette de commandes rapide **`⌘K` / `Ctrl+K`**.
- **Outils PDF complets :** fusion multi-PDF, organisation/découpage (rotation, suppression, extraction par plages), numérotation/foliotage reliure & filigrane, édition et anonymisation des métadonnées PDF & `ComicInfo.xml` (CBZ).
- **Conversion & contrôle d'images :** Images → PDF (A4, A5, Comic US ou adapté), PDF → Images/CBZ (PNG, JPG, WebP, ZIP), optimiseur par lot et comparateur visuel Avant/Après (rideau, fondu, carte de différences pixels).
- **Studio BD & Comics :** organisateur de planches, lecteur Flipbook 3D (LTR/RTL manga, loupe HD, bruitages optionnels, export HTML autonome bilingue) et imposition d'impression en livret A5.
- **100 % Local, Hors-ligne & Bilingue FR / EN :** aucun fichier ne quitte le navigateur ; PWA installable (polices 100 % auto-hébergées, zéro requête tierce), passerelles directes entre modules et 4 styles visuels (*Studio*, *Papeterie*, *Comics*, *Pixel*) en thèmes clair/sombre.

---

## Stack Technique

| Composant | Technologie | Rôle |
| :--- | :--- | :--- |
| **Framework / UI** | Vite 8 + React 19 | SPA modulaire avec code-splitting `React.lazy` et `ErrorBoundary`. |
| **Langage** | TypeScript (Strict) | Typage strict intégral (`strict: true`), zéro `any`. |
| **Style & Typo** | Tailwind CSS v4 + `@fontsource/*` | Design system responsive mobile-first, 4 styles visuels, polices auto-hébergées. |
| **Moteurs PDF & Archives** | `pdf-lib`, `pdfjs-dist`, `jszip` | Manipulation PDF, rendu Canvas client et export ZIP/CBZ 100 % locaux. |
| **PWA & Hors-ligne** | `vite-plugin-pwa` (Workbox) | Manifeste installable, precache complet, mises à jour en mode `prompt` (report 24 h). |
| **Qualité & Tests** | ESLint (flat config) + Vitest | Lint strict et suite de tests unitaires sur les moteurs métier (`src/utils/`). |
| **Hébergement** | Vercel (+ Analytics / Speed Insights) | Déploiement continu Git (`main` / `dev`) avec CSP stricte et HSTS. |

---

## Architecture du Code

```text
src/
├── App.tsx                  # Shell principal, navigation catégorisée, passerelles & lazy-loading
├── i18n/                    # Contexte bilingue FR / EN (I18nProvider, useI18n)
├── config/                  # Feature flags (GitHub Issues, Ko-fi, Web3Forms)
├── data/                    # Journal des versions bilingue hors-ligne (changelog.ts)
├── components/              # DropZone, AppearancePicker, CommandPalette, AboutModal, ErrorBoundary, PwaUpdateBanner
├── modules/                 # HomeHub + 9 modules métier (dont ComicStudio/)
└── utils/                   # Moteurs purs testés (pdfStampEngine, metadataEngine, comicInfoXml,
    └── __tests__/           # pixelDiff, imageOptimizerEngine, flipbookMath, pageRange, fileHelpers)
```

---

## Démarrage Local

### 1. Prérequis
- [Node.js](https://nodejs.org/) v22+
- `npm`

### 2. Installation
```bash
git clone https://github.com/knowarkh/pdf-comics-studio.git
cd pdf-comics-studio
npm install
```

### 3. Variables d'environnement
L'application fonctionne **100 % localement sans aucune clé API obligatoire**.  
Pour activer le formulaire de contact Web3Forms en local, copier `.env.example` vers `.env.local` *(l'application compile et tourne sans `.env.local`)* :
```bash
cp .env.example .env.local
```

### 4. Lancement
```bash
npm run dev
```
Ouvrir `http://localhost:3000`.

---

## Scripts Disponibles

| Script | Description |
| :--- | :--- |
| `npm run dev` | Lance le serveur de développement local (port `3000`). |
| `npm run build` | Compile le build de production et le Service Worker PWA dans `dist/`. |
| `npm run preview` | Prévisualise le build de production et la PWA localement. |
| `npm run lint` | Contrôle la conformité ESLint. |
| `npm test` | Exécute la suite de tests unitaires Vitest (`vitest run`). |
| `npm run test:watch` | Lance Vitest en mode watch. |
| `npx tsc --noEmit` | Vérifie le typage TypeScript strict. |

---

## Documentation

- [AGENTS.md](./AGENTS.md) — Classification, architecture et conventions pour agents IA.
- [GEMINI.md](./GEMINI.md) — Consignes opérationnelles Gemini / Antigravity.

---

## Roadmap

- [x] **Alpha (`v0.1.0-alpha.1`)** — Socle TypeScript strict, ESLint, ErrorBoundary et fondations propres.
- [x] **Bêta (`v0.2.0-beta.1`)** — Hub d'accueil & `⌘K`, bilingue FR/EN, PWA hors-ligne + polices auto-hébergées, découpage en moteurs purs + 63 tests Vitest, CSP/HSTS, déploiement `pdf-comics.arkhworks.com` et publication sur ArkhWorks Hub.
- [ ] **v1.0.0** — Retours terrain Bêta, audit Lighthouse final, monitoring Better Stack (`status.arkhworks.com`) et release stable `v1.0.0`.

---

## Licence

**Pas de licence libre (Tous droits réservés) — © 2026 ArkhWorks.**  
Aucune reproduction, redistribution ou utilisation commerciale sans autorisation écrite préalable.
