import {
  MAX_SPRINT_STORY_POINTS,
  SPRINT_CAPACITY_CAP,
  STRATEGY_PRESETS,
} from './policy';
import type {
  DevilsAdvocatePayload,
  DisplacedFeature,
  FeedbackItem,
  StoryDorPayload,
  UIPatch,
  UserStory,
  WorkspaceState,
} from './types';

export const MUST_CAP_PCT = 60;
const REACH_UNIT = 'utilisateurs / trimestre' as const;
const EFFORT_CONFIDENCE_LABEL = 'Hypothèse IA · À valider par Dev' as const;

const THEME_DOR_QUESTIONS: Record<string, { tech: string[]; design: string[] }> = {
  sso_rbac: {
    tech: [
      'Quels fournisseurs IdP SAML 2.0 (Okta, Azure AD, Google) doivent être certifiés dès le premier lot ?',
      'Quelle stratégie de révocation de session et de synchro SCIM (webhook vs polling) est retenue ?',
      'Les journaux d’audit SSO/RBAC doivent-ils respecter une rétention immuable 12 mois SOC2 ?',
    ],
    design: [
      'Comment garantir un parcours Zero-Config < 3 min pour les comptes SMB sans exposer la matrice RBAC ?',
      'Quel message explicite afficher lorsqu’un utilisateur perd un droit d’accès en cours de session ?',
      'Comment présenter la délégation d’approbation multi-niveaux sans surcharger la barre latérale ?',
    ],
  },
  gantt_dependencies: {
    tech: [
      'Comment détecter et bloquer les dépendances cycliques inter-projets lors du recalcul en cascade ?',
      'Quel budget de latence (< 250 ms) pour replanifier un graphe de 500 tâches liées ?',
      'Les liens Fin-à-Début doivent-ils être versionnés pour permettre un retour arrière en 1 clic ?',
    ],
    design: [
      'Comment matérialiser le chemin critique et les conflits de jalons sans saturer la vue timeline ?',
      'Quel niveau de zoom temporel (semaine/mois/trimestre) est affiché par défaut pour le COMEX ?',
      'Comment préserver une vue légère pour les équipes SMB qui n’utilisent pas les dépendances ?',
    ],
  },
  perf_large_boards: {
    tech: [
      'La virtualisation porte-t-elle sur les colonnes et les cartes simultanément (> 2 500 items) ?',
      'Quelle stratégie d’indexation / pagination serveur supprime définitivement les timeouts 504 ?',
      'Les actions en masse (bulk) passent-elles par un endpoint transactionnel idempotent ?',
    ],
    design: [
      'Quel retour visuel progressif (squelette / compteur) afficher pendant un filtre sur > 2 000 cartes ?',
      'Comment éviter la perte de position de scroll lors d’une mise à jour en masse ?',
      'Quelles colonnes résumées garder visibles par défaut en mode haute densité ?',
    ],
  },
  jira_github_sync: {
    tech: [
      'Comment gérer les squash merges et la résolution de conflits bidirectionnels (priorité statut) ?',
      'Faut-il une file de reprise (dead-letter queue) avec retries exponentiels sur les webhooks ?',
      'Comment mapper les labels personnalisés et champs de sprint sans perte silencieuse ?',
    ],
    design: [
      'Comment signaler au PO un écart de synchro ou un webhook en erreur directement sur la carte ?',
      'Quelle vue de mapping de statuts (Kairo ↔ Jira ↔ PR GitHub) reste lisible sans admin DevOps ?',
      'Faut-il permettre de lier plusieurs PR GitHub à une seule User Story dans le panneau latéral ?',
    ],
  },
};

export function countDistinctCustomers(feedbacks: FeedbackItem[], ids: string[]): number {
  const idSet = new Set(ids);
  const companies = new Set<string>();
  for (const fb of feedbacks) {
    if (!fb.quarantined && idSet.has(fb.id)) {
      const clean = fb.company.trim().toLowerCase();
      if (clean) companies.add(clean);
    }
  }
  return companies.size;
}

function simulateRankForEffort(state: WorkspaceState, featureId: string, simEffort: number): number {
  const preset = STRATEGY_PRESETS[state.active_strategy] ?? STRATEGY_PRESETS.balanced;
  const weights = preset.weights;
  const fbById = new Map(state.feedbacks.map((f) => [f.id, f]));

  const rows = state.features.map((f) => {
    const effort = Math.max(f.id === featureId ? simEffort : f.effort, 0.5);
    const linked = f.feedback_ids
      .map((id) => fbById.get(id))
      .filter((x): x is FeedbackItem => Boolean(x && !x.quarantined));
    const totalLinkedArr = linked.reduce((a, x) => a + x.arr_eur, 0);
    const rice = (f.reach * f.impact * f.confidence) / effort;
    const wsjf = (f.business_value + f.time_criticality + f.risk_reduction) / effort;
    const arrMetric = f.arr_at_risk_eur * 1.4 + totalLinkedArr * 0.25;
    return { f, rice, wsjf, arrMetric, composite: 0 };
  });

  const maxRice = Math.max(...rows.map((r) => r.rice), 1);
  const maxWsjf = Math.max(...rows.map((r) => r.wsjf), 1);
  const maxArr = Math.max(...rows.map((r) => r.arrMetric), 1);

  for (const r of rows) {
    const base =
      weights.rice * ((r.rice / maxRice) * 100) +
      weights.wsjf * ((r.wsjf / maxWsjf) * 100) +
      weights.decision_model * r.f.decision_score +
      weights.arr_risk * ((r.arrMetric / maxArr) * 100);
    let mult = preset.segment_boosts[r.f.segment_focus] ?? 1;
    if (r.f.is_security_compliance) mult *= preset.security_boost;
    if (r.f.is_tech_debt) mult *= preset.tech_debt_boost;
    r.composite = Number(Math.min(100, base * mult).toFixed(2));
  }

  rows.sort((a, b) => b.composite - a.composite || b.f.arr_at_risk_eur - a.f.arr_at_risk_eur || b.rice - a.rice);
  const idx = rows.findIndex((r) => r.f.id === featureId);
  return idx >= 0 ? idx + 1 : state.features.length;
}

export function runDevilsAdvocateInState(
  state: WorkspaceState,
  req: { feature_id: string; simulated_effort?: number; force_must?: boolean },
): DevilsAdvocatePayload {
  const feature = state.features.find((f) => f.id === req.feature_id);
  if (!feature) throw new Error(`Feature introuvable : ${req.feature_id}`);

  const currentEffort = Math.max(feature.effort, 0.5);
  const simEffort =
    typeof req.simulated_effort === 'number' && Number.isFinite(req.simulated_effort) && req.simulated_effort > 0
      ? Number(Math.max(0.5, req.simulated_effort).toFixed(2))
      : Number((currentEffort + 2).toFixed(1));

  const currentRice = Number(((feature.reach * feature.impact * feature.confidence) / currentEffort).toFixed(2));
  const simulatedRice = Number(((feature.reach * feature.impact * feature.confidence) / simEffort).toFixed(2));
  const currentRank = feature.rank;
  const simulatedRank = simulateRankForEffort(state, feature.id, simEffort);

  let flipEffortThreshold: number | null = null;
  for (const probe of [0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12]) {
    if (Math.abs(probe - currentEffort) < 0.25) continue;
    if (simulateRankForEffort(state, feature.id, probe) !== currentRank) {
      flipEffortThreshold = probe;
      break;
    }
  }

  const sensitivitySummary =
    simulatedRank !== currentRank
      ? `Le classement bascule du rang #${currentRank} au rang #${simulatedRank} si l'effort passe de ${currentEffort} à ${simEffort} pers.-mois (RICE ${currentRice} → ${simulatedRice}).`
      : flipEffortThreshold !== null
        ? `À effort ${simEffort}, le RICE passe de ${currentRice} à ${simulatedRice} (rang #${currentRank} maintenu). Le classement bascule dès Effort = ${flipEffortThreshold}.`
        : `Le rang #${currentRank} reste stable malgré un effort de ${currentEffort} → ${simEffort} pers.-mois (RICE ${currentRice} → ${simulatedRice}), soutenu par l'ARR exposé et le WSJF.`;

  const linkedFbs = state.feedbacks.filter((f) => !f.quarantined && feature.feedback_ids.includes(f.id));
  const distinctCompanies = [...new Set(linkedFbs.map((f) => f.company.trim()).filter(Boolean))].sort();
  const distinctCustomers = distinctCompanies.length;
  const singleCustomerWarning =
    distinctCustomers <= 1
      ? `Attention : signal porté par un seul client (${distinctCompanies[0] ?? 'non identifié'}) sur ${linkedFbs.length} retour(s) — validez la représentativité marché avant d'engager le sprint.`
      : null;

  const riceBiasNote = feature.is_security_compliance
    ? `Biais RICE détecté : la sécurité/conformité est pénalisée par son effort (${currentEffort}) et sa portée ciblée ; la règle MoSCoW la protège contre un déclassement.`
    : feature.is_tech_debt
      ? `Biais RICE détecté : la dette technique et la performance ont un Reach sous-estimé face aux demandes commerciales ; arbitrer avec WSJF et la capacité Must <= 60 %.`
      : singleCustomerWarning
        ? `Sujet bruyant potentiel : porté par ${distinctCustomers} client distinct. Confirmer l'intérêt multi-comptes avant d'engager le sprint.`
        : `Portée ancrée en ${REACH_UNIT} (${feature.reach}/trim.) sur ${distinctCustomers} clients distincts. L'effort (${currentEffort}) reste une hypothèse IA à valider avec l'équipe Dev.`;

  const sprintCap = Math.max(1, state.sprint_capacity || SPRINT_CAPACITY_CAP);
  const currentMust = state.features.filter((f) => f.moscow === 'Must');
  const currentMustPts = currentMust.reduce((a, f) => a + f.story_points, 0);
  const currentMustPct = Math.round((currentMustPts / sprintCap) * 100);
  const addPts = feature.moscow === 'Must' ? 0 : feature.story_points;
  const projectedMustPts = req.force_must || feature.moscow !== 'Must' ? currentMustPts + addPts : currentMustPts;
  const projectedMustPct = Math.round((projectedMustPts / sprintCap) * 100);
  const wouldExceedMustCap = projectedMustPct > MUST_CAP_PCT;

  const displacedFeatures: DisplacedFeature[] = [];
  if (wouldExceedMustCap) {
    const capPts = Math.floor((sprintCap * MUST_CAP_PCT) / 100);
    let excess = projectedMustPts - capPts;
    const candidates = currentMust
      .filter((f) => f.id !== feature.id)
      .sort(
        (a, b) =>
          Number(a.is_security_compliance) - Number(b.is_security_compliance) ||
          a.arr_at_risk_eur - b.arr_at_risk_eur ||
          b.rank - a.rank,
      );
    for (const c of candidates) {
      if (excess <= 0 && displacedFeatures.length > 0) break;
      displacedFeatures.push({
        id: c.id,
        title: c.title,
        story_points: c.story_points,
        arr_at_risk_eur: c.arr_at_risk_eur,
      });
      excess -= c.story_points;
    }
  }

  const entFbs = linkedFbs.filter((f) => f.segment === 'enterprise');
  const smbFbs = linkedFbs.filter((f) => f.segment !== 'enterprise');
  const entArr = entFbs.reduce((a, f) => a + f.arr_eur, 0);
  const smbArr = smbFbs.reduce((a, f) => a + f.arr_eur, 0);
  const totalSegArr = Math.max(1, entArr + smbArr);

  const uiPatches: UIPatch[] = [
    {
      op: 'upsert_node',
      node_id: `devils-advocate-${feature.id}`,
      component: 'DevilsAdvocateDrawer',
      props: {
        feature_id: feature.id,
        feature_title: feature.title,
        reach_unit: REACH_UNIT,
        effort_validated_by_dev: false,
        effort_confidence_label: EFFORT_CONFIDENCE_LABEL,
        current_effort: currentEffort,
        simulated_effort: simEffort,
        current_rice: currentRice,
        simulated_rice: simulatedRice,
        current_rank: currentRank,
        simulated_rank: simulatedRank,
        flip_effort_threshold: flipEffortThreshold,
        sensitivity_summary: sensitivitySummary,
        distinct_customers: distinctCustomers,
        single_customer_warning: singleCustomerWarning,
        rice_bias_note: riceBiasNote,
      },
    },
    {
      op: 'upsert_node',
      node_id: `opportunity-cost-${feature.id}`,
      component: 'OpportunityCostBanner',
      props: {
        incoming_feature_id: feature.id,
        incoming_title: feature.title,
        incoming_points: feature.story_points,
        would_exceed_must_cap: wouldExceedMustCap,
        current_must_pct: currentMustPct,
        projected_must_pct: projectedMustPct,
        must_cap_pct: MUST_CAP_PCT,
        displaced_features: displacedFeatures,
        summary:
          displacedFeatures.length > 0
            ? `Passer « ${feature.title} » en Must porte le sprint Must à ${projectedMustPct} % (> 60 %) et sort « ${displacedFeatures[0].title} » (${displacedFeatures[0].story_points} pts).`
            : `Capacité Must maîtrisée (${projectedMustPct} % <= 60 %).`,
      },
    },
    {
      op: 'upsert_node',
      node_id: `comparison-split-${feature.id}`,
      component: 'ComparisonSplitCard',
      props: {
        title: `Équilibre segments — ${feature.title}`,
        subtitle: `${distinctCustomers} clients distincts analysés`,
        columns: [
          {
            segment_label: 'Enterprise',
            accounts_count: new Set(entFbs.map((f) => f.company.trim().toLowerCase())).size,
            arr_eur: entArr,
            share_pct: Math.round((entArr / totalSegArr) * 100),
            top_requests: entFbs.slice(0, 2).map((f) => f.text.slice(0, 90)),
            key_quote: entFbs[0]?.text.slice(0, 140),
          },
          {
            segment_label: 'Mid-Market & SMB',
            accounts_count: new Set(smbFbs.map((f) => f.company.trim().toLowerCase())).size,
            arr_eur: smbArr,
            share_pct: Math.round((smbArr / totalSegArr) * 100),
            top_requests: smbFbs.slice(0, 2).map((f) => f.text.slice(0, 90)),
            key_quote: smbFbs[0]?.text.slice(0, 140),
          },
        ],
        recommendation_summary: feature.is_security_compliance
          ? 'Activer par divulgation progressive Enterprise tout en conservant le preset Zero-Config SMB.'
          : 'Confirmer le chiffrage Dev avant de figer le périmètre du sprint.',
      },
    },
  ];

  return {
    feature_id: feature.id,
    feature_title: feature.title,
    reach_unit: REACH_UNIT,
    effort_validated_by_dev: false,
    effort_confidence_label: EFFORT_CONFIDENCE_LABEL,
    current_effort: currentEffort,
    simulated_effort: simEffort,
    current_rice: currentRice,
    simulated_rice: simulatedRice,
    current_rank: currentRank,
    simulated_rank: simulatedRank,
    flip_effort_threshold: flipEffortThreshold,
    sensitivity_summary: sensitivitySummary,
    distinct_customers: distinctCustomers,
    distinct_companies: distinctCompanies,
    single_customer_warning: singleCustomerWarning,
    rice_bias_note: riceBiasNote,
    opportunity_cost: {
      would_exceed_must_cap: wouldExceedMustCap,
      current_must_pct: currentMustPct,
      projected_must_pct: projectedMustPct,
      displaced_features: displacedFeatures,
    },
    ui_patches: uiPatches,
  };
}

export function buildStoryDor(
  state: WorkspaceState,
  featureId: string,
  story?: UserStory | null,
): StoryDorPayload {
  const feature = state.features.find((f) => f.id === featureId);
  if (!feature) throw new Error(`Feature introuvable : ${featureId}`);

  const linkedStory = story ?? state.stories.find((s) => s.feature_id === feature.id) ?? null;
  const needsSplit = feature.story_points > MAX_SPRINT_STORY_POINTS;
  let readyScore = 60;
  if (linkedStory && linkedStory.acceptance_criteria.length >= 3) readyScore += 18;
  if (feature.feedback_ids.length >= 2) readyScore += 10;
  if (!needsSplit) readyScore += 7;
  else readyScore -= 12;
  readyScore = Math.max(35, Math.min(92, readyScore));

  const themed = THEME_DOR_QUESTIONS[feature.theme];
  const openTech = themed?.tech ?? [
    `Quel contrat d'API et quels cas d'erreur bloquent encore le démarrage de « ${feature.title} » ?`,
    `L'estimation IA (${feature.story_points} pts / effort ${feature.effort}) est-elle confirmée par le Tech Lead ?`,
    `Quels seuils de performance et de journalisation d'audit doivent être vérifiés en QA ?`,
  ];
  const openDesign = themed?.design ?? [
    `Les états vide, chargement et erreur de « ${feature.title} » sont-ils validés en maquette ?`,
    `Le parcours préserve-t-il la simplicité d'onboarding SMB (< 3 min) sans surcharge visuelle ?`,
    `Les libellés métier et retours d'action sont-ils conformes à la charte produit ?`,
  ];

  const lot1Pts = Math.min(5, Math.max(3, Math.floor(feature.story_points * 0.4)));
  const lot2Pts = Math.max(3, feature.story_points - lot1Pts);

  return {
    feature_id: feature.id,
    ready_score_pct: readyScore,
    open_questions_tech: openTech,
    open_questions_design: openDesign,
    mvp_split: {
      required: needsSplit,
      total_points: feature.story_points,
      proposed_slices: needsSplit
        ? [
            {
              title: `Lot 1 MVP (${lot1Pts} pts) — Socle critique & valeur immédiate`,
              points: lot1Pts,
              scope: `Livraison du parcours principal « ${feature.title} », contrat API et critères de sécurité.`,
            },
            {
              title: `Lot 2 (${lot2Pts} pts) — Automatisations & cas limites`,
              points: lot2Pts,
              scope: `Gestion des grands volumes, scénarios secondaires et observabilité complète.`,
            },
          ]
        : [],
    },
  };
}
