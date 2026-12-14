import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router-dom';
import { Clock, Landmark } from 'lucide-react';
import { keys } from '../../queries/keys';
import { useRequestBankChange, useSellerKyc } from '../../queries/kyc';
import { ApiError } from '../../services/api';
import { Button } from '../ui';
import BankAccountFields from './BankAccountFields';
import { EMPTY_BANK, bankPayload, validateBank, type BankField, type BankValues } from '../../utils/kyc';
import type { SellerBankAccountSummary } from '../../types/api';

/**
 * Seller KYC (spec 6.7): the profile's payout bank account. It shows the approved account by its
 * last 4 digits, and a change waiting for review. A change is a new request an admin approves;
 * until then payouts keep going to the approved account. Only a verified seller can ask.
 */

const BANK_FIELDS: BankField[] = ['bankName', 'bankNameOther', 'accountTitle', 'iban'];

function AccountLine({ account }: { account: SellerBankAccountSummary }) {
  return (
    <div className="text-[13px]">
      <p className="font-semibold text-navy">{account.bankName}</p>
      {account.accountTitle && <p className="text-secondary">{account.accountTitle}</p>}
      {account.ibanLast4 && <p className="text-muted">IBAN ending {account.ibanLast4}</p>}
    </div>
  );
}

function ChangeForm({ banks, onDone }: { banks: string[]; onDone: () => void }) {
  const change = useRequestBankChange();
  const queryClient = useQueryClient();
  const [value, setValue] = useState<BankValues>(EMPTY_BANK);
  const [errors, setErrors] = useState<Partial<Record<BankField, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const onChange = (field: BankField, next: string) => {
    setValue((v) => ({ ...v, [field]: next }));
    setErrors((e) => ({ ...e, [field]: undefined, ...(field === 'bankName' ? { bankNameOther: undefined } : {}) }));
  };

  const onSubmit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setFormError(null);
    const found = validateBank(value);
    if (Object.keys(found).length > 0) { setErrors(found); return; }
    try {
      await change.mutateAsync(bankPayload(value));
      onDone();
    } catch (error) {
      if (!(error instanceof ApiError)) { setFormError('Something went wrong. Please try again.'); return; }
      const fromServer: Partial<Record<BankField, string>> = {};
      for (const key of BANK_FIELDS) {
        const message = error.details?.[key]?.[0];
        if (message) fromServer[key] = message;
      }
      if (Object.keys(fromServer).length > 0) setErrors(fromServer);
      else setFormError(error.message);
      // A change sent meanwhile, or the verification no longer approved: the card shows that state.
      if (error.code === 'bank-change-pending' || error.code === 'not-approved') {
        void queryClient.invalidateQueries({ queryKey: keys.kyc.status });
      }
    }
  };

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4 mt-4 pt-4 border-t border-border-light">
      <p className="text-[12px] text-muted">The new account must be in your name. An admin checks it; until then payouts go to your current account.</p>
      <BankAccountFields banks={banks} value={value} errors={errors} onChange={onChange} />
      {formError && <p role="alert" className="text-[12px] text-error">{formError}</p>}
      <div className="flex gap-2 justify-end">
        <Button type="button" size="sm" variant="ghost" onClick={onDone}>Cancel</Button>
        <Button type="submit" size="sm" loading={change.isPending}>Send for review</Button>
      </div>
    </form>
  );
}

export default function PayoutBankCard() {
  const kyc = useSellerKyc();
  const [changing, setChanging] = useState(false);
  const status = kyc.data;
  const cardRef = useRef<HTMLDivElement>(null);
  const { hash } = useLocation();
  const loaded = status !== undefined;

  // A link to #payout (from the verification page) lands here once the card has its height: the
  // browser's own jump happens before the data arrives, when the card is still short.
  useEffect(() => {
    if (loaded && hash === '#payout') cardRef.current?.scrollIntoView({ block: 'start' });
  }, [loaded, hash]);

  return (
    <div ref={cardRef} id="payout" className="bg-surface border border-border-light rounded-md overflow-hidden scroll-mt-20">
      <div className="px-5 py-4 border-b border-border-light">
        <h2 className="font-bold text-[14px] text-navy">Payout bank account</h2>
      </div>
      <div className="p-5">
        {kyc.isPending ? (
          <p className="text-[12px] text-muted">Loading…</p>
        ) : kyc.isError ? (
          <p className="text-[12px] text-error">Could not load your payout account.</p>
        ) : !status?.bank ? (
          <p className="text-[12px] text-muted">
            You add your payout account when you{' '}
            <Link to="/seller/verify" className="font-semibold text-primary hover:underline">verify your identity</Link>.
          </p>
        ) : (
          <>
            <div className="flex items-start gap-2">
              {status.bank.status === 'APPROVED' ? (
                <Landmark size={16} className="text-success-dark shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <Clock size={16} className="text-warning shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <div>
                <AccountLine account={status.bank} />
                {status.bank.status === 'PENDING' && (
                  <p className="text-[12px] font-semibold text-warning mt-1">Waiting for review, with your identity documents</p>
                )}
              </div>
            </div>
            {status.pendingBank ? (
              <div role="status" className="mt-4 rounded-md border border-warning-border bg-warning-bg px-3 py-2.5">
                <p className="text-[12px] font-bold text-navy mb-1">New account waiting for review</p>
                <AccountLine account={status.pendingBank} />
              </div>
            ) : status.state === 'APPROVED' && !status.paused ? (
              changing ? (
                <ChangeForm banks={status.banks} onDone={() => setChanging(false)} />
              ) : (
                <Button size="sm" variant="outline" className="mt-4" onClick={() => setChanging(true)}>Change payout account</Button>
              )
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
