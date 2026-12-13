import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { BadgeCheck, Clock, ShieldAlert } from 'lucide-react';
import { useAuth } from '../../context/auth';
import { keys } from '../../queries/keys';
import { getKycUploadSignature, uploadKycImage, useSellerKyc, useSubmitKyc } from '../../queries/kyc';
import { ApiError } from '../../services/api';
import { SellerNavbar, Button, Input, ErrorState } from '../../components/ui';
import LoadingStatus from '../../components/ui/LoadingStatus';
import CnicPhotoPicker from '../../components/seller/CnicPhotoPicker';
import BankAccountFields from '../../components/seller/BankAccountFields';
import type { KycStatus } from '../../types/api';
import { dateMedium } from '../../utils/format';
import { EMPTY_BANK, bankPayload, reasonWithNote, validateBank, type BankField, type BankValues } from '../../utils/kyc';

/**
 * Seller KYC (spec 6.4, 6.5, 6.12): the seller's verification page. By the state the server reports
 * it shows the form (first time, after a rejection, when an admin asks for new documents, or as a
 * paused seller's appeal), or where the documents stand. Being paused comes first.
 */

type Field = 'cnicNumber' | 'photos' | BankField;
const SERVER_FIELDS: Field[] = ['cnicNumber', 'bankName', 'bankNameOther', 'accountTitle', 'iban'];
const CNIC_DIGITS = /^\d{13}$/;

function Panel({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <section className="bg-surface border border-border-light rounded-md p-6 flex gap-4 items-start">
      <span className="shrink-0 mt-1">{icon}</span>
      <div className="space-y-2 text-sm text-secondary">
        <h1 className="text-xl font-extrabold text-navy">{title}</h1>
        {children}
      </div>
    </section>
  );
}

type Side = 'front' | 'back';

function VerifyForm({ status, appeal }: { status: KycStatus; appeal: boolean }) {
  const submit = useSubmitKyc();
  const queryClient = useQueryClient();
  // The photos already uploaded, by side. A refused submission creates no row, so sending again
  // reuses them; choosing another photo (a different Blob) uploads that one instead.
  const uploaded = useRef<Partial<Record<Side, { photo: Blob; publicId: string }>>>({});
  const [cnic, setCnic] = useState('');
  const [front, setFront] = useState<Blob | null>(null);
  const [back, setBack] = useState<Blob | null>(null);
  const [bank, setBank] = useState<BankValues>(EMPTY_BANK);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const clear = (field: Field) => setErrors((e) => ({ ...e, [field]: undefined }));

  const changeBank = (field: BankField, value: string) => {
    setBank((b) => ({ ...b, [field]: value }));
    clear(field);
    if (field === 'bankName') clear('bankNameOther');
  };

  const validate = () => {
    const e: Partial<Record<Field, string>> = validateBank(bank);
    if (!CNIC_DIGITS.test(cnic.replace(/-/g, '').trim())) e.cnicNumber = 'Enter the 13 digits of your CNIC.';
    if (!front || !back) e.photos = 'Add a photo of the front and the back of your CNIC.';
    return e;
  };

  /** One signature per upload: a signature names one public id, and is never used twice. */
  const uploadOnce = async (side: Side, photo: Blob): Promise<string> => {
    const done = uploaded.current[side];
    if (done?.photo === photo) return done.publicId;
    const publicId = await uploadKycImage(await getKycUploadSignature(), photo);
    uploaded.current[side] = { photo, publicId };
    return publicId;
  };

  const onSubmit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setFormError(null);
    const found = validate();
    if (Object.keys(found).length > 0 || !front || !back) {
      setErrors(found);
      return;
    }

    setSending(true);
    try {
      let frontId: string;
      let backId: string;
      try {
        frontId = await uploadOnce('front', front);
        backId = await uploadOnce('back', back);
      } catch (error) {
        setFormError(error instanceof ApiError ? error.message : 'The photos could not be uploaded. Check your connection and try again.');
        return;
      }
      await submit.mutateAsync({
        cnicNumber: cnic.trim(),
        cnicFrontPublicId: frontId,
        cnicBackPublicId: backId,
        ...bankPayload(bank),
      });
    } catch (error) {
      if (!(error instanceof ApiError)) {
        setFormError('Something went wrong. Please try again.');
        return;
      }
      const fromServer: Partial<Record<Field, string>> = {};
      for (const key of SERVER_FIELDS) {
        const message = error.details?.[key]?.[0];
        if (message) fromServer[key] = message;
      }
      if (Object.keys(fromServer).length > 0) setErrors(fromServer);
      else setFormError(error.message);
      if (error.code === 'bad-image') {
        uploaded.current = {};
        setFront(null);
        setBack(null);
      }
      // Documents sent meanwhile (another tab), or already approved: the page moves to that state.
      if (error.code === 'kyc-pending' || error.code === 'kyc-approved') {
        void queryClient.invalidateQueries({ queryKey: keys.kyc.status });
      }
    } finally {
      setSending(false);
    }
  };

  // The server sets rejectReason only when the newest submission was rejected: a first submission,
  // an appeal (the seller stays paused) or new documents after a request (the request still stands).
  const rejected = reasonWithNote(status.rejectReason, status.rejectNote);
  const askedFor = !appeal && status.state === 'REVERIFY_REQUIRED' ? reasonWithNote(status.reverifyReason, status.reverifyNote) : null;
  const title = appeal
    ? 'Appeal with new documents'
    : status.state === 'REVERIFY_REQUIRED'
      ? 'Send new identity documents'
      : status.state === 'REJECTED'
        ? 'Send your documents again'
        : 'Verify your identity';

  return (
    <form onSubmit={onSubmit} noValidate className="bg-surface border border-border-light rounded-md p-5 sm:p-6 space-y-5">
      <div className="space-y-1">
        <h1 className="text-2xl font-extrabold text-navy">{title}</h1>
        <p className="text-sm text-secondary">
          {appeal
            ? 'Selling is paused on your account. Send new photos of the same CNIC and your bank account; if an admin approves them, selling is restored.'
            : 'Before you can list, an admin checks your CNIC and a bank account in your name. Your CNIC number and IBAN are stored encrypted and seen only by BidVault administrators.'}
        </p>
      </div>

      {appeal && status.pauseReason && (
        <div role="note" className="rounded-md border border-warning-border bg-warning-bg px-4 py-3 text-[13px] text-secondary">
          <p className="font-bold text-navy">Why selling was paused</p>
          <p>{status.pauseReason}</p>
        </div>
      )}
      {askedFor && (
        <div role="note" className="rounded-md border border-warning-border bg-warning-bg px-4 py-3 text-[13px] text-secondary">
          <p className="font-bold text-navy">Why new documents are needed</p>
          <p>{askedFor}</p>
        </div>
      )}
      {rejected && (
        <div role="note" className="rounded-md border border-warning-border bg-warning-bg px-4 py-3 text-[13px] text-secondary">
          <p className="font-bold text-navy">Why your documents were not approved</p>
          <p>{rejected}</p>
        </div>
      )}

      <Input
        label="CNIC number"
        value={cnic}
        onChange={(e) => { setCnic(e.target.value); clear('cnicNumber'); }}
        inputMode="numeric"
        autoComplete="off"
        maxLength={15}
        placeholder="35202-1234567-1"
        hint="13 digits, with or without dashes."
        error={errors.cnicNumber}
        required
      />

      <fieldset className="min-w-0 space-y-3">
        <legend className="text-[13px] font-semibold text-body">Photos of your CNIC</legend>
        <p className="text-xs text-muted">
          The whole card, in good light, with all four corners showing and the text easy to read. On a phone you can take the photo now.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <CnicPhotoPicker side="front" photo={front} onChange={(jpeg) => { setFront(jpeg); clear('photos'); }} />
          <CnicPhotoPicker side="back" photo={back} onChange={(jpeg) => { setBack(jpeg); clear('photos'); }} />
        </div>
        {errors.photos && <p role="alert" className="text-[12px] text-primary">{errors.photos}</p>}
      </fieldset>

      <fieldset className="min-w-0 space-y-4">
        <legend className="text-[13px] font-semibold text-body">Payout bank account (in your name)</legend>
        <BankAccountFields banks={status.banks} value={bank} errors={errors} onChange={changeBank} />
      </fieldset>

      {formError && (
        <p role="alert" className="rounded-md border border-error bg-error-bg px-4 py-3 text-[13px] text-error">{formError}</p>
      )}

      <div className="flex justify-end">
        <Button type="submit" loading={sending}>{appeal ? 'Send appeal' : 'Submit for review'}</Button>
      </div>

      {/* About the photos: only where they are chosen. */}
      <div className="border-t border-border-light pt-4">
        <p className="flex items-start gap-2 text-xs text-muted">
          <ShieldAlert size={14} className="shrink-0 mt-0.5" aria-hidden="true" />
          Photos are sent privately; only BidVault administrators can see them. They are kept for 5 years after your account ends, then deleted.
        </p>
      </div>
    </form>
  );
}

function StatusView({ status }: { status: KycStatus }) {
  if (status.paused) {
    if (status.appealPending) {
      return (
        <Panel icon={<Clock size={24} className="text-warning" aria-hidden="true" />} title="Appeal under review">
          <p>We have your new documents. An admin will review your appeal, and we will tell you the result.</p>
          {status.submittedAt && <p>Sent on {dateMedium(status.submittedAt)}.</p>}
        </Panel>
      );
    }
    // Documents sent before the pause (a first submission or new documents an admin asked for) are
    // still waiting: the server takes one submission at a time, so the appeal comes after their review.
    if (status.state === 'PENDING' || status.underReview) {
      return (
        <Panel icon={<Clock size={24} className="text-warning" aria-hidden="true" />} title="Documents under review">
          <p>Selling is paused on your account. Documents you sent earlier are still waiting for an admin; once they have been reviewed you can appeal the pause here.</p>
          {status.pauseReason && <p>Why selling was paused: {status.pauseReason}</p>}
        </Panel>
      );
    }
    return <VerifyForm status={status} appeal />;
  }

  switch (status.state) {
    case 'PENDING':
      return (
        <Panel icon={<Clock size={24} className="text-warning" aria-hidden="true" />} title="Verification pending">
          <p>An admin will check your documents, and we will tell you the result. You can list as soon as they are approved.</p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[13px]">
            {status.submittedAt && (<><dt className="text-muted">Sent on</dt><dd className="text-navy font-semibold">{dateMedium(status.submittedAt)}</dd></>)}
            {status.cnicLast4 && (<><dt className="text-muted">CNIC ending</dt><dd className="text-navy font-semibold">{status.cnicLast4}</dd></>)}
            {status.bank?.ibanLast4 && (<><dt className="text-muted">IBAN ending</dt><dd className="text-navy font-semibold">{status.bank.ibanLast4}</dd></>)}
          </dl>
        </Panel>
      );
    case 'APPROVED':
      return (
        <Panel icon={<BadgeCheck size={24} className="text-success" aria-hidden="true" />} title="Identity verified">
          <p>Your identity is verified, and you can list items.</p>
          {status.bank?.ibanLast4 && <p>Payouts go to your bank account ending {status.bank.ibanLast4}.</p>}
          <p><Link to="/seller/profile#payout" className="font-semibold text-primary hover:underline">Manage your payout bank account</Link></p>
        </Panel>
      );
    case 'REVERIFY_REQUIRED':
      if (status.underReview) {
        return (
          <Panel icon={<Clock size={24} className="text-warning" aria-hidden="true" />} title="New documents under review">
            <p>We have your new documents. An admin will check them; until then you cannot list new items.</p>
          </Panel>
        );
      }
      return <VerifyForm status={status} appeal={false} />;
    default:
      return <VerifyForm status={status} appeal={false} />;
  }
}

export default function SellerVerify() {
  const { user, logout } = useAuth();
  const kyc = useSellerKyc();

  return (
    <div className="min-h-screen bg-bg">
      <SellerNavbar userName={user?.name} onLogout={logout} />
      <main className="max-w-[720px] mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-4">
        {kyc.isPending ? (
          <LoadingStatus label="Loading your verification" />
        ) : kyc.isError ? (
          <ErrorState
            title="Could not load your verification"
            message="Check your connection and try again."
            onRetry={() => void kyc.refetch()}
            retrying={kyc.isFetching}
          />
        ) : (
          <StatusView status={kyc.data} />
        )}
      </main>
    </div>
  );
}
