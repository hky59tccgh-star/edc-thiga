import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { DecisionInboxResponse } from '../api/v2';
import { DecisionInboxView } from '../components/decisions/DecisionInboxView';
import { AiSparkleBadge, CapacityGauge } from '../components/ui/primitives';
import { DynamicPatchRenderer } from '../genui/DynamicPatchRenderer';
import { applyUIPatches, EMPTY_GENUI_STATE } from '../genui/schemas';
import { I18nProvider } from '../i18n/I18nContext';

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
    const { container } = render(
      <div>
        <AiSparkleBadge label="Hypothèse IA · À valider par Dev" tone="amber" />
        <CapacityGauge mustPoints={16} sprintCapacity={24} mustRatioPct={67} />
      </div>,
    );

    const sparkleBadge = container.querySelector('[data-slot="ai-sparkle-badge"]');
    expect(sparkleBadge).not.toBeNull();
    expect(sparkleBadge?.querySelector('svg')).not.toBeNull();
    expect(screen.getByText('Hypothèse IA · À valider par Dev')).toBeInTheDocument();

    const gauge = container.querySelector('[data-slot="capacity-gauge"]');
    expect(gauge).not.toBeNull();
    expect(gauge?.querySelector('[data-slot="ai-sparkle-badge"]')).toBeNull();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '67');
  });

  it('renders DecisionInboxView with Interrupt Budget, MoSCoW gauge, and interactive decision actions', () => {
    const onAct = vi.fn().mockResolvedValue(undefined);
    const onSim = vi.fn().mockResolvedValue(undefined);
    const onOpenDA = vi.fn();

    render(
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

    expect(screen.getByText(/Max 1 alerte critique \/ jour · Digest matin/i)).toBeInTheDocument();
    expect(screen.getByText('Proposition IA')).toBeInTheDocument();
    expect(screen.getByText('Monter « SSO SAML & SCIM » en Must')).toBeInTheDocument();
    expect(screen.getByText('4 clients distincts')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Simuler email client entrant/i }));
    expect(onSim).toHaveBeenCalledWith('enterprise_churn');

    fireEvent.click(screen.getByRole('button', { name: /Approuver/i }));
    expect(onAct).toHaveBeenCalledWith('dec-promote-sso', { action: 'approve' });

    fireEvent.click(screen.getByRole('button', { name: /Avocat du diable/i }));
    expect(onOpenDA).toHaveBeenCalledWith('FEAT-01');
  });
});
