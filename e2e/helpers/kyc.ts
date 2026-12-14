import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { expect, type APIRequestContext } from '@playwright/test';

/**
 * Shared by the specs that enrol a throwaway seller. Since seller KYC (backend 14.4.0) a seller
 * needs an approved verification before listing, so a spec that lists approves its seller through
 * the backend's test-only script, against the same local *_test database.
 */

export const API = process.env.VITE_API_URL ?? 'http://localhost:4000/api/v1';

/** The seller terms version the enrol form accepts: the one BecomeSeller reads from the server. */
export async function sellerTermsVersion(request: APIRequestContext): Promise<string> {
  const res = await request.get(`${API}/settings/public`);
  expect(res.ok(), 'GET /settings/public').toBeTruthy();
  return ((await res.json()) as { data: { sellerTermsVersion: string } }).data.sellerTermsVersion;
}

/**
 * Gives the account an approved seller verification: `npm run e2e:approve-kyc -- <email>` in
 * ../backend, which refuses any database but *_test.
 */
export function approveKycFor(email: string): void {
  const backend = path.resolve(process.cwd(), '..', 'backend');
  execFileSync('npm', ['run', '-s', 'e2e:approve-kyc', '--', email], {
    cwd: backend,
    stdio: 'pipe',
    // npm is npm.cmd on Windows; the email is made by the spec itself, never outside input.
    shell: process.platform === 'win32',
  });
}
