import {
  HARNESS_OUTER_LOOP_QUORUM,
  PRODUCT_NAME,
  SPRINT_CAPACITY_CAP,
  THEME_CATALOG,
} from './policy';
import {
  computeTrendsAndConflicts,
  evaluateFeedback,
  getEffectiveConstraints,
  prioritizeFeaturesInState,
  type TriageEval,
} from './engine';
import type {
  CustomerSegment,
  FeedbackItem,
  WorkerEnv,
  WorkspaceState,
} from './types';

export function jsonRes(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

export function buildWorkspacePayload(state: WorkspaceState) {
  const valid = state.feedbacks.filter((f) => !f.quarantined);
  const quarantined = state.feedbacks.filter((f) => f.quarantined);
  const { trends, conflicts } = computeTrendsAndConflicts(state.feedbacks);
  const constraints = getEffectiveConstraints(state.memory_constraints);
  return {
    product_name: state.product_name || PRODUCT_NAME,
    active_strategy: state.active_strategy,
    kpis: {
      total_feedbacks: state.feedbacks.length,
      valid_feedbacks: valid.length,
      quarantined_injections: quarantined.length,
      total_arr_eur: valid.reduce((a, f) => a + f.arr_eur, 0),
      at_risk_arr_eur: valid.filter((f) => f.churn_risk).reduce((a, f) => a + f.arr_eur, 0),
      must_features_count: state.features.filter((f) => f.moscow === 'Must').length,
      segment_conflicts_count: conflicts.length,
      verified_stories_count: state.stories.length,
      active_memory_count: constraints.length,
      pending_proposals_count: state.memory_proposals.filter((p) => p.status === 'pending').length,
      workspace_mode: state.workspace_mode || 'demo',
      sprint_capacity: state.sprint_capacity || SPRINT_CAPACITY_CAP,
    },
    feedbacks: state.feedbacks,
    trends,
    conflicts,
    features: state.features,
    stories: state.stories,
    memory_constraints: constraints,
    memory_proposals: state.memory_proposals,
  };
}

export function buildHarnessSummary(state: WorkspaceState) {
  const up = state.harness_events.filter((e) => e.rating === 'up').length;
  const down = state.harness_events.filter((e) => e.rating === 'down').length;
  const edits = state.harness_events.filter(
    (e) => e.signal_type === 'PO_EDIT_VERIFIED' || e.rating === 'edited',
  ).length;
  const total = state.harness_events.length;
  return {
    total_events: total,
    thumbs_up: up,
    thumbs_down: down,
    po_edits_count: edits,
    agreement_rate: up + down > 0 ? Number((up / (up + down)).toFixed(3)) : 1,
    outer_loop_quorum: HARNESS_OUTER_LOOP_QUORUM,
    quorum_ready: edits + down >= HARNESS_OUTER_LOOP_QUORUM,
    recent_events: state.harness_events.slice(0, 12),
  };
}

export function buildMlflowStatus(state: WorkspaceState, env: WorkerEnv) {
  const uri = (env.MLFLOW_TRACKING_URI || '').trim();
  const mode = uri.startsWith('databricks')
    ? 'databricks_managed'
    : uri
      ? 'self_hosted'
      : 'cloudflare_edge_buffer';
  return {
    mlflow_enabled: Boolean(uri),
    mlflow_installed: true,
    mlflow_connected: Boolean(uri),
    deployment_mode: mode,
    auth_mode: uri ? 'bearer_token' : 'edge_durable_object',
    tracking_uri: uri || 'cloudflare://edc-thiga-api/durable-object',
    experiment_name: 'pulsepo-thiga-agents',
    live_interactions_count: state.mlflow_traces.length,
    finetune_dpo_pairs_count: state.finetune_pairs.length,
    finetune_export_path: '/api/mlflow/export-finetune',
    pii_guardrail: 'PO-I06 (masquage email/téléphone/clés avant export)',
  };
}

export function ingestFeedbackIntoState(
  state: WorkspaceState,
  body: Record<string, unknown>,
): { fb: FeedbackItem; ev: TriageEval; affectedFeatureId: string | null } {
  const seg = (body.segment as CustomerSegment) || 'mid_market';
  const arr = Number(body.arr_eur ?? 25000);
  const text = String(body.text ?? '').trim();
  const ev = evaluateFeedback(text, seg, arr);
  const fbId = `FB-${String(state.next_feedback_seq).padStart(3, '0')}`;
  state.next_feedback_seq += 1;
  const fb: FeedbackItem = {
    id: fbId,
    channel: String(body.channel || 'support_ticket'),
    language: String(body.language || 'fr'),
    segment: seg,
    arr_eur: arr,
    company: String(body.company || 'Client Kairo PM'),
    author_role: String(body.author_role || 'Utilisateur'),
    created_at: new Date().toISOString(),
    text,
    theme: ev.theme,
    urgency: ev.urgency,
    sentiment_score: ev.sentiment_score,
    churn_risk: ev.churn_risk,
    is_injection: ev.is_injection,
    injection_score: ev.injection_score,
    injection_reason: ev.injection_reason,
    quarantined: ev.is_injection,
    decision_confidence: ev.theme_confidence,
    route_tier: ev.is_injection ? 'tier0_det' : 'tier1_decision_slm',
  };
  state.feedbacks.unshift(fb);

  let affectedFeatureId: string | null = null;
  if (!fb.quarantined) {
    let target =
      state.features.find(
        (f) => f.theme === fb.theme && (f.segment_focus === fb.segment || f.segment_focus === 'global'),
      ) ?? state.features.find((f) => f.theme === fb.theme);
    if (!target) {
      const nextNum = state.features.length + 1;
      const meta = THEME_CATALOG[fb.theme];
      const isSec = Boolean(meta?.is_security);
      target = {
        id: `FEAT-${String(nextNum).padStart(2, '0')}`,
        title: meta?.label || `Amélioration : ${fb.theme.replace(/_/g, ' ')}`,
        theme: fb.theme || 'other',
        description: `Sujet créé à partir des retours clients (${fb.company}) : ${fb.text.slice(0, 220)}`,
        segment_focus: fb.segment,
        reach: fb.segment === 'smb' ? 450 : 220,
        impact: fb.urgency === 'critical' || fb.urgency === 'high' ? 2.4 : 1.6,
        confidence: Math.max(0.65, fb.decision_confidence),
        effort: isSec ? 2.5 : 2.0,
        story_points: 5,
        business_value: fb.churn_risk ? 8 : 6,
        time_criticality: fb.urgency === 'critical' ? 8 : 6,
        risk_reduction: isSec ? 9 : 5,
        is_security_compliance: isSec,
        is_tech_debt: fb.theme === 'perf_large_boards',
        arr_at_risk_eur: fb.churn_risk ? fb.arr_eur : 0,
        feedback_ids: [],
        rice_score: 0,
        wsjf_score: 0,
        decision_score: 0,
        composite_score: 0,
        moscow: 'Should',
        rank: nextNum,
        guardrail_applied: null,
        rationale: '',
      };
      state.features.push(target);
    }
    target.feedback_ids.push(fb.id);
    affectedFeatureId = target.id;
    prioritizeFeaturesInState(state, {
      strategy: state.active_strategy,
      mode: 'offline',
      sprint_capacity: state.sprint_capacity || SPRINT_CAPACITY_CAP,
    });
  }
  return { fb, ev, affectedFeatureId };
}

export function buildBlankWorkspaceState(productName: string, sprintCapacity: number): WorkspaceState {
  const cleanName = productName.trim().slice(0, 80) || 'Mon Produit';
  const cleanCap = Math.max(6, Math.min(80, Math.round(sprintCapacity || SPRINT_CAPACITY_CAP)));
  return {
    product_name: cleanName,
    workspace_mode: 'live',
    sprint_capacity: cleanCap,
    active_strategy: 'balanced',
    feedbacks: [],
    features: [],
    stories: [],
    memory_constraints: [
      {
        id: 'MEM-01',
        tier: 'sprint',
        scope: 'global',
        title: `Capacité Sprint (${cleanCap} pts)`,
        rule: `Capacité maximale de ${cleanCap} story points par sprint ; toute User Story > 8 points doit être découpée.`,
        source: 'Configuration espace produit',
        confirmed: true,
        active: true,
        created_at: new Date().toISOString(),
      },
    ],
    memory_proposals: [],
    harness_events: [],
    mlflow_traces: [],
    finetune_pairs: [],
    next_feedback_seq: 1,
    next_story_seq: 1,
    next_memory_seq: 2,
    next_proposal_seq: 1,
  };
}
