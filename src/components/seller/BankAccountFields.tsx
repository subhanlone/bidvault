import { useId } from 'react';
import { Input } from '../ui';
import { OTHER_BANK, type BankField, type BankValues } from '../../utils/kyc';

/**
 * Seller KYC: the payout bank account fields, shared by the verification form and the profile's
 * "change payout account" form. The bank list comes from the server (`banks` in GET /seller/kyc);
 * its last entry, OTHER, opens a text field for a bank not on the list.
 */

interface Props {
  banks: string[];
  value: BankValues;
  errors: Partial<Record<BankField, string>>;
  onChange: (field: BankField, value: string) => void;
}

export default function BankAccountFields({ banks, value, errors, onChange }: Props) {
  const bankId = useId();
  return (
    <>
      <div className="flex flex-col gap-1">
        <label htmlFor={bankId} className="text-[13px] font-semibold text-body">
          Bank<span className="text-primary ml-0.5">*</span>
        </label>
        <select
          id={bankId}
          value={value.bankName}
          onChange={(e) => onChange('bankName', e.target.value)}
          aria-invalid={Boolean(errors.bankName)}
          aria-describedby={errors.bankName ? `${bankId}-error` : undefined}
          className={`h-10 px-3 rounded-lg border text-sm text-body bg-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${errors.bankName ? 'border-error' : 'border-border'}`}
        >
          <option value="">Choose your bank</option>
          {banks.map((name) => (
            <option key={name} value={name}>{name === OTHER_BANK ? 'Other bank' : name}</option>
          ))}
        </select>
        {errors.bankName && <p id={`${bankId}-error`} role="alert" className="text-[12px] text-primary">{errors.bankName}</p>}
      </div>
      {value.bankName === OTHER_BANK && (
        <Input
          label="Bank name"
          value={value.bankNameOther}
          onChange={(e) => onChange('bankNameOther', e.target.value)}
          maxLength={100}
          error={errors.bankNameOther}
          required
        />
      )}
      <Input
        label="Account title"
        value={value.accountTitle}
        onChange={(e) => onChange('accountTitle', e.target.value)}
        maxLength={100}
        hint="Exactly as your bank shows it. It must match the name on your CNIC."
        error={errors.accountTitle}
        required
      />
      <Input
        label="IBAN"
        value={value.iban}
        onChange={(e) => onChange('iban', e.target.value)}
        autoComplete="off"
        maxLength={34}
        placeholder="PK36SCBL0000001123456702"
        hint="24 characters, starting with PK."
        error={errors.iban}
        required
      />
    </>
  );
}
