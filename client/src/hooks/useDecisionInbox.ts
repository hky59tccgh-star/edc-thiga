import { useCallback, useEffect, useState } from 'react';
import {
  pulsepoV2Api,
  type ActDecisionRequest,
  type DecisionInboxResponse,
  type IncomingSignalScenario,
  type SimulateIncomingResponse,
} from '../api/v2';

export interface UseDecisionInboxOptions {
  enabled?: boolean;
  onWorkspaceMutated?: () => void;
  onToast?: (tone: 'success' | 'warning' | 'danger' | 'info', title: string, detail?: string) => void;
}

export function useDecisionInbox({
  enabled = true,
  onWorkspaceMutated,
  onToast,
}: UseDecisionInboxOptions = {}) {
  const [inbox, setInbox] = useState<DecisionInboxResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);
  const [simulating, setSimulating] = useState(false);
  const [lastSimulation, setLastSimulation] = useState<SimulateIncomingResponse | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [settledTick, setSettledTick] = useState(-1);

  const loading = enabled && settledTick !== refreshTick;

  const reload = useCallback(() => {
    setRefreshTick((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();

    pulsepoV2Api
      .getDecisionInbox(controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setInbox(res);
          setError(null);
          setSettledTick(refreshTick);
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : 'Impossible de charger la boîte de décisions.');
        setSettledTick(refreshTick);
      });

    return () => controller.abort();
  }, [enabled, refreshTick]);

  const actOnDecision = useCallback(
    async (decisionId: string, payload: ActDecisionRequest) => {
      setActingId(decisionId);
      try {
        const res = await pulsepoV2Api.actOnDecision(decisionId, payload);
        setInbox(res.inbox);
        if (payload.action === 'approve') {
          onWorkspaceMutated?.();
          onToast?.('success', 'Décision validée', 'L’arbitrage a été appliqué au backlog.');
        } else if (payload.action === 'defer') {
          onToast?.('info', 'Décision reportée', 'Cette proposition reviendra au prochain digest.');
        } else {
          onToast?.('info', 'Décision écartée', 'Votre choix ajuste la sensibilité des prochaines alertes.');
        }
        return res;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Action impossible.';
        onToast?.('danger', 'Échec de l’arbitrage', msg);
        throw err;
      } finally {
        setActingId(null);
      }
    },
    [onToast, onWorkspaceMutated],
  );

  const simulateIncoming = useCallback(
    async (scenario: IncomingSignalScenario = 'enterprise_churn') => {
      setSimulating(true);
      try {
        const res = await pulsepoV2Api.simulateIncoming({ scenario });
        setInbox(res.inbox);
        setLastSimulation(res);
        onWorkspaceMutated?.();
        onToast?.(
          'warning',
          scenario === 'enterprise_churn'
            ? 'Nouveau signal client critique reçu'
            : 'Doublon sémantique détecté et regroupé',
          res.feedback?.company
            ? `${res.feedback.company} · analysé et relié au backlog.`
            : 'Signal analysé et relié au backlog.',
        );
        return res;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Simulation impossible.';
        onToast?.('danger', 'Simulation échouée', msg);
        throw err;
      } finally {
        setSimulating(false);
      }
    },
    [onToast, onWorkspaceMutated],
  );

  return {
    inbox,
    loading,
    error,
    actingId,
    simulating,
    lastSimulation,
    reload,
    actOnDecision,
    simulateIncoming,
  };
}
