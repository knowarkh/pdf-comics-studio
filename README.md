# PDF & Comics Studio

> **Boîte à outils tout-en-un 100 % locale pour manipuler vos PDF et images, organiser, feuilleter en 3D et imprimer en livret A5 vos BD/Comics.**  
> Traitement intégral dans le navigateur sans envoi de fichiers vers un serveur externe.

[![Version](https://img.shields.io/badge/Version-0.1.0--alpha.1-emerald?style=flat-square)](package.json)
[![CI](https://github.com/knowarkh/pdf-comics-studio/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/knowarkh/pdf-comics-studio/actions/workflows/ci.yml)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-blue?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)
[![Stack](https://img.shields.io/badge/Stack-Vite%208%20%2B%20React%2019-black?style=flat-square)](#stack-technique)
[![Deploy](https://img.shields.io/badge/Deploy-Vercel-black?style=flat-square)](#démarrage-local)
[![Licence](https://img.shields.io/badge/Licence-Tous%20droits%20r%C3%A9serv%C3%A9s-slate?style=flat-square)](#licence)

---

## Présentation & Fonctionnalités Clés

- **Outils PDF complets :** fusion multi-PDF, organisation/découpage (rotation, suppression, extraction par plages), numérotation/foliotage reliure & filigrane, édition des métadonnées PDF et `ComicInfo.xml` (CBZ).
- **Conversion & optimisation d'images :** Images → PDF (A4, A5, Comic US ou adapté), PDF → Images/CBZ (PNG, JPG, WebP, ZIP), optimiseur par lot et comparateur visuel Avant/Après (rideau, fondu, différences).
- **Studio BD & Comics :** organisateur de planches, lecteur Flipbook 3D (avec mode RTL manga et bruitages optionnels) et imposition d'impression en livret A5.
- **100 % Local & Privé :** aucun fichier ne quitte le navigateur ; passerelles directes entre modules (ex. fusion → organisation, PDF → Studio BD, optimiseur → Images → PDF) et 4 styles visuels (Studio, Papeterie, Comics, Pixel) en thèmes clair/sombre.

---

## Stack Technique

| Composant | Technologie | Rôle |
| :--- | :--- | :--- |
| **Framework / UI** | Vite 8 + React 19 | Application SPA rapide, modulaire et réactive. |
| **Langage** | TypeScript (Strict) | Typage strict intégral, zéro `any`. |
| **Style** | Tailwind CSS v4 | Design system responsive mobile-first et thèmes multiples. |
| **Moteurs PDF & Archives** | `pdf-lib`, `pdfjs-dist`, `jszip` | Manipulation PDF, rendu Canvas client et export ZIP/CBZ 100 % locaux. |
| **Hébergement** | Vercel | Déploiement continu Git (`main` / `dev`). |

---

## Démarrage Local

### 1. Prérequis
- [Node.js](https://nodejs.org/) v22+
- `npm`

### 2. Installation
```bash
git clone git@github-perso:knowarkh/pdf-comics-studio.git
cd pdf-comics-studio
npm install
```

### 3. Variables d'environnement
L'application fonctionne **100 % localement sans aucune clé API obligatoire**.  
Pour activer des intégrations publiques optionnelles (ex. formulaire de contact Web3Forms), copier `.env.example` vers `.env.local` *(l'application compile et tourne sans `.env.local`)* :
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
| `npm run build` | Compile le build de production dans `dist/`. |
| `npm run preview` | Prévisualise le build de production localement. |
| `npm run lint` | Contrôle la conformité du code (vérification TypeScript / ESLint). |
| `npx tsc --noEmit` | Vérifie le typage TypeScript strict. |

---

## Documentation

- [AGENTS.md](./AGENTS.md) — Classification, architecture et conventions pour agents IA.
- [GEMINI.md](./GEMINI.md) — Consignes opérationnelles Gemini / Antigravity.

---

## Roadmap

- [ ] **Alpha (`v0.1.0-alpha.1`)** — Nettoyage post-AI Studio (dépendances inutiles, `strict: true`, ESLint), ErrorBoundary et fondations propres.
- [ ] **Bêta (`v0.2.0-beta.1`)** — Socle UX mobile/desktop (`safe-area`, WCAG AA, `prefers-reduced-motion`), PWA hors-ligne, espace À propos / Versions (`src/data/changelog.ts`) et contact Web3Forms.
- [ ] **v1.0.0** — Audit pré-MEP, SEO complet (`sitemap.xml`, JSON-LD, `og:*`), déploiement `pdf-comics.arkhworks.com`, monitoring et référencement Hub.

---

## Licence

**Pas de licence libre (Tous droits réservés) — © 2026 ArkhWorks.**  
Aucune reproduction, redistribution ou utilisation commerciale sans autorisation écrite préalable.
