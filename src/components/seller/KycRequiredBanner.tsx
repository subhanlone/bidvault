import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import type { KycStatus } from '../../types/api';

/**
 * Seller KYC (spec 6.6): shown on the seller screens until the identity check is approved, because
 * listing (and resubmitting a listing) waits for it. Sales already made are not affected. With no
 * state known (a 403 `kyc-required` arrived before the status loaded) it shows the general copy.
 */

type State = KycStatus['state'];

const COPY: Record<Exclude<State, 'APPROVED'>, { title: string; body: string }> = {
  NOT_SUBMITTED: {
    title: 'Verify your identity to keep listing',
    body: 'Take live photos of your CNIC and add a bank account in your name. An admin checks them before you can list. Sales you already made are not affected.',
  },
  PENDING: {
    title: 'Your identity documents are being reviewed',
    body: 'You can list as soon as an admin approves them. We will tell you the result.',
  },
  REJECTED: {
    title: 'Your identity documents were not approved',
    body: 'See why, and send them again to keep listing.',
  },
  REVERIFY_REQUIRED: {
    title: 'New identity documents needed',
    body: 'An admin asked for new photos of your CNIC. Until they are approved you cannot list new items.',
  },
};

export default function KycRequiredBanner({ status }: { status?: Pick<KycStatus, 'state' | 'underReview'> }) {
  const state: State = status?.state ?? 'NOT_SUBMITTED';
  if (state === 'APPROVED') return null;
  // New documents sent after an admin asked for them read as a review in progress.
  const { title, body } = COPY[state === 'REVERIFY_REQUIRED' && status?.underReview ? 'PENDING' : state];
  return (
    <div role="status" className="flex gap-3 items-start bg-warning-bg border border-warning-border rounded-md px-4 py-3 mb-5">
      <ShieldAlert size={18} className="text-warning shrink-0 mt-0.5" aria-hidden="true" />
      <div className="text-[13px] text-secondary flex-1">
        <p className="font-bold text-navy">{title}</p>
        <p>{body}</p>
      </div>
      <Link
        to="/seller/verify"
        className="shrink-0 self-center text-[13px] font-semibold text-primary hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
      >
        Go to verification
      </Link>
    </div>
  );
}
