import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TopBar } from '../components/layout/TopBar';
import { I18nProvider } from '../i18n/I18nContext';
import { formatEur, getUrgencyMeta, storyToMarkdown } from '../utils/format';

describe('I18n FR/EN & Formatters', () => {
  it('switches TopBar labels, html lang, and localStorage between FR and EN', () => {
    render(
      <I18nProvider>
        <TopBar
          activeTab="backlog"
          productName="Kairo PM"
          summary={{
            total_feedbacks: 48,
            blocked_injections: 4,
            total_features: 10,
            total_stories: 3,
            conflicts_detected: 2,
            at_risk_arr_eur: 245000,
            mode: 'hybrid',
          }}
          isAnalyzing={false}
          onAnalyze={vi.fn()}
          onStartTour={vi.fn()}
          onOpenMobileNav={vi.fn()}
        />
      </I18nProvider>,
    );

    expect(document.documentElement.lang).toBe('fr');
    expect(screen.getByText('03')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Arbitrage RICE × MoSCoW' })).toBeInTheDocument();
    expect(screen.getByText('Kairo PM')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Analyser' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Lancer la visite guidée' })).toBeInTheDocument();
    // Single-line compact TopBar removes redundant KPI pills
    expect(screen.queryByText('ARR menacé')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'EN' }));

    expect(document.documentElement.lang).toBe('en');
    expect(window.localStorage.getItem('pulsepo_locale')).toBe('en');
    expect(screen.getByRole('heading', { name: 'RICE × MoSCoW Prioritization' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Analyze' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start guided tour' })).toBeInTheDocument();
    expect(screen.queryByText('ARR at risk')).not.toBeInTheDocument();
  });

  it('formats currency and urgency per locale and exports INVEST markdown', () => {
    expect(formatEur(135000, 'fr')).toBe('135 k€');
    expect(formatEur(135000, 'en')).toBe('€135k');
    expect(getUrgencyMeta('critical', 'fr').label).toBe('Critique');
    expect(getUrgencyMeta('critical', 'en').label).toBe('Critical');

    const md = storyToMarkdown({
      id: 'US-01',
      feature_id: 'FEAT-01',
      title: 'SSO SAML Okta',
      as_a: 'CISO',
      i_want: 'enable SAML SSO',
      so_that: 'pass SOC2 audit',
      story_points: 8,
      acceptance_criteria: [
        { id: 'AC-1', kind: 'nominal', given: 'Okta', when: 'login', then: 'authenticated' },
      ],
      edge_cases: ['Expired cert'],
      non_functional_requirements: ['< 300ms'],
      source_feedback_ids: ['FB-001'],
      confidence: 0.92,
      abstained: false,
      requires_split: false,
      split_proposals: [],
      markdown_export: '',
      created_at: '2026-12-26T10:00:00Z',
    });
    expect(md).toContain('# SSO SAML Okta');
    expect(md).toContain('`FB-001`');
  });
});
