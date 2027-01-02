import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { DecisionInboxResponse } from '../api/v2';
import { BacklogTable } from '../components/backlog/BacklogTable';
import { StrategyBar } from '../components/backlog/StrategyBar';
import { DecisionInboxView } from '../components/decisions/DecisionInboxView';
import { StoryStudioView } from '../components/stories/StoryStudioView';
import { AiSparkleBadge, CapacityGauge } from '../components/ui/primitives';
import { DynamicPatchRenderer } from '../genui/DynamicPatchRenderer';
import { applyUIPatches, EMPTY_GENUI_STATE } from '../genui/schemas';
import { I18nProvider } from '../i18n/I18nContext';
import type { FeatureItem, FeedbackItem } from '../types/domain';

const MOCK_INBOX: DecisionInboxResponse = {
  interrupt_budget: {
    max_critical_alerts_per_day: 1,
    critical_alerts_sent_today: 1,
    silent_dedup_count: 6,
    digest_cadence: 'daily_morning',
    cooldown_hours: 72,
  },
  moscow_capacity: {
    sprint_capacity: 24,
    must_points: 16,
    must_ratio_pct: 67,
    must_cap_pct: 60,
    must_over_capacity: true,
    proposed_drop_feature_id: 'FEAT-04',
    proposed_drop_title: 'Exports PDF multi-vues',
  },
  decisions: [
    {
      id: 'dec-promote-sso',
      kind: 'promote_must',
      priority_level: 'critical',
      ai_generated: true,
      title: 'Monter « SSO SAML & SCIM » en Must',
      rationale: '4 comptes Enterprise menacent le renouvellement avant audit SOC2.',
      arr_impact_eur: 125000,
      distinct_customers: 4,
      evidence_feedback_ids: ['FB-001', 'FB-002'],
      target_feature_id: 'FEAT-01',
      status: 'pending',
    },
  ],
  acted_log: [],
};

describe('PulsePO v2 Zod Generative UI Runtime & Primitives', () => {
  it('applies differential upsert_node, patch_props, set_status, and remove_node patches safely', () => {
    const afterUpsert = applyUIPatches(EMPTY_GENUI_STATE, [
      {
        op: 'upsert_node',
        node_id: 'da-1',
        component: 'DevilsAdvocateDrawer',
        props: {
          feature_id: 'FEAT-01',
          feature_title: 'SSO SAML & SCIM',
          current_rice: 166,
          simulated_rice: 166,
          current_rank: 1,
          simulated_rank: 1,
        },
      },
      {
        op: 'patch_props',
        node_id: 'da-1',
        props: {
          simulated_rice: 99,
          simulated_rank: 2,
          sensitivity_summary: 'Le classement s’inverse si l’Effort passe à 5j.',
        },
      },
      {
        op: 'upsert_node',
        node_id: 'bad-node',
        component: 'ArbitraryScriptWidget',
        props: { html: '<script>alert(1)</script>' },
      },
    ]);

    expect(afterUpsert.order).toEqual(['da-1']);
    expect(afterUpsert.rejectedCount).toBe(1);
    const node = afterUpsert.nodes['da-1'];
    expect(node.component).toBe('DevilsAdvocateDrawer');
    if (node.component === 'DevilsAdvocateDrawer') {
      expect(node.props.simulated_rice).toBe(99);
      expect(node.props.simulated_rank).toBe(2);
    }

    const afterStatus = applyUIPatches(afterUpsert, [
      { op: 'set_status', node_id: 'da-1', status: 'stale' },
    ]);
    expect(afterStatus.nodes['da-1'].status).toBe('stale');

    const afterRemove = applyUIPatches(afterStatus, [
      { op: 'remove_node', node_id: 'da-1' },
    ]);
    expect(afterRemove.order).toEqual([]);
  });

  it('renders valid Zod patches and falls back gracefully on malformed patches', () => {
    const { rerender } = render(
      <I18nProvider>
        <DynamicPatchRenderer
          patches={[
            {
              op: 'upsert_node',
              node_id: 'opp-cost',
              component: 'OpportunityCostBanner',
              props: {
                would_exceed_must_cap: true,
                current_must_pct: 58,
                projected_must_pct: 67,
                displaced_features: [
                  { id: 'FEAT-04', title: 'Exports PDF multi-vues', story_points: 5 },
                ],
                summary: 'Passer ce sujet en Must sort Exports PDF du sprint.',
              },
            },
          ]}
        />
      </I18nProvider>,
    );

    expect(screen.getByText(/Coût d’opportunité sprint/i)).toBeInTheDocument();
    expect(screen.getByText('Exports PDF multi-vues')).toBeInTheDocument();

    rerender(
      <I18nProvider>
        <DynamicPatchRenderer
          patches={[
            {
              op: 'upsert_node',
              node_id: 'broken',
              component: 'UnknownWidget',
              props: {},
            },
          ]}
        />
      </I18nProvider>,
    );

    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('enforces AiSparkleBadge signifier on AI hypotheses and zero sparkles on deterministic CapacityGauge', () => {
    window.localStorage.setItem('pulsepo_locale', 'fr');
    const { container } = render(
      <I18nProvider>
        <div>
          <AiSparkleBadge label="Hypothèse IA · À valider par Dev" tone="amber" />
          <CapacityGauge mustPoints={16} sprintCapacity={24} mustRatioPct={67} />
        </div>
      </I18nProvider>,
    );

    const sparkleBadge = container.querySelector('[data-slot="ai-sparkle-badge"]');
    expect(sparkleBadge).not.toBeNull();
    expect(sparkleBadge?.querySelector('svg')).not.toBeNull();
    expect(screen.getByText('Hypothèse IA · À valider par Dev')).toBeInTheDocument();

    const gauge = container.querySelector('[data-slot="capacity-gauge"]');
    expect(gauge).not.toBeNull();
    expect(gauge?.querySelector('[data-slot="ai-sparkle-badge"]')).toBeNull();
    expect(screen.getByText('Alerte capacité')).toBeInTheDocument();
    expect(gauge?.textContent).not.toMatch(/proacti/i);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '67');
  });

  it('renders DecisionInboxView with Interrupt Budget, MoSCoW gauge, and interactive decision actions', () => {
    window.localStorage.setItem('pulsepo_locale', 'fr');
    const onAct = vi.fn().mockResolvedValue(undefined);
    const onSim = vi.fn().mockResolvedValue(undefined);
    const onOpenDA = vi.fn();

    const { container } = render(
      <I18nProvider>
        <DecisionInboxView
          inbox={MOCK_INBOX}
          loading={false}
          error={null}
          actingId={null}
          simulating={false}
          lastSimulation={null}
          totalFeedbacks={24}
          atRiskArrEur={125000}
          onRetry={vi.fn()}
          onActDecision={onAct}
          onSimulateIncoming={onSim}
          onOpenDevilsAdvocate={onOpenDA}
          onJumpToFeedback={vi.fn()}
          onJumpToEvidence={vi.fn()}
        />
      </I18nProvider>,
    );

    expect(screen.getByText(/Anti-bruit · 1 alerte critique \/ jour/i)).toBeInTheDocument();
    expect(screen.getByText('Proposition IA')).toBeInTheDocument();
    expect(screen.getByText('Monter « SSO SAML & SCIM » en Must')).toBeInTheDocument();
    expect(screen.getByText('4 clients distincts')).toBeInTheDocument();

    // ProactiveRadarPanel: 3 tiers, demo simulation triggers, and 2-signifier legend
    expect(screen.getByText('Niveau 1 · Silencieux')).toBeInTheDocument();
    expect(screen.getByText('Niveau 2 · Briefing matin')).toBeInTheDocument();
    expect(screen.getByText('Niveau 3 · Alerte critique')).toBeInTheDocument();
    expect(screen.getByText('Veille continue')).toBeInTheDocument();
    expect(screen.getByText('Assistance IA')).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/proacti/i);

    // DecisionProposalCard automatic trigger proactive-badge
    const proactiveBadges = Array.from(container.querySelectorAll('[data-slot="proactive-badge"]'));
    expect(proactiveBadges.some((el) => /Détecté auto · Risque churn/i.test(el.textContent ?? ''))).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /Simuler email client entrant/i }));
    expect(onSim).toHaveBeenCalledWith('enterprise_churn');
    fireEvent.click(screen.getByRole('button', { name: /Simuler doublon/i }));
    expect(onSim).toHaveBeenCalledWith('duplicate_cluster');

    fireEvent.click(screen.getByRole('button', { name: /Approuver/i }));
    expect(onAct).toHaveBeenCalledWith('dec-promote-sso', { action: 'approve' });

    fireEvent.click(screen.getByRole('button', { name: /Avocat du diable/i }));
    expect(onOpenDA).toHaveBeenCalledWith('FEAT-01');
  });

  it('hides demo simulation buttons in live mode while keeping the 3-tier Signal Watch & onboarding', () => {
    window.localStorage.setItem('pulsepo_locale', 'en');
    const onOpenImport = vi.fn();

    const { container } = render(
      <I18nProvider>
        <DecisionInboxView
          inbox={{ ...MOCK_INBOX, decisions: [] }}
          loading={false}
          error={null}
          actingId={null}
          simulating={false}
          lastSimulation={null}
          totalFeedbacks={0}
          atRiskArrEur={0}
          workspaceMode="live"
          onRetry={vi.fn()}
          onActDecision={vi.fn().mockResolvedValue(undefined)}
          onSimulateIncoming={vi.fn().mockResolvedValue(undefined)}
          onOpenDevilsAdvocate={vi.fn()}
          onJumpToFeedback={vi.fn()}
          onJumpToEvidence={vi.fn()}
          onOpenImport={onOpenImport}
        />
      </I18nProvider>,
    );

    expect(screen.getByText('Tier 1 · Silent')).toBeInTheDocument();
    expect(screen.getByText('Tier 2 · Morning briefing')).toBeInTheDocument();
    expect(screen.getByText('Tier 3 · Critical alert')).toBeInTheDocument();
    expect(screen.getByText('Background watch')).toBeInTheDocument();
    expect(screen.getByText('AI Assistance')).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/proacti/i);
    expect(screen.queryByRole('button', { name: /Simulate incoming customer email/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Simulate duplicate/i })).not.toBeInTheDocument();
    const importBtn = screen.getByRole('button', { name: /Import CSV \/ JSON/i });
    fireEvent.click(importBtn);
    expect(onOpenImport).toHaveBeenCalledTimes(1);
  });

  it('renders responsive mobile stacked Backlog cards and unified tabbed Definition of Ready panel', () => {
    window.localStorage.setItem('pulsepo_locale', 'fr');
    const sampleFeature: FeatureItem = {
      id: 'FEAT-01',
      title: 'SSO SAML & SCIM',
      theme: 'sso_rbac',
      moscow: 'Must',
      rank: 1,
      composite_score: 94,
      rice_score: 166.5,
      wsjf_score: 88,
      decision_score: 91,
      confidence: 0.9,
      effort: 3,
      story_points: 13,
      arr_at_risk_eur: 125000,
      is_security_compliance: true,
      feedback_ids: ['FB-001'],
    };
    const sampleFeedbackMap = new Map<string, FeedbackItem>([
      [
        'FB-001',
        {
          id: 'FB-001',
          channel: 'email',
          language: 'fr',
          segment: 'enterprise',
          arr_eur: 125000,
          company: 'NovaBank',
          text: 'SSO SAML requis avant Q2.',
          theme: 'sso_rbac',
          churn_risk: true,
          quarantined: false,
        },
      ],
    ]);

    const onSelect = vi.fn();
    const onOpenStory = vi.fn();
    const { container } = render(
      <I18nProvider>
        <BacklogTable
          features={[sampleFeature]}
          feedbackMap={sampleFeedbackMap}
          selectedFeatureId="FEAT-01"
          storyFeatureIds={new Set()}
          recommendedSet={new Set(['FEAT-01'])}
          onSelectFeature={onSelect}
          onOpenStory={onOpenStory}
        />
        <StoryStudioView
          features={[sampleFeature]}
          stories={[]}
          selectedFeatureId="FEAT-01"
          latestGeneration={{
            story: {
              id: 'US-01',
              feature_id: 'FEAT-01',
              title: 'SSO SAML & SCIM',
              as_a: 'CISO',
              i_want: 'activer SSO SAML 2.0',
              so_that: 'valider SOC2',
              story_points: 13,
              acceptance_criteria: [
                { id: 'AC-1', kind: 'nominal', given: 'Okta', when: 'login', then: 'ok' },
              ],
              edge_cases: ['Certificat expiré'],
              non_functional_requirements: ['< 300ms'],
              source_feedback_ids: ['FB-001'],
              confidence: 0.9,
              abstained: false,
              requires_split: true,
              split_proposals: ['Lot 1 SAML (5 pts)', 'Lot 2 SCIM (8 pts)'],
              markdown_export: '',
              created_at: '2026-12-26T10:00:00Z',
            },
            invariant_report: {
              passed: true,
              total_passed: 8,
              total_checks: 8,
              checks: [],
            },
            dor: {
              feature_id: 'FEAT-01',
              ready_score_pct: 84,
              open_questions_tech: ['Quel IdP prioriser en Lot 1 ?'],
              open_questions_design: ['Comment masquer RBAC aux PME ?'],
              mvp_split: {
                required: true,
                total_points: 13,
                proposed_slices: [
                  { title: 'Lot 1 SAML', points: 5, scope: 'Okta SSO' },
                  { title: 'Lot 2 SCIM', points: 8, scope: 'Provisioning' },
                ],
              },
            },
            trace: { route_tier: 'tier2', latency_ms: 42 },
          }}
          isGenerating={false}
          onSelectFeature={vi.fn()}
          onGenerateStory={vi.fn().mockResolvedValue(undefined)}
          onJumpToFeedback={vi.fn()}
          onCopiedMarkdown={vi.fn()}
        />
      </I18nProvider>,
    );

    // Mobile stacked card list (md:hidden) alongside desktop table (hidden md:block)
    const mobileCard = container.querySelector('.md\\:hidden article');
    expect(mobileCard).not.toBeNull();
    expect(mobileCard?.textContent).toContain('SSO SAML & SCIM');
    expect(mobileCard?.textContent).toContain('RICE 166.5');

    // Desktop BacklogTable WCAG 4.1.2: sortable <th aria-sort> & accessible Devil's Advocate aria-label
    const riceHeader = screen.getByRole('columnheader', { name: /RICE/i });
    expect(riceHeader).toHaveAttribute('aria-sort', 'none');
    fireEvent.click(screen.getByRole('button', { name: /^RICE$/i }));
    expect(riceHeader.getAttribute('aria-sort')).toMatch(/^(ascending|descending)$/);
    expect(screen.getByRole('button', { name: 'Ouvrir l’Avocat du diable' })).toBeInTheDocument();

    // Unified single Definition of Ready panel with 2 tabs and zero fake inline Copilot block
    const qualityTab = screen.getByRole('tab', { name: /Qualité & Export/i });
    const refinementTab = screen.getByRole('tab', { name: /Refinement \(DoR\)/i });
    expect(qualityTab).toHaveAttribute('aria-selected', 'true');
    expect(refinementTab).toHaveAttribute('aria-selected', 'false');
    fireEvent.click(refinementTab);
    expect(refinementTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByText(/Compare nos 3 plus gros besoins/i)).not.toBeInTheDocument();
  });

  it('exposes accessible labeled range sliders in StrategyBar weights drawer', () => {
    window.localStorage.setItem('pulsepo_locale', 'fr');
    render(
      <I18nProvider>
        <StrategyBar
          activePreset="balanced"
          activeFramework="composite"
          weights={{ rice: 0.3, wsjf: 0.25, decision_model: 0.25, arr_risk: 0.2 }}
          isPrioritizing={false}
          explanationSummary={null}
          recommendedSprintPoints={14}
          sprintCapacity={24}
          onSelectPreset={vi.fn()}
          onSelectFramework={vi.fn()}
          onApplyWeights={vi.fn()}
        />
      </I18nProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Pondérations/i }));
    expect(screen.getByRole('slider', { name: 'Portée & impact (RICE)' })).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: 'Coût du délai (WSJF)' })).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: 'Signal client récurrent' })).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: 'Revenu menacé (ARR)' })).toBeInTheDocument();
  });
});
