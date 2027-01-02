import { useCallback, useState } from 'react';
import { pulsepoApi } from './api/pulsepo';
import { BacklogView } from './components/backlog/BacklogView';
import { ErrorPanel, LoadingPanel } from './components/common/EmptyState';
import { ToastStack } from './components/common/Toast';
import { CopilotView } from './components/copilot/CopilotView';
import { DecisionInboxView } from './components/decisions/DecisionInboxView';
import { DeveloperPlaygroundView } from './components/developer/DeveloperPlaygroundView';
import { HomeLanding } from './components/home/HomeLanding';
import { InboxView } from './components/inbox/InboxView';
import { SidebarRail } from './components/layout/SidebarRail';
import { TabNav } from './components/layout/TabNav';
import { TopBar } from './components/layout/TopBar';
import { ConnectorsPanel } from './components/mcp/ConnectorsPanel';
import { StoryStudioView } from './components/stories/StoryStudioView';
import { GuidedTourOverlay } from './components/tour/GuidedTourOverlay';
import { GUIDED_TOUR_STEPS } from './components/tour/tourSteps';
import { useDecisionInbox } from './hooks/useDecisionInbox';
import { useI18n } from './i18n/I18nContext';
import { useWorkspace } from './hooks/useWorkspace';
import type { WorkspaceTab } from './types/domain';

const MODE_SESSION_KEY = 'pulsepo_entered_mode';

function readInitialEnteredMode(): 'demo' | 'live' | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.sessionStorage.getItem(MODE_SESSION_KEY);
    return val === 'demo' || val === 'live' ? val : null;
  } catch {
    return null;
  }
}

export default function App() {
  const { t } = useI18n();
  const ws = useWorkspace();
  const [enteredMode, setEnteredMode] = useState<'demo' | 'live' | null>(readInitialEnteredMode);
  const [busyEntry, setBusyEntry] = useState<'demo' | 'live' | null>(null);
  const [openImportOnEntry, setOpenImportOnEntry] = useState(false);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('decisions');
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [selectedFeatureId, setSelectedFeatureId] = useState<string | null>(null);
  const [highlightedFeedbackId, setHighlightedFeedbackId] = useState<string | null>(null);
  const [tourOpen, setTourOpen] = useState(false);
  const [tourStepIndex, setTourStepIndex] = useState(0);

  const decisions = useDecisionInbox({
    enabled: Boolean(enteredMode),
    onWorkspaceMutated: ws.reload,
    onToast: ws.pushToast,
  });

  function persistEnteredMode(mode: 'demo' | 'live' | null) {
    setEnteredMode(mode);
    if (!mode) setTourOpen(false);
    try {
      if (mode) window.sessionStorage.setItem(MODE_SESSION_KEY, mode);
      else window.sessionStorage.removeItem(MODE_SESSION_KEY);
    } catch {
      // Ignore storage access restrictions
    }
  }

  async function handleEnterDemo(startTour = false) {
    setBusyEntry('demo');
    try {
      if (ws.workspace?.workspace_mode === 'live' || (ws.workspace?.feedbacks.length ?? 0) === 0) {
        await pulsepoApi.resetDemo();
        ws.reload();
      }
      setOpenImportOnEntry(false);
      setSelectedFeatureId(null);
      setHighlightedFeedbackId(null);
      setActiveTab('decisions');
      persistEnteredMode('demo');
      decisions.reload();
      if (startTour) {
        setTourStepIndex(0);
        setTourOpen(true);
      }
    } catch (err) {
      ws.pushToast('danger', t('Impossible de charger la démo', 'Unable to load demo'), err instanceof Error ? err.message : undefined);
    } finally {
      setBusyEntry(null);
    }
  }

  const handleStartTour = useCallback(() => {
    setTourStepIndex(0);
    setActiveTab(GUIDED_TOUR_STEPS[0].tab);
    setTourOpen(true);
  }, []);

  const handleTourStepChange = useCallback((nextIndex: number) => {
    const clamped = Math.min(Math.max(0, nextIndex), GUIDED_TOUR_STEPS.length - 1);
    setTourStepIndex(clamped);
    setActiveTab(GUIDED_TOUR_STEPS[clamped].tab);
  }, []);

  const handleCloseTour = useCallback(() => {
    setTourOpen(false);
  }, []);

  async function handleEnterLive(productName: string, sprintCapacity: number, openImport: boolean) {
    setBusyEntry('live');
    try {
      await pulsepoApi.startBlankWorkspace({
        product_name: productName,
        sprint_capacity: sprintCapacity,
      });
      ws.reload();
      setOpenImportOnEntry(openImport);
      setSelectedFeatureId(null);
      setHighlightedFeedbackId(null);
      setActiveTab(openImport ? 'inbox' : 'decisions');
      persistEnteredMode('live');
      decisions.reload();
      ws.pushToast(
        'success',
        t(`Espace « ${productName} » prêt`, `Workspace "${productName}" ready`),
        t(
          'Ajoutez vos premiers retours clients ou importez un fichier CSV/JSON.',
          'Add your first customer feedback or import a CSV/JSON file.',
        ),
      );
    } catch (err) {
      ws.pushToast('danger', t('Création impossible', 'Setup failed'), err instanceof Error ? err.message : undefined);
    } finally {
      setBusyEntry(null);
    }
  }

  function jumpToFeedback(feedbackId: string) {
    setActiveTab('inbox');
    setHighlightedFeedbackId(feedbackId);
    window.requestAnimationFrame(() => {
      const target = document.getElementById(`feedback-${feedbackId}`);
      target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  function jumpToFeature(featureId: string) {
    setSelectedFeatureId(featureId);
    setActiveTab('backlog');
  }

  function openStoryStudio(featureId: string) {
    setSelectedFeatureId(featureId);
    setActiveTab('stories');
    const alreadyExists = ws.workspace?.stories.some((s) => s.feature_id === featureId);
    if (!alreadyExists && !ws.isGeneratingStory) {
      void ws.handleGenerateStory(featureId, 'hybrid');
    }
  }

  function handleOpenImportFromDecisions() {
    setOpenImportOnEntry(true);
    setActiveTab('inbox');
  }

  async function handleAnalyzeAndSync() {
    await ws.handleAnalyze();
    decisions.reload();
  }

  async function handleCreateFeedbackAndSync(
    payload: Parameters<typeof ws.handleCreateFeedback>[0],
  ) {
    const res = await ws.handleCreateFeedback(payload);
    decisions.reload();
    return res;
  }

  async function handleImportedFileAndSync(
    result: Parameters<typeof ws.handleImportedFile>[0],
  ) {
    await ws.handleImportedFile(result);
    decisions.reload();
  }

  function handlePmFeedbackSaved() {
    ws.pushToast(
      'success',
      t('Retour enregistré', 'Feedback saved'),
      t(
        'Merci — vos retours affinent les prochaines recommandations.',
        'Thanks — your feedback refines upcoming recommendations.',
      ),
    );
  }

  if (!enteredMode) {
    return (
      <>
        <HomeLanding
          busyMode={busyEntry}
          onEnterDemo={handleEnterDemo}
          onEnterLive={handleEnterLive}
        />
        <ToastStack toasts={ws.toasts} onDismiss={ws.dismissToast} />
      </>
    );
  }

  const data = ws.workspace;
  const workspaceMode = data?.workspace_mode ?? enteredMode;
  const pendingDecisionsCount =
    decisions.inbox?.decisions.filter((d) => d.status === 'pending').length ?? 0;
  const counts = {
    decisions: pendingDecisionsCount,
    feedbacks: data?.feedbacks.length ?? 0,
    features: data?.features.length ?? 0,
    stories: data?.stories.length ?? 0,
    pendingProposals: data?.pending_memory_proposals.length ?? 0,
  };

  return (
    <div className="flex min-h-screen bg-[#FFFCF9] text-[#1A1A1A]">
      <SidebarRail
        productName={data?.product_name ?? 'Kairo PM'}
        workspaceMode={workspaceMode}
        activeTab={activeTab}
        collapsed={railCollapsed}
        mobileOpen={mobileNavOpen}
        isResetting={ws.isResetting}
        counts={counts}
        onSelectTab={setActiveTab}
        onReturnHome={() => persistEnteredMode(null)}
        onResetDemo={() => {
          setSelectedFeatureId(null);
          setHighlightedFeedbackId(null);
          void ws.handleResetDemo().then(() => decisions.reload());
        }}
        onToggleCollapse={() => setRailCollapsed((prev) => !prev)}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          activeTab={activeTab}
          productName={data?.product_name ?? 'Kairo PM'}
          isAnalyzing={ws.isAnalyzing}
          onAnalyze={() => void handleAnalyzeAndSync()}
          onStartTour={handleStartTour}
          onOpenMobileNav={() => setMobileNavOpen(true)}
        />

        <div className="lg:hidden">
          <TabNav activeTab={activeTab} onSelect={setActiveTab} counts={counts} />
        </div>

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6">
          {ws.loading ? (
            <LoadingPanel />
          ) : ws.error || !data ? (
            <ErrorPanel
              detail={
                ws.error ??
                t(
                  'Impossible de charger l’espace produit pour le moment. Réessayez dans un instant.',
                  'Unable to load the product workspace right now. Please try again shortly.',
                )
              }
              onRetry={ws.reload}
            />
          ) : (
            <>
              {activeTab === 'decisions' && (
                <DecisionInboxView
                  inbox={decisions.inbox}
                  loading={decisions.loading}
                  error={decisions.error}
                  actingId={decisions.actingId}
                  simulating={decisions.simulating}
                  lastSimulation={decisions.lastSimulation}
                  totalFeedbacks={data.summary.total_feedbacks}
                  atRiskArrEur={data.summary.at_risk_arr_eur}
                  workspaceMode={workspaceMode}
                  onRetry={decisions.reload}
                  onActDecision={decisions.actOnDecision}
                  onSimulateIncoming={decisions.simulateIncoming}
                  onOpenDevilsAdvocate={jumpToFeature}
                  onOpenStoryStudio={openStoryStudio}
                  onOpenImport={handleOpenImportFromDecisions}
                  onJumpToFeedback={jumpToFeedback}
                  onJumpToEvidence={() => setActiveTab('inbox')}
                />
              )}

              {activeTab === 'inbox' && (
                <InboxView
                  key={workspaceMode}
                  feedbacks={data.feedbacks}
                  features={data.features}
                  trends={data.trends}
                  conflicts={data.conflicts}
                  highlightedFeedbackId={highlightedFeedbackId}
                  initialImportOpen={openImportOnEntry}
                  onConsumeInitialImport={() => setOpenImportOnEntry(false)}
                  onCreateFeedback={handleCreateFeedbackAndSync}
                  onImportedFile={handleImportedFileAndSync}
                  onReleaseQuarantine={ws.handleReleaseQuarantine}
                  onSelectFeature={jumpToFeature}
                  onHighlightFeedback={jumpToFeedback}
                />
              )}

              {activeTab === 'backlog' && (
                <BacklogView
                  features={data.features}
                  feedbacks={data.feedbacks}
                  stories={data.stories}
                  selectedFeatureId={selectedFeatureId}
                  activePreset={ws.activePreset}
                  activeFramework={ws.activeFramework}
                  weights={ws.weights}
                  isPrioritizing={ws.isPrioritizing}
                  explanationSummary={ws.priorityExplanation}
                  recommendedSprintIds={ws.recommendedSprintIds}
                  recommendedSprintPoints={ws.recommendedSprintPoints}
                  sprintCapacity={ws.sprintCapacity ?? data.sprint_capacity ?? 24}
                  onSelectFeature={setSelectedFeatureId}
                  onSelectPreset={ws.handleSelectPreset}
                  onSelectFramework={ws.handleSelectFramework}
                  onApplyWeights={ws.handleApplyWeights}
                  onJumpToFeedback={jumpToFeedback}
                  onOpenStoryStudio={openStoryStudio}
                />
              )}

              {activeTab === 'stories' && (
                <StoryStudioView
                  features={data.features}
                  feedbacks={data.feedbacks}
                  stories={data.stories}
                  selectedFeatureId={selectedFeatureId}
                  latestGeneration={ws.latestGeneration}
                  isGenerating={ws.isGeneratingStory}
                  onSelectFeature={setSelectedFeatureId}
                  onGenerateStory={ws.handleGenerateStory}
                  onJumpToFeedback={jumpToFeedback}
                  onCopiedMarkdown={() =>
                    ws.pushToast(
                      'success',
                      t('Markdown copié', 'Markdown copied'),
                      t('Prêt à être collé dans Jira ou Linear.', 'Ready to paste into Jira or Linear.'),
                    )
                  }
                  onDraftExported={(target, storyId, qaCount) =>
                    ws.pushToast(
                      'success',
                      t(
                        `Brouillon ${target === 'jira' ? 'Jira' : 'Linear'} prêt`,
                        `${target === 'jira' ? 'Jira' : 'Linear'} draft ready`,
                      ),
                      t(
                        `${storyId} avec ${qaCount} scénarios QA — prêt à relire avant publication.`,
                        `${storyId} with ${qaCount} QA scenarios — ready to review before publishing.`,
                      ),
                    )
                  }
                  onHarnessSignal={handlePmFeedbackSaved}
                />
              )}

              {activeTab === 'copilot' && (
                <CopilotView
                  memory={data.memory}
                  pendingProposals={data.pending_memory_proposals}
                  onAskAgent={ws.handleAskAgent}
                  onDecideProposal={ws.handleDecideProposal}
                  onCreateMemory={ws.handleCreateMemory}
                  onDeleteMemory={ws.handleDeleteMemory}
                  onJumpToFeedback={jumpToFeedback}
                  onJumpToFeature={jumpToFeature}
                  onHarnessSignal={handlePmFeedbackSaved}
                />
              )}

              {activeTab === 'integrations' && (
                <ConnectorsPanel
                  features={data.features}
                  onMutatedWorkspace={() => {
                    ws.reload();
                    decisions.reload();
                  }}
                />
              )}

              {activeTab === 'developer' && <DeveloperPlaygroundView />}
            </>
          )}
        </main>
      </div>

      <GuidedTourOverlay
        open={tourOpen}
        stepIndex={tourStepIndex}
        onStepChange={handleTourStepChange}
        onClose={handleCloseTour}
      />

      <ToastStack toasts={ws.toasts} onDismiss={ws.dismissToast} />
    </div>
  );
}
