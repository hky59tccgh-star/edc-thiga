---
name: repo-security-audit
description: Auditer la sécurité et les vulnérabilités du dépôt PulsePO : secrets/PII, OWASP LLM (prompt injection Layer 0, PO-I06/PO-I07/PO-I09), CORS, bornes DoS et vulnérabilités des dépendances Python/Node.
---

# Skill : Repo Security & Vulnerability Audit

Utiliser ce skill avant tout commit/push majeur, ajout d'endpoint API/MCP, ajout de connecteur ou mise en production.

## 1. Surface d'audit obligatoire

| Domaine | Contrôle concret à vérifier |
| :--- | :--- |
| **Secrets & `.env`** | `.env` présent dans `.gitignore` et non suivi par Git ; zéro clé API (`sk-or-`, `hf_`, `ghp_`, `xoxb-`) en dur dans le code ; zéro `VITE_*_API_KEY` ou secret dans `client/`. |
| **OWASP LLM01 (Prompt Injection)** | Tout texte externe (WebApp, webhooks Zendesk/Intercom/Slack, import CSV/JSON, MCP) traverse Layer 0 (`PO-I07`) avant FTS5/scoring/LLM. Tester à la fois attaques EN/FR et *Benign Twins* anti-faux positifs. |
| **OWASP LLM02 (PII & Fuites)** | Sorties stories, Copilote, HITL Harness et traces MLflow passent par la rédaction PII (`PO-I06`). Aucune clé API n'est injectée dans les prompts LLM. |
| **OWASP LLM06 (Excessive Agency)** | Aucune écriture durable (mémoire, levée de quarantaine, export Jira/Linear) sans `confirm_human: true` (`PO-I09`). |
| **API Hardening & DoS** | CORS explicite (jamais `allow_origins=["*"]` avec credentials), JSON malformé rejeté en `400`, limites `MAX_IMPORT_BYTES` (`413`) et `MAX_IMPORT_ROWS` respectées, SQL 100 % paramétré (zéro interpolation f-string). |
| **Dépendances** | Vérifier les avis de sécurité (`pnpm audit --prod` dans `client/`, `uv pip check` / audit dépendances Python). |

## 2. Commandes de vérification

```bash
make check          # Scan secrets client/repo, .gitignore .env, file guards & skills
make test-backend   # Inclut tests anti-injection (EN/FR + Benign Twins), PII & PO-I09
cd client && pnpm audit --prod
```

## 3. Règle de remédiation

Toute faille découverte (ex. nouvelle formulation d'injection contournant Layer 0) doit donner lieu à :
1. Un correctif minimal dans `backend/src/pulsepo/constants/policy.py` ou le service concerné ;
2. Un **test de non-régression** dédié couvrant l'attaque **et** son équivalent bénin (*Benign Twin*).
