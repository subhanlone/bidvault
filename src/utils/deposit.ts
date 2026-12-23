import type { Deposit } from '../types/api';
import { pkr } from './format';

/** A returned deposit goes back the way it was paid; only a card payment has a card to name. */
const way = (deposit: Deposit) => (deposit.cardHint ? `to your ${deposit.cardHint}` : 'to the way you paid');

/** What became of the viewer's deposit once the auction is over; null when they never paid one. */
export function endedDepositText(deposit: Deposit): string | null {
  const sum = `Your deposit of ${pkr(deposit.amount)}`;
  switch (deposit.status) {
    case 'PENDING': return null;
    // The page's clock ran out before the server closed the auction.
    case 'HELD': return `${sum} goes back ${way(deposit)}.`;
    case 'APPLIED': return `${sum} counts toward the price.`;
    case 'RETURNING': return `${sum} is on its way back ${way(deposit)}.`;
    // No destination: an admin may have returned it by hand, another way than it was paid.
    case 'RETURNED': return `${sum} has been returned.`;
    case 'FORFEITED': return `${sum} was kept, because the item was not paid for in time.`;
  }
}
