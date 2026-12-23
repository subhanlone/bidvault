import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Receipt, XCircle, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/auth';
import { SellerNavbar, BuyerNavbar } from '../components/ui';
import { api } from '../services/api';
import { readMode } from '../utils/account';
import { dateLong, dateTimeShort, pkr } from '../utils/format';
import LoadingStatus from '../components/ui/LoadingStatus';
import RefundDetails from '../components/payment/RefundDetails';
import DepositBreakdown from '../components/payment/DepositBreakdown';
import { paidWithText } from '../utils/payment';
import type { Invoice } from '../types/openapi';

const STATUS_LABEL: Record<Invoice['status'], string> = {
  PENDING: 'Payment Pending',
  COMPLETED: 'Paid — Awaiting Shipment',
  FAILED: 'Payment Failed',
  VOIDED: 'Cancelled',
  SHIPPED: 'Shipped',
  DELIVERED: 'Delivered',
  DISPUTED: 'Under Dispute',
  REFUNDED: 'Refunded',
};

/** The price, whether it was paid, and how a winner's deposit shared it. */
function InvoiceAmount({ invoice }: { invoice: Invoice }) {
  const unpaid = invoice.status === 'PENDING' || invoice.status === 'FAILED';
  const wasPaid = !unpaid && invoice.status !== 'VOIDED';
  return (
    <div className="bg-bg border border-border-light rounded-md px-4 py-3">
      {/* A cancelled sale's deposit went back or was kept: it is not part of a payment any more. */}
      {invoice.depositApplied > 0 && unpaid ? (
        <DepositBreakdown price={invoice.amount} deposit={invoice.depositApplied} rest={invoice.amountDue} restLabel="Left to pay" />
      ) : (
        <>
          <div className="flex justify-between items-center">
            <span className="text-[13px] text-muted">{wasPaid ? 'Amount Paid' : 'Price'}</span>
            <span className={`font-extrabold text-[20px] ${wasPaid ? 'text-success' : 'text-navy'}`}>{pkr(invoice.amount)}</span>
          </div>
          {invoice.depositApplied > 0 && wasPaid && (
            <dl className="m-0 mt-2 pt-2 border-t border-border-light flex flex-col gap-1.5 text-[13px]">
              {[['Deposit paid', invoice.depositApplied] as const, ['Paid after winning', invoice.amountDue] as const].map(([label, amount]) => (
                <div key={label} className="flex justify-between gap-4">
                  <dt className="text-muted">{label}</dt>
                  <dd className="m-0 font-semibold text-secondary">{pkr(amount)}</dd>
                </div>
              ))}
            </dl>
          )}
        </>
      )}
    </div>
  );
}

export default function TransactionInvoice() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { transactionId } = useParams<{ transactionId: string }>();
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!transactionId) return;
    api.get(`/payments/${transactionId}/invoice`)
      .then(setInvoice)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not load invoice.'))
      .finally(() => setLoading(false));
  }, [transactionId]);

  // The invoice is shared by both sides; show the navbar of the side the person was last on.
  const Navbar = user && readMode(user) === 'selling' ? SellerNavbar : BuyerNavbar;

  return (
    <div className="min-h-screen bg-bg">
      <Navbar userName={user?.name} onLogout={logout} />

      <main className="max-w-[640px] mx-auto px-4 py-10">
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-1.5 text-[13px] font-semibold text-muted hover:text-navy transition-colors cursor-pointer mb-6"
        >
          <ArrowLeft size={14} /> Back
        </button>

        {loading ? (
          <div className="bg-surface border border-border-light rounded-md py-16">
            <LoadingStatus label="Loading invoice" />
          </div>
        ) : error || !invoice ? (
          <div className="bg-surface border border-border-light rounded-md flex flex-col items-center justify-center py-20 text-center">
            <XCircle size={40} strokeWidth={1.3} className="text-error mx-auto mb-4" />
            <p className="font-bold text-[16px] text-navy mb-1">Could not load invoice</p>
            <p className="text-[13px] text-muted">{error}</p>
          </div>
        ) : (
          <div className="bg-surface border border-border-light rounded-xl overflow-hidden">
            <div className="bg-navy px-6 py-6 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Receipt size={18} className="text-white/70" />
                <div>
                  <p className="font-extrabold text-[17px] text-white">{invoice.invoiceNumber}</p>
                  <p className="text-[12px] text-white/50">{dateLong(invoice.createdAt)}</p>
                </div>
              </div>
              <span className="bg-white/10 border border-white/20 font-semibold text-[11px] text-white px-3 py-1 rounded-full">
                {STATUS_LABEL[invoice.status]}
              </span>
            </div>

            <div className="p-6 flex flex-col gap-6">
              <div>
                <p className="text-[12px] text-muted mb-1">Item</p>
                <p className="font-bold text-[15px] text-navy">{invoice.auctionTitle}</p>
                <p className="text-[12px] text-placeholder">{invoice.category}</p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-[12px] text-muted mb-1">Buyer</p>
                  <p className="font-semibold text-[13px] text-secondary">{invoice.buyerName}</p>
                  <p className="text-[12px] text-placeholder break-words">{invoice.buyerEmail}</p>
                </div>
                <div>
                  <p className="text-[12px] text-muted mb-1">Seller</p>
                  <p className="font-semibold text-[13px] text-secondary">{invoice.sellerName}</p>
                  <p className="text-[12px] text-placeholder break-words">{invoice.sellerEmail}</p>
                  {invoice.sellerPhone && (
                    <p className="text-[12px] text-placeholder">
                      <a href={`tel:${invoice.sellerPhone}`} className="hover:underline">{invoice.sellerPhone}</a>
                    </p>
                  )}
                </div>
              </div>

              {invoice.deliveryAddress && (
                <div>
                  <p className="text-[12px] text-muted mb-1">Delivery Address</p>
                  <p className="text-[13px] text-secondary">{invoice.deliveryAddress}</p>
                  {invoice.deliveryPhone && <p className="text-[12px] text-placeholder">{invoice.deliveryPhone}</p>}
                </div>
              )}

              {invoice.status === 'COMPLETED' && invoice.shipByAt && (
                <div>
                  <p className="text-[12px] text-muted mb-1">Ship By</p>
                  <p className="text-[13px] text-secondary">{dateTimeShort(invoice.shipByAt)}</p>
                </div>
              )}

              {invoice.disputeStatus && (
                <div className="bg-warning-bg border border-warning-border rounded-md px-3 py-2">
                  <p className="text-[12px] text-navy font-semibold flex items-center gap-1.5">
                    <ShieldAlert size={13} /> {invoice.disputeStatus === 'OPEN' ? 'Dispute under review' : 'Dispute resolved'}
                  </p>
                  {invoice.disputeReason && <p className="text-[11px] text-muted mt-1">Reason: "{invoice.disputeReason}"</p>}
                  {invoice.disputeResolutionNote && (
                    <p className="text-[11px] text-muted mt-1">Resolution: {invoice.disputeResolutionNote}</p>
                  )}
                </div>
              )}

              <InvoiceAmount invoice={invoice} />

              {invoice.payment && (
                <p className="text-[13px] text-secondary text-center">{paidWithText(invoice.payment)}</p>
              )}

              {invoice.paymentReference && (
                <p className="text-[12px] text-placeholder text-center">Payment reference: {invoice.paymentReference}</p>
              )}

              {invoice.refund && (
                <div className="bg-bg border border-border-light rounded-md px-4 py-3">
                  <h2 className="text-[13px] font-bold text-navy mb-1">Refund</h2>
                  <RefundDetails refund={invoice.refund} />
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
