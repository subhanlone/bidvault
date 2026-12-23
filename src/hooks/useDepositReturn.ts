import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useConfirmDeposit } from '../queries/auctions';
import { ApiError } from '../services/api';

/**
 * checking: back from Safepay, asking whether the payment arrived. slow: no answer after half a minute,
 * still asking. cancelled: they turned back on Safepay's page and the server found nothing paid. late: paid, but the auction was over.
 */
export type DepositReturn = 'checking' | 'slow' | 'cancelled' | 'late' | null;

const ASK_EVERY_MS = 2_000;
const SLOW_AFTER_MS = 30_000;
const ASK_SLOWLY_EVERY_MS = 15_000;

/**
 * What to do when Safepay sends a bidder back to the auction (`?deposit=return` or `?deposit=cancelled`).
 * Safepay appends its own `?tracker=...` even though the address already has a question mark, so the
 * value can read `return?tracker=track_...`. Nothing in the address is believed: it only starts the
 * question, and the server asks Safepay: once after a cancel (they may have paid in another tab), and
 * until there is an answer after a payment. The address is cleaned once there is an answer, so a refresh
 * does not start again.
 */
export function useDepositReturn(auctionId: string | undefined, isMember: boolean): DepositReturn {
  const [params, setParams] = useSearchParams();
  const { mutateAsync: confirm } = useConfirmDeposit();
  const back = params.get('deposit') ?? '';
  const returned = back.startsWith('return');
  const cancelled = back.startsWith('cancelled');

  // Kept with the auction it is about: this page can go from one auction to another without unmounting.
  const [notice, setNotice] = useState<{ auctionId: string; kind: 'slow' | 'cancelled' | 'late' } | null>(null);
  const current = notice !== null && notice.auctionId === auctionId ? notice.kind : null;

  const cleanAddress = useCallback(() => {
    setParams((old) => {
      const next = new URLSearchParams(old);
      next.delete('deposit');
      next.delete('tracker');
      return next;
    }, { replace: true });
  }, [setParams]);

  const asking = (returned || cancelled) && isMember;
  useEffect(() => {
    if (!asking || !auctionId) return;
    const slowAt = Date.now() + SLOW_AFTER_MS;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;

    async function ask(id: string) {
      try {
        const deposit = await confirm(id);
        if (stopped) return;
        if (deposit.status !== 'PENDING') {
          const isLate = deposit.status === 'RETURNING' || deposit.status === 'RETURNED';
          setNotice(isLate ? { auctionId: id, kind: 'late' } : null);
          cleanAddress();
          return;
        }
        if (cancelled) {
          setNotice({ auctionId: id, kind: 'cancelled' });
          cleanAddress();
          return;
        }
      } catch (err) {
        if (stopped) return;
        // They never started a deposit here, or this account cannot have one: nothing to wait for.
        // Anything else (Safepay or the connection down) is no answer yet; after a cancel that is
        // enough to offer the button again, without saying whether they were charged.
        if (cancelled || (err instanceof ApiError && (err.status === 404 || err.status === 403))) {
          setNotice(null);
          cleanAddress();
          return;
        }
      }
      const slow = Date.now() >= slowAt;
      if (slow) setNotice({ auctionId: id, kind: 'slow' });
      timer = setTimeout(() => { void ask(id); }, slow ? ASK_SLOWLY_EVERY_MS : ASK_EVERY_MS);
    }

    void ask(auctionId);
    return () => { stopped = true; clearTimeout(timer); };
  }, [asking, cancelled, auctionId, confirm, cleanAddress]);

  if (asking) return current === 'slow' ? 'slow' : 'checking';
  return current === 'slow' ? null : current;
}
