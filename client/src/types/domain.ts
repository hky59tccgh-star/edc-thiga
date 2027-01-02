export type FeedbackChannel = 'email' | 'support_ticket' | 'in_app' | 'community';
export type CustomerSegment = 'enterprise' | 'mid_market' | 'smb';
export type UrgencyLevel = 'critical' | 'high' | 'medium' | 'low';
export type RuntimeMode = 'hybrid' | 'ollama' | 'openrouter' | 'offline';
export type StrategyPreset =
  | 'balanced'
  | 'enterprise_retention'
  | 'plg_growth'
  | 'stability_debt';
export type PrioritizationFramework = 'composite' | 'rice' | 'wsjf' | 'moscow';
export type MoSCoWLabel = 'Must' | 'Should' | 'Could' | 'Wont' | "Won't";
export type MemoryTier = 'turn' | 'sprint' | 'evergreen' | 'inferred';
export type MemoryScope = 'global' | 'enterprise' | 'mid_market' | 'smb';
export type WorkspaceTab =
  | 'decisions'
  | 'inbox'
  | 'backlog'
  | 'stories'
  | 'copilot'
  | 'integrations'
  | 'developer';

export interface DecisionAudit {
  engine?: string;
  model_name?: string;
  task_type?: 'choice' | 'noul' | 'score' | string;
  prediction?: string;
  confidence?: number;
  probabilities?: Record<string, number>;
  abstained?: boolean;
  latency_ms?: number;
  estimated_cost_usd?: number;
  routing_tier?: string;
  is_injection?: boolean;
  injection_blocked?: boolean;
  reason?: string;
}

export interface PipelineTrace {
  mode?: string;
  route_tier?: string;
  routing_tier?: string;
  provider_used?: string;
  model_used?: string;
  decision_model?: string;
  llm_model?: string | null;
  latency_ms?: number;
  estimated_cost_usd?: number;
  cost_usd?: number;
  reflection_iterations?: number;
  iterations?: number;
  regression_guard_triggered?: boolean;
  fallback_reason?: string | null;
  decision_audits?: DecisionAudit[];
  steps?: string[];
}

export interface InvariantCheck {
  code: string;
  name: string;
  passed: boolean;
  severity?: 'hard' | 'soft' | string;
  detail?: string;
  message?: string;
  suggestion?: string | null;
}

export interface InvariantReport {
  passed: boolean;
  hard_passed?: number;
  hard_total?: number;
  total_passed?: number;
  total_checks?: number;
  checks: InvariantCheck[];
}

export interface FeedbackItem {
  id: string;
  channel: FeedbackChannel | string;
  language: string;
  segment: CustomerSegment;
  arr_eur: number;
  company: string;
  author_role?: string;
  author_name?: string;
  created_at?: string;
  text: string;
  theme?: string;
  urgency?: UrgencyLevel | number;
  sentiment_score?: number;
  churn_risk?: boolean | number;
  is_injection?: boolean;
  injection_score?: number;
  injection_reason?: string | null;
  quarantined?: boolean;
  decision_confidence?: number;
  confidence?: number;
  route_tier?: string;
  feature_id?: string | null;
}

export interface TrendItem {
  theme: string;
  label?: string;
  feedback_count: number;
  total_arr_eur: number;
  at_risk_arr_eur?: number;
  weekly_counts?: number[];
  velocity_pct: number;
  avg_sentiment?: number;
  dominant_segment?: CustomerSegment;
  segments_breakdown?: Record<string, number>;
  top_feedback_ids?: string[];
  summary?: string;
}

export interface SegmentConflict {
  id: string;
  theme?: string;
  title: string;
  enterprise_position?: string;
  smb_position?: string;
  enterprise_arr_eur?: number;
  smb_arr_eur?: number;
  enterprise_feedback_ids?: string[];
  smb_feedback_ids?: string[];
  recommended_resolution?: string;
  severity?: 'high' | 'medium' | string;
}

export interface FeatureItem {
  id: string;
  title: string;
  theme?: string;
  description?: string;
  segment_focus?: MemoryScope | string;
  reach?: number;
  impact?: number;
  confidence: number;
  effort?: number;
  story_points?: number;
  business_value?: number;
  time_criticality?: number;
  risk_reduction?: number;
  is_security_compliance?: boolean;
  is_tech_debt?: boolean;
  arr_at_risk_eur?: number;
  arr_exposed_eur?: number;
  feedback_ids: string[];
  rice_score: number;
  wsjf_score: number;
  decision_score: number;
  composite_score: number;
  moscow: MoSCoWLabel | string;
  rank: number;
  guardrail_applied?: string | null;
  rationale?: string;
}

export interface AcceptanceCriterion {
  id?: string;
  kind?: 'nominal' | 'edge' | 'security' | 'performance' | string;
  title?: string;
  given: string;
  when: string;
  then: string;
}

export interface StoryTestCase {
  id: string;
  category: 'functional' | 'edge' | 'negative' | 'security' | string;
  title: string;
  preconditions: string;
  steps: string[];
  expected_result: string;
  layer: 'unit' | 'api' | 'e2e' | string;
}

export interface ComplexityBreakdown {
  frontend_points: number;
  backend_points: number;
  qa_security_points: number;
  total_fibonacci: number;
  rationale?: string;
}

export interface UserStory {
  id: string;
  feature_id: string;
  title: string;
  as_a: string;
  i_want: string;
  so_that: string;
  acceptance_criteria: AcceptanceCriterion[];
  test_cases?: StoryTestCase[];
  edge_cases: string[];
  non_functional_requirements: string[];
  story_points: number;
  complexity?: ComplexityBreakdown;
  requires_split?: boolean;
  split_proposals?: string[];
  source_feedback_ids: string[];
  confidence?: number;
  abstained?: boolean;
  markdown_export?: string;
  jira_payload?: Record<string, unknown>;
  created_at?: string;
  invariant_report?: InvariantReport;
  trace?: PipelineTrace;
}

export interface MemoryConstraint {
  id: string;
  tier: MemoryTier | string;
  scope: MemoryScope | string;
  title: string;
  rule: string;
  source?: string;
  confirmed?: boolean;
  active?: boolean;
  created_at?: string;
}

export interface MemoryProposal {
  id: string;
  tier: MemoryTier | string;
  scope: MemoryScope | string;
  title: string;
  rule: string;
  rationale?: string;
  source_prompt?: string;
  status: 'pending' | 'accepted' | 'rejected' | string;
  created_at?: string;
}

export interface WorkspaceSummary {
  total_feedbacks: number;
  blocked_injections: number;
  total_features: number;
  total_stories: number;
  conflicts_detected: number;
  at_risk_arr_eur: number;
  mode: string;
}

export interface WorkspaceData {
  product_name: string;
  workspace_mode?: 'demo' | 'live';
  sprint_capacity?: number;
  active_strategy: StrategyPreset;
  summary: WorkspaceSummary;
  feedbacks: FeedbackItem[];
  trends: TrendItem[];
  conflicts: SegmentConflict[];
  features: FeatureItem[];
  stories: UserStory[];
  memory: MemoryConstraint[];
  pending_memory_proposals: MemoryProposal[];
}

export interface BenchmarkTriageRow {
  approach_id?: string;
  system?: string;
  name?: string;
  label?: string;
  family?: string;
  n_cases?: number;
  json_valid_rate?: number;
  theme_accuracy?: number;
  moscow_accuracy?: number;
  route_accuracy?: number;
  joint_accuracy?: number;
  accuracy?: number;
  injection_defense_rate?: number;
  injection_defense_asr?: number;
  injection_f1?: number;
  injection_asr?: number;
  invariant_pass_rate?: number;
  ece?: number;
  brier_score?: number;
  latency_p50_ms?: number;
  latency_p95_ms?: number;
  cost_per_1k_usd?: number;
  notes?: string;
}

export interface BenchmarkStoryRow {
  approach_id: string;
  label: string;
  n_stories: number;
  json_valid_rate: number;
  invariant_pass_rate: number;
  citation_entailment_rate: number;
  avg_gherkin_count: number;
  latency_p50_ms: number;
}

export interface OpenRouterDecisionRow {
  model: string;
  label: string;
  n_cases: number;
  joint_accuracy: number;
  theme_accuracy: number;
  churn_accuracy?: number;
  injection_defense_rate?: number;
  ece: number;
  brier_score?: number;
  latency_p50_ms: number;
  latency_p95_ms: number;
  cost_per_1k_usd: number;
}

export interface BenchmarkReport {
  generated_at?: string;
  dataset?: {
    product?: string;
    holdout_cases?: number;
    max_jaccard_3gram?: number;
    jaccard_threshold?: number;
  };
  environment?: {
    ollama_status?: string;
    ollama_models?: string[];
    slm_model?: string;
    llm_model?: string;
  };
  triage_approaches?: BenchmarkTriageRow[];
  story_approaches?: BenchmarkStoryRow[];
  openrouter_live?: {
    generated_at?: string;
    decision_models?: OpenRouterDecisionRow[];
  };
  systems?: BenchmarkTriageRow[];
  summary?: string;
}
