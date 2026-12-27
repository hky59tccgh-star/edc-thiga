import type { ReactNode } from 'react';
import { AlertCircle, Inbox, Loader2 } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';

export function LoadingPanel({ label }: { label?: string }) {
  const { t } = useI18n();
  return (
    <div className="po-card flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
      <Loader2 className="h-6 w-6 animate-spin text-[#C50041]" />
      <p className="text-sm font-medium text-[#615C6B]">
        {label ?? t('Chargement de l’espace PulsePO…', 'Loading PulsePO workspace…')}
      </p>
    </div>
  );
}

export function ErrorPanel({
  title,
  detail,
  onRetry,
}: {
  title?: string;
  detail: string;
  onRetry?: () => void;
}) {
  const { t } = useI18n();
  return (
    <div className="po-card flex flex-col items-center justify-center gap-3 border-[#DC2626]/30 bg-red-50/40 px-6 py-12 text-center">
      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#DC2626]/10 text-[#DC2626]">
        <AlertCircle className="h-5 w-5" />
      </div>
      <div className="space-y-1">
        <h3 className="text-sm font-semibold text-[#1A1A1A]">
          {title ?? t('Connexion au backend PulsePO impossible', 'Unable to reach PulsePO backend')}
        </h3>
        <p className="max-w-md text-xs text-[#615C6B]">{detail}</p>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-1 rounded-lg bg-[#C50041] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#5E0028]"
        >
          {t('Réessayer', 'Retry')}
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="po-card flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#FFFCF9] text-[#737373] border border-[#E8E1DA]">
        {icon ?? <Inbox className="h-5 w-5" />}
      </div>
      <div className="space-y-1">
        <h3 className="text-sm font-semibold text-[#1A1A1A]">{title}</h3>
        <p className="max-w-md text-xs text-[#615C6B]">{description}</p>
      </div>
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}
