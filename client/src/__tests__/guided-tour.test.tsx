import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { HomeLanding } from '../components/home/HomeLanding';
import { TopBar } from '../components/layout/TopBar';
import { GuidedTourOverlay } from '../components/tour/GuidedTourOverlay';
import { GUIDED_TOUR_STEPS } from '../components/tour/tourSteps';
import { I18nProvider } from '../i18n/I18nContext';
import type { WorkspaceTab } from '../types/domain';

function TourHarness({ onTabChange }: { onTabChange: (tab: WorkspaceTab) => void }) {
  const [open, setOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);

  return (
    <I18nProvider>
      <button type="button" onClick={() => setOpen(true)}>
        Trigger Tour
      </button>
      <input aria-label="Test input" />
      <div data-tour="decision-inbox-header" />
      <div data-tour="inbox-smart-filters" />
      <div data-tour="backlog-strategy" />
      <div data-tour="story-studio-header" />
      <GuidedTourOverlay
        open={open}
        stepIndex={stepIndex}
        onStepChange={(idx) => {
          setStepIndex(idx);
          onTabChange(GUIDED_TOUR_STEPS[idx].tab);
        }}
        onClose={() => setOpen(false)}
      />
    </I18nProvider>
  );
}

describe('GuidedTourOverlay (FR/EN 4-step express PO tour)', () => {
  it('navigates all 4 jargon-free steps, switches tabs, applies Sparkles strictly on AI steps, and translates FR <-> EN live', async () => {
    window.localStorage.setItem('pulsepo_locale', 'fr');
    expect(GUIDED_TOUR_STEPS).toHaveLength(4);
    for (const step of GUIDED_TOUR_STEPS) {
      const combined = `${step.title.fr} ${step.description.fr} ${step.tryIt.fr} ${step.title.en} ${step.description.en} ${step.tryIt.en}`;
      expect(combined).not.toMatch(/\b(Zod|EICAR|DSDM|CSV\/DDE|JSON-RPC)\b/i);
    }

    const onTabChange = vi.fn();
    render(<TourHarness onTabChange={onTabChange} />);

    const trigger = screen.getByRole('button', { name: 'Trigger Tour' });
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();
    await waitFor(() => expect(dialog).toHaveFocus());
    expect(screen.getByText('1. Boîte de décisions proactive')).toBeInTheDocument();
    expect(screen.queryByTestId('tour-ai-badge')).not.toBeInTheDocument();

    // Switch to English inside the tour header
    fireEvent.click(screen.getByRole('button', { name: 'EN' }));
    expect(screen.getByText('1. Proactive Decision Inbox')).toBeInTheDocument();

    // Step 1 -> Step 2 (Evidence Thread + AI Smart Filters, AI-assisted -> Sparkles badge shown)
    fireEvent.click(screen.getByRole('button', { name: /Next/i }));
    expect(onTabChange).toHaveBeenLastCalledWith('inbox');
    expect(screen.getByText('2. Evidence Thread & ✨ AI Smart Filters')).toBeInTheDocument();
    expect(screen.getByTestId('tour-ai-badge')).toHaveTextContent('AI-Assisted');

    // Switch back to French live on Step 2
    fireEvent.click(screen.getByRole('button', { name: 'FR' }));
    expect(screen.getByText('2. Fil de preuves & ✨ Filtres IA')).toBeInTheDocument();
    expect(screen.getByTestId('tour-ai-badge')).toHaveTextContent('Assistance IA');

    // Guard: ArrowRight/ArrowLeft inside editable input or with Alt modifier do not hijack tour
    const input = screen.getByLabelText('Test input');
    fireEvent.keyDown(input, { key: 'ArrowRight' });
    expect(screen.getByText('2. Fil de preuves & ✨ Filtres IA')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'ArrowLeft', altKey: true });
    expect(screen.getByText('2. Fil de preuves & ✨ Filtres IA')).toBeInTheDocument();

    // Keyboard navigation: ArrowLeft returns to Step 1
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(screen.getByText('1. Boîte de décisions proactive')).toBeInTheDocument();

    // Step 3 (Backlog Prioritization) is deterministic (no AI badge)
    fireEvent.click(screen.getByRole('button', { name: /Étape 3:/i }));
    expect(onTabChange).toHaveBeenLastCalledWith('backlog');
    expect(screen.getByText('3. Arbitrage RICE × MoSCoW (≤ 60 %)')).toBeInTheDocument();
    expect(screen.queryByTestId('tour-ai-badge')).not.toBeInTheDocument();

    // Step 4 (Story Studio & DoR) is AI-assisted and displays final "Terminer" CTA
    fireEvent.click(screen.getByRole('button', { name: /Étape 4:/i }));
    expect(onTabChange).toHaveBeenLastCalledWith('stories');
    expect(screen.getByText('4. Studio User Story & DoR')).toBeInTheDocument();
    expect(screen.getByTestId('tour-ai-badge')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Terminer/i })).toBeInTheDocument();

    // Escape closes cleanly and restores focus to trigger
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('launches demo directly into the 4-step guided tour from HomeLanding and exposes accessible TopBar button', () => {
    window.localStorage.setItem('pulsepo_locale', 'fr');
    const onEnterDemo = vi.fn().mockResolvedValue(undefined);
    const onEnterLive = vi.fn().mockResolvedValue(undefined);
    const onStartTour = vi.fn();

    render(
      <I18nProvider>
        <TopBar
          activeTab="decisions"
          productName="Kairo PM"
          summary={null}
          isAnalyzing={false}
          onAnalyze={vi.fn()}
          onStartTour={onStartTour}
          onOpenMobileNav={vi.fn()}
        />
        <HomeLanding busyMode={null} onEnterDemo={onEnterDemo} onEnterLive={onEnterLive} />
      </I18nProvider>,
    );

    const topBarTourBtn = screen.getByRole('button', { name: 'Lancer la visite guidée' });
    fireEvent.click(topBarTourBtn);
    expect(onStartTour).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Visite guidée \(4 étapes\)/i }));
    expect(onEnterDemo).toHaveBeenCalledWith(true);

    fireEvent.click(screen.getAllByRole('button', { name: 'EN' })[0]);
    expect(screen.getByRole('button', { name: 'Start guided tour' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Guided tour \(4 steps\)/i }));
    expect(onEnterDemo).toHaveBeenLastCalledWith(true);
  });
});
