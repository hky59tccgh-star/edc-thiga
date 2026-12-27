import { useI18n } from '../../i18n/I18nContext';

export interface BarChartDatum {
  label: string;
  value: number;
  displayValue: string;
  highlight?: boolean;
  reference?: boolean;
}

interface MetricBarChartProps {
  title: string;
  subtitle: string;
  data: BarChartDatum[];
  maxValue?: number;
  lowerIsBetter?: boolean;
}

export function MetricBarChart({
  title,
  subtitle,
  data,
  maxValue,
  lowerIsBetter = false,
}: MetricBarChartProps) {
  const { t } = useI18n();
  const computedMax =
    maxValue ?? Math.max(0.01, ...data.map((d) => (Number.isFinite(d.value) ? d.value : 0)));

  return (
    <div className="po-card p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-xs font-semibold text-[#1A1A1A]">{title}</h3>
          <p className="text-[11px] text-[#737373]">{subtitle}</p>
        </div>
        {lowerIsBetter && (
          <span className="rounded bg-[#FFFCF9] px-2 py-0.5 font-mono text-[10px] text-[#615C6B] border border-[#E8E1DA]">
            {t('Plus bas = meilleur', 'Lower is better')}
          </span>
        )}
      </div>

      <div className="mt-3.5 space-y-2.5">
        {data.map((item) => {
          const pct = Math.max(
            2,
            Math.min(100, Math.round((item.value / computedMax) * 100)),
          );
          const barColor = item.highlight
            ? 'bg-[#C50041]'
            : item.reference
              ? 'bg-[#5E0028]'
              : 'bg-[#A1A1AA]';

          return (
            <div key={item.label} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span
                  className={`truncate ${
                    item.highlight
                      ? 'font-semibold text-[#C50041]'
                      : 'font-medium text-[#27272A]'
                  }`}
                >
                  {item.label}
                </span>
                <span className="shrink-0 font-mono font-semibold text-[#1A1A1A] tabular-nums">
                  {item.displayValue}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#E8E1DA]/80">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
