import { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Plus,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { CHANNEL_I18N } from '../../i18n/messages';
import type { CreateFeedbackRequest, CreateFeedbackResponse } from '../../types/api';
import type { CustomerSegment, FeedbackChannel } from '../../types/domain';

interface FeedbackComposerProps {
  onSubmit: (payload: CreateFeedbackRequest) => Promise<CreateFeedbackResponse>;
}

const EMPTY_FORM: CreateFeedbackRequest = {
  channel: 'support_ticket',
  author_role: '',
  company: '',
  segment: 'enterprise',
  arr_eur: 45000,
  language: 'fr',
  text: '',
  mode: 'hybrid',
};

export function FeedbackComposer({ onSubmit }: FeedbackComposerProps) {
  const { locale, t } = useI18n();
  const [expanded, setExpanded] = useState(false);
  const [form, setForm] = useState<CreateFeedbackRequest>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [lastResult, setLastResult] = useState<CreateFeedbackResponse | null>(null);

  async function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.text.trim() || !form.author_role.trim() || !form.company.trim()) return;
    setSubmitting(true);
    try {
      const result = await onSubmit(form);
      setLastResult(result);
      setForm(EMPTY_FORM);
      setExpanded(false);
    } finally {
      setSubmitting(false);
    }
  }

  const lastBlocked = Boolean(
    lastResult?.quarantined ||
      lastResult?.feedback.quarantined ||
      lastResult?.feedback.is_injection,
  );

  return (
    <section className="po-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#C50041]/10 text-[#C50041]">
            <Plus className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-xs font-semibold text-[#1A1A1A]">
              {t('Ajouter un retour client', 'Add customer feedback')}
            </h2>
            <p className="text-[11px] text-[#737373]">
              {t(
                'Saisissez un retour issu d’un appel client, d’un e-mail ou d’un ticket support',
                'Log feedback from a customer call, email, or support ticket',
              )}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center gap-1 rounded-[6px] border border-[#E8E1DA] bg-white px-3 py-1.5 text-xs font-medium text-[#1A1A1A] transition hover:border-[#C50041]/40 hover:bg-[#FFFCF9]"
        >
          {expanded ? t('Masquer le formulaire', 'Hide form') : t('Nouveau retour', 'New feedback')}
          {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
      </div>

      {lastResult && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2.5 text-xs ${
            lastBlocked
              ? 'border-[#DC2626]/25 bg-[#DC2626]/6 text-[#991B1B]'
              : 'border-[#059669]/25 bg-[#059669]/6 text-[#065F46]'
          }`}
        >
          <div className="flex items-center gap-2">
            {lastBlocked ? (
              <ShieldAlert className="h-4 w-4 shrink-0 text-[#DC2626]" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#059669]" />
            )}
            <span className="font-semibold">
              {lastBlocked
                ? t(
                    `Message mis de côté pour vérification (${lastResult.feedback.id})`,
                    `Message set aside for review (${lastResult.feedback.id})`,
                  )
                : t(
                    `Retour ajouté et classé dans « ${lastResult.feedback.theme ?? 'sujet'} » (${lastResult.feedback.id})`,
                    `Feedback added and categorized under "${lastResult.feedback.theme ?? 'topic'}" (${lastResult.feedback.id})`,
                  )}
            </span>
          </div>
        </div>
      )}

      {expanded && (
        <form
          onSubmit={handleFormSubmit}
          className="space-y-3 border-t border-[#E8E1DA] bg-[#FFFCF9]/60 p-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#615C6B]">
                {t('Canal', 'Channel')}
              </label>
              <select
                value={form.channel}
                onChange={(e) =>
                  setForm((f) => ({ ...f, channel: e.target.value as FeedbackChannel }))
                }
                className="w-full rounded-lg border border-[#E8E1DA] bg-white px-2.5 py-1.5 text-xs text-[#1A1A1A] focus:border-[#C50041] focus:outline-none"
              >
                <option value="email">{CHANNEL_I18N[locale].email}</option>
                <option value="support_ticket">{CHANNEL_I18N[locale].support_ticket}</option>
                <option value="in_app">{CHANNEL_I18N[locale].in_app}</option>
                <option value="community">{CHANNEL_I18N[locale].community}</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#615C6B]">
                {t('Rôle / Interlocuteur', 'Role / Contact')}
              </label>
              <input
                type="text"
                required
                placeholder="Ex. VP Engineering"
                value={form.author_role}
                onChange={(e) => setForm((f) => ({ ...f, author_role: e.target.value }))}
                className="w-full rounded-lg border border-[#E8E1DA] bg-white px-2.5 py-1.5 text-xs text-[#1A1A1A] focus:border-[#C50041] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#615C6B]">
                {t('Entreprise', 'Company')}
              </label>
              <input
                type="text"
                required
                placeholder="Ex. NovaPay"
                value={form.company}
                onChange={(e) => setForm((f) => ({ ...f, company: e.target.value }))}
                className="w-full rounded-lg border border-[#E8E1DA] bg-white px-2.5 py-1.5 text-xs text-[#1A1A1A] focus:border-[#C50041] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#615C6B]">Segment</label>
              <select
                value={form.segment}
                onChange={(e) =>
                  setForm((f) => ({ ...f, segment: e.target.value as CustomerSegment }))
                }
                className="w-full rounded-lg border border-[#E8E1DA] bg-white px-2.5 py-1.5 text-xs text-[#1A1A1A] focus:border-[#C50041] focus:outline-none"
              >
                <option value="enterprise">Enterprise</option>
                <option value="mid_market">Mid-Market</option>
                <option value="smb">SMB</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#615C6B]">ARR (€)</label>
              <input
                type="number"
                min={0}
                step={500}
                value={form.arr_eur}
                onChange={(e) => setForm((f) => ({ ...f, arr_eur: Number(e.target.value) || 0 }))}
                className="w-full rounded-lg border border-[#E8E1DA] bg-white px-2.5 py-1.5 text-xs tabular-nums text-[#1A1A1A] focus:border-[#C50041] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <textarea
              rows={2}
              required
              minLength={5}
              placeholder={t(
                'Collez le retour client exact…',
                'Paste the customer feedback verbatim…',
              )}
              value={form.text}
              onChange={(e) => setForm((f) => ({ ...f, text: e.target.value }))}
              className="flex-1 rounded-lg border border-[#E8E1DA] bg-white px-3 py-2 text-xs text-[#1A1A1A] focus:border-[#C50041] focus:outline-none"
            />
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 self-end rounded-[6px] bg-[#C50041] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#5E0028] disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {submitting ? t('Envoi…', 'Saving…') : t('Ajouter le retour', 'Add feedback')}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
