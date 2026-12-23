import { useState } from 'react';
import { Undo2 } from 'lucide-react';
import Button from '../ui/Button';
import ErrorState from '../ui/ErrorState';
import ReasonModal from '../ui/ReasonModal';
import { useToast } from '../../context/toast';
import { useDepositReturnAction, useStuckDepositReturns } from '../../queries/admin';
import type { StuckDepositReturn } from '../../types/api';
import { dateMedium, pkr } from '../../utils/format';

const columns = 'sm:grid-cols-[1fr_120px_110px_110px_210px]';

/**
 * Bidders' deposit payments that BidVault could not send back by itself: Safepay kept refusing, or took
 * an amount we did not ask for. The admin tries again, or returns the money another way and says how.
 */
export default function DepositReturns() {
  const { showToast } = useToast();
  const { data, isPending, isError, isFetching, refetch } = useStuckDepositReturns();
  const action = useDepositReturnAction();
  const [finishing, setFinishing] = useState<StuckDepositReturn | null>(null);

  if (isPending) {
    return <div className="bg-surface border border-border-light rounded-md p-10 text-center text-[13px] text-muted">Loading…</div>;
  }
  if (isError) {
    return <ErrorState title="Could not load the deposit returns" onRetry={() => void refetch()} retrying={isFetching} />;
  }

  function retry(item: StuckDepositReturn) {
    action.mutate({ paymentId: item.paymentId }, {
      onSuccess: () => showToast({ type: 'success', title: 'Trying again', message: `The return for ${item.auctionTitle} will be tried in the next few minutes. It comes back here if it fails.` }),
      onError: (err) => showToast({ type: 'error', title: 'Could not retry', message: err.message }),
    });
  }

  return (
    <>
      {data.length === 0 ? (
        <div className="bg-surface border border-border-light rounded-md flex flex-col items-center justify-center py-16 px-6 text-center">
          <Undo2 size={48} strokeWidth={1.3} className="text-success-dark mb-4" aria-hidden="true" />
          <h2 className="font-bold text-[17px] text-navy mb-2">No returns need you</h2>
          <p className="text-[13px] text-muted">Deposits go back by themselves. One that cannot is listed here.</p>
        </div>
      ) : (
        <div className="bg-surface border border-border-light rounded-md overflow-hidden">
          <div className={`hidden sm:grid ${columns} gap-3 px-5 py-3 text-[11px] text-placeholder font-bold uppercase tracking-[0.5px] border-b border-bg`}>
            <span>Auction</span><span>Bidder</span><span>Deposit</span><span>Started</span><span>Action</span>
          </div>
          <div className="flex flex-col divide-y divide-bg">
            {data.map((item) => (
              <div key={item.paymentId} className={`grid grid-cols-1 ${columns} gap-2 sm:gap-3 sm:items-center px-5 py-4 hover:bg-surface-hover transition-colors`}>
                <div className="min-w-0">
                  <p className="font-semibold text-[13px] text-secondary truncate">{item.auctionTitle}</p>
                  <p className="text-[11px] text-muted break-all">Safepay payment {item.tracker}</p>
                  {item.lastError && <p className="text-[11px] text-destructive break-words">{item.lastError}</p>}
                </div>
                <p className="text-[12px] text-tertiary truncate">{item.bidderName}</p>
                <p className="font-bold text-[13px] text-navy">{pkr(item.amount)}</p>
                <p className="text-[11px] text-placeholder">{dateMedium(item.createdAt)}</p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    aria-label={`Retry the return for ${item.auctionTitle}`}
                    loading={action.isPending && action.variables.paymentId === item.paymentId && !finishing}
                    onClick={() => retry(item)}
                  >
                    Retry
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    aria-label={`Mark the return for ${item.auctionTitle} done by hand`}
                    onClick={() => setFinishing(item)}
                  >
                    Done by hand
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {finishing && (
        <ReasonModal
          title="Mark done by hand"
          subject={`${finishing.auctionTitle} · ${pkr(finishing.amount)}`}
          description={`Only after you have returned the money yourself, in Safepay's dashboard or by a bank transfer. ${finishing.bidderName} is told it was returned, and BidVault will not try again. This cannot be undone.`}
          submitLabel="Mark done"
          fieldLabel="How it was returned (kept in the audit log)"
          placeholder="e.g. Refunded in Safepay's dashboard on 5 January"
          onSubmit={async (note) => {
            await action.mutateAsync({ paymentId: finishing.paymentId, note });
            showToast({ type: 'success', title: 'Marked done', message: `${finishing.bidderName} has been told.` });
            setFinishing(null);
          }}
          onClose={() => setFinishing(null)}
        />
      )}
    </>
  );
}
