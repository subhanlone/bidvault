import { usePublicSettings } from '../../queries/publicSettings';
import { count, locatedIn, pkr } from '../../utils/format';

/**
 * The rules a bidder agrees to, in plain words, shown before they sign in. The payment and
 * confirmation windows are the admin's live settings; until they have loaded (or if they cannot be)
 * the rules are stated without figures rather than with a guess.
 */
export default function BuyingRules({ city, province, depositAmount }: {
  city: string | null;
  province: string | null;
  /** What a bidder pays before the first bid; null when this auction asks for no deposit. */
  depositAmount: number | null;
}) {
  const { data: settings } = usePublicSettings();
  const place = locatedIn(city, province);
  const payment = settings
    ? `You pay on BidVault within ${count(settings.paymentDeadlineHours, 'hour')} after you win.`
    : 'You pay on BidVault after you win.';
  const delivery = settings
    ? `The seller ships the item within ${count(settings.shipByHours, 'hour')} of your payment, or you can report it and are refunded if it still is not sent. Once it ships, you have ${count(settings.reviewTimeoutHours, 'hour')} to confirm that it arrived or raise a dispute.`
    : 'The seller ships the item, and you confirm that it arrived.';
  const rows: { label: string; value: string }[] = [
    { label: 'Bids', value: 'Every bid is binding. If yours is the highest when the clock runs out, you buy the item.' },
    ...(depositAmount !== null
      ? [{
          label: 'Deposit',
          value: `You pay ${pkr(depositAmount)} on Safepay once, before your first bid on this auction, and cannot take it back while the auction runs. If you don't win, it is returned to you. If you win, it counts toward the price. If you win and don't pay in time, you lose it: 90% goes to the seller and 10% to BidVault.`,
        }]
      : []),
    { label: 'Payment', value: payment },
    { label: 'Delivery', value: delivery },
    ...(place ? [{ label: 'Located in', value: place }] : []),
    { label: "Seller's phone", value: 'Shown to the buyer after payment, if the seller gave one, so you can arrange pickup or a courier.' },
  ];

  return (
    <section aria-labelledby="buying-rules-title" className="bg-surface border border-border-light rounded-md p-4 sm:p-5">
      <h3 id="buying-rules-title" className="font-bold text-[14px] text-navy mb-3">Buying on BidVault</h3>
      <dl className="flex flex-col gap-2.5">
        {rows.map((row) => (
          <div key={row.label} className="grid grid-cols-[110px_1fr] gap-3 text-[12.5px] leading-[19px]">
            <dt className="font-bold text-secondary">{row.label}</dt>
            <dd className="text-muted m-0">{row.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
