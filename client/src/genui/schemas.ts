import * as z from 'zod';

/**
 * PulsePO v2 — Internal Zod Generative UI Runtime (3 Separated Contracts)
 * 1. UINodeSchema    : Closed allow-list of 5 PM components (zero arbitrary JSX)
 * 2. UIActionSchema  : Typed user intents validated before execution
 * 3. UIPatchSchema   : Differential updates (upsert_node, patch_props, set_status, remove_node)
 */

export const NodeStatusSchema = z.enum(['streaming', 'ready', 'stale', 'error']);
export type NodeStatus = z.infer<typeof NodeStatusSchema>;

export const DisplacedFeatureSchema = z.object({
  id: z.string(),
  title: z.string(),
  story_points: z.number().nonnegative().optional(),
  points: z.number().nonnegative().optional(),
  arr_at_risk_eur: z.number().nonnegative().optional(),
});

export const DevilsAdvocateDrawerPropsSchema = z.object({
  feature_id: z.string(),
  feature_title: z.string(),
  reach_unit: z.string().default('utilisateurs / trimestre'),
  effort_confidence_label: z.string().default('Hypothèse IA · À valider par Dev'),
  current_rice: z.number().default(0),
  simulated_rice: z.number().default(0),
  current_rank: z.number().int().positive().default(1),
  simulated_rank: z.number().int().positive().default(1),
  sensitivity_summary: z.string().default(''),
  distinct_customers: z.number().int().nonnegative().default(0),
  single_customer_warning: z.string().nullable().optional(),
  rice_bias_note: z.string().nullable().optional(),
});

export const OpportunityCostBannerPropsSchema = z.object({
  would_exceed_must_cap: z.boolean().default(false),
  current_must_pct: z.number().min(0).max(200).default(0),
  projected_must_pct: z.number().min(0).max(200).default(0),
  must_cap_pct: z.number().min(1).max(100).default(60),
  displaced_features: z.array(DisplacedFeatureSchema).default([]),
  summary: z.string().optional(),
});

export const ComparisonColumnSchema = z.object({
  segment_label: z.string(),
  accounts_count: z.number().int().nonnegative().optional(),
  feedback_count: z.number().int().nonnegative().optional(),
  arr_eur: z.number().nonnegative().default(0),
  share_pct: z.number().min(0).max(100).optional(),
  top_requests: z.array(z.string()).default([]),
  key_quote: z.string().optional(),
});

export const ComparisonSplitCardPropsSchema = z.object({
  title: z.string().min(2),
  subtitle: z.string().optional(),
  columns: z.array(ComparisonColumnSchema).min(2).max(4),
  recommendation_summary: z.string().optional(),
});

export const DecisionCardPropsSchema = z.object({
  decision_id: z.string(),
  kind: z.enum(['promote_must', 'merge_duplicates', 'capacity_alert', 'conflict_arbitration']),
  title: z.string().min(2),
  rationale: z.string(),
  arr_impact_eur: z.number().nonnegative().default(0),
  distinct_customers: z.number().int().nonnegative().default(0),
  evidence_count: z.number().int().nonnegative().default(0),
  status: z.enum(['pending', 'approved', 'deferred', 'dismissed']).default('pending'),
  ai_generated: z.boolean().default(true),
  target_feature_id: z.string().nullable().optional(),
});

export const MvpSplitSliceSchema = z.object({
  title: z.string(),
  points: z.number().positive(),
  scope: z.string(),
});

export const StoryDoRCardPropsSchema = z.object({
  feature_id: z.string(),
  ready_score_pct: z.number().min(0).max(100).default(70),
  open_questions_tech: z.array(z.string()).default([]),
  open_questions_design: z.array(z.string()).default([]),
  mvp_split: z
    .object({
      required: z.boolean(),
      total_points: z.number().nonnegative(),
      proposed_slices: z.array(MvpSplitSliceSchema).default([]),
    })
    .nullable()
    .optional(),
});

/* 1. CONTRACT: UINodeSchema */
export const UINodeSchema = z.discriminatedUnion('component', [
  z.object({
    node_id: z.string().min(1),
    component: z.literal('DevilsAdvocateDrawer'),
    status: NodeStatusSchema.default('ready'),
    props: DevilsAdvocateDrawerPropsSchema,
  }),
  z.object({
    node_id: z.string().min(1),
    component: z.literal('OpportunityCostBanner'),
    status: NodeStatusSchema.default('ready'),
    props: OpportunityCostBannerPropsSchema,
  }),
  z.object({
    node_id: z.string().min(1),
    component: z.literal('ComparisonSplitCard'),
    status: NodeStatusSchema.default('ready'),
    props: ComparisonSplitCardPropsSchema,
  }),
  z.object({
    node_id: z.string().min(1),
    component: z.literal('DecisionCard'),
    status: NodeStatusSchema.default('ready'),
    props: DecisionCardPropsSchema,
  }),
  z.object({
    node_id: z.string().min(1),
    component: z.literal('StoryDoRCard'),
    status: NodeStatusSchema.default('ready'),
    props: StoryDoRCardPropsSchema,
  }),
]);

export type UINode = z.infer<typeof UINodeSchema>;
export type UIComponentType = UINode['component'];

/* 2. CONTRACT: UIActionSchema */
export const UIActionSchema = z.discriminatedUnion('action_type', [
  z.object({
    action_type: z.literal('approve_decision'),
    decision_id: z.string(),
    node_id: z.string().optional(),
  }),
  z.object({
    action_type: z.literal('defer_decision'),
    decision_id: z.string(),
    node_id: z.string().optional(),
  }),
  z.object({
    action_type: z.literal('dismiss_decision'),
    decision_id: z.string(),
    note: z.string().optional(),
  }),
  z.object({
    action_type: z.literal('open_devils_advocate'),
    feature_id: z.string(),
  }),
  z.object({
    action_type: z.literal('simulate_whatif_effort'),
    feature_id: z.string(),
    simulated_effort: z.number().positive(),
  }),
  z.object({
    action_type: z.literal('apply_rebalance'),
    incoming_feature_id: z.string(),
    displaced_feature_ids: z.array(z.string()),
  }),
  z.object({
    action_type: z.literal('split_story_mvp'),
    feature_id: z.string(),
  }),
  z.object({
    action_type: z.literal('export_draft_issue'),
    feature_id: z.string(),
    target: z.enum(['jira', 'linear']),
  }),
]);

export type UIAction = z.infer<typeof UIActionSchema>;

/* 3. CONTRACT: UIPatchSchema (Differential updates without full rebuild) */
export const UIPatchSchema = z.discriminatedUnion('op', [
  z.object({
    op: z.literal('upsert_node'),
    node_id: z.string().min(1),
    component: z.enum([
      'DevilsAdvocateDrawer',
      'OpportunityCostBanner',
      'ComparisonSplitCard',
      'DecisionCard',
      'StoryDoRCard',
    ]),
    status: NodeStatusSchema.optional(),
    props: z.record(z.string(), z.unknown()),
  }),
  z.object({
    op: z.literal('patch_props'),
    node_id: z.string().min(1),
    component: z
      .enum([
        'DevilsAdvocateDrawer',
        'OpportunityCostBanner',
        'ComparisonSplitCard',
        'DecisionCard',
        'StoryDoRCard',
      ])
      .optional(),
    props: z.record(z.string(), z.unknown()),
  }),
  z.object({
    op: z.literal('set_status'),
    node_id: z.string().min(1),
    status: NodeStatusSchema,
  }),
  z.object({
    op: z.literal('remove_node'),
    node_id: z.string().min(1),
  }),
]);

export type UIPatch = z.infer<typeof UIPatchSchema>;

export interface GenUIState {
  order: string[];
  nodes: Record<string, UINode>;
  rejectedCount: number;
}

export const EMPTY_GENUI_STATE: GenUIState = {
  order: [],
  nodes: {},
  rejectedCount: 0,
};

/**
 * Pure differential reducer: validates every patch & merged node with Zod `.safeParse()`.
 * Invalid patches are safely rejected without crashing or mutating valid nodes.
 */
export function applyUIPatches(prev: GenUIState, rawPatches: unknown[]): GenUIState {
  const nextNodes: Record<string, UINode> = { ...prev.nodes };
  let nextOrder = [...prev.order];
  let rejectedCount = prev.rejectedCount;

  for (const raw of rawPatches) {
    const parsedOp = UIPatchSchema.safeParse(raw);
    if (!parsedOp.success) {
      rejectedCount += 1;
      continue;
    }

    const op = parsedOp.data;
    if (op.op === 'upsert_node') {
      const parsedNode = UINodeSchema.safeParse({
        node_id: op.node_id,
        component: op.component,
        status: op.status ?? 'ready',
        props: op.props,
      });
      if (!parsedNode.success) {
        rejectedCount += 1;
        continue;
      }
      nextNodes[op.node_id] = parsedNode.data;
      if (!nextOrder.includes(op.node_id)) {
        nextOrder.push(op.node_id);
      }
    } else if (op.op === 'patch_props') {
      const existing = nextNodes[op.node_id];
      if (!existing) {
        if (!op.component) {
          rejectedCount += 1;
          continue;
        }
        const parsedNode = UINodeSchema.safeParse({
          node_id: op.node_id,
          component: op.component,
          status: 'ready',
          props: op.props,
        });
        if (!parsedNode.success) {
          rejectedCount += 1;
          continue;
        }
        nextNodes[op.node_id] = parsedNode.data;
        if (!nextOrder.includes(op.node_id)) {
          nextOrder.push(op.node_id);
        }
        continue;
      }
      const candidate = {
        ...existing,
        props: { ...existing.props, ...op.props },
      };
      const revalidated = UINodeSchema.safeParse(candidate);
      if (!revalidated.success) {
        rejectedCount += 1;
        continue;
      }
      nextNodes[op.node_id] = revalidated.data;
    } else if (op.op === 'set_status') {
      const existing = nextNodes[op.node_id];
      if (!existing) {
        rejectedCount += 1;
        continue;
      }
      nextNodes[op.node_id] = { ...existing, status: op.status };
    } else if (op.op === 'remove_node') {
      delete nextNodes[op.node_id];
      nextOrder = nextOrder.filter((id) => id !== op.node_id);
    }
  }

  return { order: nextOrder, nodes: nextNodes, rejectedCount };
}
