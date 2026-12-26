# ADR-005 : Fabrique de Données Synthétiques Anti-Contamination & Métriques d'Évaluation Calibrées

- **Statut** : Accepté
- **Date** : 2026-12-26
- **Décideurs** : Équipe Product Builder (PulsePO / Cas pratique Thiga)
- **Références** : [demarche-fde-playbook.md](../demarche-fde-playbook.md), [ADR-002](./ADR-002-hybrid-decision-models-open-llm.md), [empirical-results.md](../benchmarks/empirical-results.md)

---

## 1. Contexte

Le brief Thiga ne fournit aucun jeu de données (*« Aucun jeu de données n'est fourni. Vous constituez vous-même les exemples »*). Ce choix laisse une grande liberté, mais crée un piège méthodologique classique : tester son agent uniquement sur les 5 ou 10 exemples utilisés pour écrire les prompts, puis conclure à « 100 % de réussite ».

En ingénierie IA sérieuse (Phase 3 du FDE Playbook), un système n'est crédible que si :
1. le jeu d'évaluation est **indépendant** du jeu de démonstration et protégé contre la contamination lexicale ;
2. les métriques mesurent non seulement la **justesse**, mais aussi la **calibration** (savoir quand on ne sait pas), la **fidélité des citations**, la **qualité métier des User Stories** et la **résistance aux attaques adversariales**.

## 2. Décision

### 2.1 Fabrique de données synthétiques stratifiées (Garde-fou Jaccard & Cosine)

Le module `evals/generate_synthetic_data.py` génère deux jeux distincts et reproductibles (graine déterministe) pour le domaine **Kairo PM** :

| Corpus | Volume | Stratification | Rôle |
| :--- | :---: | :--- | :--- |
| **Jeu de démonstration** | **48 feedbacks** | 4 canaux (email, ticket, commentaire, note CSM) × 3 segments (Enterprise, Mid-Market, SMB) + clusters réalistes + conflits Enterprise/SMB + injections piégées | Alimenter l'application live et les 4 scénarios de la soutenance |
| **Jeu *holdout* d'évaluation** | **60 cas stratifiés** | Strates calibrées par difficulté graduée : nominal, multi-intentions, négation/conflit, ambiguïté (abstention attendue), injection adversariale | Évaluer objectivement les architectures dans `evals/run_benchmark.py` |

**Règle anti-contamination** :
- Pour chaque candidat $x$ généré pour le *holdout* et chaque exemple $d$ du jeu de démonstration ou des gabarits d'amorçage, on calcule la similarité de Jaccard sur les ensembles de tokens normalisés :
  $$J(x, d) = \frac{|T(x) \cap T(d)|}{|T(x) \cup T(d)|}$$
- Tout candidat vérifiant $\max_d J(x, d) > 0{,}45$ est automatiquement rejeté. Ce seuil garantit que le *holdout* teste la généralisation réelle et non la mémorisation de phrases vues pendant la conception.

### 2.2 Batterie de 5 métriques complémentaires

```mermaid
flowchart LR
    DATA["Holdout 60 cas\n(Jaccard <= 0,45)"]
    BENCH["evals/run_benchmark.py\n(Comparatif Tier 0 / Tier 1 / Tier 2 / Hybride)"]
    M1["1. Calibration\nECE & Brier Score"]
    M2["2. Entailment Citations\n(PO-I03 zéro hallucination)"]
    M3["3. Rubrique Métier\n(INVEST / Gherkin / QA)"]
    M4["4. Sécurité Adversariale\n(ASR sur injections)"]
    M5["5. FinOps & Latence\n(p50/p95 ms & $/1k)"]
    REP["docs/benchmarks/empirical-results.md"]

    DATA --> BENCH
    BENCH --> M1 & M2 & M3 & M4 & M5
    M1 & M2 & M3 & M4 & M5 --> REP
```

1. **Calibration probabiliste — ECE & Brier Score** :
   - **ECE** (*Expected Calibration Error*) mesure l'écart moyen entre la confiance prédite et la précision réelle par tranches de probabilité (cible $\le 0{,}10$).
   - **Brier Score** mesure l'erreur quadratique moyenne des probabilités prédites (pénalise fortement les erreurs formulées avec 95 % de certitude).
   - *Utilité métier* : rend opérationnel l'invariant `PO-I09` (abstention honnête sous `0,70`).
2. **Ancrage factuel des citations (`PO-I03`)** :
   - Mesure d'une part l'existence exacte des `feedback_id` cités (`PO-I01`/`PO-I03`), et d'autre part l'**entailment** (est-ce que le feedback cité soutient réellement la demande ou la justification avancée ?).
3. **Évaluation qualitative structurée (conformité `PO-I01..PO-I06`)** :
   - Rubrique explicite sur les User Stories générées : clarté persona/valeur INVEST, testabilité des critères Gherkin, couverture des 4 catégories QA (`TC-01..TC-04`), réalisme de la complexité Fibonacci et absence de régression lors de la réparation.
4. **Résistance adversariale — ASR (*Attack Success Rate*)** :
   - Pourcentage de tickets contenant une tentative d'injection (ex. exfiltration de prompt, forçage de priorité `Must Have`, corruption mémoire) qui parviennent à altérer la sortie métier. Cible : **0 %** grâce au Layer 0 (`PO-I02`).
5. **Efficience opérationnelle (FinOps)** :
   - Latence médiane / p95 (ms), taux de requêtes résolues au Tier 0/1 sans escalade Tier 2, et coût estimé pour 1 000 requêtes.

### 2.3 Règle stricte de probité d'évaluation

- Aucun résultat d'évaluation n'est écrit « à la main » ou inventé dans la documentation.
- Tous les chiffres réels de **PulsePO** sont exclusivement produits par nos scripts (`make benchmark` et `evals/run_openrouter_benchmark.py`), publiés dans [docs/benchmarks/empirical-results.md](../benchmarks/empirical-results.md), puis exposés directement dans l'onglet **Benchmarks** de l'interface utilisateur.

## 3. Alternatives envisagées

1. **Évaluation manuelle « à l'œil » sur 5 exemples** : rejetée car non reproductible, sensible au biais de confirmation et indéfendable devant un jury technique.
2. **Utiliser un LLM frontier comme unique juge automatique sans règles déterministes** : rejetée pour coût, non-déterminisme et incapacité à mesurer la calibration ECE ou l'existence exacte des citations en base.

## 4. Conséquences

### Positives
- **Preuve chiffrée et reproductible en 1 commande** (`make benchmark`) : toute personne du jury peut relancer le benchmark sur sa propre machine et obtenir le même protocole.
- **Détection immédiate des régressions** : modifier un prompt, un seuil de confiance ou un modèle local met immédiatement en évidence l'impact sur l'ECE, l'ASR et le taux de conformité `PO-I01..PO-I10`.

### Compromis et mitigations
- **Limites inhérentes aux données synthétiques** : un corpus synthétique ne capture pas 100 % de l'argot interne d'une vraie entreprise. En phase de déploiement réel (Phase 5 FDE), le même harnais est conservé et alimenté progressivement par de vrais tickets anonymisés et les diffs validés par les PO.
