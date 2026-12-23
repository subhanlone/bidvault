import { useCallback, useEffect, useState } from 'react';
import { Menu, PackageX, Receipt, ShieldAlert, X } from 'lucide-react';
import AdminLayout from '../../components/ui/AdminLayout';
import NotificationBell from '../../components/ui/NotificationBell';
import Button from '../../components/ui/Button';
import ErrorState from '../../components/ui/ErrorState';
import ReasonModal from '../../components/ui/ReasonModal';
import Textarea from '../../components/ui/Textarea';
import DepositReturns from '../../components/admin/DepositReturns';
import { useDialog } from '../../hooks/useDialog';
import { useNow } from '../../hooks/useNow';
import { useTabKeys } from '../../hooks/useTabKeys';
import { useToast } from '../../context/toast';
import { useStuckDepositReturns } from '../../queries/admin';
import { api } from '../../services/api';
import type { AdminDispute } from '../../types/api';
import type { AdminTransaction } from '../../types/openapi';
import { dateMedium, dateTimeShort, pkrCompact } from '../../utils/format';
import { paidWithText } from '../../utils/payment';

type Tab = 'pending' | 'unshipped' | 'disputes' | 'returns';
const TABS: Tab[] = ['pending', 'unshipped', 'disputes', 'returns'];
const TAB_SUBTITLE: Record<Tab, string> = {
  pending: 'Sales still awaiting payment',
  unshipped: 'Paid sales the seller has not shipped by their ship-by time',
  disputes: 'Buyer-reported problems awaiting review',
  returns: 'Bidder deposits that could not be sent back by themselves',
};

interface PendingTransaction {
  transactionId: string;
  auctionId: string;
  auctionTitle: string;
  buyerId: string;
  buyerName: string;
  sellerId: string;
  sellerName: string;
  finalAmount: number;
  status: string;
  lastPaymentError?: string;
  createdAt: string;
}

/**
 * What the seller has said about a dispute, and where the response window stands. The window is
 * advice from the backend (createdAt + 3 days), not a rule: nothing here ever disables Resolve.
 */
function SellerResponseNote({ dispute, now, full = false }: { dispute: AdminDispute; now: number; full?: boolean }) {
  if (dispute.sellerResponse && dispute.sellerRespondedAt) {
    return (
      <p className={`text-[11px] text-success-dark ${full ? '' : 'truncate'}`}>
        Seller responded {dateMedium(dispute.sellerRespondedAt)}: "{dispute.sellerResponse}"
      </p>
    );
  }
  const windowOpen = new Date(dispute.responseDueAt).getTime() > now;
  return (
    <p className={`text-[11px] ${windowOpen ? 'text-muted' : 'text-warning'}`}>
      {windowOpen
        ? `No seller response yet · window ends ${dateMedium(dispute.responseDueAt)}`
        : `No seller response · window ended ${dateMedium(dispute.responseDueAt)}`}
    </p>
  );
}

function VoidModal({ tx, onClose, onVoided }: {
  tx: PendingTransaction;
  onClose: () => void;
  onVoided: () => void;
}) {
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useDialog<HTMLDivElement>(true, onClose);

  async function handleVoid() {
    if (reason.trim().length < 3) {
      setError('Give a reason of at least 3 characters — it is kept in the audit log.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await api.post(`/admin/transactions/${tx.transactionId}/void`, { reason: reason.trim() });
      onVoided();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not void this transaction.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4" onClick={onClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="void-modal-title"
        tabIndex={-1}
        className="bg-surface rounded-xl shadow-xl w-full max-w-[440px] p-6 focus:outline-none"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 id="void-modal-title" className="font-bold text-[16px] text-navy">Void transaction</h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="text-muted hover:text-navy transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-sm"
          >
            <X size={20} />
          </button>
        </div>

        <p className="text-[13px] text-muted mb-4">
          <span className="font-semibold text-secondary">{tx.auctionTitle}</span> — {pkrCompact(tx.finalAmount)},
          winner <span className="font-semibold text-secondary">{tx.buyerName}</span>. This cannot be undone; the
          buyer will no longer be able to pay for this sale. If they paid a deposit, it goes back to them.
        </p>

        <Textarea
          label="Reason"
          placeholder="e.g. Buyer unreachable after repeated payment attempts"
          value={reason}
          onChange={e => setReason(e.target.value)}
          maxLength={500}
        />

        {error && (
          <p className="text-[13px] text-error bg-error-bg border border-error-border rounded-md px-3 py-2 mt-3">{error}</p>
        )}

        <div className="flex gap-3 mt-5">
          <Button variant="outline" onClick={onClose} className="flex-1" disabled={submitting}>Cancel</Button>
          <Button onClick={handleVoid} loading={submitting} className="flex-1">Void transaction</Button>
        </div>
      </div>
    </div>
  );
}

function ResolveModal({ dispute, now, checking, onClose, onResolved }: {
  dispute: AdminDispute;
  now: number;
  /** The latest copy of this dispute is still being fetched: the decision waits for it. */
  checking: boolean;
  onClose: () => void;
  onResolved: (resolution: 'REFUND' | 'RELEASE') => void;
}) {
  const [resolution, setResolution] = useState<'REFUND' | 'RELEASE' | null>(null);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useDialog<HTMLDivElement>(true, onClose);

  async function handleResolve() {
    if (!resolution) {
      setError('Choose whether to refund the buyer or release the payout to the seller.');
      return;
    }
    if (note.trim().length < 3) {
      setError('Give a reason of at least 3 characters — it is kept in the audit log.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await api.post(`/admin/disputes/${dispute.disputeId}/resolve`, { resolution, note: note.trim() });
      onResolved(resolution);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not resolve this dispute.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4" onClick={onClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="resolve-modal-title"
        tabIndex={-1}
        className="bg-surface rounded-xl shadow-xl w-full max-w-[480px] p-6 focus:outline-none"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 id="resolve-modal-title" className="font-bold text-[16px] text-navy">Resolve dispute</h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="text-muted hover:text-navy transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-sm"
          >
            <X size={20} />
          </button>
        </div>

        <p className="text-[13px] text-muted mb-1">
          <span className="font-semibold text-secondary">{dispute.auctionTitle}</span> — {pkrCompact(dispute.finalAmount)}
        </p>
        <div className="text-[12px] text-muted bg-bg border border-border-light rounded-md px-3 py-2 mb-4 flex flex-col gap-1.5">
          <p>Buyer ({dispute.buyerName}) said: "{dispute.reason}"</p>
          <SellerResponseNote dispute={dispute} now={now} full />
          {checking && <p role="status">Checking for the seller's latest response…</p>}
        </div>

        <div role="group" aria-label="Decision" className="grid grid-cols-2 gap-2 mb-4">
          <button
            type="button"
            aria-pressed={resolution === 'REFUND'}
            onClick={() => setResolution('REFUND')}
            className={`text-left px-3 py-2.5 rounded-md border text-[13px] font-semibold transition-colors cursor-pointer
              ${resolution === 'REFUND' ? 'border-error bg-error-bg text-error' : 'border-border-light text-tertiary hover:bg-bg'}`}
          >
            Refund buyer
            <span className="block text-[11px] font-normal mt-0.5">Seller gets no payout for this sale.</span>
          </button>
          <button
            type="button"
            aria-pressed={resolution === 'RELEASE'}
            onClick={() => setResolution('RELEASE')}
            className={`text-left px-3 py-2.5 rounded-md border text-[13px] font-semibold transition-colors cursor-pointer
              ${resolution === 'RELEASE' ? 'border-success bg-success-bg text-success-dark' : 'border-border-light text-tertiary hover:bg-bg'}`}
          >
            Release to seller ({dispute.sellerName})
            <span className="block text-[11px] font-normal mt-0.5">Marks delivered and pays the seller.</span>
          </button>
        </div>

        <Textarea
          label="Note (kept in the audit log, and shown to both parties)"
          placeholder="e.g. Buyer provided photos of damage; refunding in full."
          value={note}
          onChange={e => setNote(e.target.value)}
          maxLength={500}
        />

        {error && (
          <p className="text-[13px] text-error bg-error-bg border border-error-border rounded-md px-3 py-2 mt-3">{error}</p>
        )}

        <div className="flex gap-3 mt-5">
          <Button variant="outline" onClick={onClose} className="flex-1" disabled={submitting}>Cancel</Button>
          <Button onClick={handleResolve} loading={submitting} disabled={checking} className="flex-1">Resolve</Button>
        </div>
      </div>
    </div>
  );
}

export default function AdminTransactions() {
  const { showToast } = useToast();
  const [tab, setTab] = useState<Tab>('pending');
  const onTabKeys = useTabKeys(TABS, tab, setTab);
  const [transactions, setTransactions] = useState<PendingTransaction[]>([]);
  const [disputes, setDisputes] = useState<AdminDispute[]>([]);
  const [loadingTransactions, setLoadingTransactions] = useState(true);
  const [loadingDisputes, setLoadingDisputes] = useState(true);
  // FR-02: paid sales past their ship-by time, which an admin may refund.
  const [unshipped, setUnshipped] = useState<AdminTransaction[]>([]);
  const [loadingUnshipped, setLoadingUnshipped] = useState(true);
  const [unshippedError, setUnshippedError] = useState(false);
  const [refundingTx, setRefundingTx] = useState<AdminTransaction | null>(null);
  const { data: stuckReturns = [] } = useStuckDepositReturns();
  const [voidingTx, setVoidingTx] = useState<PendingTransaction | null>(null);
  const [resolvingDispute, setResolvingDispute] = useState<AdminDispute | null>(null);
  const [checkingDispute, setCheckingDispute] = useState(false);
  // A response window is days long, so a minute is plenty fresh for "ends" versus "ended".
  const now = useNow(60_000);

  // A failed load is its own state, not a toast over an empty tab: "Nothing awaiting payment" and
  // "No open disputes" both assert the queue is clear, which a failed request cannot know.
  const [transactionsError, setTransactionsError] = useState(false);
  const [disputesError, setDisputesError] = useState(false);

  // Pure fetches -- state changes only in the promise callbacks, so the mount effect can call
  // them directly. Loading starts true via useState; the wrapped versions below flip it back to
  // true for a *re*-fetch, for the event-handler callers. useCallback with no dependencies keeps
  // them stable, which is what lets the effect list them honestly.
  const loadTransactions = useCallback(() =>
    api.get('/admin/transactions')
      .then(d => { setTransactions(d); setTransactionsError(false); })
      .catch(() => setTransactionsError(true))
      .finally(() => setLoadingTransactions(false)), []);

  const loadDisputes = useCallback(() =>
    api.get('/admin/disputes')
      .then(d => { setDisputes(d); setDisputesError(false); })
      .catch(() => setDisputesError(true))
      .finally(() => setLoadingDisputes(false)), []);

  const loadUnshipped = useCallback(() =>
    api.get('/admin/transactions/unshipped')
      .then(d => { setUnshipped(d); setUnshippedError(false); })
      .catch(() => setUnshippedError(true))
      .finally(() => setLoadingUnshipped(false)), []);

  const fetchTransactions = () => { setLoadingTransactions(true); void loadTransactions(); };
  const fetchUnshipped = () => { setLoadingUnshipped(true); void loadUnshipped(); };
  const fetchDisputes = () => { setLoadingDisputes(true); void loadDisputes(); };

  // Both load on mount -- the disputes count badge needs the count regardless of which tab is
  // active, and it means switching tabs is a pure view toggle with nothing to fetch.
  useEffect(() => { void loadTransactions(); void loadUnshipped(); void loadDisputes(); }, [loadTransactions, loadUnshipped, loadDisputes]);

  const loading = tab === 'pending' ? loadingTransactions : tab === 'unshipped' ? loadingUnshipped : loadingDisputes;

  // The list was loaded when the page opened, and the seller can respond at any time after that.
  // Opening Resolve therefore re-reads the disputes and swaps in the current copy of this one, and
  // the decision stays disabled until that is done: an admin never rules on evidence that is
  // already out of date.
  const openResolve = (dispute: AdminDispute) => {
    setResolvingDispute(dispute);
    setCheckingDispute(true);
    api.get('/admin/disputes')
      .then(fresh => {
        setDisputes(fresh);
        setDisputesError(false);
        const current = fresh.find(d => d.disputeId === dispute.disputeId);
        if (!current) return;
        setResolvingDispute(open => (open?.disputeId === dispute.disputeId ? current : open));
        if (current.sellerRespondedAt && !dispute.sellerRespondedAt) {
          showToast({ type: 'info', title: 'The seller has responded', message: 'Their response is now shown. Read it before you decide.' });
        }
      })
      // The copy already on screen is still the best there is; the server refuses a dispute that
      // was resolved in the meantime.
      .catch(() => undefined)
      .finally(() => setCheckingDispute(false));
  };

  const handleVoided = () => {
    showToast({ type: 'success', title: 'Transaction voided', message: `${voidingTx?.auctionTitle} will no longer show as awaiting payment.` });
    setVoidingTx(null);
    fetchTransactions();
  };

  const handleResolved = (resolution: 'REFUND' | 'RELEASE') => {
    showToast({
      type: 'success',
      title: 'Dispute resolved',
      message: resolution === 'REFUND'
        ? `${resolvingDispute?.auctionTitle} — buyer refunded.`
        : `${resolvingDispute?.auctionTitle} — payout released to the seller.`,
    });
    setResolvingDispute(null);
    fetchDisputes();
  };

  return (
    <AdminLayout active="Transactions">
      {({ openMobileMenu }) => (
        <>
          <header className="bg-surface border-b border-border-light flex items-center justify-between px-4 sm:px-6 py-4 gap-3">
            <div className="flex items-center gap-3">
              <button
                className="md:hidden p-2 rounded-sm border border-border-light hover:bg-bg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                onClick={openMobileMenu}
                aria-label="Open navigation menu"
              >
                <Menu size={18} className="text-tertiary" />
              </button>
              <div>
                <h1 className="font-extrabold text-[18px] sm:text-[20px] text-navy">Transactions</h1>
                <p className="text-[12px] text-muted">{TAB_SUBTITLE[tab]}</p>
              </div>
            </div>
            <NotificationBell iconClass="text-tertiary hover:text-navy" align="right" />
          </header>

          <div role="tablist" aria-label="Transactions" onKeyDown={onTabKeys} className="flex items-center gap-1 px-4 sm:px-6 pt-4 border-b border-border-light bg-surface overflow-x-auto">
            {TABS.map(t => (
              <button
                key={t}
                type="button"
                role="tab"
                id={`transactions-tab-${t}`}
                aria-selected={tab === t}
                aria-controls="transactions-panel"
                tabIndex={tab === t ? 0 : -1}
                onClick={() => setTab(t)}
                className={`px-4 py-2.5 text-[13px] font-semibold whitespace-nowrap border-b-2 transition-colors cursor-pointer
                  ${tab === t ? 'border-primary text-primary' : 'border-transparent text-muted hover:text-secondary'}`}
              >
                {t === 'pending'
                  ? 'Awaiting Payment'
                  : t === 'unshipped'
                    ? `Not Shipped${!loadingUnshipped && !unshippedError && unshipped.length > 0 ? ` (${unshipped.length})` : ''}`
                    : t === 'disputes'
                      ? `Disputes${!loadingDisputes && !disputesError && disputes.length > 0 ? ` (${disputes.length})` : ''}`
                      : `Deposit returns${stuckReturns.length > 0 ? ` (${stuckReturns.length})` : ''}`}
              </button>
            ))}
          </div>

          <div id="transactions-panel" role="tabpanel" aria-labelledby={`transactions-tab-${tab}`} className="flex-1 overflow-auto p-4 sm:p-6">
            {tab === 'returns' ? (
              <DepositReturns />
            ) : loading ? (
              <div className="bg-surface border border-border-light rounded-md p-10 text-center text-[13px] text-muted">Loading…</div>
            ) : tab === 'pending' && transactionsError ? (
              <ErrorState title="Could not load the transactions" onRetry={fetchTransactions} />
            ) : tab === 'disputes' && disputesError ? (
              <ErrorState title="Could not load the disputes" onRetry={fetchDisputes} />
            ) : tab === 'unshipped' && unshippedError ? (
              <ErrorState title="Could not load the unshipped sales" onRetry={fetchUnshipped} />
            ) : tab === 'unshipped' ? (
              unshipped.length === 0 ? (
                <div className="bg-surface border border-border-light rounded-md flex flex-col items-center justify-center py-16 px-6 text-center">
                  <PackageX size={48} strokeWidth={1.3} className="text-success-dark mb-4" />
                  <h2 className="font-bold text-[17px] text-navy mb-2">Nothing overdue</h2>
                  <p className="text-[13px] text-muted">Every paid sale has been shipped, or is still inside its ship-by time.</p>
                </div>
              ) : (
                <div className="bg-surface border border-border-light rounded-md overflow-hidden">
                  <div className="hidden sm:grid sm:grid-cols-[1fr_130px_130px_110px_140px_100px] gap-3 px-5 py-3 text-[11px] text-placeholder font-bold uppercase tracking-[0.5px] border-b border-bg">
                    <span>Auction</span><span>Buyer</span><span>Seller</span><span>Amount</span><span>Ship by</span><span>Action</span>
                  </div>
                  <div className="flex flex-col divide-y divide-bg">
                    {unshipped.map(tx => (
                      <div key={tx.transactionId} className="grid grid-cols-1 sm:grid-cols-[1fr_130px_130px_110px_140px_100px] gap-2 sm:gap-3 sm:items-center px-5 py-4 hover:bg-surface-hover transition-colors">
                        <div className="min-w-0">
                          <p className="font-semibold text-[13px] text-secondary truncate">{tx.auctionTitle}</p>
                          {tx.payment && (
                            <p className="text-[12px] text-muted truncate">{paidWithText(tx.payment)}</p>
                          )}
                          {tx.notShippedReportedAt && (
                            <p className="text-[11px] text-warning truncate">Buyer reported it not sent {dateMedium(tx.notShippedReportedAt)}</p>
                          )}
                        </div>
                        <p className="text-[12px] text-tertiary truncate">{tx.buyerName}</p>
                        <p className="text-[12px] text-tertiary truncate">{tx.sellerName}</p>
                        <p className="font-bold text-[13px] text-navy">{pkrCompact(tx.finalAmount)}</p>
                        <p className="text-[11px] text-destructive">{tx.shipByAt ? dateTimeShort(tx.shipByAt) : '—'}</p>
                        <Button variant="outline" size="sm" onClick={() => setRefundingTx(tx)} className="w-fit">
                          Refund
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )
            ) : tab === 'pending' ? (
              transactions.length === 0 ? (
                <div className="bg-surface border border-border-light rounded-md flex flex-col items-center justify-center py-16 px-6 text-center">
                  <Receipt size={48} strokeWidth={1.3} className="text-success-dark mb-4" />
                  <h2 className="font-bold text-[17px] text-navy mb-2">Nothing awaiting payment</h2>
                  <p className="text-[13px] text-muted">Every won auction has either been paid for or has no unresolved transaction.</p>
                </div>
              ) : (
                <div className="bg-surface border border-border-light rounded-md overflow-hidden">
                  <div className="hidden sm:grid sm:grid-cols-[1fr_130px_130px_110px_140px_100px] gap-3 px-5 py-3 text-[11px] text-placeholder font-bold uppercase tracking-[0.5px] border-b border-bg">
                    <span>Auction</span><span>Buyer</span><span>Seller</span><span>Amount</span><span>Won on</span><span>Action</span>
                  </div>
                  <div className="flex flex-col divide-y divide-bg">
                    {transactions.map(tx => (
                      <div key={tx.transactionId} className="grid grid-cols-1 sm:grid-cols-[1fr_130px_130px_110px_140px_100px] gap-2 sm:gap-3 sm:items-center px-5 py-4 hover:bg-surface-hover transition-colors">
                        <div className="min-w-0">
                          <p className="font-semibold text-[13px] text-secondary truncate">{tx.auctionTitle}</p>
                          {tx.lastPaymentError && (
                            <p className="text-[11px] text-destructive truncate">Last attempt failed: {tx.lastPaymentError}</p>
                          )}
                        </div>
                        <p className="text-[12px] text-tertiary truncate">{tx.buyerName}</p>
                        <p className="text-[12px] text-tertiary truncate">{tx.sellerName}</p>
                        <p className="font-bold text-[13px] text-navy">{pkrCompact(tx.finalAmount)}</p>
                        <p className="text-[11px] text-placeholder">{dateMedium(tx.createdAt)}</p>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setVoidingTx(tx)}
                          className="w-fit"
                        >
                          Void
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )
            ) : disputes.length === 0 ? (
              <div className="bg-surface border border-border-light rounded-md flex flex-col items-center justify-center py-16 px-6 text-center">
                <ShieldAlert size={48} strokeWidth={1.3} className="text-success-dark mb-4" />
                <h2 className="font-bold text-[17px] text-navy mb-2">No open disputes</h2>
                <p className="text-[13px] text-muted">Every buyer-reported problem has been resolved.</p>
              </div>
            ) : (
              <div className="bg-surface border border-border-light rounded-md overflow-hidden">
                <div className="hidden sm:grid sm:grid-cols-[1fr_130px_130px_110px_140px_100px] gap-3 px-5 py-3 text-[11px] text-placeholder font-bold uppercase tracking-[0.5px] border-b border-bg">
                  <span>Auction</span><span>Buyer</span><span>Seller</span><span>Amount</span><span>Reported</span><span>Action</span>
                </div>
                <div className="flex flex-col divide-y divide-bg">
                  {disputes.map(d => (
                    <div key={d.disputeId} className="grid grid-cols-1 sm:grid-cols-[1fr_130px_130px_110px_140px_100px] gap-2 sm:gap-3 sm:items-center px-5 py-4 hover:bg-surface-hover transition-colors">
                      <div className="min-w-0">
                        <p className="font-semibold text-[13px] text-secondary truncate">{d.auctionTitle}</p>
                        <p className="text-[11px] text-muted truncate">"{d.reason}"</p>
                        <SellerResponseNote dispute={d} now={now} />
                      </div>
                      <p className="text-[12px] text-tertiary truncate">{d.buyerName}</p>
                      <p className="text-[12px] text-tertiary truncate">{d.sellerName}</p>
                      <p className="font-bold text-[13px] text-navy">{pkrCompact(d.finalAmount)}</p>
                      <p className="text-[11px] text-placeholder">{dateMedium(d.createdAt)}</p>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openResolve(d)}
                        className="w-fit"
                      >
                        Resolve
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {voidingTx && (
            <VoidModal tx={voidingTx} onClose={() => setVoidingTx(null)} onVoided={handleVoided} />
          )}

          {refundingTx && (
            <ReasonModal
              title="Refund buyer"
              subject={`${refundingTx.auctionTitle} · ${pkrCompact(refundingTx.finalAmount)}`}
              description={`Refunds ${refundingTx.buyerName} in full and ends the sale. ${refundingTx.sellerName} gets no payout. Both are told the reason. This cannot be undone.`}
              submitLabel="Refund buyer"
              fieldLabel="Reason (kept in the audit log, and shown to both parties)"
              placeholder="e.g. Seller unreachable for a week after the ship-by time"
              onSubmit={async reason => {
                await api.post(`/admin/transactions/${refundingTx.transactionId}/refund`, { reason });
                showToast({ type: 'success', title: 'Buyer refunded', message: `${refundingTx.auctionTitle}: the sale was refunded.` });
                setRefundingTx(null);
                fetchUnshipped();
              }}
              onClose={() => setRefundingTx(null)}
            />
          )}

          {resolvingDispute && (
            <ResolveModal dispute={resolvingDispute} now={now} checking={checkingDispute} onClose={() => setResolvingDispute(null)} onResolved={handleResolved} />
          )}
        </>
      )}
    </AdminLayout>
  );
}
