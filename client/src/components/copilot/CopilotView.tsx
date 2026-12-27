import { useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Bot,
  Send,
  Sparkles,
  User,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { MODE_I18N } from '../../i18n/messages';
import type {
  AskAgentResponse,
  CreateMemoryRequest,
  HarnessFeedbackResponse,
} from '../../types/api';
import type {
  MemoryConstraint,
  MemoryProposal,
  MemoryScope,
  RuntimeMode,
} from '../../types/domain';
import { getTraceTier, normalizeRatio } from '../../utils/format';
import { ConfidencePill, RoutingTierPill, TraceBar } from '../common/Badges';
import { HarnessFeedbackBar } from '../common/HarnessFeedbackBar';
import { MemoryProposalCard } from './MemoryProposalCard';
import { MemorySidebar } from './MemorySidebar';

interface ChatTurn {
  id: number;
  question: string;
  response: AskAgentResponse;
}

interface CopilotViewProps {
  memory: MemoryConstraint[];
  pendingProposals: MemoryProposal[];
  onAskAgent: (
    question: string,
    segmentFilter?: MemoryScope,
    mode?: RuntimeMode,
  ) => Promise<AskAgentResponse>;
  onDecideProposal: (proposalId: string, decision: 'accept' | 'reject') => Promise<void>;
  onCreateMemory: (payload: CreateMemoryRequest) => Promise<void>;
  onDeleteMemory: (constraintId: string) => Promise<void>;
  onJumpToFeedback: (feedbackId: string) => void;
  onJumpToFeature: (featureId: string) => void;
  onHarnessSignal?: (response: HarnessFeedbackResponse) => void;
}

const STARTER_PROMPTS = {
  fr: [
    'Que risquons-nous de perdre en ARR Enterprise si on reporte le SSO ?',
    'Quelles contradictions existent entre Enterprise et SMB ?',
    'Ce trimestre notre priorité absolue est la rétention Enterprise >50k€',
  ],
  en: [
    'How much Enterprise ARR do we risk losing if we delay SSO?',
    'What contradictions exist between Enterprise and SMB segments?',
    'This quarter our top priority is Enterprise retention above €50k ARR',
  ],
};

export function CopilotView({
  memory,
  pendingProposals,
  onAskAgent,
  onDecideProposal,
  onCreateMemory,
  onDeleteMemory,
  onJumpToFeedback,
  onJumpToFeature,
  onHarnessSignal,
}: CopilotViewProps) {
  const { locale, t } = useI18n();
  const [question, setQuestion] = useState('');
  const [segmentContext, setSegmentContext] = useState<MemoryScope | ''>('');
  const [mode, setMode] = useState<RuntimeMode>('hybrid');
  const [asking, setAsking] = useState(false);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [busyProposalId, setBusyProposalId] = useState<string | null>(null);
  const [decidedMap, setDecidedMap] = useState<Record<string, 'accepted' | 'rejected'>>({});

  async function submitQuestion(text: string) {
    const trimmed = text.trim();
    if (!trimmed || asking) return;
    setAsking(true);
    setQuestion('');
    try {
      const response = await onAskAgent(
        trimmed,
        segmentContext || undefined,
        mode,
      );
      setTurns((prev) => [...prev, { id: Date.now(), question: trimmed, response }]);
    } finally {
      setAsking(false);
    }
  }

  async function handleProposalDecision(proposalId: string, decision: 'accept' | 'reject') {
    setBusyProposalId(proposalId);
    try {
      await onDecideProposal(proposalId, decision);
      setDecidedMap((prev) => ({
        ...prev,
        [proposalId]: decision === 'accept' ? 'accepted' : 'rejected',
      }));
    } finally {
      setBusyProposalId(null);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <div className="flex flex-col gap-4 lg:col-span-8">
        <section className="po-card space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#C50041]/10 text-[#C50041]">
                <Bot className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-xs font-semibold text-[#1A1A1A]">
                  {t(
                    'Copilote Product Owner · Citations tracées & Abstention honnête',
                    'Product Owner Copilot · Traced Citations & Honest Abstention',
                  )}
                </h2>
                <p className="text-[11px] text-[#737373]">
                  {t(
                    'Interrogez vos feedbacks, l’ARR à risque, les conflits segments ou déclarez une priorité stratégique',
                    'Query feedback, ARR at risk, segment conflicts, or declare a strategic priority',
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={segmentContext}
                onChange={(e) => setSegmentContext(e.target.value as MemoryScope | '')}
                aria-label={t('Filtre de segment', 'Segment filter')}
                className="rounded-lg border border-[#E8E1DA] bg-[#FFFCF9] px-2.5 py-1 text-xs text-[#1A1A1A] focus:border-[#C50041] focus:outline-none"
              >
                <option value="">{t('Tous segments', 'All segments')}</option>
                <option value="enterprise">Focus Enterprise</option>
                <option value="mid_market">Focus Mid-Market</option>
                <option value="smb">Focus SMB</option>
              </select>

              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as RuntimeMode)}
                aria-label={t('Mode d’inférence', 'Inference mode')}
                className="rounded-lg border border-[#E8E1DA] bg-[#FFFCF9] px-2.5 py-1 text-xs text-[#1A1A1A] focus:border-[#C50041] focus:outline-none"
              >
                {(['hybrid', 'ollama', 'openrouter', 'offline'] as RuntimeMode[]).map((m) => (
                  <option key={m} value={m}>
                    {MODE_I18N[locale][m]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {STARTER_PROMPTS[locale].map((prompt, idx) => (
              <button
                key={idx}
                type="button"
                disabled={asking}
                onClick={() => void submitQuestion(prompt)}
                className="group flex flex-col justify-between rounded-xl border border-[#E8E1DA] bg-[#FFFCF9]/80 p-3 text-left transition hover:border-[#C50041]/40 hover:bg-white disabled:opacity-50"
              >
                <span className="font-mono text-[10px] font-semibold uppercase text-[#C50041]">
                  {idx === 2
                    ? t('Test PO-I09 · Mémoire', 'PO-I09 Test · Memory')
                    : `${t('Question PO', 'PO Question')} #${idx + 1}`}
                </span>
                <p className="mt-1 text-xs font-medium leading-snug text-[#1A1A1A] group-hover:text-[#C50041]">
                  “{prompt}”
                </p>
              </button>
            ))}
          </div>
        </section>

        <section className="space-y-3">
          {turns.length === 0 && !asking && (
            <div className="po-card flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
              <Sparkles className="h-5 w-5 text-[#C50041]" />
              <p className="text-xs font-semibold text-[#1A1A1A]">
                {t('Prêt pour vos questions d’arbitrage produit', 'Ready for your product trade-off questions')}
              </p>
              <p className="max-w-md text-[11px] text-[#737373]">
                {t(
                  'Cliquez sur une suggestion ci-dessus (essayez la 3e pour démontrer le garde-fou « Zéro écriture silencieuse » PO-I09 en direct).',
                  'Click any suggestion above (try the 3rd one to live-demo the PO-I09 "Zero silent write" guardrail).',
                )}
              </p>
            </div>
          )}

          {turns.map((turn) => {
            const confRatio = normalizeRatio(turn.response.confidence);
            const showAbstention = turn.response.abstained || confRatio < 0.6;
            const tier = getTraceTier(turn.response.trace) ?? turn.response.routing_tier;
            const proposal = turn.response.memory_proposal
              ? {
                  ...turn.response.memory_proposal,
                  status:
                    decidedMap[turn.response.memory_proposal.id] ??
                    turn.response.memory_proposal.status,
                }
              : null;

            return (
              <div key={turn.id} className="space-y-2.5">
                <div className="flex justify-end">
                  <div className="flex max-w-[85%] items-start gap-2 rounded-2xl rounded-tr-sm bg-[#C50041] px-4 py-2.5 text-xs text-white shadow-xs">
                    <User className="mt-0.5 h-3.5 w-3.5 shrink-0 opacity-80" />
                    <p className="leading-relaxed">{turn.question}</p>
                  </div>
                </div>

                <div className="po-card space-y-3 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Bot className="h-4 w-4 text-[#C50041]" />
                      <span className="text-xs font-semibold text-[#1A1A1A]">PulsePO</span>
                      <RoutingTierPill tier={tier} />
                    </div>
                    <ConfidencePill confidence={turn.response.confidence} label={t('Confiance', 'Confidence')} />
                  </div>

                  {showAbstention && (
                    <div className="flex items-start gap-2 rounded-lg border border-[#D97706]/35 bg-[#D97706]/8 px-3 py-2 text-xs text-[#92400E]">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
                      <div>
                        <span className="font-semibold">
                          {t('Abstention honnête (Calibration < 60%) : ', 'Honest Abstention (Calibration < 60%): ')}
                        </span>
                        <span>
                          {turn.response.abstention_reason ||
                            t(
                              'Les preuves disponibles dans le backlog sont insuffisantes pour conclure avec certitude.',
                              'Available backlog evidence is insufficient to conclude with confidence.',
                            )}
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="whitespace-pre-line text-xs leading-relaxed text-[#27272A]">
                    {turn.response.answer}
                  </div>

                  {(turn.response.cited_feedback_ids.length > 0 ||
                    turn.response.cited_feature_ids.length > 0) && (
                    <div className="flex flex-wrap items-center gap-1.5 border-t border-[#E8E1DA]/80 pt-2.5">
                      <span className="text-[11px] font-medium text-[#737373]">Citations :</span>
                      {turn.response.cited_feedback_ids.map((fbId) => (
                        <button
                          key={fbId}
                          type="button"
                          onClick={() => onJumpToFeedback(fbId)}
                          className="inline-flex items-center gap-0.5 rounded border border-[#E8E1DA] bg-[#FFFCF9] px-2 py-0.5 font-mono text-[11px] font-medium text-[#C50041] hover:border-[#C50041]/40 hover:bg-white"
                        >
                          [{fbId}]
                          <ArrowUpRight className="h-2.5 w-2.5" />
                        </button>
                      ))}
                      {turn.response.cited_feature_ids.map((featId) => (
                        <button
                          key={featId}
                          type="button"
                          onClick={() => onJumpToFeature(featId)}
                          className="inline-flex items-center gap-0.5 rounded border border-[#5E0028]/25 bg-[#5E0028]/8 px-2 py-0.5 font-mono text-[11px] font-medium text-[#5E0028] hover:bg-[#5E0028]/15"
                        >
                          {featId}
                          <ArrowUpRight className="h-2.5 w-2.5" />
                        </button>
                      ))}
                    </div>
                  )}

                  {proposal && (
                    <MemoryProposalCard
                      proposal={proposal}
                      busy={busyProposalId === proposal.id}
                      onDecide={(id, decision) => void handleProposalDecision(id, decision)}
                    />
                  )}

                  <HarnessFeedbackBar
                    targetType="copilot"
                    targetId={`copilot-${turn.id}`}
                    compact
                    onSubmitted={onHarnessSignal}
                  />

                  <TraceBar trace={turn.response.trace} />
                </div>
              </div>
            );
          })}

          {asking && (
            <div className="po-card flex items-center gap-2.5 p-4 text-xs text-[#615C6B]">
              <Sparkles className="h-4 w-4 animate-pulse text-[#C50041]" />
              <span>
                {t(
                  'Recherche FTS5 + calibrage System-1 + synthèse en cours…',
                  'FTS5 retrieval + System-1 calibration + synthesis in progress…',
                )}
              </span>
            </div>
          )}
        </section>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitQuestion(question);
          }}
          className="po-card flex items-center gap-2 p-2.5"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={t(
              'Posez une question au Copilote PO ou formulez une contrainte stratégique…',
              'Ask the PO Copilot a question or state a strategic constraint…',
            )}
            className="flex-1 bg-transparent px-2.5 py-1.5 text-xs text-[#1A1A1A] placeholder:text-[#737373] focus:outline-none"
          />
          <button
            type="submit"
            disabled={asking || !question.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#C50041] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#5E0028] disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {t('Envoyer', 'Send')}
          </button>
        </form>
      </div>

      <div className="lg:col-span-4">
        <MemorySidebar
          memory={memory}
          pendingProposals={pendingProposals}
          busyProposalId={busyProposalId}
          onDecideProposal={(id, decision) => void handleProposalDecision(id, decision)}
          onCreateMemory={onCreateMemory}
          onDeleteMemory={onDeleteMemory}
        />
      </div>
    </div>
  );
}
