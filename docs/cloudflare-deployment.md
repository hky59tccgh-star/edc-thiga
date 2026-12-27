# Déploiement Cloudflare — PulsePO (`edc-thiga`)

PulsePO est déployé en architecture **Cloudflare Pages + Cloudflare Workers** sans serveur tiers :

| Surface | URL de production | Rôle |
| :--- | :--- | :--- |
| **Cloudflare Pages (`edc-thiga`)** | `https://edc-thiga.pages.dev` | Frontend React 19 + Tailwind CSS 4 (`client/dist`) + Pages Function [`client/functions/api/[[path]].ts`](../client/functions/api/%5B%5Bpath%5D%5D.ts) proxifiant `/api/*` same-origin (zéro CORS, zéro secret client) |
| **Cloudflare Worker (`edc-thiga-api`)** | `https://edc-thiga-api.malembetirick.workers.dev` | API REST + Serveur MCP JSON-RPC 2.0 (`worker/src/`), état persistant sur **Durable Object SQLite (`PulsePOWorkspaceDO`)**, observabilité Logs + Traces activée et secret chiffré `OPENROUTER_API_KEY` |

## Architecture & Garde-fous

- **Zéro secret côté client** : `OPENROUTER_API_KEY` est stocké exclusivement en tant que Worker Secret chiffré côté Cloudflare (`cf deploy --secrets-file`).
- **État persistant sans état global mutable** : toute la persistance démo (feedbacks, quarantaine Layer 0, features priorisées, User Stories, mémoire 4-Tiers, signaux HITL et traces MLflow) vit dans le Durable Object SQLite `PulsePOWorkspaceDO`.
- **Parité fonctionnelle & scan antivirus pré-import** : les 10 invariants `PO-I01..PO-I10`, le scanner de sécurité pré-import (`worker/src/file_scanner.ts` — magic bytes, signature EICAR, scripts actifs, formules Excel DDE, bombes JSON + SHA-256), la détection d'injection bilingue EN/FR (y compris `SYN2-005`), le moteur RICE/WSJF/MoSCoW, le Studio US + 4 cas QA, les 6 connecteurs Draft-Only et les 7 outils MCP fonctionnent à l'edge. Voir [`docs/file-import-security.md`](./file-import-security.md).

## Redéployer en 2 commandes

```bash
# 1. Déployer le Cloudflare Worker API (avec config typée cf)
cd worker
pnpm install && pnpm typecheck
cf deploy

# 2. Builder et déployer le frontend React + Pages Function sur Cloudflare Pages
cd ../client
pnpm build
../worker/node_modules/.bin/wrangler pages deploy dist --project-name edc-thiga --branch main
```
