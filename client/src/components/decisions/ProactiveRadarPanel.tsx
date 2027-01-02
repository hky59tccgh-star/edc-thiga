import { useState } from 'react';
import { BellRing, CopyPlus, MailPlus, ShieldAlert, Sun } from 'lucide-react';
import type { IncomingSignalScenario } from '../../api/v2';
import { useI18n } from '../../i18n/I18nContext';
import { AiSparkleBadge, ProactiveBadge, SurfaceCard } from '../ui/primitives';

interface ProactiveRadarPanelProps {
  workspaceMode: 'demo' | 'live';
  silentDedupCount: number;
  pendingCount: number;
  criticalAlertsSentToday: number;
  maxCriticalAlertsPerDay: number;
  cooldownHours: number;
  simulating: boolean;
  onSimulateIncoming: (scenario: IncomingSignalScenario) => Promise<unknown>;
}

export function ProactiveRadarPanel({
  workspaceMode,
  silentDedupCount,
  pendingCount,
  criticalAlertsSentToday,
  maxCriticalAlertsPerDay,
  cooldownHours,
  simulating,
  onSimulateIncoming,
}: ProactiveRadarPanelProps) {
  const { t } = useI18n();
  const [activeScenario, setActiveScenario] = useState<IncomingSignalScenario | null>(null);

  function triggerScenario(scenario: IncomingSignalScenario) {
    setActiveScenario(scenario);
    void onSimulateIncoming(scenario);
  }

  const isChurnBusy = simulating && activeScenario === 'enterprise_churn';
  const isDupBusy = simulating && activeScenario === 'duplicate_cluster';
  const tiers = [
    {
      id: 'tier-1',
      icon: CopyPlus,
      iconTone: 'text-[#059669]',
      badgeTone: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]',
      title: t('Niveau 1 · Silencieux', 'Tier 1 · Silent'),
      metric: String(silentDedupCount),
      detail: t(
        `${silentDedupCount} doublons rattachés sans interruption`,
        `${silentDedupCount} duplicates merged silently`,
      ),
    },
    {
      id: 'tier-2',
      icon: Sun,
      iconTone: 'text-[#5E0028]',
      badgeTone: 'bg-[#FAE9F0] text-[#5E0028] border-[#5E0028]/20',
      title: t('Niveau 2 · Briefing matin', 'Tier 2 · Morning briefing'),
      metric: String(pendingCount),
      detail: t(
        `${pendingCount} arbitrages préparés pour validation`,
        `${pendingCount} trade-offs queued for review`,
      ),
    },
    {
      id: 'tier-3',
      icon: ShieldAlert,
      iconTone: 'text-[#DC2626]',
      badgeTone: 'bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]',
      title: t('Niveau 3 · Alerte critique', 'Tier 3 · Critical alert'),
      metric: `${criticalAlertsSentToday}/${maxCriticalAlertsPerDay}`,
      detail: t(
        `${criticalAlertsSentToday}/${maxCriticalAlertsPerDay} alerte critique aujourd’hui · anti-bruit (${cooldownHours}h)`,
        `${criticalAlertsSentToday}/${maxCriticalAlertsPerDay} critical alert today · noise guard (${cooldownHours}h)`,
      ),
    },
  ];

  return (
    <SurfaceCard tone="sand" className="space-y-3.5 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-xs font-semibold uppercase tracking-wide text-[#1B0442]">
          {t('Radar Proactif · 3 niveaux', 'Proactive Radar · 3 tiers')}
        </h3>
        <ProactiveBadge label={t('Veille active', 'Live watch')} pulse />
      </div>

      <ol className="space-y-2">
        {tiers.map(({ id, icon: Icon, iconTone, badgeTone, title, metric, detail }) => (
          <li
            key={id}
            className="rounded-xl border border-[#E8E1DA] bg-white px-3 py-2.5 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#1B0442]">
                <Icon className={`h-3.5 w-3.5 shrink-0 ${iconTone}`} aria-hidden="true" />
                {title}
              </span>
              <span
                className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums ${badgeTone}`}
              >
                {metric}
              </span>
            </div>
            <p className="mt-1 text-[11px] leading-snug text-[#57534E]">{detail}</p>
          </li>
        ))}
      </ol>

      {workspaceMode === 'demo' && (
        <div className="space-y-2 rounded-xl border border-[#E8E1DA] bg-white p-3">
          <div className="flex items-center gap-1.5">
            <BellRing className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
            <p className="font-display text-[11px] font-semibold uppercase tracking-wide text-[#1B0442]">
              {t('Tester la proactivité en direct', 'Test proactivity live')}
            </p>
          </div>

          <div className="space-y-1.5">
            <button
              type="button"
              disabled={simulating}
              onClick={() => triggerScenario('enterprise_churn')}
              className="flex w-full items-start gap-2 rounded-lg border border-[#C50041]/35 bg-[#FFFCF9] px-3 py-2 text-left transition hover:border-[#C50041] hover:bg-[#FAE9F0]/60 disabled:opacity-50"
            >
              <MailPlus
                className={`mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C50041] ${isChurnBusy ? 'animate-pulse' : ''}`}
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-semibold text-[#5E0028]">
                  {isChurnBusy
                    ? t('Traitement…', 'Processing…')
                    : t('Simuler email client entrant', 'Simulate incoming customer email')}
                </span>
                <span className="block text-[10px] text-[#615C6B]">
                  {t(
                    '→ Niveau 3 · Alerte critique Enterprise',
                    '→ Tier 3 · Critical Enterprise alert',
                  )}
                </span>
              </span>
            </button>

            <button
              type="button"
              disabled={simulating}
              onClick={() => triggerScenario('duplicate_cluster')}
              className="flex w-full items-start gap-2 rounded-lg border border-[#E8E1DA] bg-white px-3 py-2 text-left transition hover:border-[#D8CEC5] hover:bg-[#F7F3EF] disabled:opacity-50"
            >
              <CopyPlus
                className={`mt-0.5 h-3.5 w-3.5 shrink-0 text-[#059669] ${isDupBusy ? 'animate-pulse' : ''}`}
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-semibold text-[#1B0442]">
                  {isDupBusy
                    ? t('Traitement…', 'Processing…')
                    : t('Simuler doublon', 'Simulate duplicate')}
                </span>
                <span className="block text-[10px] text-[#615C6B]">
                  {t(
                    '→ Niveau 1 · Silencieux · absorbé sans bruit',
                    '→ Tier 1 · Silent · absorbed with zero noise',
                  )}
                </span>
              </span>
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E8E1DA] pt-2.5 text-[10px] text-[#615C6B]">
        <span className="inline-flex items-center gap-1.5">
          <ProactiveBadge label={t('Veille proactive', 'Proactive watch')} />
          <span>{t('Détecté auto', 'Auto-detected')}</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <AiSparkleBadge label={t('Assistance IA', 'AI Assistance')} tone="rose" />
          <span>{t('Synthèse', 'Synthesis')}</span>
        </span>
      </div>
    </SurfaceCard>
  );
}
