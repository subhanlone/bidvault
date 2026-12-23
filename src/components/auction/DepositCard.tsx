import { Check, Info, Loader2, ShieldCheck } from 'lucide-react';
import Button from '../ui/Button';
import type { DepositReturn } from '../../hooks/useDepositReturn';
import { useDepositCheckout } from '../../queries/auctions';
import type { Auction, Deposit } from '../../types/api';
import { endedDepositText } from '../../utils/deposit';
import { pkr } from '../../utils/format';

/** What the deposit is and what becomes of it. Everyone who may bid reads this, a guest included. */
export function DepositTerms({ amount }: { amount: number }) {
  return (
    <div>
      <p className="font-bold text-[14px] text-navy flex items-center gap-1.5 mb-1.5">
        <ShieldCheck size={16} className="text-primary shrink-0" aria-hidden="true" />
        Deposit to bid: {pkr(amount)}
      </p>
      <p className="text-[12.5px] text-muted leading-[19px]">
        Returned if you don't win. Counts toward the price if you do. Lost if you win and don't pay in time.{' '}
        <a href="#buying-rules-title" className="font-bold text-primary hover:underline">How deposits work</a>
      </p>
    </div>
  );
}

/** Stands where the bid form will be until the deposit is paid. `waiting`: a payment is being checked, so no second one is offered. */
export default function DepositCard({ auction, amount, waiting }: { auction: Auction; amount: number; waiting: boolean }) {
  const checkout = useDepositCheckout();
  return (
    <div className="bg-surface border border-border-light rounded-md p-5 flex flex-col gap-3">
      <DepositTerms amount={amount} />
      {!waiting && (
        <>
          <Button
            size="lg"
            fullWidth
            className="rounded-sm !text-[14px] !px-3"
            loading={checkout.isPending}
            onClick={() => checkout.mutate(auction.auctionId)}
          >
            Pay {pkr(amount)} deposit with Safepay
          </Button>
          {checkout.isError && (
            <p role="alert" className="text-[12.5px] text-error bg-error-bg border border-error-border rounded-md px-3 py-2">
              {checkout.error.message}
            </p>
          )}
          <p className="text-[11.5px] text-muted">Test mode: use a Safepay test card. No real money moves.</p>
        </>
      )}
    </div>
  );
}

/**
 * Where the viewer's own deposit stands, live or ended. A live region, so an answer that arrives while
 * they wait is announced. `hidesHeld`: they won, and the server has not yet counted the deposit.
 */
export function DepositNotice({
  deposit, back, isLive, hidesHeld,
}: {
  deposit: Deposit | undefined;
  back: DepositReturn;
  isLive: boolean;
  hidesHeld: boolean;
}) {
  const line = noticeLine({ deposit, back, isLive, hidesHeld });
  return (
    <div role="status" aria-live="polite" className="empty:hidden">
      {line && (
        <p className={`rounded-md border px-4 py-3 text-[12.5px] font-semibold leading-[19px] flex items-start gap-2 ${line.paid ? 'bg-success-bg border-success-border text-success-dark' : 'bg-info-surface border-info-border text-info-text'}`}>
          <line.icon size={15} strokeWidth={2.5} className={`shrink-0 mt-0.5 ${line.icon === Loader2 ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>{line.text}</span>
        </p>
      )}
    </div>
  );
}

function noticeLine({ deposit, back, isLive, hidesHeld }: Parameters<typeof DepositNotice>[0]) {
  if (back === 'checking') return { icon: Loader2, text: 'Checking your payment…', paid: false };
  if (back === 'slow') {
    return { icon: Info, text: "Safepay has not confirmed yet. This page will update; you don't need to pay again.", paid: false };
  }
  if (back === 'cancelled' && (!deposit || deposit.status === 'PENDING')) {
    return { icon: Info, text: 'Payment cancelled. You have not been charged.', paid: false };
  }
  if (back === 'late' && deposit?.status !== 'RETURNED') {
    return { icon: Info, text: 'The auction ended before your payment arrived. Your deposit is on its way back.', paid: false };
  }
  if (!deposit) return null;
  if (isLive) return deposit.status === 'HELD' ? { icon: Check, text: `Deposit paid: ${pkr(deposit.amount)}`, paid: true } : null;
  if (deposit.status === 'HELD' && hidesHeld) return null;
  const text = endedDepositText(deposit);
  return text ? { icon: Info, text, paid: false } : null;
}
