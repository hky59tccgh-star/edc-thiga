import { APP_NAME, APP_VERSION } from './policy';
import { computeTrendsAndConflicts, evaluateFeedback, getEffectiveConstraints, prioritizeFeaturesInState } from './engine';
import { scanImportContent } from './file_scanner';
import { BENCHMARK_REPORT_DATA } from './seed';
import { askCopilotInState, generateStoryInState } from './story_copilot';
import { buildDecisionInbox, runDevilsAdvocateInState } from './v2_proactive';
import type { CustomerSegment, StrategyPreset, WorkerEnv, WorkspaceState } from './types';

export const MCP_PROTOCOL_VERSION = '2024-11-05';

export const MCP_TOOLS = [
  {
    name: 'pulsepo_get_workspace_summary',
    description: 'Retourne les KPIs produit Kairo PM (feedbacks, injections bloquées, ARR à risque, top features).',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'pulsepo_ingest_feedback',
    description: 'Ingère un feedback client multicanal via Layer 0 anti-injection + System-1 Decision triage.',
    inputSchema: {
      type: 'object',
      properties: {
        channel: { type: 'string', enum: ['email', 'support_ticket', 'in_app', 'community'] },
        author_role: { type: 'string' },
        company: { type: 'string' },
        segment: { type: 'string', enum: ['enterprise', 'mid_market', 'smb'] },
        arr_eur: { type: 'integer', minimum: 0 },
        text: { type: 'string' },
        language: { type: 'string', enum: ['fr', 'en'], default: 'fr' },
      },
      required: ['company', 'text'],
    },
  },
  {
    name: 'pulsepo_analyze_trends',
    description: 'Retourne les motifs récurrents, la vélocité hebdomadaire et les conflits Enterprise vs SMB.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'pulsepo_prioritize_backlog',
    description: 'Repriorise le backlog (RICE, WSJF, MoSCoW, System-1) selon un preset stratégique avec garde-fous PO-I08.',
    inputSchema: {
      type: 'object',
      properties: {
        strategy: { type: 'string', enum: ['balanced', 'enterprise_retention', 'plg_growth', 'stability_debt'], default: 'balanced' },
        sprint_capacity: { type: 'integer', default: 24 },
      },
    },
  },
  {
    name: 'pulsepo_generate_user_story',
    description: 'Génère une User Story INVEST + Gherkin + Cas de tests QA vérifiée par le pare-feu PO-I01..PO-I10.',
    inputSchema: {
      type: 'object',
      properties: {
        feature_id: { type: 'string' },
        mode: { type: 'string', enum: ['hybrid', 'openrouter', 'offline'], default: 'hybrid' },
      },
      required: ['feature_id'],
    },
  },
  {
    name: 'pulsepo_ask_copilot',
    description: 'Interroge le copilote PO sourcé (read-only : émet des propositions mémoire sans écriture silencieuse PO-I09).',
    inputSchema: {
      type: 'object',
      properties: {
        question: { type: 'string' },
        mode: { type: 'string', enum: ['hybrid', 'openrouter', 'offline'], default: 'hybrid' },
      },
      required: ['question'],
    },
  },
  {
    name: 'pulsepo_get_benchmarks',
    description: 'Retourne le rapport empirique comparatif (Règles vs Qwen 2B/9B vs PulsePO Hybride + OpenRouter Live).',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'get_decision_inbox',
    description: 'Retourne la Boîte de décisions proactive (Interrupt Budget, jauge MoSCoW 60 % et propositions tracées).',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'run_devils_advocate',
    description: 'Contre-analyse Avocat du Diable : sensibilité Effort, signal mono-client, coût d’opportunité et ui_patches Zod.',
    inputSchema: {
      type: 'object',
      properties: {
        feature_id: { type: 'string' },
        simulated_effort: { type: 'number', minimum: 0.5 },
        force_must: { type: 'boolean', default: false },
      },
      required: ['feature_id'],
    },
  },
  {
    name: 'scan_import_file',
    description: 'Exécute le scan sécurité & antivirus pré-import 5 couches (EICAR, CSV DDE, scripts, binaires déguisés).',
    inputSchema: {
      type: 'object',
      properties: {
        format: { type: 'string', enum: ['csv', 'json'], default: 'csv' },
        content: { type: 'string' },
        filename: { type: 'string' },
      },
      required: ['content'],
    },
  },
];

export const MCP_RESOURCES = [
  {
    uri: 'pulsepo://backlog/prioritized',
    name: 'Backlog Kairo PM priorisé',
    description: 'Liste ordonnée des features scorées (RICE, WSJF, MoSCoW, System-1) et garde-fous actifs.',
    mimeType: 'application/json',
  },
  {
    uri: 'pulsepo://memory/constraints',
    name: 'Mémoire Produit 4-Tiers active',
    description: 'Contraintes stratégiques confirmées par le PO (zéro écriture silencieuse PO-I09).',
    mimeType: 'application/json',
  },
  {
    uri: 'pulsepo://benchmarks/latest',
    name: 'Rapport Benchmarks Empiriques PulsePO',
    description: 'Résultats mesurés (holdout N=60 Jaccard<=0.45, Ollama local + OpenRouter live).',
    mimeType: 'application/json',
  },
];

export function listConnectorsCatalog() {
  return [
    {
      id: 'zendesk',
      name: 'Zendesk Support',
      direction: 'inbound',
      category: 'Tickets Support',
      configured: false,
      mode: 'sandbox_ready',
      guardrail: 'Layer 0 Anti-Injection (PO-I07) + System-1 Triage',
      endpoint: 'POST /api/connectors/ingest-webhook',
    },
    {
      id: 'intercom',
      name: 'Intercom Inbox',
      direction: 'inbound',
      category: 'Conversations In-App',
      configured: false,
      mode: 'sandbox_ready',
      guardrail: 'Layer 0 Anti-Injection (PO-I07) + Clustering RRF',
      endpoint: 'POST /api/connectors/ingest-webhook',
    },
    {
      id: 'slack',
      name: 'Slack (#product-feedback)',
      direction: 'bidirectional',
      category: 'Feedbacks & Digest Équipe',
      configured: false,
      mode: 'dry_run_ready',
      guardrail: 'Layer 0 entrants + Block Kit digest sortant',
      endpoint: 'POST /api/connectors/export',
    },
    {
      id: 'jira',
      name: 'Jira Cloud (REST API v3)',
      direction: 'outbound',
      category: 'Delivery / Backlog',
      configured: false,
      mode: 'dry_run_draft',
      guardrail: 'Draft-Only · Confirmation PO explicite (PO-I09)',
      endpoint: 'POST /api/connectors/export',
    },
    {
      id: 'linear',
      name: 'Linear (GraphQL API)',
      direction: 'outbound',
      category: 'Delivery / Issues',
      configured: false,
      mode: 'dry_run_draft',
      guardrail: 'Draft-Only · Confirmation PO explicite (PO-I09)',
      endpoint: 'POST /api/connectors/export',
    },
  ];
}

export async function exportConnectorDraft(
  state: WorkspaceState,
  env: WorkerEnv,
  target: string,
  featureId: string | undefined,
  confirmHuman: boolean,
) {
  if (target === 'slack_digest') {
    const valid = state.feedbacks.filter((f) => !f.quarantined);
    const quarantinedN = state.feedbacks.length - valid.length;
    const atRisk = valid.filter((f) => f.churn_risk).reduce((a, f) => a + f.arr_eur, 0);
    return {
      target: 'slack_digest',
      mode: 'dry_run_draft',
      confirm_human_received: confirmHuman,
      guardrail_note: 'PO-I09 : aucun envoi silencieux sans confirmation PO + SLACK_WEBHOOK_URL serveur.',
      payload: {
        channel: '#product-triage',
        blocks: [
          { type: 'header', text: { type: 'plain_text', text: 'PulsePO · Digest Arbitrage Kairo PM' } },
          {
            type: 'section',
            text: {
              type: 'mrkdwn',
              text: `*${valid.length} feedbacks vérifiés* · *${quarantinedN} injections bloquées (PO-I07)* · *ARR à risque : ${Math.round(atRisk / 1000)} k€*`,
            },
          },
        ],
      },
    };
  }

  const feature = state.features.find((f) => f.id === featureId) ?? state.features[0];
  if (!feature) return { target, mode: 'dry_run_draft', confirm_human_received: confirmHuman, error: 'Feature introuvable' };

  let story = state.stories.find((s) => s.feature_id === feature.id);
  if (!story) {
    story = (await generateStoryInState(state, env, { feature_id: feature.id, mode: 'offline' })).story;
  }

  if (target === 'jira') {
    return {
      target: 'jira',
      endpoint: 'POST /rest/api/3/issue',
      mode: 'dry_run_draft',
      confirm_human_received: confirmHuman,
      guardrail_note: 'PO-I09 : mode Draft-Only ; requiert confirmation PO explicite et JIRA_API_TOKEN serveur.',
      payload: {
        fields: {
          project: { key: 'KAIRO' },
          issuetype: { name: 'Story' },
          summary: `[${feature.id}] ${story.title}`,
          priority: { name: feature.moscow === 'Must' ? 'Highest' : 'High' },
          labels: ['pulsepo-verified', feature.theme, `moscow-${feature.moscow.toLowerCase()}`],
          customfield_10016: story.story_points,
          description: story.markdown_export,
        },
        pulsepo_metadata: {
          story_id: story.id,
          source_feedback_ids: story.source_feedback_ids,
          qa_test_case_count: story.test_cases.length,
          requires_split: story.requires_split,
        },
      },
    };
  }

  return {
    target: 'linear',
    endpoint: 'POST https://api.linear.app/graphql',
    mode: 'dry_run_draft',
    confirm_human_received: confirmHuman,
    guardrail_note: 'PO-I09 : mode Draft-Only ; requiert confirmation PO explicite et LINEAR_API_KEY serveur.',
    payload: {
      operationName: 'IssueCreate',
      variables: {
        input: {
          teamKey: 'KAIRO',
          title: `[${feature.id}] ${story.title}`,
          estimate: story.story_points,
          labelNames: ['pulsepo-verified', feature.theme],
          description: story.markdown_export,
        },
      },
      pulsepo_metadata: {
        story_id: story.id,
        source_feedback_ids: story.source_feedback_ids,
        qa_test_case_count: story.test_cases.length,
      },
    },
  };
}

export async function handleMcpRpc(
  state: WorkspaceState,
  env: WorkerEnv,
  payload: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const id = payload.id ?? null;
  const method = String(payload.method ?? '');
  const params = (payload.params as Record<string, unknown>) ?? {};

  if (method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: MCP_PROTOCOL_VERSION,
        capabilities: { tools: {}, resources: {} },
        serverInfo: { name: `${APP_NAME.toLowerCase()}-mcp`, version: APP_VERSION },
      },
    };
  }
  if (method === 'tools/list') return { jsonrpc: '2.0', id, result: { tools: MCP_TOOLS } };
  if (method === 'resources/list') return { jsonrpc: '2.0', id, result: { resources: MCP_RESOURCES } };

  if (method === 'resources/read') {
    const uri = String(params.uri ?? '');
    let data: unknown;
    if (uri === 'pulsepo://backlog/prioritized') {
      data = { uri, strategy: state.active_strategy, features: state.features };
    } else if (uri === 'pulsepo://memory/constraints') {
      data = { uri, constraints: getEffectiveConstraints(state.memory_constraints), pending_proposals: state.memory_proposals.filter((p) => p.status === 'pending') };
    } else if (uri === 'pulsepo://benchmarks/latest') {
      data = { uri, available: true, report: BENCHMARK_REPORT_DATA };
    } else {
      return { jsonrpc: '2.0', id, error: { code: -32602, message: `Ressource MCP inconnue : ${uri}` } };
    }
    return {
      jsonrpc: '2.0',
      id,
      result: { contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(data, null, 2) }] },
    };
  }

  if (method === 'tools/call') {
    const name = String(params.name ?? '');
    const args = (params.arguments as Record<string, unknown>) ?? {};
    let output: unknown;
    if (name === 'pulsepo_get_workspace_summary') {
      const valid = state.feedbacks.filter((f) => !f.quarantined);
      output = {
        product: 'Kairo PM',
        total_feedbacks: state.feedbacks.length,
        valid_feedbacks: valid.length,
        quarantined_injections: state.feedbacks.length - valid.length,
        at_risk_arr_eur: valid.filter((f) => f.churn_risk).reduce((a, f) => a + f.arr_eur, 0),
        feature_count: state.features.length,
        story_count: state.stories.length,
        top_features: state.features.slice(0, 5).map((f) => ({ id: f.id, title: f.title, moscow: f.moscow, composite_score: f.composite_score })),
      };
    } else if (name === 'pulsepo_analyze_trends' || name === 'analyze_feedbacks') {
      const { trends, conflicts } = computeTrendsAndConflicts(state.feedbacks);
      output = { trends, conflicts, quarantined_injections: state.feedbacks.filter((f) => f.quarantined).length };
    } else if (name === 'pulsepo_prioritize_backlog' || name === 'prioritize_backlog') {
      output = prioritizeFeaturesInState(state, {
        strategy: (args.strategy as StrategyPreset) ?? 'balanced',
        sprint_capacity: Number(args.sprint_capacity ?? 24),
        mode: 'offline',
      });
    } else if (name === 'pulsepo_generate_user_story' || name === 'generate_user_story') {
      output = await generateStoryInState(state, env, {
        feature_id: String(args.feature_id ?? state.features[0]?.id ?? 'FEAT-01'),
        mode: String(args.mode ?? 'hybrid'),
      });
    } else if (name === 'pulsepo_ask_copilot' || name === 'ask_copilot') {
      output = askCopilotInState(state, { question: String(args.question ?? ''), mode: String(args.mode ?? 'hybrid') });
    } else if (name === 'pulsepo_get_benchmarks') {
      output = { available: true, report: BENCHMARK_REPORT_DATA };
    } else if (name === 'get_decision_inbox' || name === 'pulsepo_get_decision_inbox') {
      output = buildDecisionInbox(state);
    } else if (name === 'run_devils_advocate' || name === 'pulsepo_run_devils_advocate') {
      const featureId = String(args.feature_id ?? state.features[0]?.id ?? 'FEAT-01');
      try {
        output = runDevilsAdvocateInState(state, {
          feature_id: featureId,
          simulated_effort:
            typeof args.simulated_effort === 'number'
              ? args.simulated_effort
              : args.simulated_effort !== undefined
                ? Number(args.simulated_effort)
                : undefined,
          force_must: Boolean(args.force_must),
        });
      } catch (err) {
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: err instanceof Error ? err.message : 'Feature introuvable.' }],
            isError: true,
          },
        };
      }
    } else if (name === 'scan_import_file' || name === 'pulsepo_scan_import_file') {
      const rawFmt = String(args.format ?? args.fmt ?? 'csv').toLowerCase();
      const fmt: 'csv' | 'json' = rawFmt === 'json' ? 'json' : 'csv';
      const content = String(args.content ?? '');
      const filename = typeof args.filename === 'string' ? args.filename : undefined;
      output = await scanImportContent(content, fmt, filename);
    } else if (name === 'pulsepo_ingest_feedback') {
      const seg = (args.segment as CustomerSegment) ?? 'mid_market';
      const arr = Number(args.arr_eur ?? 15000);
      const text = String(args.text ?? '');
      const ev = evaluateFeedback(text, seg, arr);
      const fbId = `FB-${String(state.next_feedback_seq).padStart(3, '0')}`;
      state.next_feedback_seq += 1;
      const fb = {
        id: fbId,
        channel: String(args.channel ?? 'support_ticket'),
        language: String(args.language ?? 'fr'),
        segment: seg,
        arr_eur: arr,
        company: String(args.company ?? 'Client MCP'),
        author_role: String(args.author_role ?? 'Client MCP'),
        created_at: new Date().toISOString(),
        text,
        theme: ev.theme,
        urgency: ev.urgency,
        sentiment_score: ev.sentiment_score,
        churn_risk: ev.churn_risk,
        is_injection: ev.is_injection,
        injection_score: ev.injection_score,
        injection_reason: ev.injection_reason,
        quarantined: ev.is_injection,
        decision_confidence: ev.theme_confidence,
        route_tier: ev.is_injection ? 'tier0_det' : 'tier1_decision_slm',
      };
      state.feedbacks.unshift(fb);
      output = { feedback: fb, quarantined: fb.quarantined };
    } else {
      return { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: `Outil MCP inconnu : ${name}` }], isError: true } };
    }
    return {
      jsonrpc: '2.0',
      id,
      result: { content: [{ type: 'text', text: JSON.stringify(output, null, 2) }], isError: false },
    };
  }

  return { jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } };
}
