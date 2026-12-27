import demoDataset from '../../data/demo_dataset.json';
import benchmarkReport from '../../evals/results/benchmark_report.json';
import type {
  CustomerSegment,
  FeatureItem,
  FeedbackItem,
  MemoryConstraint,
  MemoryScope,
  MemoryTier,
  WorkspaceState,
} from './types';
import { evaluateFeedback, prioritizeFeaturesInState } from './engine';

export const BENCHMARK_REPORT_DATA = benchmarkReport as Record<string, unknown>;

interface RawSeedFeedback {
  id: string;
  channel: string;
  language: string;
  segment: string;
  arr_eur: number;
  company: string;
  author_role: string;
  created_at: string;
  text: string;
  seed_theme?: string;
}

interface RawSeedFeature {
  id: string;
  title: string;
  theme: string;
  description: string;
  segment_focus: string;
  reach: number;
  impact: number;
  confidence: number;
  effort: number;
  story_points: number;
  business_value: number;
  time_criticality: number;
  risk_reduction: number;
  is_security_compliance: boolean;
  is_tech_debt: boolean;
  feedback_ids: string[];
}

interface RawSeedMemory {
  id: string;
  tier: string;
  scope: string;
  title: string;
  rule: string;
  source: string;
  confirmed: boolean;
  active: boolean;
  created_at: string;
}

export function buildSeededWorkspaceState(): WorkspaceState {
  const rawFeedbacks = (demoDataset.feedbacks ?? []) as RawSeedFeedback[];
  const feedbacks: FeedbackItem[] = rawFeedbacks.map((raw) => {
    const seg = (raw.segment as CustomerSegment) || 'mid_market';
    const ev = evaluateFeedback(raw.text, seg, raw.arr_eur || 0);
    const theme = ev.is_injection ? 'security_injection' : (ev.theme !== 'other' ? ev.theme : (raw.seed_theme || 'other'));
    return {
      id: raw.id,
      channel: raw.channel,
      language: raw.language || 'fr',
      segment: seg,
      arr_eur: raw.arr_eur || 0,
      company: raw.company,
      author_role: raw.author_role,
      created_at: raw.created_at,
      text: raw.text,
      theme,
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
  });

  const rawFeatures = (demoDataset.features ?? []) as RawSeedFeature[];
  const features: FeatureItem[] = rawFeatures.map((raw) => ({
    id: raw.id,
    title: raw.title,
    theme: raw.theme,
    description: raw.description,
    segment_focus: (raw.segment_focus as MemoryScope) || 'global',
    reach: raw.reach,
    impact: raw.impact,
    confidence: raw.confidence,
    effort: raw.effort,
    story_points: raw.story_points,
    business_value: raw.business_value,
    time_criticality: raw.time_criticality,
    risk_reduction: raw.risk_reduction,
    is_security_compliance: raw.is_security_compliance,
    is_tech_debt: raw.is_tech_debt,
    arr_at_risk_eur: 0,
    feedback_ids: [...raw.feedback_ids],
    rice_score: 0,
    wsjf_score: 0,
    decision_score: 0,
    composite_score: 0,
    moscow: 'Should',
    rank: 0,
    guardrail_applied: null,
    rationale: '',
  }));

  const rawMemory = (demoDataset.memory_constraints ?? []) as RawSeedMemory[];
  const memory_constraints: MemoryConstraint[] = rawMemory.map((m) => ({
    id: m.id,
    tier: (m.tier as MemoryTier) || 'evergreen',
    scope: (m.scope as MemoryScope) || 'global',
    title: m.title,
    rule: m.rule,
    source: m.source,
    confirmed: m.confirmed,
    active: m.active,
    created_at: m.created_at,
  }));

  const state: WorkspaceState = {
    product_name: 'Kairo PM',
    workspace_mode: 'demo',
    sprint_capacity: 24,
    active_strategy: 'balanced',
    feedbacks,
    features,
    stories: [],
    memory_constraints,
    memory_proposals: [],
    harness_events: [],
    mlflow_traces: [],
    finetune_pairs: [],
    next_feedback_seq: feedbacks.length + 1,
    next_story_seq: 1,
    next_memory_seq: memory_constraints.length + 1,
    next_proposal_seq: 1,
  };

  prioritizeFeaturesInState(state, { strategy: 'balanced', sprint_capacity: 24, mode: 'offline' });
  return state;
}
