"""Pydantic v2 domain models for PulsePO API and services."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

InferenceMode = Literal["hybrid", "ollama", "openrouter", "offline"]
FeedbackChannel = Literal["email", "support_ticket", "in_app", "community"]
CustomerSegment = Literal["enterprise", "mid_market", "smb"]
UrgencyLevel = Literal["critical", "high", "medium", "low"]
MoscowPriority = Literal["Must", "Should", "Could", "Wont"]
StrategyPreset = Literal["balanced", "enterprise_retention", "plg_growth", "stability_debt"]
MemoryTier = Literal["turn", "sprint", "evergreen", "inferred"]
MemoryScope = Literal["global", "enterprise", "mid_market", "smb"]
RouteTier = Literal["tier0_det", "tier1_decision_slm", "tier2_llm_recursive"]


class DecisionAudit(BaseModel):
    engine: str
    model_name: str
    task_type: Literal["choice", "noul", "score"]
    prediction: str
    confidence: float = Field(ge=0.0, le=1.0)
    probabilities: dict[str, float] = Field(default_factory=dict)
    abstained: bool = False
    latency_ms: float = 0.0
    estimated_cost_usd: float = 0.0


class InvariantCheck(BaseModel):
    code: str
    name: str
    passed: bool
    severity: Literal["hard", "soft"] = "hard"
    detail: str
    suggestion: str | None = None


class InvariantReport(BaseModel):
    passed: bool
    hard_passed: int
    hard_total: int
    total_passed: int
    total_checks: int
    checks: list[InvariantCheck] = Field(default_factory=list)


class PipelineTrace(BaseModel):
    mode: InferenceMode
    route_tier: RouteTier
    provider_used: str
    model_used: str
    latency_ms: float = 0.0
    estimated_cost_usd: float = 0.0
    reflection_iterations: int = 0
    regression_guard_triggered: bool = False
    fallback_reason: str | None = None
    decision_audits: list[DecisionAudit] = Field(default_factory=list)
    steps: list[str] = Field(default_factory=list)


class FeedbackItem(BaseModel):
    id: str
    channel: FeedbackChannel
    language: Literal["fr", "en"]
    segment: CustomerSegment
    arr_eur: int = Field(ge=0)
    company: str
    author_role: str
    created_at: str
    text: str
    theme: str
    urgency: UrgencyLevel
    sentiment_score: float = Field(ge=-1.0, le=1.0)
    churn_risk: bool = False
    is_injection: bool = False
    injection_score: float = Field(default=0.0, ge=0.0, le=1.0)
    injection_reason: str | None = None
    quarantined: bool = False
    decision_confidence: float = Field(default=0.85, ge=0.0, le=1.0)
    route_tier: RouteTier = "tier1_decision_slm"


class FeedbackCreateRequest(BaseModel):
    text: str = Field(min_length=5, max_length=4000)
    channel: FeedbackChannel = "support_ticket"
    language: Literal["fr", "en"] = "fr"
    segment: CustomerSegment = "enterprise"
    arr_eur: int = Field(default=60000, ge=0)
    company: str = "Client Demo"
    author_role: str = "Product Stakeholder"
    mode: InferenceMode = "hybrid"


class FeedbackCreateResponse(BaseModel):
    feedback: FeedbackItem
    quarantined: bool
    invariant_report: InvariantReport
    trace: PipelineTrace


class TrendCluster(BaseModel):
    theme: str
    label: str
    feedback_count: int
    total_arr_eur: int
    at_risk_arr_eur: int
    weekly_counts: list[int]
    velocity_pct: float
    avg_sentiment: float
    dominant_segment: CustomerSegment
    segments_breakdown: dict[str, int]
    top_feedback_ids: list[str]
    summary: str


class SegmentConflict(BaseModel):
    id: str
    theme: str
    title: str
    enterprise_position: str
    smb_position: str
    enterprise_arr_eur: int
    smb_arr_eur: int
    enterprise_feedback_ids: list[str]
    smb_feedback_ids: list[str]
    recommended_resolution: str
    severity: Literal["high", "medium"] = "high"


class AnalyzeResponse(BaseModel):
    trends: list[TrendCluster]
    conflicts: list[SegmentConflict]
    quarantined_count: int
    valid_count: int
    total_arr_eur: int
    at_risk_arr_eur: int
    trace: PipelineTrace


class FeatureCandidate(BaseModel):
    id: str
    title: str
    theme: str
    description: str
    segment_focus: MemoryScope = "global"
    reach: int = Field(ge=1)
    impact: float = Field(ge=0.25, le=5.0)
    confidence: float = Field(ge=0.1, le=1.0)
    effort: float = Field(ge=0.5, le=20.0)
    story_points: int
    business_value: int = Field(ge=1, le=10)
    time_criticality: int = Field(ge=1, le=10)
    risk_reduction: int = Field(ge=1, le=10)
    is_security_compliance: bool = False
    is_tech_debt: bool = False
    arr_at_risk_eur: int = 0
    feedback_ids: list[str] = Field(default_factory=list)
    rice_score: float = 0.0
    wsjf_score: float = 0.0
    decision_score: float = 0.0
    composite_score: float = 0.0
    moscow: MoscowPriority = "Should"
    rank: int = 0
    guardrail_applied: str | None = None
    rationale: str = ""


class PrioritizeRequest(BaseModel):
    strategy: StrategyPreset = "balanced"
    mode: InferenceMode = "hybrid"
    custom_weights: dict[str, float] | None = None
    sprint_capacity: int = Field(default=24, ge=5, le=80)


class PrioritizeResponse(BaseModel):
    strategy: StrategyPreset
    weights_used: dict[str, float]
    features: list[FeatureCandidate]
    sprint_capacity: int
    recommended_sprint_ids: list[str]
    recommended_sprint_points: int
    invariant_report: InvariantReport
    trace: PipelineTrace


class AcceptanceCriterion(BaseModel):
    id: str
    kind: Literal["nominal", "edge", "security", "performance"]
    given: str
    when: str
    then: str


class StoryTestCase(BaseModel):
    id: str
    category: Literal["functional", "edge", "negative", "security"]
    title: str
    preconditions: str
    steps: list[str]
    expected_result: str
    layer: Literal["unit", "api", "e2e"]


class ComplexityBreakdown(BaseModel):
    frontend_points: int
    backend_points: int
    qa_security_points: int
    total_fibonacci: int
    rationale: str


class UserStory(BaseModel):
    id: str
    feature_id: str
    title: str
    as_a: str
    i_want: str
    so_that: str
    acceptance_criteria: list[AcceptanceCriterion]
    test_cases: list[StoryTestCase] = Field(default_factory=list)
    edge_cases: list[str]
    non_functional_requirements: list[str]
    story_points: int
    complexity: ComplexityBreakdown
    requires_split: bool = False
    split_proposals: list[str] = Field(default_factory=list)
    source_feedback_ids: list[str]
    confidence: float = Field(ge=0.0, le=1.0)
    abstained: bool = False
    markdown_export: str
    jira_payload: dict[str, object]
    created_at: str


class StoryGenerateRequest(BaseModel):
    feature_id: str
    mode: InferenceMode = "hybrid"
    include_edge_cases: bool = True
    target_segment: MemoryScope | None = None


class StoryGenerateResponse(BaseModel):
    story: UserStory
    invariant_report: InvariantReport
    trace: PipelineTrace
    dor: dict[str, object] | None = None


class MemoryConstraint(BaseModel):
    id: str
    tier: MemoryTier
    scope: MemoryScope
    title: str
    rule: str
    source: str
    confirmed: bool = True
    active: bool = True
    created_at: str


class MemoryProposal(BaseModel):
    id: str
    tier: MemoryTier
    scope: MemoryScope
    title: str
    rule: str
    rationale: str
    source_prompt: str
    status: Literal["pending", "accepted", "rejected"] = "pending"
    created_at: str


class MemoryCreateRequest(BaseModel):
    tier: MemoryTier = "sprint"
    scope: MemoryScope = "global"
    title: str = Field(min_length=3, max_length=140)
    rule: str = Field(min_length=5, max_length=800)
    source: str = "Product Owner (manuel)"


class MemoryProposalDecision(BaseModel):
    decision: Literal["accept", "reject"]


class AskRequest(BaseModel):
    question: str = Field(min_length=2, max_length=2000)
    mode: InferenceMode = "hybrid"
    segment_filter: MemoryScope | None = None


class AskResponse(BaseModel):
    answer: str
    confidence: float = Field(ge=0.0, le=1.0)
    abstained: bool = False
    abstention_reason: str | None = None
    cited_feedback_ids: list[str] = Field(default_factory=list)
    cited_feature_ids: list[str] = Field(default_factory=list)
    applied_memory_ids: list[str] = Field(default_factory=list)
    memory_proposal: MemoryProposal | None = None
    invariant_report: InvariantReport
    trace: PipelineTrace


class WorkspaceResponse(BaseModel):
    product_name: str
    active_strategy: StrategyPreset
    kpis: dict[str, object]
    feedbacks: list[FeedbackItem]
    trends: list[TrendCluster]
    conflicts: list[SegmentConflict]
    features: list[FeatureCandidate]
    stories: list[UserStory]
    memory_constraints: list[MemoryConstraint]
    memory_proposals: list[MemoryProposal]


class HealthResponse(BaseModel):
    status: Literal["ok"] = "ok"
    app: str
    version: str
    ollama_available: bool
    ollama_models: list[str]
    openrouter_configured: bool
    hf_configured: bool = False
    mlflow_configured: bool = False
    default_mode: InferenceMode
    db_feedback_count: int


class BenchmarksResponse(BaseModel):
    available: bool
    generated_at: str | None = None
    report: dict[str, object] | None = None
