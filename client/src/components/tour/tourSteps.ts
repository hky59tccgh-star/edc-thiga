import type { Locale } from '../../i18n/messages';
import type { WorkspaceTab } from '../../types/domain';

export interface LocalizedCopy {
  fr: string;
  en: string;
}

export interface TourStep {
  id: string;
  tab: WorkspaceTab;
  targetSelector: string;
  placement?: 'right' | 'bottom' | 'left' | 'top' | 'center';
  isAiStep?: boolean;
  badge: LocalizedCopy;
  title: LocalizedCopy;
  description: LocalizedCopy;
  tryIt: LocalizedCopy;
}

export const GUIDED_TOUR_STEPS: readonly TourStep[] = [
  {
    id: 'decision-inbox',
    tab: 'decisions',
    targetSelector: '[data-tour="decision-inbox-header"]',
    placement: 'bottom',
    badge: { fr: 'Étape 1 / 4 · Proactivité', en: 'Step 1 / 4 · Proactivity' },
    title: {
      fr: '1. Boîte de décisions proactive',
      en: '1. Proactive Decision Inbox',
    },
    description: {
      fr: 'Retrouvez chaque matin les arbitrages clés, sans bruit. Aucun changement n’est appliqué au backlog sans votre validation explicite en un clic.',
      en: 'Review key trade-offs each morning with zero alert fatigue. No backlog change is ever applied without your explicit one-click approval.',
    },
    tryIt: {
      fr: 'Cliquez sur « Approuver » sur une proposition ou simulez un email client entrant.',
      en: 'Click "Approve" on a proposal or simulate an incoming customer email to test triage.',
    },
  },
  {
    id: 'evidence-smart-filters',
    tab: 'inbox',
    targetSelector: '[data-tour="inbox-smart-filters"]',
    placement: 'bottom',
    isAiStep: true,
    badge: { fr: 'Étape 2 / 4 · Preuves clients', en: 'Step 2 / 4 · Customer Evidence' },
    title: {
      fr: '2. Fil de preuves & ✨ Filtres IA',
      en: '2. Evidence Thread & ✨ AI Smart Filters',
    },
    description: {
      fr: 'Chaque demande reste liée aux verbatims clients exacts. Les filtres IA transforment votre question en filtre précis sur vos retours importés.',
      en: 'Every request stays linked to exact customer quotes. AI smart filters turn plain-language questions into exact views across imported feedback.',
    },
    tryIt: {
      fr: 'Tapez « Enterprise churn > 50 k€ » ou importez votre propre fichier CSV/JSON.',
      en: 'Try typing "Enterprise churn > €50k" or import your own CSV/JSON file.',
    },
  },
  {
    id: 'backlog-prioritization',
    tab: 'backlog',
    targetSelector: '[data-tour="backlog-strategy"]',
    placement: 'bottom',
    badge: { fr: 'Étape 3 / 4 · Arbitrage', en: 'Step 3 / 4 · Prioritization' },
    title: {
      fr: '3. Arbitrage RICE × MoSCoW (≤ 60 %)',
      en: '3. RICE × MoSCoW Prioritization (≤ 60%)',
    },
    description: {
      fr: 'Classez vos sujets par calcul transparent et gardez vos engagements Must sous 60 % du sprint. Challengez chaque effort en direct.',
      en: 'Rank topics with transparent scoring and keep Must commitments under 60% of sprint capacity. Challenge effort assumptions before steering committee.',
    },
    tryIt: {
      fr: 'Changez le cap stratégique pour voir le classement et le sprint se recalculer.',
      en: 'Switch the strategic focus to watch rankings and sprint scope update instantly.',
    },
  },
  {
    id: 'story-studio',
    tab: 'stories',
    targetSelector: '[data-tour="story-studio-header"]',
    placement: 'bottom',
    isAiStep: true,
    badge: { fr: 'Étape 4 / 4 · Delivery & DoR', en: 'Step 4 / 4 · Delivery & DoR' },
    title: {
      fr: '4. Studio User Story & DoR',
      en: '4. User Story Studio & DoR',
    },
    description: {
      fr: 'Transformez un sujet prioritaire en User Story prête pour le sprint : critères Gherkin, scénarios QA, questions ouvertes et brouillon Jira ou Linear.',
      en: 'Turn any priority topic into a sprint-ready User Story: Gherkin criteria, QA test scenarios, open team questions, and Jira or Linear drafts.',
    },
    tryIt: {
      fr: 'Cliquez sur « Générer la Story » pour lancer la rédaction et les contrôles qualité.',
      en: 'Click "Generate Story" to draft the story and review readiness checks.',
    },
  },
];

export function pickTourText(copy: LocalizedCopy, locale: Locale): string {
  return locale === 'en' ? copy.en : copy.fr;
}
