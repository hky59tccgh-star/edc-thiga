import { useCallback, useEffect, useState } from 'react';
import { pulsepoApi } from '../api/pulsepo';
import type { ToastMessage } from '../components/common/Toast';
import { useI18n } from '../i18n/I18nContext';
import type {
  AskAgentResponse,
  BenchmarksResponse,
  CreateFeedbackRequest,
  CreateFeedbackResponse,
  CreateMemoryRequest,
  GenerateStoryResponse,
  HealthResponse,
  ImportFileResponse,
  StrategyWeights,
} from '../types/api';
import type {
  MemoryScope,
  PipelineTrace,
  PrioritizationFramework,
  RuntimeMode,
  StrategyPreset,
  WorkspaceData,
} from '../types/domain';
import { STRATEGY_PRESETS } from '../utils/ui';

export function useWorkspace() {
  const { t } = useI18n();
  const [workspace, setWorkspace] = useState<WorkspaceData | null>(null);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [benchmarks, setBenchmarks] = useState<BenchmarksResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loadingBenchmarks, setLoadingBenchmarks] = useState(false);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [isPrioritizing, setIsPrioritizing] = useState(false);
  const [isGeneratingStory, setIsGeneratingStory] = useState(false);

  const [activePreset, setActivePreset] = useState<StrategyPreset>('balanced');
  const [activeFramework, setActiveFramework] =
    useState<PrioritizationFramework>('composite');
  const [weights, setWeights] = useState<StrategyWeights>(STRATEGY_PRESETS[0].weights);
  const [priorityExplanation, setPriorityExplanation] = useState<string | null>(null);
  const [recommendedSprintIds, setRecommendedSprintIds] = useState<string[]>([]);
  const [recommendedSprintPoints, setRecommendedSprintPoints] = useState<number | null>(null);
  const [sprintCapacity, setSprintCapacity] = useState<number | null>(null);
  const [priorityTrace, setPriorityTrace] = useState<PipelineTrace | null>(null);
  const [latestGeneration, setLatestGeneration] = useState<GenerateStoryResponse | null>(null);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback(
    (tone: ToastMessage['tone'], title: string, detail?: string) => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => [...prev.slice(-3), { id, tone, title, detail }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    [],
  );

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const loadAll = useCallback(async (signal?: AbortSignal) => {
    try {
      const [ws, hl, bm] = await Promise.all([
        pulsepoApi.getWorkspace(signal),
        pulsepoApi.getHealth(signal),
        pulsepoApi.getBenchmarks(signal).catch(() => ({
          available: false,
          generated_at: null,
          report: null,
        })),
      ]);
      setError(null);
      setWorkspace(ws);
      setHealth(hl);
      setBenchmarks(bm);
      setActivePreset(ws.active_strategy);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      const message =
        err instanceof Error
          ? err.message
          : 'Impossible de joindre le serveur PulsePO sur /api.';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      pulsepoApi.getWorkspace(controller.signal),
      pulsepoApi.getHealth(controller.signal),
      pulsepoApi.getBenchmarks(controller.signal).catch(() => ({
        available: false,
        generated_at: null,
        report: null,
      })),
    ])
      .then(([ws, hl, bm]) => {
        setError(null);
        setWorkspace(ws);
        setHealth(hl);
        setBenchmarks(bm);
        setActivePreset(ws.active_strategy);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(
          err instanceof Error
            ? err.message
            : 'Impossible de joindre le serveur PulsePO sur /api.',
        );
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, []);

  const refreshWorkspace = useCallback(async () => {
    const [ws, hl] = await Promise.all([
      pulsepoApi.getWorkspace(),
      pulsepoApi.getHealth(),
    ]);
    setWorkspace(ws);
    setHealth(hl);
  }, []);

  const refreshBenchmarks = useCallback(async () => {
    setLoadingBenchmarks(true);
    try {
      const bm = await pulsepoApi.getBenchmarks();
      setBenchmarks(bm);
    } catch (err) {
      pushToast(
        'danger',
        'Erreur chargement benchmarks',
        err instanceof Error ? err.message : undefined,
      );
    } finally {
      setLoadingBenchmarks(false);
    }
  }, [pushToast]);

  const handleCreateFeedback = useCallback(
    async (payload: CreateFeedbackRequest): Promise<CreateFeedbackResponse> => {
      const res = await pulsepoApi.createFeedback(payload);
      await refreshWorkspace();
      const blocked = Boolean(
        res.quarantined || res.feedback.quarantined || res.feedback.is_injection,
      );
      if (blocked) {
        pushToast(
          'warning',
          t(`Message mis de côté (${res.feedback.id})`, `Message set aside (${res.feedback.id})`),
          t('Contenu suspect détecté et exclu du calcul des priorités.', 'Suspicious content detected and excluded from prioritization.'),
        );
      } else {
        pushToast(
          'success',
          t(`Retour ajouté (${res.feedback.id})`, `Feedback added (${res.feedback.id})`),
          t('Classé automatiquement et relié au backlog.', 'Automatically categorized and linked to the backlog.'),
        );
      }
      return res;
    },
    [pushToast, refreshWorkspace, t],
  );

  const handleAnalyze = useCallback(async () => {
    setIsAnalyzing(true);
    try {
      const res = await pulsepoApi.analyzeFeedbacks({});
      await refreshWorkspace();
      const valid = res.valid_count ?? res.analyzed_count ?? 0;
      const blocked = res.quarantined_count ?? res.blocked_injections ?? 0;
      pushToast(
        'success',
        t('Analyse terminée', 'Analysis complete'),
        t(
          `${valid} feedbacks valides · ${blocked} injection(s) isolée(s) · ${res.conflicts.length} conflit(s).`,
          `${valid} valid items · ${blocked} quarantined · ${res.conflicts.length} conflict(s).`,
        ),
      );
    } catch (err) {
      pushToast('danger', t('Échec de l’analyse', 'Analysis failed'), err instanceof Error ? err.message : undefined);
    } finally {
      setIsAnalyzing(false);
    }
  }, [pushToast, refreshWorkspace, t]);

  const handleResetDemo = useCallback(async () => {
    setIsResetting(true);
    try {
      const res = await pulsepoApi.resetDemo();
      setLatestGeneration(null);
      setPriorityExplanation(null);
      setRecommendedSprintIds([]);
      setRecommendedSprintPoints(null);
      setSprintCapacity(null);
      setPriorityTrace(null);
      setActivePreset('balanced');
      setActiveFramework('composite');
      setWeights(STRATEGY_PRESETS[0].weights);
      await refreshWorkspace();
      pushToast(
        'info',
        t('Données de démonstration réinitialisées', 'Demo workspace reset'),
        typeof res.feedback_count === 'number'
          ? t(`${res.feedback_count} feedbacks restaurés.`, `${res.feedback_count} feedbacks restored.`)
          : t('Workspace Kairo PM restauré.', 'Kairo PM workspace restored.'),
      );
    } catch (err) {
      pushToast('danger', t('Échec réinitialisation', 'Reset failed'), err instanceof Error ? err.message : undefined);
    } finally {
      setIsResetting(false);
    }
  }, [pushToast, refreshWorkspace, t]);

  const runPrioritize = useCallback(
    async (preset: StrategyPreset, customWeights?: StrategyWeights) => {
      setIsPrioritizing(true);
      try {
        const res = await pulsepoApi.prioritizeFeatures({
          strategy: preset,
          mode: 'hybrid',
          custom_weights: customWeights,
        });
        setWorkspace((prev) =>
          prev ? { ...prev, active_strategy: preset, features: res.features } : prev,
        );
        const presetMeta = STRATEGY_PRESETS.find((p) => p.id === preset);
        setPriorityExplanation(
          res.explanation_summary ??
            (presetMeta
              ? `${presetMeta.label} — ${presetMeta.subtitle}`
              : null),
        );
        setRecommendedSprintIds(res.recommended_sprint_ids ?? []);
        setRecommendedSprintPoints(res.recommended_sprint_points ?? null);
        setSprintCapacity(res.sprint_capacity ?? null);
        setPriorityTrace(res.trace ?? null);
      } catch (err) {
        pushToast(
          'danger',
          'Échec recalcul priorité',
          err instanceof Error ? err.message : undefined,
        );
      } finally {
        setIsPrioritizing(false);
      }
    },
    [pushToast],
  );

  const handleSelectPreset = useCallback(
    (preset: StrategyPreset) => {
      setActivePreset(preset);
      const found = STRATEGY_PRESETS.find((p) => p.id === preset);
      if (found) setWeights(found.weights);
      void runPrioritize(preset);
    },
    [runPrioritize],
  );

  const handleSelectFramework = useCallback((framework: PrioritizationFramework) => {
    setActiveFramework(framework);
  }, []);

  const handleApplyWeights = useCallback(
    (nextWeights: StrategyWeights) => {
      setWeights(nextWeights);
      void runPrioritize(activePreset, nextWeights);
      pushToast('success', 'Pondérations personnalisées appliquées');
    },
    [activePreset, pushToast, runPrioritize],
  );

  const handleGenerateStory = useCallback(
    async (featureId: string, mode: RuntimeMode) => {
      setIsGeneratingStory(true);
      try {
        const res = await pulsepoApi.generateStory({
          feature_id: featureId,
          mode,
          include_edge_cases: true,
        });
        setLatestGeneration(res);
        await refreshWorkspace();
        const passed =
          res.invariant_report.total_passed ??
          res.invariant_report.checks.filter((c) => c.passed).length;
        const total =
          res.invariant_report.total_checks ?? res.invariant_report.checks.length;
        pushToast(
          res.invariant_report.passed ? 'success' : 'warning',
          t(`User Story prête (${res.story.id})`, `User Story ready (${res.story.id})`),
          t(`Contrôle qualité : ${passed}/${total} critères validés.`, `Quality check: ${passed}/${total} checks passed.`),
        );
      } catch (err) {
        pushToast('danger', t('Erreur génération User Story', 'User Story generation failed'), err instanceof Error ? err.message : undefined);
      } finally {
        setIsGeneratingStory(false);
      }
    },
    [pushToast, refreshWorkspace, t],
  );

  const handleAskAgent = useCallback(
    async (
      question: string,
      segmentFilter?: MemoryScope,
      mode?: RuntimeMode,
    ): Promise<AskAgentResponse> => {
      const res = await pulsepoApi.askAgent({
        question,
        segment_filter: segmentFilter,
        mode,
      });
      if (res.memory_proposal) {
        await refreshWorkspace();
        pushToast(
          'warning',
          t('Nouvelle règle produit à confirmer', 'New product rule to confirm'),
          t('Validez cette règle avant qu’elle ne s’applique au backlog.', 'Approve this rule before it applies to the backlog.'),
        );
      }
      return res;
    },
    [pushToast, refreshWorkspace, t],
  );

  const handleDecideProposal = useCallback(
    async (proposalId: string, decision: 'accept' | 'reject') => {
      try {
        await pulsepoApi.decideMemoryProposal(proposalId, { decision });
        await refreshWorkspace();
        pushToast(
          decision === 'accept' ? 'success' : 'info',
          decision === 'accept' ? 'Mémoire produit mise à jour' : 'Proposition rejetée',
          decision === 'accept'
            ? t('Règle enregistrée et prise en compte dans les priorités.', 'Rule saved and applied to prioritization.')
            : t('Aucune modification enregistrée.', 'No change saved.'),
        );
      } catch (err) {
        pushToast(
          'danger',
          'Erreur validation mémoire',
          err instanceof Error ? err.message : undefined,
        );
      }
    },
    [pushToast, refreshWorkspace, t],
  );

  const handleCreateMemory = useCallback(
    async (payload: CreateMemoryRequest) => {
      try {
        await pulsepoApi.createMemory(payload);
        await refreshWorkspace();
        pushToast('success', 'Contrainte ajoutée à la mémoire', payload.title);
      } catch (err) {
        pushToast(
          'danger',
          'Erreur ajout contrainte',
          err instanceof Error ? err.message : undefined,
        );
      }
    },
    [pushToast, refreshWorkspace],
  );

  const handleDeleteMemory = useCallback(
    async (constraintId: string) => {
      try {
        await pulsepoApi.deleteMemory(constraintId);
        await refreshWorkspace();
        pushToast('info', t('Règle archivée', 'Rule archived'));
      } catch (err) {
        pushToast(
          'danger',
          'Erreur suppression contrainte',
          err instanceof Error ? err.message : undefined,
        );
      }
    },
    [pushToast, refreshWorkspace, t],
  );

  const handleImportedFile = useCallback(
    async (result: ImportFileResponse) => {
      await refreshWorkspace();
      pushToast(
        result.quarantined_count > 0 ? 'warning' : 'success',
        `Import ${result.source_detected} terminé (${result.imported_count} signaux)`,
        `${result.valid_count} valides · ${result.quarantined_count} à vérifier · ${result.matched_feature_ids.length} sujet(s) lié(s).`,
      );
    },
    [pushToast, refreshWorkspace],
  );

  const handleReleaseQuarantine = useCallback(
    async (feedbackId: string) => {
      try {
        const res = await pulsepoApi.releaseQuarantine(feedbackId);
        await refreshWorkspace();
        if (res.released) {
          pushToast(
            'success',
            `Retour approuvé (${res.feedback_id})`,
            'Ce retour est désormais pris en compte dans le backlog.',
          );
        }
      } catch (err) {
        pushToast(
          'danger',
          'Erreur levée de quarantaine',
          err instanceof Error ? err.message : undefined,
        );
      }
    },
    [pushToast, refreshWorkspace],
  );

  return {
    workspace,
    health,
    benchmarks,
    loading,
    error,
    loadingBenchmarks,
    isAnalyzing,
    isResetting,
    isPrioritizing,
    isGeneratingStory,
    activePreset,
    activeFramework,
    weights,
    priorityExplanation,
    recommendedSprintIds,
    recommendedSprintPoints,
    sprintCapacity,
    priorityTrace,
    latestGeneration,
    toasts,
    pushToast,
    dismissToast,
    reload: () => {
      setError(null);
      setLoading(true);
      void loadAll();
    },
    refreshBenchmarks,
    handleCreateFeedback,
    handleImportedFile,
    handleReleaseQuarantine,
    handleAnalyze,
    handleResetDemo,
    handleSelectPreset,
    handleSelectFramework,
    handleApplyWeights,
    handleGenerateStory,
    handleAskAgent,
    handleDecideProposal,
    handleCreateMemory,
    handleDeleteMemory,
  };
}
