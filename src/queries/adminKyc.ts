import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../services/api';
import { keys } from './keys';
import type {
  BankAccountStatus,
  BankChangeDetail,
  BankDecisionRequest,
  KycDecisionRequest,
  KycDetail,
  KycVerificationStatus,
  PaginatedBankChanges,
  PaginatedKycQueue,
} from '../types/api';

/**
 * Seller KYC, the admin's side (spec 6.8): the identity queue and the bank-change queue, one
 * submission's detail, and the decisions. A detail carries decrypted CNIC and IBAN and 5-minute
 * image links, so it is never kept: re-read on every open (staleTime 0) and dropped from the cache
 * as soon as nothing shows it (gcTime 0). Nothing in this app persists the query cache.
 */

/** The queue's query string: the status, the search when there is one, and the page cursor. */
function queueParams(status: string, search: string, cursor: string | undefined): string {
  const qs = new URLSearchParams({ status });
  if (search) qs.set('q', search);
  if (cursor) qs.set('cursor', cursor);
  return qs.toString();
}

export function useKycQueue(status: KycVerificationStatus, search: string) {
  return useInfiniteQuery({
    queryKey: keys.admin.kyc.queue(status, search),
    queryFn: ({ pageParam }) => api.get(`/admin/seller-verifications?${queueParams(status, search, pageParam)}`),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last: PaginatedKycQueue) => last.nextCursor ?? undefined,
  });
}

/** Only called once a row is chosen: the detail component is not rendered before. */
export function useKycDetail(id: string) {
  return useQuery<KycDetail>({
    queryKey: keys.admin.kyc.detail(id),
    queryFn: () => api.get(`/admin/seller-verifications/${id}`),
    staleTime: 0,
    gcTime: 0,
  });
}

/**
 * A decision changes which queue a submission is in, so the queues are re-read. The detail is not:
 * reading it decrypts the CNIC and IBAN and is audited as a view, the screen closes it after the
 * decision, and with gcTime 0 it leaves the cache as it closes.
 */
function useInvalidateKyc() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: keys.admin.kyc.queues });
}

export function useApproveKyc() {
  const invalidate = useInvalidateKyc();
  return useMutation({
    mutationFn: (id: string) => api.post(`/admin/seller-verifications/${id}/approve`),
    onSuccess: invalidate,
  });
}

export function useRejectKyc() {
  const invalidate = useInvalidateKyc();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: KycDecisionRequest }) => api.post(`/admin/seller-verifications/${id}/reject`, body),
    onSuccess: invalidate,
  });
}

export function useRequestReverification() {
  const invalidate = useInvalidateKyc();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: KycDecisionRequest }) =>
      api.post(`/admin/seller-verifications/${id}/request-reverification`, body),
    onSuccess: invalidate,
  });
}

export function useBankQueue(status: BankAccountStatus, search: string) {
  return useInfiniteQuery({
    queryKey: keys.admin.bank.queue(status, search),
    queryFn: ({ pageParam }) => api.get(`/admin/seller-bank-accounts?${queueParams(status, search, pageParam)}`),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last: PaginatedBankChanges) => last.nextCursor ?? undefined,
  });
}

/** Only called once a row is chosen: the detail component is not rendered before. */
export function useBankDetail(id: string) {
  return useQuery<BankChangeDetail>({
    queryKey: keys.admin.bank.detail(id),
    queryFn: () => api.get(`/admin/seller-bank-accounts/${id}`),
    staleTime: 0,
    gcTime: 0,
  });
}

/** As for identity decisions: the queues are re-read, never the audited detail. */
function useInvalidateBank() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: keys.admin.bank.queues });
}

export function useApproveBank() {
  const invalidate = useInvalidateBank();
  return useMutation({
    mutationFn: (id: string) => api.post(`/admin/seller-bank-accounts/${id}/approve`),
    onSuccess: invalidate,
  });
}

export function useRejectBank() {
  const invalidate = useInvalidateBank();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: BankDecisionRequest }) => api.post(`/admin/seller-bank-accounts/${id}/reject`, body),
    onSuccess: invalidate,
  });
}
