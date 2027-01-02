import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Database,
  Loader2,
  Play,
  RefreshCw,
  Server,
  Terminal,
  XCircle,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { pulsepoApi } from '../../api/pulsepo';
import { useI18n } from '../../i18n/I18nContext';
import { SectionBadge, SurfaceCard } from '../ui/primitives';
import { McpClientTutorials } from './McpClientTutorials';
import {
  FALLBACK_RESOURCES,
  FALLBACK_TOOLS,
  presetForTool,
  type McpResourceDescriptor,
  type McpToolDescriptor,
} from './mcpPresets';

interface McpInfoPayload {
  server?: string;
  version?: string;
  protocol_version?: string;
  endpoint?: string;
  native_mcp_endpoint?: string;
  tools?: McpToolDescriptor[];
  resources?: McpResourceDescriptor[];
}

interface RpcExecutionResult {
  requestJson: string;
  responseJson: string;
  ok: boolean;
  statusLabel: string;
  latencyMs: number;
}

export function DeveloperPlaygroundView() {
  const { t } = useI18n();
  const [info, setInfo] = useState<McpInfoPayload | null>(null);
  const [tools, setTools] = useState<McpToolDescriptor[]>(FALLBACK_TOOLS);
  const [resources, setResources] = useState<McpResourceDescriptor[]>(FALLBACK_RESOURCES);
  const [loadTick, setLoadTick] = useState(0);
  const [settledTick, setSettledTick] = useState(-1);

  const [selectedTool, setSelectedTool] = useState<string>('run_devils_advocate');
  const [argsText, setArgsText] = useState<string>(() => presetForTool('run_devils_advocate'));
  const [argsError, setArgsError] = useState<string | null>(null);
  const [runningTool, setRunningTool] = useState(false);
  const [execution, setExecution] = useState<RpcExecutionResult | null>(null);
  const [copiedResponse, setCopiedResponse] = useState(false);

  const [readingUri, setReadingUri] = useState<string | null>(null);
  const [resourcePreview, setResourcePreview] = useState<{ uri: string; body: string } | null>(null);
  const rpcSeqRef = useRef(1);

  const loadingMeta = settledTick !== loadTick;

  useEffect(() => {
    const controller = new AbortController();
    Promise.allSettled([
      pulsepoApi.getMcpInfo<McpInfoPayload>(controller.signal),
      pulsepoApi.callMcp<{ result?: { tools?: McpToolDescriptor[] } }>({
        jsonrpc: '2.0',
        id: 'init-tools',
        method: 'tools/list',
        params: {},
      }),
      pulsepoApi.callMcp<{ result?: { resources?: McpResourceDescriptor[] } }>({
        jsonrpc: '2.0',
        id: 'init-resources',
        method: 'resources/list',
        params: {},
      }),
    ]).then(([infoRes, toolsRes, resRes]) => {
      if (controller.signal.aborted) return;
      if (infoRes.status === 'fulfilled' && infoRes.value) {
        setInfo(infoRes.value);
      }
      if (
        toolsRes.status === 'fulfilled' &&
        Array.isArray(toolsRes.value?.result?.tools) &&
        toolsRes.value.result.tools.length > 0
      ) {
        setTools(toolsRes.value.result.tools);
      } else if (infoRes.status === 'fulfilled' && Array.isArray(infoRes.value?.tools) && infoRes.value.tools.length > 0) {
        setTools(infoRes.value.tools);
      }
      if (
        resRes.status === 'fulfilled' &&
        Array.isArray(resRes.value?.result?.resources) &&
        resRes.value.result.resources.length > 0
      ) {
        setResources(resRes.value.result.resources);
      } else if (
        infoRes.status === 'fulfilled' &&
        Array.isArray(infoRes.value?.resources) &&
        infoRes.value.resources.length > 0
      ) {
        setResources(infoRes.value.resources);
      }
      setSettledTick(loadTick);
    });

    return () => controller.abort();
  }, [loadTick]);

  function handleSelectTool(nextTool: string) {
    setSelectedTool(nextTool);
    setArgsText(presetForTool(nextTool));
    setArgsError(null);
  }

  async function handleExecuteTool() {
    let parsedArgs: Record<string, unknown>;
    try {
      const candidate = JSON.parse(argsText.trim() || '{}') as unknown;
      if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
        setArgsError(t('Les arguments doivent être un objet JSON valide.', 'Arguments must be a valid JSON object.'));
        return;
      }
      parsedArgs = candidate as Record<string, unknown>;
      setArgsError(null);
    } catch {
      setArgsError(t('JSON invalide : vérifiez la syntaxe des arguments.', 'Invalid JSON: check argument syntax.'));
      return;
    }

    const reqId = `pg-${rpcSeqRef.current++}`;
    const rpcRequest = {
      jsonrpc: '2.0',
      id: reqId,
      method: 'tools/call',
      params: {
        name: selectedTool,
        arguments: parsedArgs,
      },
    };
    const requestJson = JSON.stringify(rpcRequest, null, 2);
    const t0 = performance.now();
    setRunningTool(true);
    try {
      const response = await pulsepoApi.callMcp<Record<string, unknown>>(rpcRequest);
      const latencyMs = Math.max(1, Math.round(performance.now() - t0));
      const hasRpcError = Boolean(response && 'error' in response && response.error);
      setExecution({
        requestJson,
        responseJson: JSON.stringify(response, null, 2),
        ok: !hasRpcError,
        statusLabel: hasRpcError ? 'JSON-RPC Error' : '200 OK',
        latencyMs,
      });
    } catch (err) {
      const latencyMs = Math.max(1, Math.round(performance.now() - t0));
      setExecution({
        requestJson,
        responseJson: JSON.stringify(
          { error: err instanceof Error ? err.message : 'MCP request failed' },
          null,
          2,
        ),
        ok: false,
        statusLabel: 'HTTP Error',
        latencyMs,
      });
    } finally {
      setRunningTool(false);
    }
  }

  async function handleReadResource(uri: string) {
    setReadingUri(uri);
    try {
      const reqId = `res-${rpcSeqRef.current++}`;
      const res = await pulsepoApi.callMcp<Record<string, unknown>>({
        jsonrpc: '2.0',
        id: reqId,
        method: 'resources/read',
        params: { uri },
      });
      setResourcePreview({ uri, body: JSON.stringify(res, null, 2) });
    } catch (err) {
      setResourcePreview({
        uri,
        body: JSON.stringify(
          { error: err instanceof Error ? err.message : 'Unable to read resource' },
          null,
          2,
        ),
      });
    } finally {
      setReadingUri(null);
    }
  }

  function handleCopyResponse() {
    if (!execution?.responseJson) return;
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(execution.responseJson);
    }
    setCopiedResponse(true);
    window.setTimeout(() => setCopiedResponse(false), 1800);
  }

  const activeDescriptor = tools.find((item) => item.name === selectedTool);

  return (
    <div className="space-y-5">
      {/* Header & Endpoints Strip */}
      <div data-tour="developer-playground">
        <SurfaceCard className="p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <SectionBadge tone="midnight">
                <Terminal className="h-3 w-3 text-[#C50041]" aria-hidden="true" />
                <span>Developer Playground · MCP</span>
              </SectionBadge>
              <SectionBadge tone="emerald">
                <Server className="h-3 w-3" aria-hidden="true" />
                <span>
                  {info?.server ?? 'PulsePO MCP'} · {tools.length} {t('outils', 'tools')} ·{' '}
                  {resources.length} {t('ressources', 'resources')}
                </span>
              </SectionBadge>
            </div>
            <h2 className="font-display text-lg font-semibold text-[#1B0442]">
              {t('Testeur MCP interactif & intégration clients IA', 'Interactive MCP Tester & AI Client Setup')}
            </h2>
            <p className="text-xs text-[#615C6B]">
              {t(
                'Exécutez les outils PulsePO en direct via JSON-RPC 2.0 et connectez Claude, ChatGPT, Gemini CLI, Antigravity ou Cursor.',
                'Invoke PulsePO tools live over JSON-RPC 2.0 and connect Claude, ChatGPT, Gemini CLI, Antigravity, or Cursor.',
              )}
            </p>
          </div>

          <button
            type="button"
            disabled={loadingMeta}
            onClick={() => setLoadTick((n) => n + 1)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8E1DA] bg-[#FFFCF9] px-3 py-1.5 text-xs font-semibold text-[#1B0442] transition hover:border-[#C50041]/40 hover:text-[#C50041] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingMeta ? 'animate-spin' : ''}`} />
            {t('Rafraîchir', 'Refresh')}
          </button>
        </div>

        <div className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="rounded-xl border border-[#E8E1DA] bg-[#FFFCF9] px-3 py-2 text-xs">
            <span className="block text-[10px] font-semibold uppercase tracking-wide text-[#615C6B]">
              {t('Endpoint FastAPI MCP natif (local)', 'Native FastAPI MCP Endpoint (local)')}
            </span>
            <code className="mt-0.5 block font-mono text-[11px] font-semibold text-[#5E0028]">
              {info?.native_mcp_endpoint ?? '/mcp'} (Streamable HTTP)
            </code>
          </div>
          <div className="rounded-xl border border-[#E8E1DA] bg-[#FFFCF9] px-3 py-2 text-xs">
            <span className="block text-[10px] font-semibold uppercase tracking-wide text-[#615C6B]">
              {t('Endpoint Cloudflare Edge (production live)', 'Cloudflare Edge Endpoint (live production)')}
            </span>
            <code className="mt-0.5 block truncate font-mono text-[11px] font-semibold text-[#1B0442]">
              https://edc-thiga.pages.dev/api/mcp
            </code>
          </div>
        </div>
      </SurfaceCard>
      </div>

      {/* Live MCP Tool Invoker + Response Inspector */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <SurfaceCard className="space-y-4 p-4 lg:col-span-5">
          <div className="space-y-1.5">
            <label
              htmlFor="mcp-tool-select"
              className="block text-[11px] font-semibold uppercase tracking-wide text-[#615C6B]"
            >
              {t('Outil MCP à tester (tools/call)', 'MCP tool to invoke (tools/call)')}
            </label>
            <select
              id="mcp-tool-select"
              value={selectedTool}
              onChange={(e) => handleSelectTool(e.target.value)}
              className="w-full rounded-lg border border-[#E8E1DA] bg-[#FFFCF9] px-3 py-2 font-mono text-xs font-semibold text-[#1B0442] focus:border-[#C50041] focus:bg-white focus:outline-none"
            >
              {tools.map((tool) => (
                <option key={tool.name} value={tool.name}>
                  {tool.name}
                </option>
              ))}
            </select>
            {activeDescriptor?.description && (
              <p className="text-[11px] text-[#615C6B]">{activeDescriptor.description}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="mcp-args-json"
                className="text-[11px] font-semibold uppercase tracking-wide text-[#615C6B]"
              >
                {t('Arguments JSON', 'JSON Arguments')}
              </label>
              <button
                type="button"
                onClick={() => {
                  setArgsText(presetForTool(selectedTool));
                  setArgsError(null);
                }}
                className="text-[11px] font-semibold text-[#5E0028] hover:text-[#C50041]"
              >
                {t('Pré-remplissage démo', 'Load demo preset')}
              </button>
            </div>
            <textarea
              id="mcp-args-json"
              rows={7}
              value={argsText}
              onChange={(e) => setArgsText(e.target.value)}
              className="w-full rounded-xl border border-[#E8E1DA] bg-[#FFFCF9] p-3 font-mono text-[11px] leading-relaxed text-[#1A1A1A] focus:border-[#C50041] focus:bg-white focus:outline-none"
            />
            {argsError && <p className="text-[11px] font-medium text-[#DC2626]">{argsError}</p>}
          </div>

          <button
            type="button"
            disabled={runningTool}
            onClick={() => void handleExecuteTool()}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#C50041] px-4 text-xs font-semibold text-white shadow-xs transition hover:bg-[#5E0028] disabled:opacity-50"
          >
            {runningTool ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            <span>{t('Exécuter via MCP (JSON-RPC 2.0)', 'Execute via MCP (JSON-RPC 2.0)')}</span>
          </button>

          {/* Clickable MCP Resources */}
          <div className="space-y-2 border-t border-[#E8E1DA] pt-3">
            <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#615C6B]">
              <Database className="h-3.5 w-3.5 text-[#5E0028]" />
              {t('Ressources MCP (resources/read)', 'MCP Resources (resources/read)')}
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {resources.map((res) => (
                <button
                  key={res.uri}
                  type="button"
                  disabled={readingUri === res.uri}
                  onClick={() => void handleReadResource(res.uri)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8E1DA] bg-[#FFFCF9] px-2.5 py-1 font-mono text-[11px] font-medium text-[#5E0028] transition hover:border-[#C50041] hover:bg-[#FAE9F0]"
                >
                  {readingUri === res.uri && <Loader2 className="h-3 w-3 animate-spin" />}
                  <span>{res.uri}</span>
                </button>
              ))}
            </div>
          </div>
        </SurfaceCard>

        {/* Request / Response Output Console */}
        <SurfaceCard className="flex flex-col space-y-3 p-4 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-xs font-semibold uppercase tracking-wide text-[#1B0442]">
              {t('Console JSON-RPC 2.0', 'JSON-RPC 2.0 Console')}
            </h3>
            {execution && (
              <div className="flex items-center gap-2">
                <SectionBadge tone={execution.ok ? 'emerald' : 'danger'}>
                  {execution.ok ? (
                    <CheckCircle2 className="h-3 w-3" />
                  ) : (
                    <XCircle className="h-3 w-3" />
                  )}
                  <span className="font-mono">{execution.statusLabel}</span>
                </SectionBadge>
                <SectionBadge tone="sand">
                  <Clock className="h-3 w-3" />
                  <span className="font-mono tabular-nums">{execution.latencyMs} ms</span>
                </SectionBadge>
                <button
                  type="button"
                  onClick={handleCopyResponse}
                  className="inline-flex items-center gap-1 rounded-md border border-[#E8E1DA] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#5E0028] hover:bg-[#FAE9F0]"
                >
                  {copiedResponse ? <Check className="h-3 w-3 text-[#047857]" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedResponse ? t('Copié', 'Copied') : t('Copier', 'Copy')}</span>
                </button>
              </div>
            )}
          </div>

          {!execution ? (
            <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-[#D8CEC5] bg-[#FFFCF9] p-8 text-center">
              <Terminal className="h-6 w-6 text-[#5E0028]" />
              <p className="mt-2 font-display text-xs font-semibold text-[#1B0442]">
                {t('Prêt à tester un outil MCP en direct', 'Ready to invoke an MCP tool live')}
              </p>
              <p className="mt-1 max-w-md text-[11px] text-[#615C6B]">
                {t(
                  'Choisissez un outil (ex. run_devils_advocate ou scan_import_file avec payload EICAR) puis cliquez sur « Exécuter via MCP ».',
                  'Pick a tool (e.g. run_devils_advocate or scan_import_file with an EICAR test payload) and click "Execute via MCP".',
                )}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <span className="mb-1 block font-mono text-[10px] font-semibold uppercase text-[#615C6B]">
                  {t('Requête envoyée → POST /api/mcp', 'Request sent → POST /api/mcp')}
                </span>
                <pre className="max-h-36 overflow-auto rounded-xl border border-[#E8E1DA] bg-[#F7F3EF] p-3 font-mono text-[11px] text-[#1A1A1A] scrollbar-thin">
                  <code>{execution.requestJson}</code>
                </pre>
              </div>
              <div>
                <span className="mb-1 block font-mono text-[10px] font-semibold uppercase text-[#615C6B]">
                  {t('Réponse MCP formatée', 'Formatted MCP Response')}
                </span>
                <pre
                  data-slot="mcp-response-json"
                  className="max-h-72 overflow-auto rounded-xl border border-[#1B0442]/15 bg-[#1B0442] p-3 font-mono text-[11px] leading-relaxed text-[#FFFCF9] scrollbar-thin"
                >
                  <code>{execution.responseJson}</code>
                </pre>
              </div>
            </div>
          )}

          {resourcePreview && (
            <div className="border-t border-[#E8E1DA] pt-3">
              <div className="mb-1 flex items-center justify-between">
                <span className="font-mono text-[11px] font-semibold text-[#5E0028]">
                  Resource · {resourcePreview.uri}
                </span>
                <button
                  type="button"
                  onClick={() => setResourcePreview(null)}
                  className="text-[11px] text-[#615C6B] hover:text-[#1A1A1A]"
                >
                  {t('Fermer', 'Close')}
                </button>
              </div>
              <pre className="max-h-48 overflow-auto rounded-xl border border-[#E8E1DA] bg-[#FFFCF9] p-3 font-mono text-[11px] text-[#1A1A1A] scrollbar-thin">
                <code>{resourcePreview.body}</code>
              </pre>
            </div>
          )}
        </SurfaceCard>
      </div>

      {/* Step-by-Step Tutorials */}
      <McpClientTutorials />
    </div>
  );
}
