import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Trophy, CheckCircle, Clock, XCircle, Package, Star, Truck, AlertTriangle, ShieldAlert, RotateCcw, Receipt, Pencil, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/auth';
import { BuyerNavbar, RatingModal, DisputeModal, ErrorState, ReasonModal } from '../../components/ui';
import Button from '../../components/ui/Button';
import PaymentModal from '../../components/ui/PaymentModal';
import { api } from '../../services/api';
import { useNow } from '../../hooks/useNow';
import type { TransactionStatus, WonTransaction } from '../../types/openapi';
import { dateMedium, dateTimeLong, dateTimeShort, pkr } from '../../utils/format';
import LoadingStatus from '../../components/ui/LoadingStatus';
import RefundDetails from '../../components/payment/RefundDetails';
import DepositBreakdown from '../../components/payment/DepositBreakdown';
import { paidWithText } from '../../utils/payment';

// FR-14: the generated contract type, not a hand-written copy. The copy had drifted (it lacked
// sellerPhone, so the phone the server sends after payment was never shown).
type WinTransaction = WonTransaction;

const statusConfig: Record<TransactionStatus, { label: string; icon: typeof Clock; color: string; bg: string }> = {
  PENDING:   { label: 'Payment Pending',    icon: Clock,        color: 'text-warning',  bg: 'bg-warning-bg border-warning-border' },
  COMPLETED: { label: 'Awaiting Shipment',  icon: Package,      color: 'text-info',     bg: 'bg-info-bg border-info-border' },
  SHIPPED:   { label: 'Shipped',            icon: Truck,        color: 'text-primary',  bg: 'bg-primary/10 border-primary/30' },
  DELIVERED: { label: 'Delivered',          icon: CheckCircle,  color: 'text-success',  bg: 'bg-success-bg border-success-border' },
  DISPUTED:  { label: 'Under Review',       icon: ShieldAlert,  color: 'text-warning',  bg: 'bg-warning-bg border-warning-border' },
  REFUNDED:  { label: 'Refunded',           icon: RotateCcw,    color: 'text-muted',    bg: 'bg-bg border-border-light' },
  FAILED:    { label: 'Payment Failed',     icon: XCircle,      color: 'text-error',    bg: 'bg-error-bg border-error-border' },
  VOIDED:    { label: 'Cancelled',          icon: XCircle,      color: 'text-muted',    bg: 'bg-bg border-border-light' },
};

/**
 * A paid sale waiting for the seller (FR-02): the ship-by time, then, once it has passed, the
 * buyer's report, then how long the seller has before the automatic refund.
 */
function AwaitingShipment({ tx, now, onReport }: { tx: WinTransaction; now: number; onReport: () => void }) {
  if (tx.notShippedReportedAt) {
    return (
      <div className="mt-4 bg-warning-bg border border-warning-border rounded-md px-3 py-2">
        <p className="text-[12px] text-navy font-semibold flex items-center gap-1.5">
          <AlertTriangle size={13} /> You reported this item as not sent
        </p>
        <p className="text-[11px] text-muted mt-1">
          {tx.autoRefundAt
            ? `If the seller has not shipped it by ${dateTimeShort(tx.autoRefundAt)}, you are refunded automatically.`
            : 'If the seller does not ship it, you are refunded automatically.'}
        </p>
      </div>
    );
  }
  if (tx.shipByAt && new Date(tx.shipByAt).getTime() <= now) {
    return (
      <div className="mt-4">
        <p className="text-[12px] text-warning text-center mb-2">
          The seller was due to ship this by {dateTimeShort(tx.shipByAt)} and has not marked it shipped.
        </p>
        <Button
          variant="outline"
          className="w-full text-[13px] border-error text-error hover:bg-error-bg"
          onClick={onReport}
        >
          <AlertTriangle size={14} /> Report not shipped
        </Button>
      </div>
    );
  }
  return (
    <p className="mt-4 text-[12px] text-info text-center">
      {tx.shipByAt
        ? `Payment received. The seller has until ${dateTimeShort(tx.shipByAt)} to ship your item.`
        : 'Payment received — waiting for the seller to ship your item.'}
    </p>
  );
}

const PAID: TransactionStatus[] = ['COMPLETED', 'SHIPPED', 'DELIVERED', 'DISPUTED'];

/** What the winner's deposit covers, while there is still something to pay and once there is not. */
function DepositPart({ tx }: { tx: WinTransaction }) {
  if (tx.depositApplied === 0) return null;
  if (tx.status === 'PENDING' || tx.status === 'FAILED') {
    return (
      <section aria-label={`What is left to pay for ${tx.auctionTitle}`} className="mt-4 bg-bg border border-border-light rounded-md px-3 py-3">
        <DepositBreakdown price={tx.finalAmount} deposit={tx.depositApplied} rest={tx.amountDue} restLabel="Left to pay" />
        {tx.paymentDueAt && (
          <p className="mt-2 text-[12px] font-semibold text-warning">Pay by {dateTimeLong(tx.paymentDueAt)}, or you lose the deposit.</p>
        )}
      </section>
    );
  }
  if (!PAID.includes(tx.status)) return null;
  return <p className="mt-3 text-[12px] text-muted text-center">Your {pkr(tx.depositApplied)} deposit counted toward the price.</p>;
}

function WinCardSkeleton() {
  return (
    <div className="bg-surface border border-border-light rounded-xl p-5">
      <div className="flex items-start gap-4">
        <div className="bg-border-light rounded-lg size-[56px] shrink-0 animate-pulse" />
        <div className="flex-1 min-w-0">
          <div className="h-4 w-3/4 bg-border-light rounded animate-pulse mb-2" />
          <div className="h-3 w-1/3 bg-border-light rounded animate-pulse mb-1" />
          <div className="h-3 w-1/4 bg-border-light rounded animate-pulse mb-3" />
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="h-3 w-16 bg-border-light rounded animate-pulse mb-1" />
              <div className="h-5 w-32 bg-border-light rounded animate-pulse" />
            </div>
            <div className="h-7 w-28 bg-border-light rounded-full animate-pulse" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function BuyerMyWins() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [transactions, setTransactions] = useState<WinTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedTx, setSelectedTx] = useState<WinTransaction | null>(null);
  const [ratingTx, setRatingTx] = useState<WinTransaction | null>(null);
  const [disputeTx, setDisputeTx] = useState<WinTransaction | null>(null);
  const [reportingTx, setReportingTx] = useState<WinTransaction | null>(null);
  // A ship-by time is hours long; a minute is fresh enough for "passed" versus "not yet".
  const now = useNow(60_000);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<{ txId: string; message: string } | null>(null);
  const [deletingReviewTx, setDeletingReviewTx] = useState<WinTransaction | null>(null);
  const [deletingReview, setDeletingReview] = useState(false);

  async function handleDeleteReview() {
    if (!deletingReviewTx?.reviewId) return;
    setDeletingReview(true);
    try {
      await api.del(`/reviews/${deletingReviewTx.reviewId}`);
      setDeletingReviewTx(null);
      await refresh();
    } catch (err: unknown) {
      setActionError({
        txId: deletingReviewTx.transactionId,
        message: err instanceof Error ? err.message : 'Could not delete your review.',
      });
      setDeletingReviewTx(null);
    } finally {
      setDeletingReview(false);
    }
  }

  function refresh() {
    return api.get('/payments/my-wins').then(setTransactions);
  }

  // Start over from the loading state, then the same request the first load makes.
  function retryLoad() {
    setError(null);
    setLoading(true);
    refresh()
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Failed to load wins.');
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    refresh()
      .catch((err: unknown) => {
        const message = err instanceof Error ? err.message : 'Failed to load wins.';
        setError(message);
      })
      .finally(() => setLoading(false));
  }, []);

  async function handleConfirmReceipt(tx: WinTransaction) {
    setActionError(null);
    setConfirmingId(tx.transactionId);
    try {
      await api.post(`/payments/${tx.transactionId}/confirm-receipt`);
      await refresh();
    } catch (err: unknown) {
      setActionError({
        txId: tx.transactionId,
        message: err instanceof Error ? err.message : 'Could not confirm receipt.',
      });
    } finally {
      setConfirmingId(null);
    }
  }

  function handlePaymentSuccess() {
    const txId = selectedTx?.transactionId;
    setSelectedTx(null);
    api.get('/payments/my-wins')
      .then(setTransactions)
      .catch(() => {
        if (!txId) return;
        setTransactions(prev =>
          prev.map(tx => tx.transactionId === txId ? { ...tx, status: 'COMPLETED' } : tx)
        );
      });
  }

  return (
    <div className="min-h-screen bg-bg">
      <BuyerNavbar userName={user?.name} onLogout={logout} />

      <main className="max-w-[860px] mx-auto px-4 py-10">
        <div className="flex items-center gap-3 mb-8">
          <Trophy size={24} className="text-gold" />
          <h1 className="font-extrabold text-[22px] text-navy">My Wins</h1>
        </div>

        {loading ? (
          <div className="flex flex-col gap-4">
            <LoadingStatus label="Loading your wins" />
            {Array.from({ length: 3 }).map((_, i) => <WinCardSkeleton key={i} />)}
          </div>
        ) : error ? (
          <ErrorState title="Could not load wins" onRetry={retryLoad} />
        ) : transactions.length === 0 ? (
          <div className="bg-surface border border-border-light rounded-md flex flex-col items-center justify-center py-20 px-6 text-center">
            <Trophy size={48} strokeWidth={1.2} className="text-placeholder mx-auto mb-4" />
            <p className="font-bold text-[16px] text-navy mb-1">No wins yet</p>
            <p className="text-[13px] text-muted mb-5">Win an auction to see your transactions here.</p>
            <Button onClick={() => navigate('/browse')}>
              Browse Auctions
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {transactions.map(tx => {
              const cfg = statusConfig[tx.status];
              const StatusIcon = cfg.icon;

              return (
                <div key={tx.transactionId} className="bg-surface border border-border-light rounded-xl p-5">
                  <div className="flex items-start gap-4">
                    <div className="bg-navy rounded-lg size-[56px] flex items-center justify-center shrink-0 overflow-hidden">
                      {tx.auctionImageUrl
                        ? <img src={tx.auctionImageUrl} alt={tx.auctionTitle} className="w-full h-full object-cover" onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                        : <Package size={24} className="text-white/60" />
                      }
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-bold text-[14px] text-navy truncate mb-1">{tx.auctionTitle}</h3>
                      <p className="text-[12px] text-muted">
                        Seller: {tx.sellerName}
                        {/* FR-14: sent only once this sale is paid, and only if the seller gave one. */}
                        {tx.sellerPhone && (
                          <> · <a href={`tel:${tx.sellerPhone}`} className="text-primary hover:underline">{tx.sellerPhone}</a></>
                        )}
                      </p>
                      <p className="text-[11px] text-placeholder mb-3">{dateMedium(tx.createdAt)}</p>

                      <div className="flex items-center justify-between gap-3 flex-wrap">
                        <div>
                          <p className="text-[11px] text-muted">Winning Bid</p>
                          <p className="font-extrabold text-[16px] text-primary">{pkr(tx.finalAmount)}</p>
                        </div>

                        <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[11px] font-semibold ${cfg.bg} ${cfg.color}`}>
                          <StatusIcon size={12} />
                          {cfg.label}
                        </div>
                      </div>

                      <DepositPart tx={tx} />

                      {tx.status === 'PENDING' && (
                        <>
                          {tx.lastPaymentError && (
                            <p className="mt-3 text-[12px] text-error bg-error-bg border border-error-border rounded-md px-3 py-2">
                              Last attempt failed: {tx.lastPaymentError}
                            </p>
                          )}
                          <Button
                            className="mt-4 w-full text-[13px]"
                            onClick={() => setSelectedTx(tx)}
                          >
                            {tx.lastPaymentError ? 'Retry Payment' : 'Complete Payment'}
                          </Button>
                        </>
                      )}

                      {tx.status === 'FAILED' && (
                        <Button
                          variant="outline"
                          className="mt-4 w-full text-[13px] border-error text-error hover:bg-error-bg"
                          onClick={() => setSelectedTx(tx)}
                        >
                          Retry Payment
                        </Button>
                      )}

                      {tx.status === 'VOIDED' && (
                        <p className="mt-4 text-[12px] text-muted text-center">
                          This transaction was cancelled by BidVault. Contact support if you have questions.
                        </p>
                      )}

                      {tx.status === 'REFUNDED' && (
                        <>
                          {/* A refund made before the refund record existed carries no reason: say
                              why in the old words, then show the little that is known. */}
                          {!tx.refund?.reason && (
                            <p className="mt-4 text-[12px] text-muted text-center">
                              {tx.disputeReason
                                ? 'This purchase was refunded after a dispute review.'
                                : 'This purchase was refunded because the item was not sent.'}
                            </p>
                          )}
                          {tx.refund && (
                            <section
                              aria-label={`Refund details for ${tx.auctionTitle}`}
                              className="mt-4 bg-bg border border-border-light rounded-md px-3 py-2"
                            >
                              <p className="text-[12px] font-bold text-navy mb-1">Refund details</p>
                              <RefundDetails refund={tx.refund} />
                            </section>
                          )}
                        </>
                      )}

                      {tx.status === 'COMPLETED' && (
                        <AwaitingShipment tx={tx} now={now} onReport={() => setReportingTx(tx)} />
                      )}

                      {tx.status === 'DISPUTED' && (
                        <div className="mt-4 bg-warning-bg border border-warning-border rounded-md px-3 py-2">
                          <p className="text-[12px] text-navy font-semibold flex items-center gap-1.5">
                            <ShieldAlert size={13} /> An admin is reviewing your report
                          </p>
                          {tx.disputeReason && (
                            <p className="text-[11px] text-muted mt-1">"{tx.disputeReason}"</p>
                          )}
                        </div>
                      )}

                      {tx.status === 'SHIPPED' && (
                        <>
                          {tx.reviewDeadlineAt && (
                            <p className="mt-3 text-[11px] text-muted text-center">
                              Confirm receipt or report a problem by {dateTimeShort(tx.reviewDeadlineAt)} —
                              after that, receipt is confirmed automatically.
                            </p>
                          )}
                          {actionError && actionError.txId === tx.transactionId && (
                            <p className="mt-2 text-[12px] text-error bg-error-bg border border-error-border rounded-md px-3 py-2">
                              {actionError.message}
                            </p>
                          )}
                          <div className="mt-3 grid grid-cols-2 gap-2">
                            <Button
                              className="text-[13px]"
                              loading={confirmingId === tx.transactionId}
                              onClick={() => handleConfirmReceipt(tx)}
                            >
                              <Truck size={14} /> Confirm Receipt
                            </Button>
                            <Button
                              variant="outline"
                              className="text-[13px] border-error text-error hover:bg-error-bg"
                              onClick={() => setDisputeTx(tx)}
                            >
                              <AlertTriangle size={14} /> Report a Problem
                            </Button>
                          </div>
                        </>
                      )}

                      {tx.status === 'DELIVERED' && actionError && actionError.txId === tx.transactionId && (
                        <p className="mt-3 text-[12px] text-error bg-error-bg border border-error-border rounded-md px-3 py-2">
                          {actionError.message}
                        </p>
                      )}

                      {tx.status === 'DELIVERED' && !tx.reviewed && (
                        <Button
                          variant="outline"
                          className="mt-4 w-full text-[13px]"
                          onClick={() => setRatingTx(tx)}
                        >
                          <Star size={14} /> Rate Seller
                        </Button>
                      )}

                      {tx.status === 'DELIVERED' && tx.reviewed && (
                        <div className="mt-4">
                          <p className="text-[12px] text-success font-semibold text-center mb-2">
                            ✓ You rated this seller
                          </p>
                          {/* Edit/delete within reviewEditWindowHours: the server is the source of
                             truth for the deadline, so both buttons are always shown and a 409
                             past the window surfaces as an error message. */}
                          <div className="grid grid-cols-2 gap-2">
                            <Button
                              variant="outline"
                              className="text-[12px]"
                              onClick={() => setRatingTx(tx)}
                            >
                              <Pencil size={12} /> Edit Review
                            </Button>
                            <Button
                              variant="outline"
                              className="text-[12px] border-error text-error hover:bg-error-bg"
                              onClick={() => setDeletingReviewTx(tx)}
                            >
                              <Trash2 size={12} /> Delete
                            </Button>
                          </div>
                        </div>
                      )}

                      {tx.payment && tx.status !== 'REFUNDED' && (
                        <p className="mt-3 text-[12px] text-muted text-center">{paidWithText(tx.payment)}</p>
                      )}

                      {(tx.status === 'COMPLETED' || tx.status === 'DELIVERED' || tx.status === 'SHIPPED' || tx.status === 'DISPUTED' || tx.status === 'REFUNDED') && (
                        <Link
                          to={`/transactions/${tx.transactionId}/invoice`}
                          className="mt-2 text-[12px] font-semibold text-primary hover:underline flex items-center justify-center gap-1"
                        >
                          <Receipt size={13} /> View Invoice
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {selectedTx && (
        <PaymentModal
          transactionId={selectedTx.transactionId}
          auctionTitle={selectedTx.auctionTitle}
          finalAmount={selectedTx.finalAmount}
          depositApplied={selectedTx.depositApplied}
          amountDue={selectedTx.amountDue}
          onSuccess={handlePaymentSuccess}
          onClose={() => setSelectedTx(null)}
        />
      )}

      {ratingTx && (
        <RatingModal
          transactionId={ratingTx.transactionId}
          sellerName={ratingTx.sellerName}
          auctionTitle={ratingTx.auctionTitle}
          editing={ratingTx.reviewed && ratingTx.reviewId
            ? { reviewId: ratingTx.reviewId, stars: ratingTx.reviewStars ?? 0, comment: ratingTx.reviewComment }
            : undefined}
          onSuccess={() => {
            setRatingTx(null);
            void refresh();
          }}
          onClose={() => setRatingTx(null)}
        />
      )}

      {deletingReviewTx && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center px-4 z-50" onClick={() => setDeletingReviewTx(null)}>
          <div
            role="dialog"
            aria-modal="true"
            className="bg-surface rounded-xl shadow-xl w-full max-w-[420px] p-6"
            onClick={e => e.stopPropagation()}
          >
            <h2 className="font-bold text-[16px] text-navy mb-1">Delete Review?</h2>
            <p className="text-[13px] text-muted mb-5">
              Your review for "{deletingReviewTx.auctionTitle}" will be permanently removed. This cannot be undone.
            </p>
            <div className="flex gap-3">
              <Button variant="outline" className="flex-1" onClick={() => setDeletingReviewTx(null)}>Cancel</Button>
              <Button variant="primary" className="flex-1" loading={deletingReview} onClick={handleDeleteReview}>Delete</Button>
            </div>
          </div>
        </div>
      )}

      {reportingTx && (
        <ReasonModal
          title="Report not shipped"
          subject={reportingTx.auctionTitle}
          description="The seller's ship-by time has passed. They are told at once and have 3 days to ship it or refund you; if they do neither, you are refunded automatically."
          submitLabel="Report not shipped"
          fieldLabel="Anything to add? (optional)"
          placeholder="e.g. I messaged the seller and have had no reply"
          optional
          onSubmit={async note => {
            await api.post(`/payments/${reportingTx.transactionId}/report-not-shipped`, note ? { note } : {});
            setReportingTx(null);
            await refresh();
          }}
          onClose={() => setReportingTx(null)}
        />
      )}

      {disputeTx && (
        <DisputeModal
          transactionId={disputeTx.transactionId}
          auctionTitle={disputeTx.auctionTitle}
          onSuccess={() => {
            setDisputeTx(null);
            void refresh();
          }}
          onClose={() => setDisputeTx(null)}
        />
      )}
    </div>
  );
}
