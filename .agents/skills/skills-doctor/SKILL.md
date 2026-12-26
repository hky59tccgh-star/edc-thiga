---
name: skills-doctor
description: Auditer la santé, la cohérence et la parité des skills du dépôt (.agents/skills et symlinks .claude/skills) : frontmatter YAML, symlinks cassés, références de fichiers obsolètes et taille bornée.
---

# Skill : Skills Doctor (Gouvernance & Santé des Skills)

Utiliser ce skill après toute création, modification ou renommage de skill, ou lors d'un audit qualité du dépôt.

## 1. Contrôles obligatoires

1. **Parité exacte `.agents/skills/` ↔ `.claude/skills/`** :
   - Chaque dossier dans `.agents/skills/<nom>/` doit posséder un `SKILL.md` valide et un lien symbolique relatif correspondant dans `.claude/skills/<nom> -> ../../.agents/skills/<nom>`.
   - Aucun lien symbolique cassé ni skill orphelin ne doit subsister.
2. **Frontmatter YAML conforme** :
   - Chaque `SKILL.md` commence par `---` avec `name:` (identique au nom du dossier) et `description:` explicite indiquant quand activer le skill.
3. **Concision & précision** :
   - Garder chaque `SKILL.md` sous **250 lignes** (instructions actionnables, pas de murs de prose).
   - Vérifier que chaque commande (`make ...`, `uv run ...`, `pnpm ...`) et chaque chemin de fichier mentionné existe réellement dans le dépôt.
4. **Périmètres sans chevauchement** :
   - Chaque skill a une responsabilité claire (métier PO, sécurité, évaluation, UI, refactoring, gouvernance).

## 2. Exécution automatisée

```bash
make check   # Exécute scripts/check_repo.py (inclut les contrôles Skills Doctor)
```

## 3. Procédure de réparation

- Si un symlink manque dans `.claude/skills/` : créer `ln -s ../../.agents/skills/<nom> .claude/skills/<nom>`.
- Si une commande ou un chemin dans un `SKILL.md` a changé : mettre à jour le skill dans le même lot que le code, puis relancer `make check`.
