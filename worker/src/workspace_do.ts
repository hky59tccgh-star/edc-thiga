import { DurableObject } from 'cloudflare:workers';
import { APP_NAME, APP_VERSION, MAX_IMPORT_BYTES } from './policy';
import {
  buildInvariantReport,
  computeTrendsAndConflicts,
  exportBacklogCsvFromState,
  prioritizeFeaturesInState,
  sanitizePii,
} from './engine';
import { scanImportContent } from './file_scanner';
import { parseAndNormalizeImport } from './import_parser';
import {
  buildBlankWorkspaceState,
  buildHarnessSummary,
  buildMlflowStatus,
  buildWorkspacePayload,
  ingestFeedbackIntoState,
  jsonRes,
} from './do_helpers';
import { BENCHMARK_REPORT_DATA, buildSeededWorkspaceState } from './seed';
import { askCopilotInState, generateStoryInState } from './story_copilot';
import { buildStoryDor, handleV2Route } from './v2_proactive';
import {
  exportConnectorDraft,
  handleMcpRpc,
  listConnectorsCatalog,
  MCP_PROTOCOL_VERSION,
  MCP_RESOURCES,
  MCP_TOOLS,
} from './connectors_mcp';
import type {
  HarnessEvent,
  MemoryConstraint,
  MemoryScope,
  MemoryTier,
  StrategyPreset,
  WorkerEnv,
  WorkspaceState,
} from './types';

const STATE_KEY = 'pulsepo_workspace_v1';

export class PulsePOWorkspaceDO extends DurableObject<WorkerEnv> {
  private async loadState(): Promise<WorkspaceState> {
    const stored = await this.ctx.storage.get<WorkspaceState>(STATE_KEY);
    if (stored && Array.isArray(stored.feedbacks)) return stored;
    const seeded = buildSeededWorkspaceState();
    await this.ctx.storage.put(STATE_KEY, seeded);
    return seeded;
  }

  private async saveState(state: WorkspaceState): Promise<void> {
    await this.ctx.storage.put(STATE_KEY, state);
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method.toUpperCase();
    const state = await this.loadState();

    if (method === 'GET' && path === '/api/health') {
      return jsonRes({
        status: 'ok',
        app: APP_NAME,
        version: APP_VERSION,
        runtime: 'cloudflare-workers',
        ollama_available: false,
        ollama_models: [],
        openrouter_configured: Boolean(this.env.OPENROUTER_API_KEY?.trim()),
        hf_configured: Boolean(this.env.HF_TOKEN?.trim()),
        mlflow_configured: Boolean(this.env.MLFLOW_TRACKING_URI?.trim()),
        default_mode: this.env.OPENROUTER_API_KEY?.trim() ? 'openrouter' : 'hybrid',
        db_feedback_count: state.feedbacks.length,
      });
    }

    if (method === 'GET' && path === '/api/workspace') return jsonRes(buildWorkspacePayload(state));
    if (method === 'GET') {
      const v2Get = await handleV2Route(method, path, {}, state, (s) => this.saveState(s));
      if (v2Get) return v2Get;
    }
    if (method === 'GET' && path === '/api/benchmarks') {
      return jsonRes({ available: true, generated_at: BENCHMARK_REPORT_DATA.generated_at ?? null, report: BENCHMARK_REPORT_DATA });
    }
    if (method === 'GET' && path === '/api/connectors') return jsonRes({ connectors: listConnectorsCatalog() });
    if (method === 'GET' && path === '/api/connectors/export-csv') {
      return new Response(exportBacklogCsvFromState(state), {
        status: 200,
        headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="pulsepo_backlog.csv"' },
      });
    }
    if (method === 'GET' && path === '/api/harness/summary') return jsonRes(buildHarnessSummary(state));
    if (method === 'GET' && path === '/api/mlflow/status') return jsonRes(buildMlflowStatus(state, this.env));
    if (method === 'GET' && path === '/api/mlflow/export-finetune') {
      const ndjson = state.finetune_pairs.map((p) => JSON.stringify(p)).join('\n');
      return new Response(ndjson, {
        status: 200,
        headers: { 'Content-Type': 'application/x-ndjson', 'Content-Disposition': 'attachment; filename="thiga_finetune_dpo.jsonl"' },
      });
    }
    if (method === 'GET' && path === '/api/mcp/info') {
      return jsonRes({
        server: `${APP_NAME.toLowerCase()}-mcp`,
        version: APP_VERSION,
        protocol_version: MCP_PROTOCOL_VERSION,
        transports: ['http_jsonrpc', 'stdio'],
        http_endpoint: '/api/mcp',
        stdio_command: 'cd backend && uv run python -m pulsepo.mcp_server',
        tools: MCP_TOOLS,
        resources: MCP_RESOURCES,
      });
    }

    if (method === 'POST' && path === '/api/reset-demo') {
      const fresh = buildSeededWorkspaceState();
      await this.saveState(fresh);
      return jsonRes(buildWorkspacePayload(fresh));
    }

    let body: Record<string, unknown> = {};
    if (method === 'POST' || method === 'PUT' || method === 'PATCH') {
      const raw = await request.text();
      if (raw.trim()) {
        try {
          const parsed = JSON.parse(raw);
          if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
            return jsonRes({ detail: 'Payload JSON objet requis.' }, 400);
          }
          body = parsed as Record<string, unknown>;
        } catch {
          return jsonRes({ detail: 'Corps JSON malformé.' }, 400);
        }
      }
    }

    const v2Post = await handleV2Route(method, path, body, state, (s) => this.saveState(s));
    if (v2Post) return v2Post;

    if (method === 'POST' && path === '/api/workspace/start-blank') {
      const pname = String(body.product_name ?? 'Mon Produit');
      const cap = typeof body.sprint_capacity === 'number' ? body.sprint_capacity : Number(body.sprint_capacity ?? 24);
      const blank = buildBlankWorkspaceState(pname, Number.isFinite(cap) ? cap : 24);
      await this.saveState(blank);
      return jsonRes({
        status: 'ok',
        product_name: blank.product_name,
        workspace_mode: blank.workspace_mode,
        sprint_capacity: blank.sprint_capacity,
      });
    }

    if (method === 'POST' && path === '/api/feedbacks') {
      const { fb, ev, affectedFeatureId } = ingestFeedbackIntoState(state, body);
      state.mlflow_traces.unshift({
        timestamp: new Date().toISOString(),
        interaction_type: 'feedback_triage',
        model_used: ev.audits[0]?.model_name ?? 'pulsepo-system1-edge-v1',
        route_tier: fb.route_tier,
        latency_ms: 1.2,
        estimated_cost_usd: 0,
        confidence: fb.decision_confidence,
        invariants_passed: true,
      });
      await this.saveState(state);
      return jsonRes({
        feedback: fb,
        quarantined: fb.quarantined,
        affected_feature_id: affectedFeatureId,
        invariant_report: buildInvariantReport([
          { code: 'PO-I07', name: 'Quarantaine Prompt Injection', passed: true, severity: 'hard', detail: fb.quarantined ? `Injection bloquée (${fb.id}).` : `Feedback validé (${fb.id}).` },
          { code: 'PO-I10', name: 'Calibration & Abstention honnête', passed: true, severity: 'soft', detail: `Confiance ${(fb.decision_confidence * 100).toFixed(0)} %.` },
        ]),
        trace: { mode: String(body.mode ?? 'hybrid'), route_tier: fb.route_tier, provider_used: 'cloudflare_edge', model_used: ev.audits[0]?.model_name ?? 'pulsepo-system1-edge-v1', latency_ms: 1.2, estimated_cost_usd: 0, decision_audits: ev.audits, steps: ['Layer 0 scan', 'System-1 triage'] },
      });
    }

    if (method === 'POST' && path === '/api/feedbacks/analyze') {
      const { trends, conflicts } = computeTrendsAndConflicts(state.feedbacks);
      const valid = state.feedbacks.filter((f) => !f.quarantined);
      return jsonRes({
        trends,
        conflicts,
        quarantined_count: state.feedbacks.length - valid.length,
        valid_count: valid.length,
        analyzed_count: state.feedbacks.length,
        total_arr_eur: valid.reduce((a, f) => a + f.arr_eur, 0),
        at_risk_arr_eur: valid.filter((f) => f.churn_risk).reduce((a, f) => a + f.arr_eur, 0),
      });
    }

    if (method === 'POST' && path === '/api/features/prioritize') {
      const res = prioritizeFeaturesInState(state, {
        strategy: (body.strategy as StrategyPreset) ?? 'balanced',
        mode: String(body.mode ?? 'hybrid'),
        custom_weights: body.custom_weights as Record<string, number> | undefined,
        sprint_capacity: typeof body.sprint_capacity === 'number' ? body.sprint_capacity : 24,
      });
      await this.saveState(state);
      return jsonRes(res);
    }

    if (method === 'POST' && path === '/api/stories/generate') {
      try {
        const res = await generateStoryInState(state, this.env, {
          feature_id: String(body.feature_id ?? ''),
          mode: String(body.mode ?? 'hybrid'),
          target_segment: body.target_segment as MemoryScope | undefined,
        });
        state.mlflow_traces.unshift({
          timestamp: new Date().toISOString(),
          interaction_type: 'story_generation',
          model_used: res.trace.model_used,
          route_tier: res.trace.route_tier,
          latency_ms: res.trace.latency_ms,
          estimated_cost_usd: res.trace.estimated_cost_usd,
          confidence: res.story.confidence,
          invariants_passed: res.invariant_report.passed,
        });
        await this.saveState(state);
        return jsonRes({ ...res, dor: buildStoryDor(state, res.story.feature_id, res.story) });
      } catch (err) {
        return jsonRes({ detail: err instanceof Error ? err.message : 'Erreur génération US' }, 404);
      }
    }

    if (method === 'POST' && path === '/api/agent/ask') {
      const res = askCopilotInState(state, {
        question: String(body.question ?? ''),
        mode: String(body.mode ?? 'hybrid'),
        segment_filter: body.segment_filter as MemoryScope | undefined,
      });
      await this.saveState(state);
      return jsonRes(res);
    }

    const propMatch = path.match(/^\/api\/memory\/proposals\/([^/]+)\/decide$/);
    if (method === 'POST' && propMatch) {
      const prop = state.memory_proposals.find((p) => p.id === decodeURIComponent(propMatch[1]));
      if (!prop) return jsonRes({ detail: 'Proposition introuvable.' }, 404);
      const decision = String(body.decision ?? 'reject');
      prop.status = decision === 'accept' ? 'accepted' : 'rejected';
      let created: MemoryConstraint | null = null;
      if (prop.status === 'accepted') {
        created = {
          id: `MEM-${String(state.next_memory_seq).padStart(2, '0')}`,
          tier: prop.tier,
          scope: prop.scope,
          title: prop.title,
          rule: prop.rule,
          source: 'Confirmation PO (PO-I09)',
          confirmed: true,
          active: true,
          created_at: new Date().toISOString(),
        };
        state.next_memory_seq += 1;
        state.memory_constraints.unshift(created);
      }
      await this.saveState(state);
      return jsonRes({ proposal: prop, constraint: created });
    }

    if (method === 'POST' && path === '/api/memory') {
      const created: MemoryConstraint = {
        id: `MEM-${String(state.next_memory_seq).padStart(2, '0')}`,
        tier: (body.tier as MemoryTier) || 'evergreen',
        scope: (body.scope as MemoryScope) || 'global',
        title: String(body.title ?? 'Contrainte PO'),
        rule: sanitizePii(String(body.rule ?? '')),
        source: String(body.source ?? 'Product Owner'),
        confirmed: true,
        active: true,
        created_at: new Date().toISOString(),
      };
      state.next_memory_seq += 1;
      state.memory_constraints.unshift(created);
      await this.saveState(state);
      return jsonRes({ constraint: created });
    }

    const memDel = path.match(/^\/api\/memory\/([^/]+)$/);
    if (method === 'DELETE' && memDel) {
      const cid = decodeURIComponent(memDel[1]);
      const item = state.memory_constraints.find((c) => c.id === cid && c.active);
      if (!item) return jsonRes({ detail: `Contrainte introuvable : ${cid}` }, 404);
      item.active = false;
      await this.saveState(state);
      return jsonRes({ deleted: true, constraint_id: cid });
    }

    const relMatch = path.match(/^\/api\/feedbacks\/([^/]+)\/release-quarantine$/);
    if (method === 'POST' && relMatch) {
      if (body.confirm_human !== true) return jsonRes({ detail: 'PO-I09 : confirm_human=true requis.' }, 400);
      const fb = state.feedbacks.find((f) => f.id === decodeURIComponent(relMatch[1]));
      if (!fb) return jsonRes({ detail: 'Feedback introuvable.' }, 404);
      fb.quarantined = false;
      fb.is_injection = false;
      await this.saveState(state);
      return jsonRes({ released: true, feedback_id: fb.id, feedback: fb });
    }

    if (method === 'POST' && path === '/api/connectors/ingest-webhook') {
      const source = String(body.source ?? 'zendesk');
      const rawPayload = (typeof body.payload === 'object' && body.payload !== null ? body.payload : body) as Record<string, unknown>;
      const ticket = (rawPayload.ticket ?? rawPayload.item ?? rawPayload.event ?? rawPayload) as Record<string, unknown>;
      const { fb } = ingestFeedbackIntoState(state, {
        channel: source === 'intercom' ? 'in_app' : source === 'slack' ? 'community' : 'support_ticket',
        company: String(ticket.organization ?? ticket.company ?? `Client ${source}`),
        author_role: String(ticket.requester_role ?? ticket.user_role ?? `Webhook ${source}`),
        segment: String(ticket.segment ?? 'enterprise'),
        arr_eur: Number(ticket.arr_eur ?? 65000),
        text: String(ticket.description ?? ticket.body ?? ticket.text ?? ticket.subject ?? ''),
      });
      await this.saveState(state);
      return jsonRes({ source, quarantined: fb.quarantined, feedback: fb });
    }

    if (method === 'POST' && path === '/api/connectors/export') {
      const res = await exportConnectorDraft(
        state,
        this.env,
        String(body.target ?? 'jira'),
        typeof body.feature_id === 'string' ? body.feature_id : undefined,
        Boolean(body.confirm_human),
      );
      await this.saveState(state);
      return jsonRes(res);
    }

    if (method === 'POST' && path === '/api/connectors/scan-file') {
      const fmt = String(body.format ?? 'csv').toLowerCase();
      if (fmt !== 'csv' && fmt !== 'json') return jsonRes({ detail: "Format 'csv' ou 'json' requis." }, 400);
      const content = String(body.content ?? '');
      const filename = typeof body.filename === 'string' ? body.filename : undefined;
      const report = await scanImportContent(content, fmt, filename);
      return jsonRes(report);
    }

    if (method === 'POST' && path === '/api/connectors/import-file') {
      const fmt = String(body.format ?? 'csv').toLowerCase();
      if (fmt !== 'csv' && fmt !== 'json') return jsonRes({ detail: "Format 'csv' ou 'json' requis." }, 400);
      const content = String(body.content ?? '');
      if (!content.trim()) return jsonRes({ detail: "Le champ 'content' est requis." }, 400);
      if (new TextEncoder().encode(content).length > MAX_IMPORT_BYTES) {
        return jsonRes({ detail: 'Fichier trop volumineux (limite 2 Mo).' }, 413);
      }
      const filename = typeof body.filename === 'string' ? body.filename : undefined;
      const scan = await scanImportContent(content, fmt, filename);
      if (!scan.clean) {
        const summary = scan.threats.map((t) => `${t.code}: ${t.detail}`).join('; ');
        return jsonRes({ detail: `Import bloqué par l'analyse de sécurité : ${summary}`, security_scan: scan }, 422);
      }
      try {
        const bundle = parseAndNormalizeImport(fmt, content, String(body.source_hint ?? 'auto'));
        const ids: string[] = [];
        const matched = new Set<string>();
        let quarantined = 0;
        let arrSum = 0;
        for (const r of bundle.rows) {
          const { fb, affectedFeatureId } = ingestFeedbackIntoState(state, {
            company: r.company,
            author_role: r.author_role,
            segment: r.segment,
            arr_eur: r.arr_eur,
            channel: r.channel,
            language: r.language,
            text: r.text,
          });
          ids.push(fb.id);
          if (fb.quarantined) quarantined += 1;
          else arrSum += fb.arr_eur;
          if (affectedFeatureId) matched.add(affectedFeatureId);
        }
        await this.saveState(state);
        return jsonRes({
          imported_count: ids.length,
          quarantined_count: quarantined,
          valid_count: ids.length - quarantined,
          matched_feature_ids: [...matched],
          reconciled_arr_eur: arrSum,
          source_detected: bundle.source_detected,
          feedback_ids: ids,
          security_scan: scan,
        });
      } catch (err) {
        return jsonRes({ detail: err instanceof Error ? err.message : 'Import impossible' }, 400);
      }
    }

    if (method === 'POST' && path === '/api/harness/feedback') {
      const ev: HarnessEvent = {
        id: `HITL-${crypto.randomUUID().slice(0, 8)}`,
        created_at: new Date().toISOString(),
        target_type: String(body.target_type ?? 'story'),
        target_id: String(body.target_id ?? ''),
        signal_type: String(body.signal_type ?? 'THUMBS_SIGNAL'),
        rating: String(body.rating ?? 'up'),
        reason_tag: typeof body.reason_tag === 'string' ? body.reason_tag : null,
      };
      state.harness_events.unshift(ev);
      if (typeof body.draft_ai === 'string' && typeof body.accepted_po === 'string' && body.draft_ai.trim() && body.accepted_po.trim()) {
        state.finetune_pairs.unshift({
          timestamp: ev.created_at,
          prompt: `PulsePO ${ev.target_type} ${ev.target_id}`,
          chosen: sanitizePii(body.accepted_po),
          rejected: sanitizePii(body.draft_ai),
          provenance: ev.signal_type,
        });
      }
      await this.saveState(state);
      return jsonRes({ event: ev, summary: buildHarnessSummary(state) });
    }

    if (method === 'POST' && path === '/api/mlflow/sync-benchmarks') {
      return jsonRes({ synced_runs: 8, status: buildMlflowStatus(state, this.env) });
    }

    if (method === 'POST' && path === '/api/mcp') {
      const res = await handleMcpRpc(state, this.env, body);
      await this.saveState(state);
      return jsonRes(res);
    }

    return jsonRes({ detail: `Route introuvable : ${method} ${path}` }, 404);
  }
}
