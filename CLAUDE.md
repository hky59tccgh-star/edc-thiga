# Instructions Agent (Claude / Codex / Antigravity)

Lire et respecter impérativement [AGENTS.md](./AGENTS.md) ainsi que les skills dans `.agents/skills/`.

Avant toute modification :
1. Respecter la limite stricte de **500 lignes par fichier source**.
2. N'écrire que des **tests métier et fonctionnels** vérifiant un comportement réel.
3. Maintenir la séparation **System-1 (Modèle Décisionnel) / System-2 (LLM Open-Source) / Firewall Déterministe (`PO-I01..PO-I10`)**.
4. Exécuter `python3 scripts/check_repo.py`, `cd backend && uv run pytest` et `cd client && pnpm build` avant de déclarer une tâche terminée.
