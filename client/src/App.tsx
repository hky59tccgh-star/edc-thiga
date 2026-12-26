import { useState } from 'react';
import { BacklogView } from './components/backlog/BacklogView';
import { ErrorPanel, LoadingPanel } from './components/common/EmptyState';
import { ToastStack } from './components/common/Toast';
import { CopilotView } from './components/copilot/CopilotView';
import { BenchmarksView } from './components/evals/BenchmarksView';
import { InboxView } from './components/inbox/InboxView';
import { SidebarRail } from './components/layout/SidebarRail';
import { TabNav } from './components/layout/TabNav';
import { TopBar } from './components/layout/TopBar';
import { McpSurfaceView } from './components/mcp/McpSurfaceView';
import { StoryStudioView } from './components/stories/StoryStudioView';
import { useI18n } from './i18n/I18nContext';
import { useWorkspace } from './hooks/useWorkspace';
import type { HarnessFeedbackResponse } from './types/api';
import type { WorkspaceTab } from './types/domain';

export default function App() {
  const { t } = useI18n();
  const ws = useWorkspace();
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('inbox');
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [selectedFeatureId, setSelectedFeatureId] = useState<string | null>(null);
  const [highlightedFeedbackId, setHighlightedFeedbackId] = useState<string | null>(null);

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
  }

  function handleHarnessSignal(res: HarnessFeedbackResponse) {
    const { total_events, outer_loop_quorum, quorum_ready } = res.summary;
    ws.pushToast(
      quorum_ready ? 'success' : 'info',
      t('Signal HITL Harness enregistré', 'HITL Harness signal recorded'),
      t(
        `Quorum Outer Loop : ${total_events}/${outer_loop_quorum}${quorum_ready ? ' (prêt !)' : ''}.`,
        `Outer Loop Quorum: ${total_events}/${outer_loop_quorum}${quorum_ready ? ' (ready!)' : ''}.`,
      ),
    );
  }

  const data = ws.workspace;
  const counts = {
    feedbacks: data?.feedbacks.length ?? 0,
    features: data?.features.length ?? 0,
    stories: data?.stories.length ?? 0,
    pendingProposals: data?.pending_memory_proposals.length ?? 0,
  };

  return (
    <div className="flex min-h-screen bg-[#F8F7F4] text-[#18181B]">
      <SidebarRail
        productName={data?.product_name ?? 'Kairo PM'}
        activeTab={activeTab}
        collapsed={railCollapsed}
        mobileOpen={mobileNavOpen}
        summary={data?.summary ?? null}
        health={ws.health}
        counts={counts}
        onSelectTab={setActiveTab}
        onToggleCollapse={() => setRailCollapsed((prev) => !prev)}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          activeTab={activeTab}
          productName={data?.product_name ?? 'Kairo PM'}
          summary={data?.summary ?? null}
          isAnalyzing={ws.isAnalyzing}
          isResetting={ws.isResetting}
          onAnalyze={() => void ws.handleAnalyze()}
          onResetDemo={() => void ws.handleResetDemo()}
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
                  'Démarrez le backend FastAPI (`make dev-backend`) sur http://127.0.0.1:8000 puis réessayez.',
                  'Start the FastAPI backend (`make dev-backend`) on http://127.0.0.1:8000 and retry.',
                )
              }
              onRetry={ws.reload}
            />
          ) : (
            <>
              {activeTab === 'inbox' && (
                <InboxView
                  feedbacks={data.feedbacks}
                  features={data.features}
                  trends={data.trends}
                  conflicts={data.conflicts}
                  highlightedFeedbackId={highlightedFeedbackId}
                  onCreateFeedback={ws.handleCreateFeedback}
                  onImportedFile={ws.handleImportedFile}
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
                  sprintCapacity={ws.sprintCapacity}
                  trace={ws.priorityTrace}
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
                      t('Markdown copié dans le presse-papiers', 'Markdown copied to clipboard'),
                      t('Prêt à être collé dans Jira ou Linear.', 'Ready to paste into Jira or Linear.'),
                    )
                  }
                  onDraftExported={(target, storyId, qaCount) =>
                    ws.pushToast(
                      'success',
                      t(
                        `Draft ${target === 'jira' ? 'Jira' : 'Linear'} généré (PO-I09)`,
                        `${target === 'jira' ? 'Jira' : 'Linear'} Draft generated (PO-I09)`,
                      ),
                      t(
                        `${storyId} · TC-01..TC-0${Math.min(qaCount, 9)} inclus · mode dry_run_draft.`,
                        `${storyId} · TC-01..TC-0${Math.min(qaCount, 9)} included · dry_run_draft mode.`,
                      ),
                    )
                  }
                  onHarnessSignal={handleHarnessSignal}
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
                  onHarnessSignal={handleHarnessSignal}
                />
              )}

              {activeTab === 'benchmarks' && (
                <BenchmarksView
                  benchmarks={ws.benchmarks}
                  loading={ws.loadingBenchmarks}
                  onRefresh={() => void ws.refreshBenchmarks()}
                />
              )}

              {activeTab === 'mcp' && <McpSurfaceView onMutatedWorkspace={ws.reload} />}
            </>
          )}
        </main>
      </div>

      <ToastStack toasts={ws.toasts} onDismiss={ws.dismissToast} />
    </div>
  );
}
