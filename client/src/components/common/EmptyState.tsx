import type { ReactNode } from 'react';
import { AlertCircle, Inbox, Loader2 } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';

export function LoadingPanel({ label }: { label?: string }) {
  const { t } = useI18n();
  return (
    <div className="po-card flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
      <Loader2 className="h-6 w-6 animate-spin text-[#3730A3]" />
      <p className="text-sm font-medium text-[#52525B]">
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
        <h3 className="text-sm font-semibold text-[#18181B]">
          {title ?? t('Connexion au backend PulsePO impossible', 'Unable to reach PulsePO backend')}
        </h3>
        <p className="max-w-md text-xs text-[#52525B]">{detail}</p>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-1 rounded-lg bg-[#3730A3] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#4338CA]"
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
      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F8F7F4] text-[#71717A] border border-[#E5E2DC]">
        {icon ?? <Inbox className="h-5 w-5" />}
      </div>
      <div className="space-y-1">
        <h3 className="text-sm font-semibold text-[#18181B]">{title}</h3>
        <p className="max-w-md text-xs text-[#52525B]">{description}</p>
      </div>
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}
