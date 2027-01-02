export type CustomerSegment = 'enterprise' | 'mid_market' | 'smb';
export type UrgencyLevel = 'critical' | 'high' | 'medium' | 'low';
export type RuntimeMode = 'hybrid' | 'ollama' | 'openrouter' | 'offline';
export type StrategyPreset =
  | 'balanced'
  | 'enterprise_retention'
  | 'plg_growth'
  | 'stability_debt';
export type MoSCoWLabel = 'Must' | 'Should' | 'Could' | 'Wont';
export type MemoryTier = 'turn' | 'sprint' | 'evergreen' | 'inferred';
export type MemoryScope = 'global' | 'enterprise' | 'mid_market' | 'smb';

export interface WorkerEnv {
  WORKSPACE_DO: DurableObjectNamespace;
  OPENROUTER_API_KEY?: string;
  HF_TOKEN?: string;
  MLFLOW_TRACKING_URI?: string;
  PULSEPO_CORS_ORIGINS?: string;
}

export interface DecisionAudit {
  engine: string;
  model_name: string;
  task_type: string;
  prediction: string;
  confidence: number;
  probabilities: Record<string, number>;
  abstained: boolean;
  latency_ms: number;
  estimated_cost_usd: number;
}

export interface PipelineTrace {
  mode: string;
  route_tier: string;
  provider_used: string;
  model_used: string;
  latency_ms: number;
  estimated_cost_usd: number;
  reflection_iterations: number;
  regression_guard_triggered: boolean;
  fallback_reason: string | null;
  decision_audits: DecisionAudit[];
  steps: string[];
}

export interface InvariantCheck {
  code: string;
  name: string;
  passed: boolean;
  severity: 'hard' | 'soft';
  detail: string;
  suggestion?: string | null;
}

export interface InvariantReport {
  passed: boolean;
  hard_passed: number;
  hard_total: number;
  total_passed: number;
  total_checks: number;
  checks: InvariantCheck[];
}

export interface FeedbackItem {
  id: string;
  channel: string;
  language: string;
  segment: CustomerSegment;
  arr_eur: number;
  company: string;
  author_role: string;
  created_at: string;
  text: string;
  theme: string;
  urgency: UrgencyLevel;
  sentiment_score: number;
  churn_risk: boolean;
  is_injection: boolean;
  injection_score: number;
  injection_reason: string | null;
  quarantined: boolean;
  decision_confidence: number;
  route_tier: string;
}

export interface TrendItem {
  theme: string;
  label: string;
  feedback_count: number;
  total_arr_eur: number;
  at_risk_arr_eur: number;
  weekly_counts: number[];
  velocity_pct: number;
  avg_sentiment: number;
  dominant_segment: CustomerSegment;
  segments_breakdown: Record<string, number>;
  top_feedback_ids: string[];
  summary: string;
}

export interface SegmentConflict {
  id: string;
  theme: string;
  title: string;
  enterprise_position: string;
  smb_position: string;
  enterprise_arr_eur: number;
  smb_arr_eur: number;
  enterprise_feedback_ids: string[];
  smb_feedback_ids: string[];
  recommended_resolution: string;
  severity: 'high' | 'medium';
}

export interface FeatureItem {
  id: string;
  title: string;
  theme: string;
  description: string;
  segment_focus: MemoryScope;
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
  arr_at_risk_eur: number;
  feedback_ids: string[];
  rice_score: number;
  wsjf_score: number;
  decision_score: number;
  composite_score: number;
  moscow: MoSCoWLabel;
  rank: number;
  guardrail_applied: string | null;
  rationale: string;
}

export interface AcceptanceCriterion {
  id: string;
  kind: 'nominal' | 'edge' | 'security' | 'performance';
  title: string;
  given: string;
  when: string;
  then: string;
}

export interface StoryTestCase {
  id: string;
  category: 'functional' | 'edge' | 'negative' | 'security';
  title: string;
  preconditions: string;
  steps: string[];
  expected_result: string;
  layer: 'unit' | 'api' | 'e2e';
}

export interface UserStory {
  id: string;
  feature_id: string;
  title: string;
  as_a: string;
  i_want: string;
  so_that: string;
  acceptance_criteria: AcceptanceCriterion[];
  test_cases: StoryTestCase[];
  edge_cases: string[];
  non_functional_requirements: string[];
  story_points: number;
  complexity: {
    frontend_points: number;
    backend_points: number;
    qa_security_points: number;
    total_fibonacci: number;
    rationale: string;
  };
  requires_split: boolean;
  split_proposals: string[];
  source_feedback_ids: string[];
  confidence: number;
  abstained: boolean;
  markdown_export: string;
  created_at: string;
  invariant_report: InvariantReport;
  trace: PipelineTrace;
}

export interface MemoryConstraint {
  id: string;
  tier: MemoryTier;
  scope: MemoryScope;
  title: string;
  rule: string;
  source: string;
  confirmed: boolean;
  active: boolean;
  created_at: string;
}

export interface MemoryProposal {
  id: string;
  tier: MemoryTier;
  scope: MemoryScope;
  title: string;
  rule: string;
  rationale: string;
  source_prompt: string;
  status: 'pending' | 'accepted' | 'rejected';
  created_at: string;
}

export interface HarnessEvent {
  id: string;
  created_at: string;
  target_type: string;
  target_id: string;
  signal_type: string;
  rating: string;
  reason_tag: string | null;
  draft_ai?: string;
  accepted_po?: string;
}

export interface MlflowTraceRow {
  timestamp: string;
  interaction_type: string;
  model_used: string;
  route_tier: string;
  latency_ms: number;
  estimated_cost_usd: number;
  confidence: number;
  invariants_passed: boolean;
}

export type DecisionKind =
  | 'promote_must'
  | 'merge_duplicates'
  | 'capacity_alert'
  | 'conflict_arbitration';
export type DecisionPriorityLevel = 'critical' | 'digest';
export type DecisionStatus = 'pending' | 'approved' | 'deferred' | 'dismissed';

export interface DecisionProposal {
  id: string;
  kind: DecisionKind;
  priority_level: DecisionPriorityLevel;
  ai_generated: true;
  title: string;
  rationale: string;
  arr_impact_eur: number;
  distinct_customers: number;
  evidence_feedback_ids: string[];
  target_feature_id: string | null;
  status: DecisionStatus;
  suggested_action: string;
}

export interface InterruptBudget {
  max_critical_alerts_per_day: number;
  critical_alerts_sent_today: number;
  silent_dedup_count: number;
  digest_cadence: 'daily_morning';
  cooldown_hours: number;
}

export interface MoscowCapacity {
  sprint_capacity: number;
  must_points: number;
  must_ratio_pct: number;
  must_cap_pct: number;
  must_over_capacity: boolean;
  proposed_drop_feature_id: string | null;
  proposed_drop_title: string | null;
}

export interface DecisionActedEntry {
  decision_id: string;
  title?: string;
  action: 'approve' | 'defer' | 'dismiss';
  status: DecisionStatus;
  note: string | null;
  acted_at: string;
}

export interface DecisionInboxPayload {
  interrupt_budget: InterruptBudget;
  moscow_capacity: MoscowCapacity;
  decisions: DecisionProposal[];
  acted_log: DecisionActedEntry[];
}

export interface UIPatch {
  op: 'upsert_node' | 'patch_props';
  node_id: string;
  component: string;
  props: Record<string, unknown>;
}

export interface DisplacedFeature {
  id: string;
  title: string;
  story_points: number;
  arr_at_risk_eur: number;
}

export interface DevilsAdvocatePayload {
  feature_id: string;
  feature_title: string;
  reach_unit: 'utilisateurs / trimestre';
  effort_validated_by_dev: false;
  effort_confidence_label: 'Hypothèse IA · À valider par Dev';
  current_effort: number;
  simulated_effort: number;
  current_rice: number;
  simulated_rice: number;
  current_rank: number;
  simulated_rank: number;
  flip_effort_threshold: number | null;
  sensitivity_summary: string;
  distinct_customers: number;
  distinct_companies: string[];
  single_customer_warning: string | null;
  rice_bias_note: string;
  opportunity_cost: {
    would_exceed_must_cap: boolean;
    current_must_pct: number;
    projected_must_pct: number;
    displaced_features: DisplacedFeature[];
  };
  ui_patches: UIPatch[];
}

export interface MvpSplitSlice {
  title: string;
  points: number;
  scope: string;
}

export interface StoryDorPayload {
  feature_id: string;
  ready_score_pct: number;
  open_questions_tech: string[];
  open_questions_design: string[];
  mvp_split: {
    required: boolean;
    total_points: number;
    proposed_slices: MvpSplitSlice[];
  };
}

export interface WorkspaceState {
  product_name?: string;
  workspace_mode?: 'demo' | 'live';
  sprint_capacity?: number;
  active_strategy: StrategyPreset;
  feedbacks: FeedbackItem[];
  features: FeatureItem[];
  stories: UserStory[];
  memory_constraints: MemoryConstraint[];
  memory_proposals: MemoryProposal[];
  harness_events: HarnessEvent[];
  mlflow_traces: MlflowTraceRow[];
  finetune_pairs: Record<string, unknown>[];
  decision_states?: Record<string, string>;
  decision_acted_log?: DecisionActedEntry[];
  critical_alerts_sent_today?: number;
  next_feedback_seq: number;
  next_story_seq: number;
  next_memory_seq: number;
  next_proposal_seq: number;
}
