import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pulsepoApi } from '../api/pulsepo';
import { DeveloperPlaygroundView } from '../components/developer/DeveloperPlaygroundView';
import { I18nProvider } from '../i18n/I18nContext';

describe('Developer Playground & MCP Client Tutorials', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('loads MCP metadata, switches client tutorial tabs, and executes a mocked JSON-RPC 2.0 tool call', async () => {
    vi.spyOn(pulsepoApi, 'getMcpInfo').mockResolvedValue({
      server: 'PulsePO MCP v2',
      native_mcp_endpoint: '/mcp',
      tools: [
        { name: 'get_decision_inbox', description: 'Proactive Decision Inbox' },
        { name: 'run_devils_advocate', description: "What-If Devil's Advocate" },
        { name: 'scan_import_file', description: '5-layer antivirus scan' },
      ],
      resources: [{ uri: 'ontology://backlog/prioritized', name: 'Prioritized Backlog' }],
    });

    const callMcpSpy = vi.spyOn(pulsepoApi, 'callMcp').mockImplementation(async (payload) => {
      const method = payload.method;
      if (method === 'tools/list') {
        return {
          jsonrpc: '2.0',
          result: {
            tools: [
              { name: 'get_decision_inbox', description: 'Proactive Decision Inbox' },
              { name: 'run_devils_advocate', description: "What-If Devil's Advocate" },
              { name: 'scan_import_file', description: '5-layer antivirus scan' },
            ],
          },
        };
      }
      if (method === 'resources/list') {
        return {
          jsonrpc: '2.0',
          result: {
            resources: [{ uri: 'ontology://backlog/prioritized', name: 'Prioritized Backlog' }],
          },
        };
      }
      return {
        jsonrpc: '2.0',
        result: {
          feature_id: 'FEAT-01',
          simulated_rice: 102.4,
          rank_flipped: true,
        },
      };
    });

    render(
      <I18nProvider>
        <DeveloperPlaygroundView />
      </I18nProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText(/PulsePO MCP v2/i)).toBeInTheDocument();
    });
    expect(screen.getAllByText(/https:\/\/edc-thiga\.pages\.dev\/api\/mcp/).length).toBeGreaterThanOrEqual(1);

    // Switch tutorial tabs: Claude -> ChatGPT -> Gemini & Antigravity -> Cursor
    expect(screen.getAllByText(/claude_desktop_config\.json/i).length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole('tab', { name: /ChatGPT \(MCP\)/i }));
    expect(screen.getByText(/Configuration Connector MCP distant/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Gemini CLI & Antigravity/i }));
    expect(screen.getAllByText(/~\/\.gemini\/settings\.json/i).length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole('tab', { name: /Cursor & FastMCP CLI/i }));
    expect(screen.getByText(/uv run fastmcp list/i)).toBeInTheDocument();

    // Execute run_devils_advocate via JSON-RPC 2.0
    fireEvent.click(screen.getByRole('button', { name: /Exécuter via MCP \(JSON-RPC 2\.0\)/i }));

    await waitFor(() => {
      expect(callMcpSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          jsonrpc: '2.0',
          method: 'tools/call',
          params: expect.objectContaining({
            name: 'run_devils_advocate',
            arguments: expect.objectContaining({ feature_id: 'FEAT-01', simulated_effort: 5 }),
          }),
        }),
      );
      expect(screen.getByText('200 OK')).toBeInTheDocument();
      expect(screen.getByText(/102\.4/)).toBeInTheDocument();
    });
  });
});
