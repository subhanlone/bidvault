import { pkr } from '../../utils/format';

/**
 * The price of a sale whose winner had paid a deposit: the price, what the deposit covered, and the rest.
 * `restLabel` says whether the rest is still to be paid or has been.
 */
export default function DepositBreakdown({
  price, deposit, rest, restLabel, className = '',
}: {
  price: number;
  deposit: number;
  rest: number;
  restLabel: string;
  className?: string;
}) {
  return (
    <dl className={`m-0 flex flex-col gap-1.5 ${className}`}>
      <Row label="Price" value={pkr(price)} />
      <Row label="Deposit paid" value={pkr(deposit)} />
      <div className="flex justify-between items-center gap-4 border-t border-border-light pt-2 mt-0.5">
        <dt className="text-[13px] font-semibold text-navy">{restLabel}</dt>
        <dd className="m-0 font-extrabold text-[18px] text-success">{pkr(rest)}</dd>
      </div>
    </dl>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 text-[13px]">
      <dt className="text-muted">{label}</dt>
      <dd className="m-0 font-semibold text-secondary">{value}</dd>
    </div>
  );
}
