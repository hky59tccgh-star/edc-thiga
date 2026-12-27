import type {
  AnalyzeFeedbacksRequest,
  AnalyzeFeedbacksResponse,
  AskAgentRequest,
  AskAgentResponse,
  BenchmarksResponse,
  ConnectorExportRequest,
  ConnectorExportResponse,
  CreateFeedbackRequest,
  CreateFeedbackResponse,
  CreateMemoryRequest,
  CreateMemoryResponse,
  DecideMemoryProposalRequest,
  DecideMemoryProposalResponse,
  DeleteMemoryResponse,
  GenerateStoryRequest,
  GenerateStoryResponse,
  HarnessFeedbackRequest,
  HarnessFeedbackResponse,
  HarnessSummary,
  HealthResponse,
  ImportFileRequest,
  ImportFileResponse,
  PrioritizeFeaturesRequest,
  PrioritizeFeaturesResponse,
  RawWorkspaceResponse,
  ReleaseQuarantineResponse,
  ResetDemoResponse,
} from '../types/api';
import type { WorkspaceData } from '../types/domain';

export class ApiError extends Error {
  status: number;
  detail: string;

  constructor(status: number, detail: string) {
    super(detail || `Erreur API (${status})`);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
  }
}

async function requestJson<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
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

function asNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function normalizeWorkspace(raw: RawWorkspaceResponse): WorkspaceData {
  const bag = raw.summary ?? raw.kpis ?? {};
  const feedbacks = raw.feedbacks ?? [];
  const features = raw.features ?? [];
  const stories = raw.stories ?? [];
  const conflicts = raw.conflicts ?? [];
  const memory = raw.memory_constraints ?? raw.memory ?? [];
  const proposals = (raw.memory_proposals ?? raw.pending_memory_proposals ?? []).filter(
    (p) => p.status === 'pending' || !p.status,
  );

  const blockedFallback = feedbacks.filter(
    (f) => Boolean(f.quarantined || f.is_injection),
  ).length;
  const arrRiskFallback = feedbacks
    .filter((f) => !f.quarantined && !f.is_injection && Boolean(f.churn_risk))
    .reduce((acc, f) => acc + (f.arr_eur || 0), 0);

  return {
    product_name: raw.product_name || 'Kairo PM',
    workspace_mode: bag.workspace_mode === 'live' ? 'live' : 'demo',
    sprint_capacity: asNumber(bag.sprint_capacity, 24),
    active_strategy: raw.active_strategy ?? 'balanced',
    summary: {
      total_feedbacks: asNumber(bag.total_feedbacks, feedbacks.length),
      blocked_injections: asNumber(
        bag.quarantined_injections ?? bag.blocked_injections ?? bag.quarantined_count,
        blockedFallback,
      ),
      total_features: asNumber(bag.total_features, features.length),
      total_stories: asNumber(
        bag.verified_stories_count ?? bag.total_stories ?? bag.stories_generated,
        stories.length,
      ),
      conflicts_detected: asNumber(
        bag.segment_conflicts_count ?? bag.conflicts_detected ?? bag.conflicts_count,
        conflicts.length,
      ),
      at_risk_arr_eur: asNumber(bag.at_risk_arr_eur ?? bag.arr_at_risk_eur, arrRiskFallback),
      mode: typeof bag.mode === 'string' ? bag.mode : 'hybrid',
    },
    feedbacks,
    trends: raw.trends ?? [],
    conflicts,
    features,
    stories,
    memory,
    pending_memory_proposals: proposals,
  };
}

export const pulsepoApi = {
  getHealth(signal?: AbortSignal): Promise<HealthResponse> {
    return requestJson<HealthResponse>('/api/health', { signal });
  },

  async getWorkspace(signal?: AbortSignal): Promise<WorkspaceData> {
    const raw = await requestJson<RawWorkspaceResponse>('/api/workspace', { signal });
    return normalizeWorkspace(raw);
  },

  createFeedback(body: CreateFeedbackRequest): Promise<CreateFeedbackResponse> {
    return requestJson<CreateFeedbackResponse>('/api/feedbacks', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  analyzeFeedbacks(body: AnalyzeFeedbacksRequest = {}): Promise<AnalyzeFeedbacksResponse> {
    const query = body.mode ? `?mode=${encodeURIComponent(body.mode)}` : '';
    return requestJson<AnalyzeFeedbacksResponse>(`/api/feedbacks/analyze${query}`, {
      method: 'POST',
    });
  },

  prioritizeFeatures(body: PrioritizeFeaturesRequest): Promise<PrioritizeFeaturesResponse> {
    return requestJson<PrioritizeFeaturesResponse>('/api/features/prioritize', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  generateStory(body: GenerateStoryRequest): Promise<GenerateStoryResponse> {
    return requestJson<GenerateStoryResponse>('/api/stories/generate', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  askAgent(body: AskAgentRequest): Promise<AskAgentResponse> {
    return requestJson<AskAgentResponse>('/api/agent/ask', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  decideMemoryProposal(
    proposalId: string,
    body: DecideMemoryProposalRequest,
  ): Promise<DecideMemoryProposalResponse> {
    return requestJson<DecideMemoryProposalResponse>(
      `/api/memory/proposals/${encodeURIComponent(proposalId)}/decide`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
    );
  },

  createMemory(body: CreateMemoryRequest): Promise<CreateMemoryResponse> {
    return requestJson<CreateMemoryResponse>('/api/memory', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  deleteMemory(constraintId: string): Promise<DeleteMemoryResponse> {
    return requestJson<DeleteMemoryResponse>(
      `/api/memory/${encodeURIComponent(constraintId)}`,
      {
        method: 'DELETE',
      },
    );
  },

  getBenchmarks(signal?: AbortSignal): Promise<BenchmarksResponse> {
    return requestJson<BenchmarksResponse>('/api/benchmarks', { signal });
  },

  resetDemo(): Promise<ResetDemoResponse> {
    return requestJson<ResetDemoResponse>('/api/reset-demo', {
      method: 'POST',
    });
  },

  startBlankWorkspace(body: {
    product_name: string;
    sprint_capacity?: number;
  }): Promise<{ status: string; product_name: string; workspace_mode: 'live'; sprint_capacity: number }> {
    return requestJson('/api/workspace/start-blank', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  exportConnectorDraft(body: ConnectorExportRequest): Promise<ConnectorExportResponse> {
    return requestJson<ConnectorExportResponse>('/api/connectors/export', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  importFeedbackFile(body: ImportFileRequest): Promise<ImportFileResponse> {
    return requestJson<ImportFileResponse>('/api/connectors/import-file', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  exportBacklogCsvUrl(): string {
    return '/api/connectors/export-csv';
  },

  releaseQuarantine(feedbackId: string): Promise<ReleaseQuarantineResponse> {
    return requestJson<ReleaseQuarantineResponse>(
      `/api/feedbacks/${encodeURIComponent(feedbackId)}/release-quarantine`,
      {
        method: 'POST',
        body: JSON.stringify({ confirm_human: true }),
      },
    );
  },

  submitHarnessFeedback(body: HarnessFeedbackRequest): Promise<HarnessFeedbackResponse> {
    return requestJson<HarnessFeedbackResponse>('/api/harness/feedback', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  getHarnessSummary(signal?: AbortSignal): Promise<HarnessSummary> {
    return requestJson<HarnessSummary>('/api/harness/summary', { signal });
  },

  getMlflowStatus<T>(signal?: AbortSignal): Promise<T> {
    return requestJson<T>('/api/mlflow/status', { signal });
  },

  syncMlflowBenchmarks<T>(): Promise<T> {
    return requestJson<T>('/api/mlflow/sync-benchmarks', { method: 'POST' });
  },

  getMcpInfo<T>(signal?: AbortSignal): Promise<T> {
    return requestJson<T>('/api/mcp/info', { signal });
  },

  callMcp<T>(payload: Record<string, unknown>): Promise<T> {
    return requestJson<T>('/api/mcp', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getConnectors<T>(signal?: AbortSignal): Promise<T> {
    return requestJson<T>('/api/connectors', { signal });
  },

  callConnectorEndpoint<T>(endpoint: string, body: Record<string, unknown>): Promise<T> {
    return requestJson<T>(endpoint, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
};
