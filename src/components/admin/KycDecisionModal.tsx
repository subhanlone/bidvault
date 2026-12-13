import { useId, useState } from 'react';
import { X, AlertTriangle } from 'lucide-react';
import { Button, Textarea } from '../ui';
import { useDialog } from '../../hooks/useDialog';
import type { KycRejectReason } from '../../types/api';
import { KYC_REASON_LABEL } from '../../utils/kyc';

/**
 * Seller KYC (spec 6.8): an admin refuses documents, asks for new ones, or refuses a new payout
 * account. Each takes a reason from a fixed list; Other needs a note, which the seller is shown
 * (the server checks this too).
 */

interface Props {
  title: string;
  /** Who it is about, under the title. */
  subject: string;
  description: string;
  submitLabel: string;
  reasons: readonly KycRejectReason[];
  onSubmit: (decision: { reason: KycRejectReason; note?: string }) => Promise<void>;
  onClose: () => void;
}

export default function KycDecisionModal({ title, subject, description, submitLabel, reasons, onSubmit, onClose }: Props) {
  const reasonId = useId();
  const [reason, setReason] = useState<KycRejectReason | ''>('');
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // While the decision is being sent the dialog stays: closing it would hide a failure, and the
  // admin could take the decision for done.
  const close = () => {
    if (!loading) onClose();
  };
  const dialogRef = useDialog<HTMLDivElement>(true, close);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!reason) { setError('Choose a reason.'); return; }
    if (reason === 'OTHER' && !note.trim()) { setError('Write a note: the seller is shown it.'); return; }
    setLoading(true);
    setError(null);
    try {
      await onSubmit({ reason, ...(note.trim() ? { note: note.trim() } : {}) });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4" onClick={close}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="kyc-decision-title"
        tabIndex={-1}
        className="bg-surface rounded-xl shadow-xl w-full max-w-[440px] p-6 focus:outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2">
            <AlertTriangle size={18} className="text-error" aria-hidden="true" />
            <h2 id="kyc-decision-title" className="font-bold text-[16px] text-navy">{title}</h2>
          </div>
          <button
            type="button"
            onClick={close}
            disabled={loading}
            aria-label="Close"
            className="text-muted hover:text-navy transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-sm"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
          <p className="font-bold text-[14px] text-navy">{subject}</p>
          <p className="text-[12px] text-muted bg-bg border border-border-light rounded-md px-3 py-2">{description}</p>

          <div className="flex flex-col gap-1">
            <label htmlFor={reasonId} className="text-[13px] font-semibold text-body">Reason</label>
            <select
              id={reasonId}
              value={reason}
              onChange={(e) => { setReason(reasons.find((r) => r === e.target.value) ?? ''); setError(null); }}
              className="h-10 px-3 rounded-lg border border-border text-sm text-body bg-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <option value="">Choose a reason</option>
              {reasons.map((r) => <option key={r} value={r}>{KYC_REASON_LABEL[r]}</option>)}
            </select>
          </div>

          <Textarea
            label={reason === 'OTHER' ? 'Note for the seller' : 'Note for the seller (optional)'}
            placeholder="The seller sees this with the reason."
            value={note}
            onChange={(e) => { setNote(e.target.value); setError(null); }}
            maxLength={500}
          />

          {error && (
            <p role="alert" className="text-[13px] text-error bg-error-bg border border-error-border rounded-md px-3 py-2">{error}</p>
          )}

          <Button type="submit" loading={loading} className="w-full">{submitLabel}</Button>
        </form>
      </div>
    </div>
  );
}
