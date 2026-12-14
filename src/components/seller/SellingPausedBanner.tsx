import { Link } from 'react-router-dom';
import { PauseCircle } from 'lucide-react';
import { dateMedium } from '../../utils/format';

/**
 * B5 (section 4, screen 6): selling on this account was paused by an admin. The person can still see
 * and finish the sales they already made, so My Items stays open to them with this note on top. Seller KYC
 * (spec 6.12): the appeal sends new documents from /seller/verify.
 */
export default function SellingPausedBanner({ since }: { since: string }) {
  return (
    <div role="status" className="flex gap-3 items-start bg-warning-bg border border-warning-border rounded-md px-4 py-3 mb-5">
      <PauseCircle size={18} className="text-warning shrink-0 mt-0.5" aria-hidden="true" />
      <div className="text-[13px] text-secondary flex-1">
        <p className="font-bold text-navy">Selling is paused on your account</p>
        <p>
          An administrator paused selling on {dateMedium(since)}. Sales you already made continue: ship them and answer
          any dispute here. You cannot list new items. You can appeal with new documents, or contact support.
        </p>
      </div>
      <Link
        to="/seller/verify"
        className="shrink-0 self-center inline-flex items-center h-9 px-3 rounded-md border border-warning-border bg-surface text-[13px] font-semibold text-navy hover:bg-warning-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        Appeal with new documents
      </Link>
    </div>
  );
}
