import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../services/api';
import { keys } from './keys';
import type { BankChangeRequest, KycStatus, KycUploadSignature, SubmitKycRequest } from '../types/api';

/**
 * Seller KYC, the seller's side: their verification state, the two writes, and the photo upload.
 * The bank list a seller picks from comes from the server in `banks`; it is not copied here.
 */

/** GET /seller/kyc: the state the verification screen, the banners and the bank card read. */
export function useSellerKyc(enabled = true) {
  return useQuery<KycStatus>({
    queryKey: keys.kyc.status,
    queryFn: () => api.get('/seller/kyc'),
    enabled,
  });
}

/** POST /seller/kyc/upload-signature: one signature per photo, never reused. */
export function getKycUploadSignature(): Promise<KycUploadSignature> {
  return api.post('/seller/kyc/upload-signature');
}

/**
 * Uploads one CNIC photo to Cloudinary as a private (`authenticated`) asset and returns its public
 * id. Sends exactly the parameters the backend signed: Cloudinary rebuilds the signature from the
 * parameters it recognises, so an extra one would make the upload fail with 401.
 */
export async function uploadKycImage(sig: KycUploadSignature, jpeg: Blob): Promise<string> {
  const form = new FormData();
  form.append('file', jpeg, 'cnic.jpg');
  form.append('api_key', sig.apiKey);
  form.append('timestamp', String(sig.timestamp));
  form.append('signature', sig.signature);
  form.append('folder', sig.folder);
  form.append('public_id', sig.publicId);
  form.append('format', sig.format);
  form.append('type', sig.type);
  form.append('allowed_formats', sig.allowedFormats);
  form.append('headers', sig.headers);

  const res = await fetch(`https://api.cloudinary.com/v1_1/${sig.cloudName}/image/upload`, { method: 'POST', body: form });
  if (!res.ok) throw new Error('The photo could not be uploaded.');
  const body = (await res.json()) as { public_id?: unknown };
  if (typeof body.public_id !== 'string') throw new Error('The photo could not be uploaded.');
  return body.public_id;
}

/** POST /seller/kyc: the answer is the new state, so the screen moves on without another request. */
export function useSubmitKyc() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: SubmitKycRequest) => api.post('/seller/kyc', body),
    onSuccess: (status) => queryClient.setQueryData(keys.kyc.status, status),
  });
}

/** POST /seller/bank-account: a new payout account, waiting for an admin. */
export function useRequestBankChange() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: BankChangeRequest) => api.post('/seller/bank-account', body),
    onSuccess: (status) => queryClient.setQueryData(keys.kyc.status, status),
  });
}
