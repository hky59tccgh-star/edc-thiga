import { ApiError } from './pulsepo';
import type { FeedbackItem } from '../types/domain';
import type { UIPatch } from '../genui/schemas';

export type DecisionKind =
  | 'promote_must'
  | 'merge_duplicates'
  | 'capacity_alert'
  | 'conflict_arbitration';

export type DecisionStatus = 'pending' | 'approved' | 'deferred' | 'dismissed';

export interface InterruptBudget {
  max_critical_alerts_per_day: number;
  critical_alerts_sent_today: number;
  silent_dedup_count: number;
  digest_cadence: string;
  cooldown_hours: number;
}

export interface MoscowCapacity {
  sprint_capacity: number;
  must_points: number;
  must_ratio_pct: number;
  must_cap_pct: number;
  must_over_capacity: boolean;
  proposed_drop_feature_id?: string | null;
  proposed_drop_title?: string | null;
}

export interface DecisionProposal {
  id: string;
  kind: DecisionKind;
  priority_level: 'critical' | 'digest' | string;
  ai_generated: boolean;
  title: string;
  rationale: string;
  arr_impact_eur: number;
  distinct_customers: number;
  evidence_feedback_ids: string[];
  target_feature_id?: string | null;
  status: DecisionStatus;
  suggested_action?: string;
}

export interface ActedDecisionEntry {
  decision_id: string;
  title?: string;
  action: 'approve' | 'defer' | 'dismiss' | string;
  acted_at?: string;
  note?: string | null;
}

export interface DecisionInboxResponse {
  interrupt_budget: InterruptBudget;
  moscow_capacity: MoscowCapacity;
  decisions: DecisionProposal[];
  acted_log?: ActedDecisionEntry[];
}

export interface ActDecisionRequest {
  action: 'approve' | 'defer' | 'dismiss';
  note?: string;
}

export interface ActDecisionResponse {
  decision_id: string;
  status: DecisionStatus;
  inbox: DecisionInboxResponse;
}

export type IncomingSignalScenario = 'enterprise_churn' | 'duplicate_cluster';

export interface SimulateIncomingRequest {
  scenario?: IncomingSignalScenario;
}

export interface SimulateIncomingResponse {
  feedback: FeedbackItem;
  affected_feature_id?: string | null;
  before_rank?: number | null;
  after_rank?: number | null;
  new_decision?: DecisionProposal | null;
  inbox: DecisionInboxResponse;
}

export interface DevilsAdvocateRequest {
  feature_id: string;
  simulated_effort?: number;
  force_must?: boolean;
}

export interface DisplacedFeature {
  id: string;
  title: string;
  story_points?: number;
  arr_at_risk_eur?: number;
}

export interface OpportunityCostInfo {
  would_exceed_must_cap: boolean;
  current_must_pct: number;
  projected_must_pct: number;
  displaced_features: DisplacedFeature[];
}

export interface DevilsAdvocateResponse {
  feature_id: string;
  feature_title: string;
  reach_unit: string;
  effort_validated_by_dev: boolean;
  effort_confidence_label: string;
  current_rice: number;
  simulated_rice: number;
  current_rank: number;
  simulated_rank: number;
  sensitivity_summary: string;
  distinct_customers: number;
  single_customer_warning?: string | null;
  rice_bias_note?: string | null;
  opportunity_cost: OpportunityCostInfo;
  ui_patches: UIPatch[];
}

export interface MvpSplitSlice {
  title: string;
  points: number;
  scope: string;
}

export interface MvpSplitProposal {
  required: boolean;
  total_points: number;
  proposed_slices: MvpSplitSlice[];
}

export interface StoryDoRResponse {
  feature_id: string;
  ready_score_pct: number;
  open_questions_tech: string[];
  open_questions_design: string[];
  mvp_split?: MvpSplitProposal | null;
}

async function requestV2Json<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
  });

  if (!response.ok) {
    let detail = response.statusText;
    try {
      const payload = (await response.json()) as { detail?: string; message?: string };
      detail = payload.detail ?? payload.message ?? detail;
    } catch {
      // Ignore non-JSON error body
    }
    throw new ApiError(response.status, detail);
  }

  return (await response.json()) as T;
}

export const pulsepoV2Api = {
  getDecisionInbox(signal?: AbortSignal): Promise<DecisionInboxResponse> {
    return requestV2Json<DecisionInboxResponse>('/api/decisions/inbox', { signal });
  },

  actOnDecision(decisionId: string, body: ActDecisionRequest): Promise<ActDecisionResponse> {
    return requestV2Json<ActDecisionResponse>(
      `/api/decisions/${encodeURIComponent(decisionId)}/act`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
    );
  },

  simulateIncoming(body: SimulateIncomingRequest = {}): Promise<SimulateIncomingResponse> {
    return requestV2Json<SimulateIncomingResponse>('/api/proactive/simulate-incoming', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  runDevilsAdvocate(body: DevilsAdvocateRequest): Promise<DevilsAdvocateResponse> {
    return requestV2Json<DevilsAdvocateResponse>('/api/features/devils-advocate', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  getStoryDoR(featureId: string, signal?: AbortSignal): Promise<StoryDoRResponse> {
    return requestV2Json<StoryDoRResponse>(
      `/api/stories/${encodeURIComponent(featureId)}/dor`,
      { signal },
    );
  },
};
