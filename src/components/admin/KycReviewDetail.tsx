import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { useApproveKyc, useKycDetail, useRejectKyc, useRequestReverification } from '../../queries/adminKyc';
import { useToast } from '../../context/toast';
import { Badge, Button, ErrorState } from '../ui';
import LoadingStatus from '../ui/LoadingStatus';
import KycDecisionModal from './KycDecisionModal';
import type { KycDetail } from '../../types/api';
import { dateMedium } from '../../utils/format';
import { KYC_KIND_LABEL, KYC_REASON_LABEL, KYC_REJECT_REASONS, KYC_STATUS_LABEL } from '../../utils/kyc';

/**
 * Seller KYC (spec 6.8): one identity submission, for an admin to decide. The CNIC photos come from
 * links that last 5 minutes; when one has run out the image fails to load and "Reload images"
 * fetches fresh links. Pausing selling stays on Users (B5).
 */

const WARNING_TEXT: Record<KycDetail['warnings'][number]['kind'], string> = {
  'cnic-seen-on-ended': 'This CNIC was used on an account that has ended',
  'cnic-seen-on-rejected': 'This CNIC was on documents refused before',
};

function Field({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</dt>
      <dd className="text-[13px] text-navy font-semibold break-all">{value ?? '—'}</dd>
    </div>
  );
}

interface Props {
  id: string;
  /** Called after a decision, so the screen can close the detail. */
  onDecided: () => void;
}

export default function KycReviewDetail({ id, onDecided }: Props) {
  const detail = useKycDetail(id);
  const approve = useApproveKyc();
  const reject = useRejectKyc();
  const reverify = useRequestReverification();
  const { showToast } = useToast();
  const [asking, setAsking] = useState<'reject' | 'reverify' | null>(null);
  const [imageFailed, setImageFailed] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const loaded = detail.data !== undefined;

  // Focus moves to the submission once it is shown; on a phone that also brings it into view below
  // the queue.
  useEffect(() => {
    if (loaded) headingRef.current?.focus();
  }, [loaded]);

  if (detail.isPending) return <LoadingStatus label="Loading the submission" />;
  if (detail.isError) {
    return <ErrorState title="Could not load this submission" onRetry={() => void detail.refetch()} retrying={detail.isFetching} />;
  }
  const d = detail.data;

  const reloadImages = () => {
    setImageFailed(false);
    void detail.refetch();
  };

  const onApprove = () => {
    approve.mutate(id, {
      onSuccess: () => { showToast({ type: 'success', title: 'Identity approved', message: d.accountName }); onDecided(); },
      onError: (err) => showToast({ type: 'error', title: 'Could not approve', message: err.message }),
    });
  };

  const titleMatches = d.bank.accountTitle !== null && d.bank.accountTitle.trim().toLowerCase() === d.accountName.trim().toLowerCase();

  return (
    <article aria-labelledby="kyc-detail-name" className="bg-surface border border-border-light rounded-md p-4 sm:p-5 flex flex-col gap-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="kyc-detail-name" ref={headingRef} tabIndex={-1} className="font-extrabold text-[17px] text-navy focus:outline-none">{d.accountName}</h2>
          <p className="text-[12px] text-muted">{KYC_KIND_LABEL[d.kind]} · {KYC_STATUS_LABEL[d.status]}</p>
        </div>
        {d.paused && <Badge variant="warning">Selling paused</Badge>}
      </header>

      {d.paused && d.pauseReason && (
        <p className="text-[12px] text-secondary bg-warning-bg border border-warning-border rounded-md px-3 py-2">
          <span className="font-bold text-navy">Why selling was paused: </span>{d.pauseReason}
        </p>
      )}

      <section aria-label="CNIC photos" className="flex flex-col gap-2">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {([['Front of the CNIC', d.cnicFrontUrl], ['Back of the CNIC', d.cnicBackUrl]] as const).map(([alt, url]) => (
            <figure key={alt} className="m-0">
              {url ? (
                <img
                  src={url}
                  alt={alt}
                  onError={() => setImageFailed(true)}
                  className="w-full aspect-[85.6/54] object-cover rounded-md border border-border-light bg-bg"
                />
              ) : (
                <div className="w-full aspect-[85.6/54] rounded-md border border-dashed border-border flex items-center justify-center text-[12px] text-muted">No photo</div>
              )}
              <figcaption className="text-[11px] text-muted mt-1">{alt}</figcaption>
            </figure>
          ))}
        </div>
        {imageFailed && (
          <div className="flex items-center gap-2 text-[12px] text-secondary">
            <span>The photo links last 5 minutes and may have run out.</span>
            <Button size="sm" variant="outline" onClick={reloadImages} loading={detail.isFetching}>
              <RefreshCw size={14} aria-hidden="true" /> Reload images
            </Button>
          </div>
        )}
      </section>

      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
        <Field label="CNIC number" value={d.cnicNumber} />
        <Field label="Bank" value={d.bank.isOtherBank ? `${d.bank.bankName} (not on the list)` : d.bank.bankName} />
        <Field label="Name on the account" value={d.accountName} />
        <Field label="Bank account title" value={d.bank.accountTitle} />
        <Field label="IBAN" value={d.bank.iban} />
      </dl>
      {!titleMatches && (
        <p className="text-[12px] text-warning font-semibold">The account title is not the same as the name on the account; check it against the CNIC.</p>
      )}

      <section aria-labelledby="kyc-warnings" className="flex flex-col gap-2">
        <h3 id="kyc-warnings" className="font-bold text-[13px] text-navy">Warnings</h3>
        {d.warnings.length === 0 ? (
          <p className="text-[12px] text-muted">None.</p>
        ) : (
          <ul className="m-0 p-0 list-none flex flex-col gap-1.5">
            {d.warnings.map((w) => (
              <li key={`${w.kind}-${w.at}`} className="flex items-start gap-2 text-[12px] text-error">
                <AlertTriangle size={14} className="shrink-0 mt-0.5" aria-hidden="true" /> {WARNING_TEXT[w.kind]} ({dateMedium(w.at)}).
              </li>
            ))}
          </ul>
        )}
      </section>

      {d.earlier.length > 0 && (
        <section aria-labelledby="kyc-earlier" className="flex flex-col gap-2">
          <h3 id="kyc-earlier" className="font-bold text-[13px] text-navy">Earlier attempts</h3>
          <ul className="m-0 p-0 list-none flex flex-col gap-1.5">
            {d.earlier.map((e) => (
              <li key={e.id} className="text-[12px] text-secondary">
                {dateMedium(e.submittedAt)} · {KYC_KIND_LABEL[e.kind]} · {KYC_STATUS_LABEL[e.status]}
                {e.rejectReason && ` · ${KYC_REASON_LABEL[e.rejectReason]}`}
                {e.rejectNote && ` — ${e.rejectNote}`}
              </li>
            ))}
          </ul>
        </section>
      )}

      {(d.rejectReason || d.reverifyReason) && (
        <p className="text-[12px] text-secondary">
          {d.rejectReason && <>Refused: {KYC_REASON_LABEL[d.rejectReason]}{d.rejectNote && ` — ${d.rejectNote}`}. </>}
          {d.reverifyReason && <>New documents asked for: {KYC_REASON_LABEL[d.reverifyReason]}{d.reverifyNote && ` — ${d.reverifyNote}`}.</>}
        </p>
      )}

      {d.status === 'PENDING' && (
        <div className="flex flex-wrap gap-2 justify-end border-t border-border-light pt-4">
          <Button variant="outline" onClick={() => setAsking('reject')} disabled={approve.isPending}>Reject</Button>
          <Button variant="success" onClick={onApprove} loading={approve.isPending}>Approve</Button>
        </div>
      )}
      {d.status === 'APPROVED' && !d.paused && (
        <div className="flex flex-wrap gap-2 justify-end border-t border-border-light pt-4">
          <Button variant="outline" onClick={() => setAsking('reverify')}>Ask for new documents</Button>
        </div>
      )}
      {d.status === 'APPROVED' && d.paused && (
        <p className="text-[12px] text-muted border-t border-border-light pt-4">
          Selling is paused, so new documents cannot be asked for here; the seller can appeal with new documents.
        </p>
      )}

      {asking && (
        <KycDecisionModal
          title={asking === 'reject' ? 'Reject these documents' : 'Ask for new documents'}
          subject={d.accountName}
          description={asking === 'reject'
            ? 'The seller is told the reason and can send new documents.'
            : 'The seller cannot list new items until new documents are approved. Sales already made continue.'}
          submitLabel={asking === 'reject' ? 'Reject' : 'Ask for new documents'}
          reasons={KYC_REJECT_REASONS}
          onClose={() => setAsking(null)}
          onSubmit={async (body) => {
            if (asking === 'reject') await reject.mutateAsync({ id, body });
            else await reverify.mutateAsync({ id, body });
            showToast({ type: 'success', title: asking === 'reject' ? 'Documents rejected' : 'New documents asked for', message: d.accountName });
            setAsking(null);
            onDecided();
          }}
        />
      )}
    </article>
  );
}
