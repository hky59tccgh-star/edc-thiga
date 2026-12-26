import { AlertTriangle, CheckCircle2, ShieldAlert, X } from 'lucide-react';

export interface ToastMessage {
  id: number;
  tone: 'success' | 'warning' | 'danger' | 'info';
  title: string;
  detail?: string;
}

export function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: number) => void;
}) {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex max-w-sm flex-col gap-2">
      {toasts.map((toast) => {
        const Icon =
          toast.tone === 'danger'
            ? ShieldAlert
            : toast.tone === 'warning'
              ? AlertTriangle
              : CheckCircle2;
        const borderTone =
          toast.tone === 'danger'
            ? 'border-[#DC2626]/35 bg-white text-[#18181B]'
            : toast.tone === 'warning'
              ? 'border-[#D97706]/35 bg-white text-[#18181B]'
              : 'border-[#059669]/35 bg-white text-[#18181B]';
        const iconTone =
          toast.tone === 'danger'
            ? 'text-[#DC2626]'
            : toast.tone === 'warning'
              ? 'text-[#D97706]'
              : 'text-[#059669]';

        return (
          <div
            key={toast.id}
            role="status"
            className={`flex items-start gap-2.5 rounded-xl border p-3.5 shadow-lg ${borderTone}`}
          >
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconTone}`} />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[#18181B]">{toast.title}</p>
              {toast.detail && (
                <p className="mt-0.5 text-[11px] leading-relaxed text-[#52525B]">{toast.detail}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Fermer la notification"
              className="rounded p-0.5 text-[#71717A] transition hover:bg-[#F8F7F4] hover:text-[#18181B]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
