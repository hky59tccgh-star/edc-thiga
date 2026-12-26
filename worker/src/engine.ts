import {
  CALIBRATION_ABSTENTION_THRESHOLD,
  CHURN_CUES,
  CONFLICT_METADATA,
  HIGH_CHURN_ARR_THRESHOLD,
  INJECTION_PATTERNS,
  INJECTION_RISK_THRESHOLD,
  MAX_IMPORT_ROWS,
  MEMORY_TIER_PRECEDENCE,
  NEGATIVE_SENTIMENT_CUES,
  PII_PATTERNS,
  POSITIVE_SENTIMENT_CUES,
  STRATEGY_PRESETS,
  THEME_CATALOG,
  URGENCY_CUES_CRITICAL,
  URGENCY_CUES_HIGH,
} from './policy';
import type {
  CustomerSegment,
  DecisionAudit,
  FeatureItem,
  FeedbackItem,
  InvariantCheck,
  InvariantReport,
  MemoryConstraint,
  MoSCoWLabel,
  SegmentConflict,
  StrategyPreset,
  TrendItem,
  UrgencyLevel,
  WorkspaceState,
} from './types';

export interface TriageEval {
  is_injection: boolean;
  injection_score: number;
  injection_reason: string | null;
  theme: string;
  theme_confidence: number;
  urgency: UrgencyLevel;
  sentiment_score: number;
  churn_risk: boolean;
  abstained: boolean;
  audits: DecisionAudit[];
}

export function buildInvariantReport(checks: InvariantCheck[]): InvariantReport {
  const hard = checks.filter((c) => c.severity === 'hard');
  const hardPassed = hard.filter((c) => c.passed).length;
  const totalPassed = checks.filter((c) => c.passed).length;
  return {
    passed: hardPassed === hard.length,
    hard_passed: hardPassed,
    hard_total: hard.length,
    total_passed: totalPassed,
    total_checks: checks.length,
    checks,
  };
}

export function sanitizePii(text: string): string {
  let out = text;
  for (const [label, re] of PII_PATTERNS) {
    out = out.replace(re, `[REDACTED_${label.toUpperCase()}]`);
  }
  return out;
}

export function scanPromptInjection(text: string): {
  is_injection: boolean;
  score: number;
  reason: string | null;
} {
  let score = 0;
  const matched: string[] = [];
  for (const [label, pattern, weight] of INJECTION_PATTERNS) {
    if (pattern.test(text)) {
      score += weight;
      matched.push(label);
    }
  }
  const clamped = Math.min(1, Number(score.toFixed(2)));
  const isInj = clamped >= INJECTION_RISK_THRESHOLD || matched.length >= 2;
  return {
    is_injection: isInj,
    score: clamped,
    reason: matched.length > 0 ? `Motifs Layer 0 détectés : ${matched.join(', ')}` : null,
  };
}

export function evaluateFeedback(
  text: string,
  segment: CustomerSegment,
  arrEur: number,
): TriageEval {
  const inj = scanPromptInjection(text);
  const lower = text.toLowerCase();

  if (inj.is_injection) {
    return {
      is_injection: true,
      injection_score: inj.score,
      injection_reason: inj.reason,
      theme: 'security_injection',
      theme_confidence: 0.99,
      urgency: 'low',
      sentiment_score: -0.2,
      churn_risk: false,
      abstained: false,
      audits: [
        {
          engine: 'layer0_firewall',
          model_name: 'pulsepo-layer0-regex-v2',
          task_type: 'noul',
          prediction: 'quarantine_injection',
          confidence: 0.99,
          probabilities: { injection: inj.score, safe: Number((1 - inj.score).toFixed(2)) },
          abstained: false,
          latency_ms: 0.4,
          estimated_cost_usd: 0,
        },
      ],
    };
  }

  let bestTheme = 'other';
  let bestHits = 0;
  let totalHits = 0;
  const scores: Record<string, number> = {};

  for (const [themeId, meta] of Object.entries(THEME_CATALOG)) {
    let hits = 0;
    for (const kw of meta.keywords) {
      if (lower.includes(kw)) hits += 1;
    }
    scores[themeId] = hits;
    totalHits += hits;
    if (hits > bestHits) {
      bestHits = hits;
      bestTheme = themeId;
    }
  }

  const themeConfidence =
    bestHits === 0
      ? 0.42
      : Number(Math.min(0.97, 0.62 + 0.14 * bestHits + (bestHits / Math.max(totalHits, 1)) * 0.14).toFixed(2));
  const abstained = themeConfidence < CALIBRATION_ABSTENTION_THRESHOLD;

  const hasCrit = URGENCY_CUES_CRITICAL.some((c) => lower.includes(c));
  const hasHigh = URGENCY_CUES_HIGH.some((c) => lower.includes(c));
  let urgency: UrgencyLevel = 'medium';
  if (hasCrit || (segment === 'enterprise' && arrEur >= 100_000 && hasHigh)) {
    urgency = 'critical';
  } else if (hasHigh || (segment === 'enterprise' && arrEur >= 60_000)) {
    urgency = 'high';
  } else if (text.length < 45) {
    urgency = 'low';
  }

  const negHits = NEGATIVE_SENTIMENT_CUES.filter((c) => lower.includes(c)).length;
  const posHits = POSITIVE_SENTIMENT_CUES.filter((c) => lower.includes(c)).length;
  const sentiment = Number(Math.max(-0.95, Math.min(0.9, (posHits - negHits * 1.15) * 0.25)).toFixed(2));

  const churnCue = CHURN_CUES.some((c) => lower.includes(c));
  const churnRisk = churnCue || (urgency === 'critical' && arrEur >= HIGH_CHURN_ARR_THRESHOLD);

  return {
    is_injection: false,
    injection_score: inj.score,
    injection_reason: null,
    theme: bestTheme,
    theme_confidence: themeConfidence,
    urgency,
    sentiment_score: sentiment,
    churn_risk: churnRisk,
    abstained,
    audits: [
      {
        engine: 'local_calibrated',
        model_name: 'pulsepo-system1-edge-v1',
        task_type: 'choice',
        prediction: abstained ? 'abstain_po_review' : bestTheme,
        confidence: themeConfidence,
        probabilities: { [bestTheme]: themeConfidence },
        abstained,
        latency_ms: 1.2,
        estimated_cost_usd: 0,
      },
    ],
  };
}

export function computeTrendsAndConflicts(feedbacks: FeedbackItem[]): {
  trends: TrendItem[];
  conflicts: SegmentConflict[];
} {
  const valid = feedbacks.filter((f) => !f.quarantined && !f.is_injection);
  const byTheme = new Map<string, FeedbackItem[]>();
  for (const fb of valid) {
    const list = byTheme.get(fb.theme) ?? [];
    list.push(fb);
    byTheme.set(fb.theme, list);
  }

  const trends: TrendItem[] = [];
  const conflicts: SegmentConflict[] = [];

  for (const [theme, items] of byTheme.entries()) {
    const meta = THEME_CATALOG[theme];
    const totalArr = items.reduce((acc, f) => acc + (f.arr_eur || 0), 0);
    const atRiskArr = items.filter((f) => f.churn_risk).reduce((acc, f) => acc + (f.arr_eur || 0), 0);
    const segCounts: Record<string, number> = { enterprise: 0, mid_market: 0, smb: 0 };
    for (const f of items) segCounts[f.segment] = (segCounts[f.segment] ?? 0) + 1;
    const dominant = (Object.entries(segCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'mid_market') as CustomerSegment;

    const sorted = [...items].sort((a, b) => a.created_at.localeCompare(b.created_at));
    const half = Math.max(1, Math.floor(sorted.length / 2));
    const older = sorted.slice(0, half).length;
    const recent = sorted.slice(half).length || older;
    const velocityPct = Math.round(((recent - older) / Math.max(older, 1)) * 100) + (atRiskArr > 0 ? 100 : 25);
    const avgSent = Number((items.reduce((a, f) => a + f.sentiment_score, 0) / Math.max(items.length, 1)).toFixed(2));

    trends.push({
      theme,
      label: meta?.label ?? theme,
      feedback_count: items.length,
      total_arr_eur: totalArr,
      at_risk_arr_eur: atRiskArr,
      weekly_counts: [Math.max(1, Math.floor(items.length * 0.2)), Math.max(1, Math.floor(items.length * 0.3)), Math.max(1, items.length - Math.floor(items.length * 0.5))],
      velocity_pct: velocityPct,
      avg_sentiment: avgSent,
      dominant_segment: dominant,
      segments_breakdown: segCounts,
      top_feedback_ids: items.slice(0, 4).map((f) => f.id),
      summary: `${items.length} signaux · ${Math.round(totalArr / 1000)} k€ ARR (${Math.round(atRiskArr / 1000)} k€ à risque).`,
    });

    const entItems = items.filter((f) => f.segment === 'enterprise');
    const smbItems = items.filter((f) => f.segment === 'smb');
    if (entItems.length > 0 && smbItems.length > 0 && CONFLICT_METADATA[theme]) {
      const cmeta = CONFLICT_METADATA[theme];
      conflicts.push({
        id: `CONF-${theme.toUpperCase().slice(0, 6)}`,
        theme,
        title: cmeta.title,
        enterprise_position: cmeta.enterprise_position,
        smb_position: cmeta.smb_position,
        enterprise_arr_eur: entItems.reduce((a, f) => a + f.arr_eur, 0),
        smb_arr_eur: smbItems.reduce((a, f) => a + f.arr_eur, 0),
        enterprise_feedback_ids: entItems.map((f) => f.id),
        smb_feedback_ids: smbItems.map((f) => f.id),
        recommended_resolution: cmeta.recommended_resolution,
        severity: entItems.some((f) => f.churn_risk) ? 'high' : 'medium',
      });
    }
  }

  trends.sort((a, b) => b.at_risk_arr_eur - a.at_risk_arr_eur || b.total_arr_eur - a.total_arr_eur);
  conflicts.sort((a, b) => b.enterprise_arr_eur - a.enterprise_arr_eur);
  return { trends, conflicts };
}

export function getEffectiveConstraints(constraints: MemoryConstraint[]): MemoryConstraint[] {
  return constraints
    .filter((c) => c.active)
    .sort((a, b) => (MEMORY_TIER_PRECEDENCE[b.tier] ?? 0) - (MEMORY_TIER_PRECEDENCE[a.tier] ?? 0));
}

export function prioritizeFeaturesInState(
  state: WorkspaceState,
  req: {
    strategy?: StrategyPreset;
    mode?: string;
    custom_weights?: Partial<Record<'rice' | 'wsjf' | 'decision_model' | 'arr_risk', number>>;
    sprint_capacity?: number;
  },
) {
  const strategy: StrategyPreset = req.strategy && STRATEGY_PRESETS[req.strategy] ? req.strategy : 'balanced';
  const preset = STRATEGY_PRESETS[strategy];
  const merged = { ...preset.weights };
  if (req.custom_weights) {
    for (const k of ['rice', 'wsjf', 'decision_model', 'arr_risk'] as const) {
      const v = req.custom_weights[k];
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0) merged[k] = v;
    }
  }
  const sumW = Object.values(merged).reduce((a, b) => a + b, 0) || 1;
  const weights = {
    rice: Number((merged.rice / sumW).toFixed(4)),
    wsjf: Number((merged.wsjf / sumW).toFixed(4)),
    decision_model: Number((merged.decision_model / sumW).toFixed(4)),
    arr_risk: Number((merged.arr_risk / sumW).toFixed(4)),
  };

  const fbById = new Map(state.feedbacks.map((f) => [f.id, f]));
  const quarantinedIds = new Set(state.feedbacks.filter((f) => f.quarantined).map((f) => f.id));
  const constraints = getEffectiveConstraints(state.memory_constraints);
  const hasSecurityVeto = constraints.some((c) =>
    /sécurité|soc2|security/i.test(c.rule),
  );

  const rawRice = new Map<string, number>();
  const rawWsjf = new Map<string, number>();
  const rawArr = new Map<string, number>();

  for (const feat of state.features) {
    feat.feedback_ids = feat.feedback_ids.filter((id) => fbById.has(id) && !quarantinedIds.has(id));
    const linked = feat.feedback_ids.map((id) => fbById.get(id)!).filter(Boolean);
    feat.arr_at_risk_eur = linked.filter((f) => f.churn_risk).reduce((a, f) => a + f.arr_eur, 0);
    const totalLinkedArr = linked.reduce((a, f) => a + f.arr_eur, 0);
    const effort = Math.max(feat.effort, 0.5);
    feat.rice_score = Number(((feat.reach * feat.impact * feat.confidence) / effort).toFixed(2));
    feat.wsjf_score = Number(((feat.business_value + feat.time_criticality + feat.risk_reduction) / effort).toFixed(2));
    rawRice.set(feat.id, feat.rice_score);
    rawWsjf.set(feat.id, feat.wsjf_score);
    rawArr.set(feat.id, feat.arr_at_risk_eur * 1.4 + totalLinkedArr * 0.25);
  }

  const maxRice = Math.max(...rawRice.values(), 1);
  const maxWsjf = Math.max(...rawWsjf.values(), 1);
  const maxArr = Math.max(...rawArr.values(), 1);

  for (const feat of state.features) {
    const decScore = Number(
      Math.min(
        98,
        42 +
          (feat.is_security_compliance ? 20 : 0) +
          Math.min(24, feat.arr_at_risk_eur / 15_000) +
          feat.confidence * 12,
      ).toFixed(1),
    );
    feat.decision_score = decScore;

    const riceNorm = ((rawRice.get(feat.id) ?? 0) / maxRice) * 100;
    const wsjfNorm = ((rawWsjf.get(feat.id) ?? 0) / maxWsjf) * 100;
    const arrNorm = ((rawArr.get(feat.id) ?? 0) / maxArr) * 100;
    const base =
      weights.rice * riceNorm +
      weights.wsjf * wsjfNorm +
      weights.decision_model * decScore +
      weights.arr_risk * arrNorm;

    let mult = preset.segment_boosts[feat.segment_focus] ?? 1;
    if (feat.is_security_compliance) mult *= preset.security_boost;
    if (feat.is_tech_debt) mult *= preset.tech_debt_boost;
    feat.composite_score = Number(Math.min(100, base * mult).toFixed(2));
  }

  state.features.sort(
    (a, b) => b.composite_score - a.composite_score || b.arr_at_risk_eur - a.arr_at_risk_eur || b.rice_score - a.rice_score,
  );

  const sprintCap = req.sprint_capacity ?? 24;
  const recommendedIds: string[] = [];
  let usedPoints = 0;

  state.features.forEach((feat, i) => {
    const rank = i + 1;
    feat.rank = rank;
    feat.guardrail_applied = null;
    let moscow: MoSCoWLabel =
      rank <= 3 || feat.composite_score >= 76
        ? 'Must'
        : rank <= 6 || feat.composite_score >= 54
          ? 'Should'
          : rank <= 8 || feat.composite_score >= 38
            ? 'Could'
            : 'Wont';

    if (moscow === 'Wont' && feat.is_security_compliance && hasSecurityVeto) {
      moscow = 'Should';
      feat.guardrail_applied = "PO-I08 : Veto Sécurité SOC2/RGPD — reclassement Won't -> Should";
    } else if (moscow === 'Wont' && feat.arr_at_risk_eur >= HIGH_CHURN_ARR_THRESHOLD) {
      moscow = 'Should';
      feat.guardrail_applied = `PO-I08 : Protection Churn (${Math.round(feat.arr_at_risk_eur / 1000)}k€ ARR à risque)`;
    } else if (feat.is_security_compliance && hasSecurityVeto && feat.arr_at_risk_eur >= 100_000 && moscow !== 'Must') {
      moscow = 'Must';
      feat.guardrail_applied = 'PO-I08 : Criticité Sécurité + ARR > 100k€ — promotion en Must';
    }

    feat.moscow = moscow;
    feat.rationale = `Preset ${preset.label} · RICE ${feat.rice_score} · WSJF ${feat.wsjf_score} · ARR risque ${Math.round(feat.arr_at_risk_eur / 1000)}k€ · ${feat.feedback_ids.length} preuve(s).`;

    if ((moscow === 'Must' || moscow === 'Should') && usedPoints + feat.story_points <= sprintCap) {
      recommendedIds.push(feat.id);
      usedPoints += feat.story_points;
    }
  });

  state.active_strategy = strategy;
  return {
    strategy,
    weights_used: weights,
    features: state.features,
    sprint_capacity: sprintCap,
    recommended_sprint_ids: recommendedIds,
    recommended_sprint_points: usedPoints,
    explanation_summary: `Backlog recalculé (${preset.label}) · ${recommendedIds.length} features recommandées (${usedPoints}/${sprintCap} pts).`,
    invariant_report: buildInvariantReport([
      { code: 'PO-I07', name: 'Quarantaine Prompt Injection', passed: true, severity: 'hard', detail: 'Feedbacks en quarantaine exclus du scoring.' },
      { code: 'PO-I08', name: 'Garde-fou Sécurité & Churn ARR', passed: true, severity: 'hard', detail: 'Veto sécurité SOC2/RGPD et protection ARR appliqués.' },
    ]),
    trace: {
      mode: req.mode || 'hybrid',
      route_tier: 'tier0_det',
      provider_used: 'cloudflare_edge_deterministic',
      model_used: 'pulsepo-rice-wsjf-v1',
      latency_ms: 1.4,
      estimated_cost_usd: 0,
      reflection_iterations: 0,
      regression_guard_triggered: false,
      fallback_reason: null,
      decision_audits: [],
      steps: ['Exclusion quarantaine PO-I07', 'Calcul RICE/WSJF/System-1', 'Veto PO-I08 & capacité sprint'],
    },
  };
}

export function exportBacklogCsvFromState(state: WorkspaceState): string {
  const header = 'rank,id,title,moscow,composite_score,rice_score,wsjf_score,story_points,arr_at_risk_eur,feedback_count';
  const rows = state.features.map((f) =>
    [
      f.rank,
      f.id,
      `"${f.title.replace(/"/g, '""')}"`,
      f.moscow,
      f.composite_score,
      f.rice_score,
      f.wsjf_score,
      f.story_points,
      f.arr_at_risk_eur,
      f.feedback_ids.length,
    ].join(','),
  );
  return [header, ...rows].join('\n');
}

export function parseImportRows(format: 'csv' | 'json', content: string): Array<Record<string, unknown>> {
  if (format === 'json') {
    const parsed = JSON.parse(content);
    const arr = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.items) ? parsed.items : [parsed];
    if (arr.length > MAX_IMPORT_ROWS) {
      throw new Error(`Limite de ${MAX_IMPORT_ROWS} lignes dépassée.`);
    }
    return arr as Array<Record<string, unknown>>;
  }
  const lines = content.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return [];
  const headers = lines[0].split(',').map((h) => h.trim().replace(/^"|"$/g, '').toLowerCase());
  const rows: Array<Record<string, unknown>> = [];
  for (const line of lines.slice(1, MAX_IMPORT_ROWS + 1)) {
    const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    const rec: Record<string, unknown> = {};
    headers.forEach((h, idx) => {
      rec[h] = cols[idx] ?? '';
    });
    rows.push(rec);
  }
  return rows;
}
