import { SPRINT_CAPACITY_CAP, THEME_CATALOG } from './policy';
import { computeTrendsAndConflicts } from './engine';
import { ingestFeedbackIntoState, jsonRes } from './do_helpers';
import {
  buildStoryDor,
  countDistinctCustomers,
  MUST_CAP_PCT,
  runDevilsAdvocateInState,
} from './v2_devils_dor';
import type {
  DecisionActedEntry,
  DecisionInboxPayload,
  DecisionProposal,
  DecisionStatus,
  FeatureItem,
  FeedbackItem,
  HarnessEvent,
  MoscowCapacity,
  WorkspaceState,
} from './types';

export { buildStoryDor, runDevilsAdvocateInState };

function resolveSavedStatus(state: WorkspaceState, decisionId: string): DecisionStatus {
  const raw = state.decision_states?.[decisionId];
  if (raw === 'approved' || raw === 'deferred' || raw === 'dismissed') return raw;
  return 'pending';
}

export function computeMoscowCapacity(state: WorkspaceState): MoscowCapacity {
  const sprintCap = Math.max(1, state.sprint_capacity || SPRINT_CAPACITY_CAP);
  const mustFeatures = state.features.filter((f) => f.moscow === 'Must');
  const mustPoints = mustFeatures.reduce((acc, f) => acc + f.story_points, 0);
  const mustRatioPct = Math.round((mustPoints / sprintCap) * 100);
  const overCap = mustRatioPct > MUST_CAP_PCT;

  let dropCandidate: FeatureItem | null = null;
  if (overCap && mustFeatures.length > 0) {
    const nonSec = mustFeatures.filter((f) => !f.is_security_compliance);
    const pool = nonSec.length > 0 ? nonSec : mustFeatures;
    dropCandidate =
      [...pool].sort(
        (a, b) => a.arr_at_risk_eur - b.arr_at_risk_eur || b.rank - a.rank || a.story_points - b.story_points,
      )[0] ?? null;
  }

  return {
    sprint_capacity: sprintCap,
    must_points: mustPoints,
    must_ratio_pct: mustRatioPct,
    must_cap_pct: MUST_CAP_PCT,
    must_over_capacity: overCap,
    proposed_drop_feature_id: dropCandidate?.id ?? null,
    proposed_drop_title: dropCandidate?.title ?? null,
  };
}

export function buildDecisionInbox(state: WorkspaceState): DecisionInboxPayload {
  const validFeedbacks = state.feedbacks.filter((f) => !f.quarantined && !f.is_injection);
  const capacity = computeMoscowCapacity(state);
  const { conflicts } = computeTrendsAndConflicts(state.feedbacks);
  const proposals: DecisionProposal[] = [];

  const nonMust = state.features.filter((f) => f.moscow !== 'Must');
  const promoteTarget =
    [...nonMust].sort((a, b) => b.arr_at_risk_eur - a.arr_at_risk_eur || b.composite_score - a.composite_score)[0] ??
    [...state.features].sort((a, b) => b.arr_at_risk_eur - a.arr_at_risk_eur || a.rank - b.rank)[0];

  if (promoteTarget) {
    const distinct = countDistinctCustomers(state.feedbacks, promoteTarget.feedback_ids);
    const linkedArr = state.feedbacks
      .filter((f) => !f.quarantined && promoteTarget.feedback_ids.includes(f.id))
      .reduce((acc, f) => acc + f.arr_eur, 0);
    const arrImpact = Math.max(promoteTarget.arr_at_risk_eur, linkedArr);
    const id = `DEC-PROMOTE-${promoteTarget.id}`;
    proposals.push({
      id,
      kind: 'promote_must',
      priority_level: promoteTarget.arr_at_risk_eur >= 100_000 ? 'critical' : 'digest',
      ai_generated: true,
      title: `Monter « ${promoteTarget.title} » en Must`,
      rationale: `${distinct} client(s) distinct(s) (${Math.round(arrImpact / 1000)} k€ ARR exposé) convergent sur ce sujet actuellement classé ${promoteTarget.moscow}. Validation PO requise avant engagement sprint.`,
      arr_impact_eur: arrImpact,
      distinct_customers: distinct,
      evidence_feedback_ids: promoteTarget.feedback_ids.slice(0, 5),
      target_feature_id: promoteTarget.id,
      status: resolveSavedStatus(state, id),
      suggested_action: `Promouvoir ${promoteTarget.id} en Must (${promoteTarget.story_points} pts)`,
    });
  }

  if (capacity.must_over_capacity && capacity.proposed_drop_feature_id) {
    const dropFeat = state.features.find((f) => f.id === capacity.proposed_drop_feature_id);
    if (dropFeat) {
      const projectedPct = Math.round(
        ((capacity.must_points - dropFeat.story_points) / capacity.sprint_capacity) * 100,
      );
      const id = `DEC-CAP-${dropFeat.id}`;
      proposals.push({
        id,
        kind: 'capacity_alert',
        priority_level: 'critical',
        ai_generated: true,
        title: `Capacité Must à ${capacity.must_ratio_pct} % (> seuil 60 %)`,
        rationale: `Les sujets Must consomment ${capacity.must_points}/${capacity.sprint_capacity} pts. Rétrograder « ${dropFeat.title} » (${dropFeat.story_points} pts) en Should ramènerait le ratio à ${projectedPct} % tout en préservant les engagements sécurité.`,
        arr_impact_eur: dropFeat.arr_at_risk_eur,
        distinct_customers: countDistinctCustomers(state.feedbacks, dropFeat.feedback_ids),
        evidence_feedback_ids: dropFeat.feedback_ids.slice(0, 4),
        target_feature_id: dropFeat.id,
        status: resolveSavedStatus(state, id),
        suggested_action: `Rétrograder ${dropFeat.id} de Must vers Should (-${dropFeat.story_points} pts)`,
      });
    }
  }

  const byTheme = new Map<string, FeedbackItem[]>();
  for (const fb of validFeedbacks) {
    const list = byTheme.get(fb.theme) ?? [];
    list.push(fb);
    byTheme.set(fb.theme, list);
  }
  const dupCluster = [...byTheme.entries()]
    .filter(([, items]) => items.length >= 2)
    .sort((a, b) =>
      a[0] === 'gantt_dependencies' ? -1 : b[0] === 'gantt_dependencies' ? 1 : b[1].length - a[1].length,
    )[0];

  if (dupCluster) {
    const [theme, items] = dupCluster;
    const label = THEME_CATALOG[theme]?.label ?? theme;
    const targetFeat = state.features.find((f) => f.theme === theme) ?? null;
    const distinct = new Set(items.map((i) => i.company.trim().toLowerCase())).size;
    const arrSum = items.reduce((acc, i) => acc + i.arr_eur, 0);
    const id = `DEC-MERGE-${theme}`;
    proposals.push({
      id,
      kind: 'merge_duplicates',
      priority_level: 'digest',
      ai_generated: true,
      title: `Fusionner ${items.length} signaux similaires (${label})`,
      rationale: `${items.length} verbatims issus de ${distinct} clients distincts (${Math.round(arrSum / 1000)} k€ ARR cumulé) décrivent le même besoin multi-canaux. Regroupement recommandé dans une seule opportunité tracée.`,
      arr_impact_eur: arrSum,
      distinct_customers: distinct,
      evidence_feedback_ids: items.slice(0, 5).map((i) => i.id),
      target_feature_id: targetFeat?.id ?? null,
      status: resolveSavedStatus(state, id),
      suggested_action: `Fusionner les doublons dans ${targetFeat?.id ?? label}`,
    });
  }

  const topConflict = conflicts[0];
  if (topConflict) {
    const evidenceIds = [
      ...topConflict.enterprise_feedback_ids.slice(0, 2),
      ...topConflict.smb_feedback_ids.slice(0, 2),
    ];
    const targetFeat = state.features.find((f) => f.theme === topConflict.theme) ?? null;
    const id = `DEC-CONFLICT-${topConflict.id}`;
    proposals.push({
      id,
      kind: 'conflict_arbitration',
      priority_level: 'digest',
      ai_generated: true,
      title: `Arbitrer : ${topConflict.title}`,
      rationale: `Tension Enterprise (${Math.round(topConflict.enterprise_arr_eur / 1000)} k€ ARR) vs SMB (${Math.round(topConflict.smb_arr_eur / 1000)} k€ ARR). Résolution proposée : ${topConflict.recommended_resolution}`,
      arr_impact_eur: topConflict.enterprise_arr_eur + topConflict.smb_arr_eur,
      distinct_customers: countDistinctCustomers(state.feedbacks, [
        ...topConflict.enterprise_feedback_ids,
        ...topConflict.smb_feedback_ids,
      ]),
      evidence_feedback_ids: evidenceIds,
      target_feature_id: targetFeat?.id ?? null,
      status: resolveSavedStatus(state, id),
      suggested_action: 'Valider la divulgation progressive Enterprise / Zero-Config SMB',
    });
  }

  let criticalCount = 0;
  const decisions = proposals.slice(0, 4).map((p) => {
    if (p.priority_level === 'critical') {
      if (criticalCount >= 1) return { ...p, priority_level: 'digest' as const };
      criticalCount += 1;
    }
    return p;
  });

  const silentDedupCount = Math.max(0, validFeedbacks.length - byTheme.size);
  const criticalSent = Math.min(1, state.critical_alerts_sent_today ?? (criticalCount > 0 ? 1 : 0));

  return {
    interrupt_budget: {
      max_critical_alerts_per_day: 1,
      critical_alerts_sent_today: criticalSent,
      silent_dedup_count: silentDedupCount,
      digest_cadence: 'daily_morning',
      cooldown_hours: 72,
    },
    moscow_capacity: capacity,
    decisions,
    acted_log: state.decision_acted_log ?? [],
  };
}

export function actOnDecisionInState(
  state: WorkspaceState,
  decisionId: string,
  action: 'approve' | 'defer' | 'dismiss',
  note?: string,
) {
  const statusMap: Record<'approve' | 'defer' | 'dismiss', DecisionStatus> = {
    approve: 'approved',
    defer: 'deferred',
    dismiss: 'dismissed',
  };
  const status = statusMap[action];
  const currentInbox = buildDecisionInbox(state);
  const matched = currentInbox.decisions.find((d) => d.id === decisionId) ?? null;

  state.decision_states = state.decision_states ?? {};
  state.decision_states[decisionId] = status;

  const entry: DecisionActedEntry = {
    decision_id: decisionId,
    title: matched?.title,
    action,
    status,
    note: note?.trim() ? note.trim() : null,
    acted_at: new Date().toISOString(),
  };
  state.decision_acted_log = [entry, ...(state.decision_acted_log ?? [])].slice(0, 30);

  const harnessEv: HarnessEvent = {
    id: `HITL-${crypto.randomUUID().slice(0, 8)}`,
    created_at: entry.acted_at,
    target_type: 'decision_proposal',
    target_id: decisionId,
    signal_type:
      action === 'approve' ? 'DECISION_APPROVED' : action === 'defer' ? 'DECISION_DEFERRED' : 'DECISION_DISMISSED',
    rating: action === 'approve' ? 'up' : 'down',
    reason_tag: entry.note ?? (action === 'dismiss' ? 'alert_dismissed_calibration' : `decision_${action}`),
  };
  state.harness_events.unshift(harnessEv);

  if (action === 'approve') {
    const targetId =
      matched?.target_feature_id ??
      (decisionId.startsWith('DEC-PROMOTE-')
        ? decisionId.replace('DEC-PROMOTE-', '')
        : decisionId.startsWith('DEC-CAP-')
          ? decisionId.replace('DEC-CAP-', '')
          : null);
    const target = targetId ? state.features.find((f) => f.id === targetId) : undefined;
    const kind =
      matched?.kind ??
      (decisionId.startsWith('DEC-PROMOTE-')
        ? 'promote_must'
        : decisionId.startsWith('DEC-CAP-')
          ? 'capacity_alert'
          : decisionId.startsWith('DEC-MERGE-')
            ? 'merge_duplicates'
            : 'conflict_arbitration');

    if (target && kind === 'promote_must') {
      target.moscow = 'Must';
      target.guardrail_applied = 'Arbitrage PO approuvé : promotion explicite en Must';
    } else if (target && kind === 'capacity_alert') {
      target.moscow = 'Should';
      target.guardrail_applied = 'Arbitrage PO approuvé : rétrogradation en Should (règle Must <= 60 %)';
    } else if (target && kind === 'merge_duplicates' && matched) {
      target.feedback_ids = [...new Set([...target.feedback_ids, ...matched.evidence_feedback_ids])];
      target.guardrail_applied = 'Doublons sémantiques fusionnés après validation PO';
    } else if (target && kind === 'conflict_arbitration') {
      target.guardrail_applied = 'Arbitrage PO approuvé : divulgation progressive Enterprise / SMB';
    }
  }

  return { decision_id: decisionId, status, inbox: buildDecisionInbox(state) };
}

export function simulateIncomingInState(
  state: WorkspaceState,
  scenario: 'enterprise_churn' | 'duplicate_cluster' = 'enterprise_churn',
) {
  const beforeRanks = new Map(state.features.map((f) => [f.id, f.rank]));
  const seq = state.next_feedback_seq;

  const payload =
    scenario === 'duplicate_cluster'
      ? {
          channel: 'support_ticket',
          language: 'fr',
          segment: 'mid_market',
          arr_eur: 44000,
          company: `NovaFlow Systems ${seq}`,
          author_role: 'Head of Delivery',
          text: 'Nos chefs de projet demandent une vue calendrier et rétroplanning timeline Gantt avec dépendances Fin-à-Début entre projets trimestriels.',
        }
      : {
          channel: 'email',
          language: 'fr',
          segment: 'enterprise',
          arr_eur: 215000,
          company: 'EuroFinances SA',
          author_role: 'VP Delivery & IT',
          text: 'Alerte renouvellement 215 k€ ARR : sans chemin critique Gantt et auto-replanification des dépendances inter-projets avant fin Q2, notre comité résilie Kairo PM pour Smartsheet.',
        };

  const { fb, affectedFeatureId } = ingestFeedbackIntoState(state, payload);
  if (scenario === 'enterprise_churn') {
    state.critical_alerts_sent_today = 1;
    if (affectedFeatureId && state.decision_states) {
      delete state.decision_states[`DEC-PROMOTE-${affectedFeatureId}`];
    }
  }

  const affectedFeat = affectedFeatureId ? state.features.find((f) => f.id === affectedFeatureId) : null;
  const beforeRank = affectedFeatureId ? (beforeRanks.get(affectedFeatureId) ?? null) : null;
  const afterRank = affectedFeat?.rank ?? null;
  const inbox = buildDecisionInbox(state);

  const newDecision: DecisionProposal =
    (scenario === 'duplicate_cluster'
      ? inbox.decisions.find((d) => d.kind === 'merge_duplicates')
      : inbox.decisions.find((d) => affectedFeatureId && d.target_feature_id === affectedFeatureId)) ??
    inbox.decisions.find((d) => affectedFeatureId && d.target_feature_id === affectedFeatureId) ?? {
      id: `DEC-LIVE-${fb.id}`,
      kind: scenario === 'duplicate_cluster' ? 'merge_duplicates' : 'promote_must',
      priority_level: scenario === 'enterprise_churn' ? 'critical' : 'digest',
      ai_generated: true,
      title:
        scenario === 'duplicate_cluster'
          ? `Doublon sémantique détecté (${fb.company})`
          : `Signal churn Enterprise critique (${Math.round(fb.arr_eur / 1000)} k€ ARR)`,
      rationale: `${fb.company} (${fb.author_role}) : impact direct sur ${affectedFeat?.title ?? fb.theme}${beforeRank && afterRank && beforeRank !== afterRank ? ` (rang #${beforeRank} → #${afterRank})` : ''}.`,
      arr_impact_eur: fb.arr_eur,
      distinct_customers: affectedFeat ? countDistinctCustomers(state.feedbacks, affectedFeat.feedback_ids) : 1,
      evidence_feedback_ids: [fb.id],
      target_feature_id: affectedFeatureId,
      status: 'pending',
      suggested_action:
        scenario === 'duplicate_cluster'
          ? `Regrouper ${fb.id} dans ${affectedFeatureId ?? 'le cluster existant'}`
          : `Examiner ${affectedFeatureId ?? fb.id} en Avocat du diable avant passage en Must`,
    };

  return {
    scenario,
    feedback: fb,
    affected_feature_id: affectedFeatureId,
    before_rank: beforeRank,
    after_rank: afterRank,
    new_decision: newDecision,
    inbox,
  };
}

export async function handleV2Route(
  method: string,
  path: string,
  body: Record<string, unknown>,
  state: WorkspaceState,
  saveState: (s: WorkspaceState) => Promise<void>,
): Promise<Response | null> {
  if (method === 'GET' && path === '/api/decisions/inbox') {
    return jsonRes(buildDecisionInbox(state));
  }

  const dorMatch = path.match(/^\/api\/stories\/([^/]+)\/dor$/);
  if (method === 'GET' && dorMatch) {
    try {
      return jsonRes(buildStoryDor(state, decodeURIComponent(dorMatch[1])));
    } catch (err) {
      return jsonRes({ detail: err instanceof Error ? err.message : 'Feature introuvable.' }, 404);
    }
  }

  const actMatch = path.match(/^\/api\/decisions\/([^/]+)\/act$/);
  if (method === 'POST' && actMatch) {
    const action = String(body.action ?? '');
    if (action !== 'approve' && action !== 'defer' && action !== 'dismiss') {
      return jsonRes({ detail: "Action invalide : attendu 'approve', 'defer' ou 'dismiss'." }, 400);
    }
    const res = actOnDecisionInState(
      state,
      decodeURIComponent(actMatch[1]),
      action,
      typeof body.note === 'string' ? body.note : undefined,
    );
    await saveState(state);
    return jsonRes(res);
  }

  if (method === 'POST' && path === '/api/proactive/simulate-incoming') {
    const rawScenario = String(body.scenario ?? 'enterprise_churn');
    const scenario = rawScenario === 'duplicate_cluster' ? 'duplicate_cluster' : 'enterprise_churn';
    const res = simulateIncomingInState(state, scenario);
    await saveState(state);
    return jsonRes(res);
  }

  if (method === 'POST' && path === '/api/features/devils-advocate') {
    const featureId = String(body.feature_id ?? '').trim();
    if (!featureId) return jsonRes({ detail: 'feature_id requis.' }, 400);
    try {
      const res = runDevilsAdvocateInState(state, {
        feature_id: featureId,
        simulated_effort:
          typeof body.simulated_effort === 'number'
            ? body.simulated_effort
            : body.simulated_effort !== undefined
              ? Number(body.simulated_effort)
              : undefined,
        force_must: Boolean(body.force_must),
      });
      return jsonRes(res);
    } catch (err) {
      return jsonRes({ detail: err instanceof Error ? err.message : 'Feature introuvable.' }, 404);
    }
  }

  return null;
}
