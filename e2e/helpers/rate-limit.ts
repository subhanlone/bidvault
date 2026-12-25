import { test, type APIRequestContext } from '@playwright/test';
import { API } from './kyc';

/** More than any one test here sends. */
const ENOUGH = 80;

/**
 * Waits for the next minute when the backend has few requests left for this machine. It allows 300
 * a minute per IP, and a file that opens an auction page in every test can spend that: the next
 * page is then refused with 429 and a test fails that has nothing wrong with it. The backend says
 * what is left on every reply: `RateLimit: "300-in-1min"; r=275; t=46` (requests, seconds).
 */
export async function waitForRequestAllowance(request: APIRequestContext): Promise<void> {
  const header = (await request.get(`${API}/settings/public`)).headers()['ratelimit'] ?? '';
  const left = Number(/\br=(\d+)/.exec(header)?.[1] ?? ENOUGH);
  const seconds = Number(/\bt=(\d+)/.exec(header)?.[1] ?? 0);
  if (left >= ENOUGH) return;
  const wait = (seconds + 1) * 1000;
  test.setTimeout(test.info().timeout + wait);
  await new Promise((resolve) => setTimeout(resolve, wait));
}
