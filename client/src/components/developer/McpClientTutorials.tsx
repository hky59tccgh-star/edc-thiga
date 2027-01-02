import { Check, Copy, Lock, ShieldCheck, Terminal } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '../../i18n/I18nContext';
import { SectionBadge, SurfaceCard } from '../ui/primitives';

type ClientTabId = 'claude' | 'chatgpt' | 'gemini' | 'cursor';

interface SnippetBlock {
  id: string;
  label: string;
  language: string;
  code: string;
}

interface TutorialTab {
  id: ClientTabId;
  label: string;
  badge: string;
  summaryFr: string;
  summaryEn: string;
  snippets: SnippetBlock[];
}

const TUTORIAL_TABS: TutorialTab[] = [
  {
    id: 'claude',
    label: 'Claude Desktop & Code',
    badge: 'stdio + HTTP',
    summaryFr:
      'Connectez PulsePO en local via stdio (`claude_desktop_config.json`) ou en HTTP distant avec Claude Code.',
    summaryEn:
      'Connect PulsePO locally via stdio (`claude_desktop_config.json`) or over Streamable HTTP with Claude Code.',
    snippets: [
      {
        id: 'claude-desktop-json',
        label: 'claude_desktop_config.json (stdio local via uv)',
        language: 'json',
        code: JSON.stringify(
          {
            mcpServers: {
              pulsepo: {
                command: 'uv',
                args: ['--directory', '/path/to/edc-thiga/backend', 'run', 'pulsepo-mcp'],
                env: {
                  PULSEPO_MCP_TOKEN: 'your-token-optional',
                },
              },
            },
          },
          null,
          2,
        ),
      },
      {
        id: 'claude-code-cli',
        label: 'Claude Code CLI (HTTP distant)',
        language: 'bash',
        code: 'claude mcp add --transport http pulsepo https://edc-thiga.pages.dev/api/mcp',
      },
    ],
  },
  {
    id: 'chatgpt',
    label: 'ChatGPT (MCP)',
    badge: 'HTTPS + Bearer',
    summaryFr:
      'Dans ChatGPT → Settings → Connectors → Custom MCP Server, renseignez l’URL HTTPS distante et l’en-tête Bearer.',
    summaryEn:
      'In ChatGPT → Settings → Connectors → Custom MCP Server, enter the remote HTTPS URL and Bearer header.',
    snippets: [
      {
        id: 'chatgpt-connector',
        label: 'Configuration Connector MCP distant (HTTPS)',
        language: 'json',
        code: JSON.stringify(
          {
            name: 'PulsePO Product Cockpit',
            server_url: 'https://edc-thiga.pages.dev/api/mcp',
            native_fastapi_url: 'https://<your-tunnel>/mcp',
            auth_type: 'bearer',
            headers: {
              Authorization: 'Bearer ${PULSEPO_MCP_TOKEN}',
            },
          },
          null,
          2,
        ),
      },
    ],
  },
  {
    id: 'gemini',
    label: 'Gemini CLI & Antigravity',
    badge: 'httpUrl / stdio',
    summaryFr:
      'Ajoutez le serveur PulsePO dans `~/.gemini/settings.json` ou votre `mcp_config.json` Google Antigravity.',
    summaryEn:
      'Add the PulsePO server in `~/.gemini/settings.json` or your Google Antigravity `mcp_config.json`.',
    snippets: [
      {
        id: 'gemini-http',
        label: '~/.gemini/settings.json · mcp_config.json (FastAPI /mcp)',
        language: 'json',
        code: JSON.stringify(
          {
            mcpServers: {
              pulsepo: {
                httpUrl: 'http://127.0.0.1:8000/mcp',
                headers: {
                  Authorization: 'Bearer ${PULSEPO_MCP_TOKEN}',
                },
              },
            },
          },
          null,
          2,
        ),
      },
      {
        id: 'gemini-stdio',
        label: 'Alternative locale stdio (command / args)',
        language: 'json',
        code: JSON.stringify(
          {
            mcpServers: {
              'pulsepo-local': {
                command: 'uv',
                args: ['--directory', '/path/to/edc-thiga/backend', 'run', 'pulsepo-mcp'],
              },
            },
          },
          null,
          2,
        ),
      },
    ],
  },
  {
    id: 'cursor',
    label: 'Cursor & FastMCP CLI',
    badge: 'IDE + CLI',
    summaryFr:
      'Configurez `.cursor/mcp.json` dans votre workspace et inspectez les outils publiés via `fastmcp list`.',
    summaryEn:
      'Configure `.cursor/mcp.json` in your workspace and verify exposed tools with `fastmcp list`.',
    snippets: [
      {
        id: 'cursor-mcp-json',
        label: '.cursor/mcp.json',
        language: 'json',
        code: JSON.stringify(
          {
            mcpServers: {
              pulsepo: {
                url: 'http://127.0.0.1:8000/mcp',
                headers: {
                  Authorization: 'Bearer ${PULSEPO_MCP_TOKEN}',
                },
              },
            },
          },
          null,
          2,
        ),
      },
      {
        id: 'fastmcp-list',
        label: 'Vérification CLI FastMCP (live introspection)',
        language: 'bash',
        code: 'uv run fastmcp list http://127.0.0.1:8000/mcp',
      },
    ],
  },
];

export function McpClientTutorials() {
  const { locale, t } = useI18n();
  const [activeClient, setActiveClient] = useState<ClientTabId>('claude');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const currentTab = TUTORIAL_TABS.find((tab) => tab.id === activeClient) ?? TUTORIAL_TABS[0];

  function handleCopy(id: string, text: string) {
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text).then(() => {
        setCopiedId(id);
        window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
      });
    } else {
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    }
  }

  return (
    <SurfaceCard className="space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Terminal className="h-4 w-4 text-[#C50041]" aria-hidden="true" />
          <h3 className="font-display text-sm font-semibold text-[#1B0442]">
            {t('Tutoriels clients MCP (prêts à copier-coller)', 'MCP Client Setup Tutorials (copy-paste ready)')}
          </h3>
        </div>
        <SectionBadge tone="midnight">MCP · Streamable HTTP &amp; stdio</SectionBadge>
      </div>

      {/* Client selector tabs */}
      <div
        role="tablist"
        aria-label={t('Clients IA compatibles MCP', 'MCP-compatible AI clients')}
        className="flex flex-wrap gap-1.5 border-b border-[#E8E1DA] pb-3"
      >
        {TUTORIAL_TABS.map((tab) => {
          const isActive = tab.id === activeClient;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveClient(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                isActive
                  ? 'border-[#C50041] bg-[#FAE9F0] text-[#5E0028]'
                  : 'border-[#E8E1DA] bg-[#FFFCF9] text-[#615C6B] hover:border-[#D8CEC5] hover:text-[#1B0442]'
              }`}
            >
              <span>{tab.label}</span>
              <span className="rounded bg-white/80 px-1.5 py-0.2 font-mono text-[10px] font-medium text-[#737373]">
                {tab.badge}
              </span>
            </button>
          );
        })}
      </div>

      <div role="tabpanel" className="space-y-3">
        <p className="text-xs leading-relaxed text-[#57534E]">
          {locale === 'en' ? currentTab.summaryEn : currentTab.summaryFr}
        </p>

        <div className="space-y-3">
          {currentTab.snippets.map((snippet) => {
            const isCopied = copiedId === snippet.id;
            return (
              <div
                key={snippet.id}
                className="overflow-hidden rounded-xl border border-[#E8E1DA] bg-[#1B0442]"
              >
                <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#27095A] px-3.5 py-2">
                  <span className="font-mono text-[11px] font-medium text-[#FAE9F0]">
                    {snippet.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy(snippet.id, snippet.code)}
                    className="inline-flex items-center gap-1 rounded-md border border-white/20 bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-white transition hover:bg-white/20"
                  >
                    {isCopied ? <Check className="h-3 w-3 text-[#6EE7B7]" /> : <Copy className="h-3 w-3" />}
                    <span>{isCopied ? t('Copié', 'Copied') : t('Copier', 'Copy')}</span>
                  </button>
                </div>
                <pre className="overflow-x-auto p-3.5 font-mono text-[11px] leading-relaxed text-[#FFFCF9] scrollbar-thin">
                  <code>{snippet.code}</code>
                </pre>
              </div>
            );
          })}
        </div>
      </div>

      {/* Security Best Practices */}
      <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-3.5 text-xs text-[#047857] sm:grid-cols-3">
        <div className="flex items-start gap-2">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">{t('Auth Bearer obligatoire en prod', 'Bearer auth in production')}</p>
            <p className="mt-0.5 text-[11px] text-[#065F46]">
              {t(
                'Définissez PULSEPO_MCP_TOKEN côté serveur pour protéger /mcp.',
                'Set PULSEPO_MCP_TOKEN server-side to protect /mcp.',
              )}
            </p>
          </div>
        </div>
        <div className="flex items-start gap-2">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">{t('Zéro écriture silencieuse', 'Zero silent writes')}</p>
            <p className="mt-0.5 text-[11px] text-[#065F46]">
              {t(
                'Les mutations backlog et exports Jira/Linear exigent une validation PO explicite.',
                'Backlog mutations and Jira/Linear exports require explicit PO approval.',
              )}
            </p>
          </div>
        </div>
        <div className="flex items-start gap-2">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">{t('Scanner pré-import actif', 'Pre-import scanner active')}</p>
            <p className="mt-0.5 text-[11px] text-[#065F46]">
              {t(
                'scan_import_file bloque EICAR, magic bytes binaires et formules DDE.',
                'scan_import_file blocks EICAR, binary magic bytes, and DDE formulas.',
              )}
            </p>
          </div>
        </div>
      </div>
    </SurfaceCard>
  );
}
