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
      <div data-tour="sidebar-nav" />
      <div data-tour="decision-inbox-header" />
      <div data-tour="inbox-smart-filters" />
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

describe('GuidedTourOverlay (FR/EN interactive product tutorial)', () => {
  it('navigates all 8 steps, switches tabs, applies Sparkles strictly on AI steps, and translates FR <-> EN live', async () => {
    window.localStorage.setItem('pulsepo_locale', 'fr');
    const onTabChange = vi.fn();
    render(<TourHarness onTabChange={onTabChange} />);

    const trigger = screen.getByRole('button', { name: 'Trigger Tour' });
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();
    await waitFor(() => expect(dialog).toHaveFocus());
    expect(screen.getByText('Bienvenue dans PulsePO (Kairo PM)')).toBeInTheDocument();
    expect(screen.queryByTestId('tour-ai-badge')).not.toBeInTheDocument();

    // Switch to English inside the tour header
    fireEvent.click(screen.getByRole('button', { name: 'EN' }));
    expect(screen.getByText('Welcome to PulsePO (Kairo PM)')).toBeInTheDocument();

    // Step 1 -> Step 2 (Decision Inbox, deterministic)
    fireEvent.click(screen.getByRole('button', { name: /Next/i }));
    expect(onTabChange).toHaveBeenLastCalledWith('decisions');
    expect(screen.getByText('Proactive Decision Inbox & Interrupt Budget')).toBeInTheDocument();
    expect(screen.queryByTestId('tour-ai-badge')).not.toBeInTheDocument();

    // Step 2 -> Step 3 (Evidence Thread + AI Smart Filters, AI-assisted -> Sparkles badge shown)
    fireEvent.click(screen.getByRole('button', { name: /Next/i }));
    expect(onTabChange).toHaveBeenLastCalledWith('inbox');
    expect(screen.getByTestId('tour-ai-badge')).toHaveTextContent('AI-Assisted');

    // Switch back to French live on Step 3
    fireEvent.click(screen.getByRole('button', { name: 'FR' }));
    expect(screen.getByText('Fil de preuves & Filtres IA (Zod)')).toBeInTheDocument();
    expect(screen.getByTestId('tour-ai-badge')).toHaveTextContent('Assistance IA');

    // Guard: ArrowRight/ArrowLeft inside editable input or with Alt modifier do not hijack tour
    const input = screen.getByLabelText('Test input');
    fireEvent.keyDown(input, { key: 'ArrowRight' });
    expect(screen.getByText('Fil de preuves & Filtres IA (Zod)')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'ArrowLeft', altKey: true });
    expect(screen.getByText('Fil de preuves & Filtres IA (Zod)')).toBeInTheDocument();

    // Keyboard navigation: ArrowLeft returns to Step 2
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(screen.getByText('Boîte de décisions & Interrupt Budget')).toBeInTheDocument();

    // Step 7 (Story Studio) has AI badge, Step 8 (MCP Playground) does not
    fireEvent.click(screen.getByRole('button', { name: /Étape 7:/i }));
    expect(screen.getByTestId('tour-ai-badge')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Étape 8:/i }));
    expect(onTabChange).toHaveBeenLastCalledWith('developer');
    expect(screen.queryByTestId('tour-ai-badge')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Terminer/i })).toBeInTheDocument();

    // Escape closes cleanly and restores focus to trigger
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('launches demo directly into the guided tour from HomeLanding and exposes accessible TopBar button', () => {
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

    fireEvent.click(screen.getByRole('button', { name: /Visite guidée \(8 étapes\)/i }));
    expect(onEnterDemo).toHaveBeenCalledWith(true);

    fireEvent.click(screen.getAllByRole('button', { name: 'EN' })[0]);
    expect(screen.getByRole('button', { name: 'Start guided tour' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Guided tour \(8 steps\)/i }));
    expect(onEnterDemo).toHaveBeenLastCalledWith(true);
  });
});
