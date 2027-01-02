import * as z from 'zod';
import type { FeatureItem, FeedbackItem, SegmentConflict } from '../types/domain';
import { getFeatureArr, isFeedbackQuarantined, isFeatureSecurityVeto } from '../utils/format';

export const FeedbackFilterPredicateSchema = z.object({
  segment: z.enum(['enterprise', 'mid_market', 'smb']).optional(),
  channel: z.enum(['email', 'support_ticket', 'in_app', 'community']).optional(),
  churn_risk: z.boolean().optional(),
  min_arr_eur: z.number().nonnegative().optional(),
  only_quarantined: z.boolean().optional(),
  only_conflicts: z.boolean().optional(),
  theme: z.string().min(1).optional(),
  query: z.string().min(1).optional(),
});
export type FeedbackFilterPredicate = z.infer<typeof FeedbackFilterPredicateSchema>;

export const BacklogFilterPredicateSchema = z.object({
  moscow: z.enum(['Must', 'Should', 'Could', 'Wont']).optional(),
  only_security: z.boolean().optional(),
  only_unvalidated_effort: z.boolean().optional(),
  only_single_customer: z.boolean().optional(),
  only_oversized_split: z.boolean().optional(),
  min_arr_eur: z.number().nonnegative().optional(),
  max_story_points: z.number().int().positive().optional(),
  query: z.string().min(1).optional(),
});
export type BacklogFilterPredicate = z.infer<typeof BacklogFilterPredicateSchema>;

export interface PredicateChip {
  key: string;
  label: string;
}

export interface CompiledFilterResult<TPredicate> {
  predicate: TPredicate;
  activeChips: PredicateChip[];
  matched: boolean;
}

export interface ProactiveFilterSuggestion<TPredicate> {
  id: string;
  label: string;
  count: number;
  predicate: TPredicate;
  chips: PredicateChip[];
}

const STOPWORDS = new Set([
  'le', 'la', 'les', 'de', 'du', 'des', 'un', 'une', 'et', 'ou', 'sur', 'avec', 'pour', 'dans',
  'par', 'en', 'au', 'aux', 'ce', 'ces', 'qui', 'que', 'plus', 'moins', 'seul', 'seuls', 'non',
  'clients', 'client', 'retours', 'retour', 'sujets', 'sujet', 'features', 'feature', 'filtre',
  'filtrer', 'montre', 'afficher', 'show', 'with', 'for', 'the', 'and', 'on', 'only', 'all',
  'items', 'issues', 'feedback', 'feedbacks', 'over', 'above', 'under', 'than', 'from',
]);

function normalizeText(raw: string): string {
  return raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function parseArrThreshold(raw: string): { value?: number; stripped: string } {
  const regex =
    /(?:>=|>|sup[eé]rieur\s+[aà]|au\s+moins|plus\s+de|over|above|min)?\s*(\d+(?:[.,]\d+)?)\s*(k\s*€|k\s*eur|k|€|eur)\b/i;
  const match = raw.match(regex);
  if (!match) return { stripped: raw };
  const numeric = Number(match[1].replace(',', '.'));
  if (!Number.isFinite(numeric)) return { stripped: raw };
  const value = match[2].toLowerCase().startsWith('k') ? Math.round(numeric * 1000) : Math.round(numeric);
  return { value, stripped: raw.replace(match[0], ' ') };
}

function formatArrChip(eur: number, locale: 'fr' | 'en'): string {
  const k = Math.round(eur / 1000);
  if (locale === 'en') return `ARR ≥ €${eur >= 1000 ? `${k}k` : eur}`;
  return `ARR ≥ ${eur >= 1000 ? `${k} k€` : `${eur} €`}`;
}

function extractRemainderQuery(text: string): string | undefined {
  const words = text
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w));
  return words.length > 0 ? words.join(' ') : undefined;
}

function applyPatternRules(
  input: string,
  target: Record<string, unknown>,
  rules: Array<[RegExp, string, unknown]>,
): string {
  let remainder = input;
  for (const [pattern, field, value] of rules) {
    if (pattern.test(remainder)) {
      target[field] = value;
      remainder = remainder.replace(pattern, ' ');
    }
  }
  return remainder;
}

const FEEDBACK_NL_RULES: Array<[RegExp, string, unknown]> = [
  [/\b(enterprise|grands?\s+comptes?)\b/g, 'segment', 'enterprise'],
  [/\b(mid[-\s]?market|eti)\b/g, 'segment', 'mid_market'],
  [/\b(smb|pme|tpe|self[-\s]?serve)\b/g, 'segment', 'smb'],
  [/\b(e-?mail|mails?)\b/g, 'channel', 'email'],
  [/\b(tickets?|support|zendesk)\b/g, 'channel', 'support_ticket'],
  [/\b(in[-\s]?app)\b/g, 'channel', 'in_app'],
  [/\b(communaute|community)\b/g, 'channel', 'community'],
  [/\b(churn|resiliation|risque\s+churn|at[-\s]?risk|menace)\b/g, 'churn_risk', true],
  [/\b(quarantaine|suspects?|a\s+verifier|needs\s+review|injection)\b/g, 'only_quarantined', true],
  [/\b(conflits?|tensions?|opposition|vs\s+smb)\b/g, 'only_conflicts', true],
  [/\b(sso|saml|scim|rbac|soc2)\b/g, 'theme', 'sso'],
  [/\b(perf|performance|lenteur|latence|virtualisation)\b/g, 'theme', 'perf'],
  [/\b(exports?|pdf|csv)\b/g, 'theme', 'export'],
];

const BACKLOG_NL_RULES: Array<[RegExp, string, unknown]> = [
  [/\bmust\b/g, 'moscow', 'Must'],
  [/\bshould\b/g, 'moscow', 'Should'],
  [/\bcould\b/g, 'moscow', 'Could'],
  [/\bwon'?t\b/g, 'moscow', 'Wont'],
  [/\b(securite|security|conformite|compliance|soc2|rgpd)\b/g, 'only_security', true],
  [
    /\b(effort\s+(?:ia\s+)?(?:non\s+valide|a\s+valider)|unvalidated\s+effort|hypothese\s+ia|valider\s+par\s+dev)\b/g,
    'only_unvalidated_effort',
    true,
  ],
  [
    /\b((?:1|un)\s+seul\s+client|1\s+client|single[-\s]?(?:client|customer)|bruyants?|noisy)\b/g,
    'only_single_customer',
    true,
  ],
  [
    /(?:\ba\s+decouper\b|\bdecouper\b|\bsplit\b|\boversized\b|>\s*8\s*(?:pts?|points?))/g,
    'only_oversized_split',
    true,
  ],
];

export function buildFeedbackPredicateChips(
  p: FeedbackFilterPredicate,
  locale: 'fr' | 'en' = 'fr',
): PredicateChip[] {
  const chips: PredicateChip[] = [];
  if (p.segment) {
    const label = p.segment === 'enterprise' ? 'Enterprise' : p.segment === 'mid_market' ? 'Mid-Market' : 'SMB';
    chips.push({ key: 'segment', label: `Segment : ${label}` });
  }
  if (p.channel) {
    chips.push({
      key: 'channel',
      label: `${locale === 'en' ? 'Channel' : 'Canal'} : ${p.channel.replace('_', ' ')}`,
    });
  }
  if (p.churn_risk) {
    chips.push({ key: 'churn_risk', label: locale === 'en' ? 'Churn risk: Yes' : 'Churn : Oui' });
  }
  if (typeof p.min_arr_eur === 'number') {
    chips.push({ key: 'min_arr_eur', label: formatArrChip(p.min_arr_eur, locale) });
  }
  if (p.only_quarantined) {
    chips.push({ key: 'only_quarantined', label: locale === 'en' ? 'Needs review' : 'À vérifier' });
  }
  if (p.only_conflicts) {
    chips.push({
      key: 'only_conflicts',
      label: locale === 'en' ? 'Segment tensions' : 'Tensions Enterprise vs SMB',
    });
  }
  if (p.theme) {
    chips.push({ key: 'theme', label: `${locale === 'en' ? 'Theme' : 'Thème'} : ${p.theme}` });
  }
  if (p.query) {
    chips.push({ key: 'query', label: `${locale === 'en' ? 'Keyword' : 'Mot-clé'} : « ${p.query} »` });
  }
  return chips;
}

export function parseFeedbackFilterQuery(
  nl: string,
  locale: 'fr' | 'en' = 'fr',
): CompiledFilterResult<FeedbackFilterPredicate> {
  const trimmed = nl.trim();
  if (!trimmed) return { predicate: {}, activeChips: [], matched: false };

  const raw: Record<string, unknown> = {};
  const arr = parseArrThreshold(trimmed);
  if (typeof arr.value === 'number') raw.min_arr_eur = arr.value;

  const remainder = applyPatternRules(normalizeText(arr.stripped), raw, FEEDBACK_NL_RULES);
  const query = extractRemainderQuery(remainder);
  if (query) raw.query = query;

  const parsed = FeedbackFilterPredicateSchema.safeParse(raw);
  const predicate = parsed.success ? parsed.data : {};
  const activeChips = buildFeedbackPredicateChips(predicate, locale);
  return { predicate, activeChips, matched: activeChips.length > 0 };
}

export function buildBacklogPredicateChips(
  p: BacklogFilterPredicate,
  locale: 'fr' | 'en' = 'fr',
): PredicateChip[] {
  const chips: PredicateChip[] = [];
  if (p.moscow) chips.push({ key: 'moscow', label: `MoSCoW : ${p.moscow}` });
  if (p.only_security) {
    chips.push({ key: 'only_security', label: locale === 'en' ? 'Security requirement' : 'Prérequis sécurité' });
  }
  if (p.only_unvalidated_effort) {
    chips.push({
      key: 'only_unvalidated_effort',
      label: locale === 'en' ? 'Unvalidated AI effort' : 'Effort IA non validé',
    });
  }
  if (p.only_single_customer) {
    chips.push({
      key: 'only_single_customer',
      label: locale === 'en' ? 'Single-client signal' : 'Signal 1 seul client',
    });
  }
  if (p.only_oversized_split) {
    chips.push({
      key: 'only_oversized_split',
      label: locale === 'en' ? 'Needs split (> 8 pts)' : 'À découper (> 8 pts)',
    });
  }
  if (typeof p.max_story_points === 'number') {
    chips.push({ key: 'max_story_points', label: `≤ ${p.max_story_points} pts` });
  }
  if (typeof p.min_arr_eur === 'number') {
    chips.push({ key: 'min_arr_eur', label: formatArrChip(p.min_arr_eur, locale) });
  }
  if (p.query) {
    chips.push({ key: 'query', label: `${locale === 'en' ? 'Keyword' : 'Mot-clé'} : « ${p.query} »` });
  }
  return chips;
}

export function parseBacklogFilterQuery(
  nl: string,
  locale: 'fr' | 'en' = 'fr',
): CompiledFilterResult<BacklogFilterPredicate> {
  const trimmed = nl.trim();
  if (!trimmed) return { predicate: {}, activeChips: [], matched: false };

  const raw: Record<string, unknown> = {};
  const arr = parseArrThreshold(trimmed);
  if (typeof arr.value === 'number') raw.min_arr_eur = arr.value;

  let text = normalizeText(arr.stripped);
  const maxPtsMatch = text.match(/(?:<=|max|moins\s+de|under)\s*(\d+)\s*(?:pts?|points?)\b/);
  if (maxPtsMatch) {
    const pts = Number(maxPtsMatch[1]);
    if (Number.isInteger(pts) && pts > 0) {
      raw.max_story_points = pts;
      text = text.replace(maxPtsMatch[0], ' ');
    }
  }

  const remainder = applyPatternRules(text, raw, BACKLOG_NL_RULES);
  const query = extractRemainderQuery(remainder);
  if (query) raw.query = query;

  const parsed = BacklogFilterPredicateSchema.safeParse(raw);
  const predicate = parsed.success ? parsed.data : {};
  const activeChips = buildBacklogPredicateChips(predicate, locale);
  return { predicate, activeChips, matched: activeChips.length > 0 };
}

export function applyFeedbackPredicate(
  feedbacks: FeedbackItem[],
  conflicts: SegmentConflict[],
  predicate: FeedbackFilterPredicate,
): FeedbackItem[] {
  const conflictFbIds = new Set<string>();
  const conflictThemes = new Set<string>();
  for (const c of conflicts) {
    (c.enterprise_feedback_ids ?? []).forEach((id) => conflictFbIds.add(id));
    (c.smb_feedback_ids ?? []).forEach((id) => conflictFbIds.add(id));
    if (c.theme) conflictThemes.add(normalizeText(c.theme));
  }

  return feedbacks.filter((fb) => {
    if (predicate.segment && fb.segment !== predicate.segment) return false;
    if (predicate.channel && fb.channel !== predicate.channel) return false;
    if (predicate.churn_risk && !fb.churn_risk) return false;
    if (typeof predicate.min_arr_eur === 'number' && (fb.arr_eur || 0) < predicate.min_arr_eur) return false;
    if (predicate.only_quarantined && !isFeedbackQuarantined(fb)) return false;
    if (predicate.only_conflicts) {
      const inIds = conflictFbIds.has(fb.id);
      const inTheme = Boolean(fb.theme && conflictThemes.has(normalizeText(fb.theme)));
      if (!inIds && !inTheme) return false;
    }
    if (predicate.theme) {
      const hay = normalizeText(`${fb.theme ?? ''} ${fb.text}`);
      if (!hay.includes(normalizeText(predicate.theme))) return false;
    }
    if (predicate.query) {
      const words = normalizeText(predicate.query).split(/\s+/).filter(Boolean);
      const hay = normalizeText(`${fb.id} ${fb.company} ${fb.theme ?? ''} ${fb.text}`);
      if (!words.every((w) => hay.includes(w))) return false;
    }
    return true;
  });
}

function countDistinctCompanies(feature: FeatureItem, feedbackMap: Map<string, FeedbackItem>): number {
  const companies = new Set<string>();
  for (const fbId of feature.feedback_ids ?? []) {
    const fb = feedbackMap.get(fbId);
    if (fb?.company) companies.add(fb.company.trim().toLowerCase());
  }
  return companies.size;
}

export function applyBacklogPredicate(
  features: FeatureItem[],
  feedbacks: FeedbackItem[],
  predicate: BacklogFilterPredicate,
): FeatureItem[] {
  const feedbackMap = new Map(feedbacks.map((fb) => [fb.id, fb]));
  return features.filter((feat) => {
    if (predicate.moscow) {
      const norm = feat.moscow.toLowerCase().replace("'", '');
      if (norm !== predicate.moscow.toLowerCase()) return false;
    }
    if (predicate.only_security && !isFeatureSecurityVeto(feat)) return false;
    if (predicate.only_unvalidated_effort) {
      if (typeof feat.effort !== 'number' && typeof feat.story_points !== 'number') return false;
    }
    if (predicate.only_single_customer && countDistinctCompanies(feat, feedbackMap) !== 1) return false;
    if (predicate.only_oversized_split && (feat.story_points ?? 0) <= 8) return false;
    if (typeof predicate.max_story_points === 'number' && (feat.story_points ?? 0) > predicate.max_story_points) {
      return false;
    }
    if (typeof predicate.min_arr_eur === 'number' && getFeatureArr(feat) < predicate.min_arr_eur) return false;
    if (predicate.query) {
      const words = normalizeText(predicate.query).split(/\s+/).filter(Boolean);
      const hay = normalizeText(`${feat.id} ${feat.title} ${feat.theme ?? ''} ${feat.description ?? ''}`);
      if (!words.every((w) => hay.includes(w))) return false;
    }
    return true;
  });
}

export function deriveProactiveFeedbackFilters(
  feedbacks: FeedbackItem[],
  conflicts: SegmentConflict[],
  locale: 'fr' | 'en' = 'fr',
): Array<ProactiveFilterSuggestion<FeedbackFilterPredicate>> {
  const candidates: Array<{ id: string; label: string; predicate: FeedbackFilterPredicate }> = [
    {
      id: 'ent-churn-50k',
      label: locale === 'en' ? 'Enterprise churn > €50k' : 'Churn Enterprise > 50 k€',
      predicate: { segment: 'enterprise', churn_risk: true, min_arr_eur: 50000 },
    },
    {
      id: 'segment-conflicts',
      label: locale === 'en' ? 'Enterprise vs SMB tensions' : 'Tensions Enterprise vs SMB',
      predicate: { only_conflicts: true },
    },
    {
      id: 'active-churn',
      label: locale === 'en' ? 'Active churn risk' : 'Risque churn actif',
      predicate: { churn_risk: true },
    },
    {
      id: 'quarantined-review',
      label: locale === 'en' ? 'Signals to review' : 'Signaux à vérifier',
      predicate: { only_quarantined: true },
    },
  ];
  return candidates
    .map((c) => ({
      ...c,
      count: applyFeedbackPredicate(feedbacks, conflicts, c.predicate).length,
      chips: buildFeedbackPredicateChips(c.predicate, locale),
    }))
    .filter((item) => item.count > 0)
    .slice(0, 4);
}

export function deriveProactiveBacklogFilters(
  features: FeatureItem[],
  feedbacks: FeedbackItem[],
  locale: 'fr' | 'en' = 'fr',
): Array<ProactiveFilterSuggestion<BacklogFilterPredicate>> {
  const candidates: Array<{ id: string; label: string; predicate: BacklogFilterPredicate }> = [
    {
      id: 'single-customer-noise',
      label: locale === 'en' ? 'Noisy items (1 client)' : 'Sujets bruyants (1 client)',
      predicate: { only_single_customer: true },
    },
    {
      id: 'unvalidated-ai-effort',
      label: locale === 'en' ? 'AI Effort · Dev to confirm' : 'Effort IA à valider par Dev',
      predicate: { only_unvalidated_effort: true },
    },
    {
      id: 'security-guardrail',
      label: locale === 'en' ? 'Security requirements' : 'Prérequis sécurité',
      predicate: { only_security: true },
    },
    {
      id: 'oversized-split',
      label: locale === 'en' ? 'Needs split (> 8 pts)' : 'À découper (> 8 pts)',
      predicate: { only_oversized_split: true },
    },
  ];
  return candidates
    .map((c) => ({
      ...c,
      count: applyBacklogPredicate(features, feedbacks, c.predicate).length,
      chips: buildBacklogPredicateChips(c.predicate, locale),
    }))
    .filter((item) => item.count > 0)
    .slice(0, 4);
}
