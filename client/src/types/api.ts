import type { StoryDoRResponse } from '../api/v2';
import type {
  BenchmarkReport,
  CustomerSegment,
  FeatureItem,
  FeedbackChannel,
  FeedbackItem,
  InvariantReport,
  MemoryConstraint,
  MemoryProposal,
  MemoryScope,
  MemoryTier,
  PipelineTrace,
  RuntimeMode,
  SegmentConflict,
  StrategyPreset,
  TrendItem,
  UserStory,
} from './domain';

export interface HealthResponse {
  status: string;
  app?: string;
  version?: string;
  mode?: string;
  default_mode?: RuntimeMode;
  ollama_available: boolean;
  ollama_models: string[];
  openrouter_configured: boolean;
  hf_configured?: boolean;
  mlflow_configured?: boolean;
  db_feedback_count?: number;
  feedback_count?: number;
  feature_count?: number;
}

export interface RawWorkspaceResponse {
  product_name: string;
  active_strategy?: StrategyPreset;
  kpis?: Record<string, unknown>;
  summary?: Record<string, unknown>;
  feedbacks: FeedbackItem[];
  trends: TrendItem[];
  conflicts: SegmentConflict[];
  features: FeatureItem[];
  stories: UserStory[];
  memory_constraints?: MemoryConstraint[];
  memory?: MemoryConstraint[];
  memory_proposals?: MemoryProposal[];
  pending_memory_proposals?: MemoryProposal[];
}

export interface CreateFeedbackRequest {
  text: string;
  channel: FeedbackChannel;
  language: 'fr' | 'en';
  segment: CustomerSegment;
  arr_eur: number;
  company: string;
  author_role: string;
  mode?: RuntimeMode;
}

export interface CreateFeedbackResponse {
  feedback: FeedbackItem;
  quarantined?: boolean;
  invariant_report?: InvariantReport;
  trace?: PipelineTrace;
  affected_feature_id?: string | null;
}

export interface AnalyzeFeedbacksRequest {
  mode?: RuntimeMode;
}

export interface AnalyzeFeedbacksResponse {
  trends: TrendItem[];
  conflicts: SegmentConflict[];
  quarantined_count?: number;
  blocked_injections?: number;
  valid_count?: number;
  analyzed_count?: number;
  total_arr_eur?: number;
  at_risk_arr_eur?: number;
  trace?: PipelineTrace;
}

export interface StrategyWeights {
  rice: number;
  wsjf: number;
  decision_model: number;
  arr_risk: number;
}

export interface PrioritizeFeaturesRequest {
  strategy: StrategyPreset;
  mode?: RuntimeMode;
  custom_weights?: Partial<StrategyWeights>;
  sprint_capacity?: number;
}

export interface PrioritizeFeaturesResponse {
  strategy: StrategyPreset;
  weights_used?: Record<string, number>;
  features: FeatureItem[];
  sprint_capacity?: number;
  recommended_sprint_ids?: string[];
  recommended_sprint_points?: number;
  explanation_summary?: string;
  invariant_report?: InvariantReport;
  trace?: PipelineTrace;
}

export interface GenerateStoryRequest {
  feature_id: string;
  mode?: RuntimeMode;
  include_edge_cases?: boolean;
  target_segment?: MemoryScope;
}

export interface GenerateStoryResponse {
  story: UserStory;
  invariant_report: InvariantReport;
  trace: PipelineTrace;
  dor?: StoryDoRResponse;
}

export interface AskAgentRequest {
  question: string;
  mode?: RuntimeMode;
  segment_filter?: MemoryScope;
}

export interface AskAgentResponse {
  answer: string;
  confidence: number;
  abstained: boolean;
  abstention_reason?: string | null;
  cited_feedback_ids: string[];
  cited_feature_ids: string[];
  applied_memory_ids?: string[];
  memory_proposal: MemoryProposal | null;
  invariant_report?: InvariantReport;
  trace?: PipelineTrace;
  routing_tier?: string;
}

export interface DecideMemoryProposalRequest {
  decision: 'accept' | 'reject';
}

export interface DecideMemoryProposalResponse {
  proposal?: MemoryProposal;
  constraint?: MemoryConstraint | null;
  memory?: MemoryConstraint[];
  memory_constraints?: MemoryConstraint[];
}

export interface CreateMemoryRequest {
  tier: MemoryTier;
  scope: MemoryScope;
  title: string;
  rule: string;
  source?: string;
}

export interface CreateMemoryResponse {
  constraint?: MemoryConstraint;
  memory?: MemoryConstraint[];
  memory_constraints?: MemoryConstraint[];
}

export interface DeleteMemoryResponse {
  tombstoned_id?: string;
  deleted_id?: string;
  memory?: MemoryConstraint[];
  memory_constraints?: MemoryConstraint[];
}

export interface BenchmarksResponse {
  available: boolean;
  generated_at: string | null;
  report: BenchmarkReport | null;
}

export interface ResetDemoResponse {
  status: string;
  feedback_count?: number;
  feature_count?: number;
}

export interface ConnectorExportRequest {
  target: 'jira' | 'linear' | 'slack_digest';
  feature_id?: string;
  confirm_human: boolean;
}

export interface ConnectorExportResponse {
  target: 'jira' | 'linear' | 'slack_digest' | string;
  endpoint?: string;
  mode: string;
  confirm_human_received: boolean;
  guardrail_note?: string;
  payload?: {
    pulsepo_metadata?: {
      story_id?: string;
      source_feedback_ids?: string[];
      qa_test_case_count?: number;
      requires_split?: boolean;
    };
    [key: string]: unknown;
  };
  error?: string;
}

export type ImportFormat = 'csv' | 'json';
export type ImportSourceHint = 'zendesk' | 'jira' | 'monday' | 'auto';

export interface FileScanThreat {
  code: string;
  severity: 'critical' | 'high' | 'warning';
  detail: string;
}

export interface FileScanReport {
  clean: boolean;
  engine: string;
  sha256: string;
  bytes_scanned: number;
  duration_ms: number;
  threats: FileScanThreat[];
  warnings: string[];
  formulas_neutralized?: number;
  clamav_checked?: boolean;
}

export interface ImportFileRequest {
  format: ImportFormat;
  source_hint?: ImportSourceHint;
  filename?: string;
  content: string;
}

export interface ImportFileResponse {
  imported_count: number;
  quarantined_count: number;
  valid_count: number;
  matched_feature_ids: string[];
  reconciled_arr_eur: number;
  source_detected: string;
  feedback_ids: string[];
  security_scan?: FileScanReport;
}

export interface ReleaseQuarantineRequest {
  confirm_human: true;
}

export interface ReleaseQuarantineResponse {
  released: boolean;
  feedback_id: string;
}

export type HarnessTargetType = 'story' | 'copilot' | 'feature' | 'feedback';
export type HarnessSignalType = 'THUMBS_SIGNAL' | 'PO_EDIT_VERIFIED';
export type HarnessRating = 'up' | 'down' | 'edited';

export interface HarnessFeedbackRequest {
  target_type: HarnessTargetType;
  target_id: string;
  signal_type: HarnessSignalType;
  rating: HarnessRating;
  reason_tag?: string;
  draft_ai?: string;
  accepted_po?: string;
}

export interface HarnessRecentEvent {
  id: string;
  created_at: string;
  target_type: string;
  target_id: string;
  signal_type: string;
  rating: string;
  reason_tag: string | null;
}

export interface HarnessSummary {
  total_events: number;
  thumbs_up: number;
  thumbs_down: number;
  po_edits_count: number;
  agreement_rate: number;
  outer_loop_quorum: number;
  quorum_ready: boolean;
  recent_events: HarnessRecentEvent[];
}

export interface HarnessFeedbackResponse {
  event: Record<string, unknown>;
  summary: HarnessSummary;
}
