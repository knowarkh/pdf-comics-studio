# Instructions Gemini / Antigravity — PDF & Comics Studio

> **Classification : `PROJET PUBLIC ARKHWORKS`** • **Profil :** `public-arkhworks` • **Domaine :** `https://pdf-comics.arkhworks.com`

Lis et applique impérativement [AGENTS.md](./AGENTS.md) avant toute modification.

## Règles de travail
1. **Zéro dépendance inventée :** n'ajoute aucun package non vérifié ou non demandé. Privilégie la stack définie dans `AGENTS.md` et `package.json`.
2. **Validation systématique :** après chaque changement significatif, exécute et vérifie :
   - `npx tsc --noEmit` (0 erreur, zéro `any`)
   - `npm run lint` (0 erreur, 0 avertissement)
   - `npm test` (suite Vitest verte)
   - `npm run build` (build + PWA propres sans `.env.local`)
3. **Bilingue FR / EN & documentation synchronisée :** traduis toute nouvelle chaîne UI via `useI18n()` (`t(fr, en)`), maintiens `README.md`, `.env.example`, `AGENTS.md` et `src/data/changelog.ts` alignés avec le code.
4. **Sécurité & sobriété :** ne jamais exposer de secret côté client ni écrire d'e-mail personnel ou de chemin local dans le dépôt. Privilégie des changements incrémentaux, lisibles et maintenables par un dev solo.
