import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { HomeLanding } from '../components/home/HomeLanding';
import { GuidedTourOverlay } from '../components/tour/GuidedTourOverlay';
import { GUIDED_TOUR_STEPS } from '../components/tour/tourSteps';
import { I18nProvider } from '../i18n/I18nContext';
import type { WorkspaceTab } from '../types/domain';

function TourHarness({ onTabChange }: { onTabChange: (tab: WorkspaceTab) => void }) {
  const [open, setOpen] = useState(true);
  const [stepIndex, setStepIndex] = useState(0);

  return (
    <I18nProvider>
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
  it('navigates all 8 steps, switches tabs, applies Sparkles only on AI steps, and translates FR <-> EN live', () => {
    window.localStorage.setItem('pulsepo_locale', 'fr');
    const onTabChange = vi.fn();
    render(<TourHarness onTabChange={onTabChange} />);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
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

    // Keyboard navigation: ArrowLeft returns to Step 2, Escape closes overlay
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(screen.getByText('Boîte de décisions & Interrupt Budget')).toBeInTheDocument();

    // Jump straight to final step (Step 8: MCP Playground) via clickable dot
    const lastDot = screen.getByRole('button', { name: /Étape 8:/i });
    fireEvent.click(lastDot);
    expect(onTabChange).toHaveBeenLastCalledWith('developer');
    expect(screen.getByText('Developer Playground MCP (10 outils live)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Terminer/i })).toBeInTheDocument();

    // Escape closes cleanly
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('launches demo directly into the guided tour from HomeLanding in both FR and EN', () => {
    window.localStorage.setItem('pulsepo_locale', 'fr');
    const onEnterDemo = vi.fn().mockResolvedValue(undefined);
    const onEnterLive = vi.fn().mockResolvedValue(undefined);

    render(
      <I18nProvider>
        <HomeLanding busyMode={null} onEnterDemo={onEnterDemo} onEnterLive={onEnterLive} />
      </I18nProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Visite guidée \(8 étapes\)/i }));
    expect(onEnterDemo).toHaveBeenCalledWith(true);

    fireEvent.click(screen.getByRole('button', { name: 'EN' }));
    fireEvent.click(screen.getByRole('button', { name: /Guided tour \(8 steps\)/i }));
    expect(onEnterDemo).toHaveBeenCalledTimes(2);
    expect(onEnterDemo).toHaveBeenLastCalledWith(true);
  });
});
