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
          <h3 className="text-xs font-semibold text-[#18181B]">{title}</h3>
          <p className="text-[11px] text-[#71717A]">{subtitle}</p>
        </div>
        {lowerIsBetter && (
          <span className="rounded bg-[#F8F7F4] px-2 py-0.5 font-mono text-[10px] text-[#52525B] border border-[#E5E2DC]">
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
            ? 'bg-[#3730A3]'
            : item.reference
              ? 'bg-[#9A5B32]'
              : 'bg-[#A1A1AA]';

          return (
            <div key={item.label} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span
                  className={`truncate ${
                    item.highlight
                      ? 'font-semibold text-[#3730A3]'
                      : 'font-medium text-[#27272A]'
                  }`}
                >
                  {item.label}
                </span>
                <span className="shrink-0 font-mono font-semibold text-[#18181B] tabular-nums">
                  {item.displayValue}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#E5E2DC]/80">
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
