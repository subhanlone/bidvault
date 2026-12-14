import { useEffect, useRef, useState } from 'react';
import { useApproveBank, useBankDetail, useRejectBank } from '../../queries/adminKyc';
import { useToast } from '../../context/toast';
import { Button, ErrorState } from '../ui';
import LoadingStatus from '../ui/LoadingStatus';
import KycDecisionModal from './KycDecisionModal';
import type { BankAccountView } from '../../types/api';
import { dateMedium } from '../../utils/format';
import { BANK_REJECT_REASONS, BANK_STATUS_LABEL, KYC_REASON_LABEL } from '../../utils/kyc';

/**
 * Seller KYC (spec 6.8): a verified seller's request to change their payout account. The admin sees
 * the current account and the new one side by side, and the name on the account to check the new
 * title against. Approving replaces the current account.
 */

function AccountColumn({ title, account }: { title: string; account: BankAccountView | null }) {
  return (
    <section aria-label={title} className="flex-1 min-w-0 rounded-md border border-border-light p-3">
      <h3 className="font-bold text-[12px] text-muted uppercase tracking-wide mb-2">{title}</h3>
      {account ? (
        <dl className="flex flex-col gap-2 text-[13px]">
          <div><dt className="text-[11px] text-muted">Bank</dt><dd className="font-semibold text-navy">{account.bankName}{account.isOtherBank && ' (not on the list)'}</dd></div>
          <div><dt className="text-[11px] text-muted">Account title</dt><dd className="font-semibold text-navy">{account.accountTitle ?? '—'}</dd></div>
          <div><dt className="text-[11px] text-muted">IBAN</dt><dd className="font-semibold text-navy break-all">{account.iban ?? '—'}</dd></div>
        </dl>
      ) : (
        <p className="text-[12px] text-muted">None.</p>
      )}
    </section>
  );
}

export default function BankChangeReview({ id, onDecided }: { id: string; onDecided: () => void }) {
  const detail = useBankDetail(id);
  const approve = useApproveBank();
  const reject = useRejectBank();
  const { showToast } = useToast();
  const [rejecting, setRejecting] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const loaded = detail.data !== undefined;

  // As for identity submissions: focus moves to the change once it is shown.
  useEffect(() => {
    if (loaded) headingRef.current?.focus();
  }, [loaded]);

  if (detail.isPending) return <LoadingStatus label="Loading the payout account change" />;
  if (detail.isError) {
    return <ErrorState title="Could not load this change" onRetry={() => void detail.refetch()} retrying={detail.isFetching} />;
  }
  const d = detail.data;

  const onApprove = () => {
    approve.mutate(id, {
      onSuccess: () => { showToast({ type: 'success', title: 'Payout account approved', message: d.accountName }); onDecided(); },
      onError: (err) => showToast({ type: 'error', title: 'Could not approve', message: err.message }),
    });
  };

  return (
    <article aria-labelledby="bank-detail-name" className="bg-surface border border-border-light rounded-md p-4 sm:p-5 flex flex-col gap-5">
      <header>
        <h2 id="bank-detail-name" ref={headingRef} tabIndex={-1} className="font-extrabold text-[17px] text-navy focus:outline-none">{d.accountName}</h2>
        <p className="text-[12px] text-muted">Asked on {dateMedium(d.submittedAt)} · {BANK_STATUS_LABEL[d.status]}</p>
      </header>

      <div className="flex flex-col sm:flex-row gap-3">
        <AccountColumn title="Current account" account={d.current} />
        <AccountColumn title="New account" account={d.requested} />
      </div>
      <p className="text-[12px] text-secondary">The new account title must match the name on the account: <span className="font-semibold text-navy">{d.accountName}</span>.</p>

      {d.rejectReason && (
        <p className="text-[12px] text-secondary">Refused: {KYC_REASON_LABEL[d.rejectReason]}{d.rejectNote && ` — ${d.rejectNote}`}.</p>
      )}

      {d.status === 'PENDING' && (
        <div className="flex flex-wrap gap-2 justify-end border-t border-border-light pt-4">
          <Button variant="outline" onClick={() => setRejecting(true)} disabled={approve.isPending}>Reject</Button>
          <Button variant="success" onClick={onApprove} loading={approve.isPending}>Approve</Button>
        </div>
      )}

      {rejecting && (
        <KycDecisionModal
          title="Reject this payout account"
          subject={d.accountName}
          description="Payouts keep going to the current account. The seller is told the reason."
          submitLabel="Reject"
          reasons={BANK_REJECT_REASONS}
          onClose={() => setRejecting(false)}
          onSubmit={async (body) => {
            // Only the bank reasons are offered, so the body is a bank decision.
            const reason = BANK_REJECT_REASONS.find((r) => r === body.reason);
            if (!reason) throw new Error('Choose one of the listed reasons.');
            await reject.mutateAsync({ id, body: { reason, ...(body.note ? { note: body.note } : {}) } });
            showToast({ type: 'success', title: 'Payout account rejected', message: d.accountName });
            setRejecting(false);
            onDecided();
          }}
        />
      )}
    </article>
  );
}
