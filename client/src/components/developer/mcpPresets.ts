export interface McpToolDescriptor {
  name: string;
  description?: string;
}

export interface McpResourceDescriptor {
  uri: string;
  name?: string;
  description?: string;
}

export const TOOL_PRESETS: Record<string, Record<string, unknown>> = {
  get_decision_inbox: {},
  run_devils_advocate: {
    feature_id: 'FEAT-01',
    simulated_effort: 5,
    force_must: true,
  },
  scan_import_file: {
    format: 'csv',
    filename: 'eicar_check.csv',
    content:
      'company,text\nAuditCheck,X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*',
  },
  analyze_feedbacks: {
    mode: 'offline',
  },
  prioritize_backlog: {
    strategy: 'enterprise_retention',
    sprint_capacity: 24,
  },
  generate_user_story: {
    feature_id: 'FEAT-01',
    mode: 'offline',
  },
  ask_copilot: {
    question: 'Quels comptes Enterprise menacent de résilier sans SSO ?',
  },
};

export const FALLBACK_TOOLS: McpToolDescriptor[] = [
  { name: 'get_decision_inbox', description: 'Return proactive Decision Inbox & Interrupt Budget' },
  { name: 'run_devils_advocate', description: 'What-If effort sensitivity & Opportunity Cost' },
  { name: 'scan_import_file', description: 'Run 5-layer pre-import security & EICAR scan' },
  { name: 'analyze_feedbacks', description: 'Synthesize trends & Enterprise vs SMB conflicts' },
  { name: 'prioritize_backlog', description: 'Recalculate deterministic RICE / WSJF / MoSCoW' },
  { name: 'generate_user_story', description: 'Generate INVEST User Story + Gherkin + QA + DoR' },
  { name: 'ask_copilot', description: 'Ask grounded Product Copilot over workspace evidence' },
];

export const FALLBACK_RESOURCES: McpResourceDescriptor[] = [
  { uri: 'ontology://backlog/prioritized', name: 'Prioritized Backlog Ontology' },
  { uri: 'pulsepo://workspace/summary', name: 'Workspace KPIs & Summary' },
];

export function presetForTool(toolName: string): string {
  return JSON.stringify(TOOL_PRESETS[toolName] ?? {}, null, 2);
}
