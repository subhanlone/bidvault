import type { BankAccountStatus, KycRejectReason, KycStatus, KycSubmissionKind, KycVerificationStatus } from '../types/api';

/**
 * What each reject or re-verify reason means, in the seller's words. The same sentences the
 * backend's emails use (KYC_REASON_TEXT in kyc-review.service.ts), so the screen and the email agree.
 */
export const KYC_REASON_TEXT: Record<KycRejectReason, string> = {
  IMAGE_UNCLEAR: 'The CNIC photos were not clear enough to read.',
  CNIC_NUMBER_MISMATCH: 'The CNIC number you typed does not match the card.',
  CNIC_EXPIRED: 'The CNIC has expired.',
  NAME_MISMATCH: 'The bank account title does not match the name on the CNIC.',
  IBAN_INVALID: 'The IBAN could not be matched to an account in your name.',
  OTHER: 'An administrator could not accept the documents.',
};

/** The reason, then the admin's note when there is one. */
export function reasonWithNote(reason: KycRejectReason | null, note: string | null): string | null {
  if (!reason) return note;
  return note ? `${KYC_REASON_TEXT[reason]} ${note}` : KYC_REASON_TEXT[reason];
}

/** Whether listing waits on the identity check: anything but an approved verification. */
export function kycBlocksListing(status: Pick<KycStatus, 'state'> | undefined): boolean {
  return status !== undefined && status.state !== 'APPROVED';
}

/* The payout bank account fields (BankAccountFields), shared by the verification form and the
   profile's change form. */

export const OTHER_BANK = 'OTHER';

export interface BankValues {
  bankName: string;
  bankNameOther: string;
  accountTitle: string;
  iban: string;
}

export type BankField = keyof BankValues;

export const EMPTY_BANK: BankValues = { bankName: '', bankNameOther: '', accountTitle: '', iban: '' };

/** The form's own checks, before anything is sent; the server checks the IBAN's digits. */
export function validateBank(v: BankValues): Partial<Record<BankField, string>> {
  const e: Partial<Record<BankField, string>> = {};
  if (!v.bankName) e.bankName = 'Choose your bank.';
  if (v.bankName === OTHER_BANK && !v.bankNameOther.trim()) e.bankNameOther = 'Enter the name of your bank.';
  if (!v.accountTitle.trim()) e.accountTitle = 'Enter the account title as your bank shows it.';
  if (!v.iban.trim()) e.iban = 'Enter your IBAN.';
  return e;
}

/** The request body's bank part, trimmed; `bankNameOther` only for OTHER. */
export function bankPayload(v: BankValues) {
  return {
    bankName: v.bankName,
    ...(v.bankName === OTHER_BANK ? { bankNameOther: v.bankNameOther.trim() } : {}),
    accountTitle: v.accountTitle.trim(),
    iban: v.iban.trim(),
  };
}

/* The admin's Seller verification screen (spec 6.8). */

/** The reason list an admin picks from, short. */
export const KYC_REASON_LABEL: Record<KycRejectReason, string> = {
  IMAGE_UNCLEAR: 'Image unclear',
  CNIC_NUMBER_MISMATCH: 'CNIC number mismatch',
  CNIC_EXPIRED: 'CNIC expired',
  NAME_MISMATCH: 'Name mismatch',
  IBAN_INVALID: 'IBAN invalid',
  OTHER: 'Other',
};

/** Every reason, in the order the admin's list shows them (KYC_REJECT_REASONS on the server). */
export const KYC_REJECT_REASONS = [
  'IMAGE_UNCLEAR', 'CNIC_NUMBER_MISMATCH', 'CNIC_EXPIRED', 'NAME_MISMATCH', 'IBAN_INVALID', 'OTHER',
] as const satisfies readonly KycRejectReason[];

/** The reasons a new payout account can be refused for (BANK_REJECT_REASONS on the server). */
export const BANK_REJECT_REASONS = ['NAME_MISMATCH', 'IBAN_INVALID', 'OTHER'] as const satisfies readonly KycRejectReason[];

export const KYC_KIND_LABEL: Record<KycSubmissionKind, string> = {
  FIRST: 'First',
  REVERIFY: 'Re-verification',
  APPEAL: 'Appeal',
};

/** The identity queue's status filter, Pending first. */
export const KYC_VERIFICATION_STATUSES = [
  'PENDING', 'APPROVED', 'REJECTED', 'REVERIFY_REQUIRED', 'SUPERSEDED', 'ENDED',
] as const satisfies readonly KycVerificationStatus[];

/** The bank-change queue's status filter, Pending first. */
export const BANK_ACCOUNT_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'REPLACED', 'ENDED'] as const satisfies readonly BankAccountStatus[];

export const KYC_STATUS_LABEL: Record<KycVerificationStatus, string> = {
  PENDING: 'Pending',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  REVERIFY_REQUIRED: 'New documents asked for',
  SUPERSEDED: 'Superseded',
  ENDED: 'Ended',
};

export const BANK_STATUS_LABEL: Record<BankAccountStatus, string> = {
  PENDING: 'Pending',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  REPLACED: 'Replaced',
  ENDED: 'Ended',
};
