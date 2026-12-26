import type { Locale } from '../i18n/messages';
import type {
  BenchmarkTriageRow,
  FeatureItem,
  FeedbackItem,
  InvariantReport,
  PipelineTrace,
  UrgencyLevel,
  UserStory,
} from '../types/domain';

export function formatEur(amount: number | undefined | null, locale: Locale = 'fr'): string {
  const value = typeof amount === 'number' && Number.isFinite(amount) ? amount : 0;
  if (value >= 1_000_000) {
    const m = (value / 1_000_000).toFixed(2);
    return locale === 'en' ? `€${m}M` : `${m.replace('.', ',')} M€`;
  }
  if (value >= 1_000) {
    const k = value / 1_000;
    const kStr = Number.isInteger(k) ? String(k) : k.toFixed(1);
    return locale === 'en' ? `€${kStr}k` : `${kStr.replace('.', ',')} k€`;
  }
  return locale === 'en' ? `€${Math.round(value)}` : `${Math.round(value)} €`;
}

export function formatPercent(value: number | undefined | null, digits = 0): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  const normalized = value <= 1 ? value * 100 : value;
  return `${normalized.toFixed(digits)}%`;
}

export function normalizeRatio(value: number | undefined | null): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return value > 1 ? Math.min(1, value / 100) : Math.max(0, Math.min(1, value));
}

export function formatLatency(ms: number | undefined | null): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return '—';
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)} s`;
  return `${Math.round(ms)} ms`;
}

export function formatUsd(usd: number | undefined | null): string {
  if (typeof usd !== 'number' || !Number.isFinite(usd) || usd === 0) return '$0.00';
  if (usd < 0.01) return `$${usd.toFixed(4)}`;
  return `$${usd.toFixed(2)}`;
}

export function formatDateTime(iso: string | undefined | null, locale: Locale = 'fr'): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-US' : 'fr-FR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function isFeedbackQuarantined(fb: FeedbackItem): boolean {
  return Boolean(fb.is_injection || fb.quarantined);
}

export function getFeedbackConfidence(fb: FeedbackItem): number {
  return normalizeRatio(fb.decision_confidence ?? fb.confidence ?? 0.85);
}

export function getFeedbackAuthor(fb: FeedbackItem): string {
  return fb.author_role ?? fb.author_name ?? 'Client';
}

export function getUrgencyMeta(
  urgency: UrgencyLevel | number | undefined,
  locale: Locale = 'fr',
): {
  label: string;
  pct: number;
  high: boolean;
} {
  const labels =
    locale === 'en'
      ? { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low' }
      : { critical: 'Critique', high: 'Haute', medium: 'Moyenne', low: 'Faible' };
  if (typeof urgency === 'string') {
    const u = urgency.toLowerCase();
    if (u === 'critical') return { label: labels.critical, pct: 100, high: true };
    if (u === 'high') return { label: labels.high, pct: 78, high: true };
    if (u === 'medium') return { label: labels.medium, pct: 50, high: false };
    return { label: labels.low, pct: 25, high: false };
  }
  const num = typeof urgency === 'number' ? urgency : 0.5;
  const pct = num <= 1 ? Math.round(num * 100) : num <= 5 ? Math.round((num / 5) * 100) : Math.round(num);
  return {
    label:
      pct >= 85
        ? labels.critical
        : pct >= 65
          ? labels.high
          : pct >= 40
            ? labels.medium
            : labels.low,
    pct,
    high: pct >= 65,
  };
}

export function getChurnRatio(fb: FeedbackItem): number {
  if (typeof fb.churn_risk === 'boolean') {
    if (!fb.churn_risk) return 0.15;
    if (fb.arr_eur >= 50_000) return 0.92;
    return 0.72;
  }
  return normalizeRatio(fb.churn_risk ?? 0);
}

export function getFeatureArr(feature: FeatureItem): number {
  return feature.arr_at_risk_eur ?? feature.arr_exposed_eur ?? 0;
}

export function getFeatureConfidence(feature: FeatureItem): number {
  return normalizeRatio(feature.confidence ?? 0.85);
}

export function isFeatureSecurityVeto(feature: FeatureItem): boolean {
  return Boolean(feature.is_security_compliance || feature.guardrail_applied);
}

export function getStoryTShirt(points: number): string {
  if (points <= 2) return 'XS';
  if (points <= 3) return 'S';
  if (points <= 5) return 'M';
  if (points <= 8) return 'L';
  return 'XL';
}

export function getTraceTier(trace?: PipelineTrace | null): string | undefined {
  return trace?.route_tier ?? trace?.routing_tier;
}

export function getTraceModel(trace?: PipelineTrace | null): string | undefined {
  return trace?.model_used ?? trace?.llm_model ?? trace?.decision_model;
}

export function getTraceCost(trace?: PipelineTrace | null): number {
  return trace?.estimated_cost_usd ?? trace?.cost_usd ?? 0;
}

export function getTraceIterations(trace?: PipelineTrace | null): number {
  return trace?.reflection_iterations ?? trace?.iterations ?? 0;
}

export function getBenchmarkName(row: BenchmarkTriageRow): string {
  return row.label ?? row.name ?? row.system ?? row.approach_id ?? 'System';
}

export function storyToMarkdown(
  story: UserStory,
  feature?: FeatureItem,
  report?: InvariantReport,
): string {
  if (story.markdown_export && story.markdown_export.trim().length > 20) {
    return story.markdown_export;
  }

  const pts = story.story_points;
  const tshirt = getStoryTShirt(pts);
  const lines: string[] = [
    `# ${story.title}`,
    '',
    `> **ID**: \`${story.id}\` | **Feature**: \`${story.feature_id}\`${feature ? ` | **MoSCoW**: ${feature.moscow}` : ''} | **Estimation**: ${pts} pts (${tshirt})`,
    '',
    '## User Story (INVEST)',
    `- **En tant que** ${story.as_a}`,
    `- **Je veux** ${story.i_want}`,
    `- **Afin de** ${story.so_that}`,
    '',
    "## Critères d'acceptation (Gherkin)",
  ];

  story.acceptance_criteria.forEach((ac, idx) => {
    lines.push(`### Scénario ${idx + 1}${ac.kind ? ` (${ac.kind})` : ''}`);
    lines.push('```gherkin');
    lines.push(`Étant donné ${ac.given}`);
    lines.push(`Quand ${ac.when}`);
    lines.push(`Alors ${ac.then}`);
    lines.push('```');
    lines.push('');
  });

  if (story.edge_cases.length > 0) {
    lines.push('## Cas limites');
    story.edge_cases.forEach((ec) => lines.push(`- ${ec}`));
    lines.push('');
  }

  if (story.non_functional_requirements.length > 0) {
    lines.push('## Exigences non-fonctionnelles');
    story.non_functional_requirements.forEach((nfr) => lines.push(`- ${nfr}`));
    lines.push('');
  }

  if (story.source_feedback_ids.length > 0) {
    lines.push(
      '## Traçabilité feedbacks',
      story.source_feedback_ids.map((id) => `\`${id}\``).join(', '),
      '',
    );
  }

  if (report) {
    const passed = report.checks.filter((c) => c.passed).length;
    lines.push(`## Contrôle Invariants PulsePO (${passed}/${report.checks.length})`);
    report.checks.forEach((c) => {
      lines.push(`- [${c.passed ? 'x' : ' '}] **${c.code}** (${c.name}) — ${c.detail ?? c.message ?? ''}`);
    });
  }

  return lines.join('\n');
}
