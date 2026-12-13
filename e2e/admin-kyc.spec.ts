import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import { API, approveKycFor, sellerTermsVersion } from './helpers/kyc';

/**
 * The admin's Seller verification screen (seller KYC spec 6.8). Runs against a LOCAL backend on the
 * *_test database, seeded by `npm run seed:e2e` in backend/: the pending submission it reviews is
 * TEST_KYC_PENDING_SELLER's, so a second run needs a fresh seed. Each test signs in by itself as
 * the backend tests' fixture admin, instead of sharing one saved session.
 */

if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(API)) {
  throw new Error(`admin-kyc.spec.ts only runs against a local backend, not "${API}".`);
}

const ADMIN = { email: 'admin@test.local', password: 'test-password-123' };
const PENDING_NAME = 'E2E Pending Seller';
const PASSWORD = `Bv!${crypto.randomUUID()}x9`;

async function signInAsAdmin(page: Page) {
  await page.goto('/login');
  await page.getByPlaceholder('you@email.com').fill(ADMIN.email);
  await page.getByPlaceholder('Your password').fill(ADMIN.password);
  await page.getByRole('button', { name: /sign in|log in/i }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

/** A new seller with an approved verification. */
async function approvedSeller(request: APIRequestContext) {
  const email = `admin-kyc-${Date.now()}@test.local`;
  const reg = await request.post(`${API}/auth/register`, { data: { name: 'Admin KYC Spec Seller', email, password: PASSWORD } });
  expect(reg.ok(), 'register').toBeTruthy();
  const { data } = (await reg.json()) as { data: { verificationCode: string } };
  expect((await request.post(`${API}/auth/verify-email`, { data: { email, otp: data.verificationCode } })).ok()).toBeTruthy();
  const login = await request.post(`${API}/auth/login`, { data: { email, password: PASSWORD } });
  const { data: session } = (await login.json()) as { data: { accessToken: string } };
  const enrol = await request.post(`${API}/seller/enroll`, {
    headers: { Authorization: `Bearer ${session.accessToken}` },
    data: { acceptTerms: true, termsVersion: await sellerTermsVersion(request), city: 'Lahore', province: 'Punjab' },
  });
  expect(enrol.ok(), 'enrol').toBeTruthy();
  approveKycFor(email);
  return email;
}

test.describe.configure({ mode: 'serial' });

test.describe('Seller verification (admin)', () => {
  test('the queue shows the pending submission, marked First', async ({ page }) => {
    await signInAsAdmin(page);
    await page.getByRole('link', { name: 'Seller Verification' }).first().click();
    await expect(page).toHaveURL(/\/admin\/seller-verification$/);
    const row = page.getByRole('button', { name: new RegExp(PENDING_NAME) });
    await expect(row).toBeVisible();
    await expect(row).toContainText('First');
  });

  test('the detail shows both CNIC photos and the warnings, and Reject takes it off Pending', async ({ page }) => {
    await signInAsAdmin(page);
    await page.goto('/admin/seller-verification');
    // The detail decrypts the CNIC and IBAN and is audited as a view: it is read once, when opened,
    // and never again because of a decision taken on it.
    let detailReads = 0;
    page.on('request', (req) => {
      if (req.method() === 'GET' && /\/admin\/seller-verifications\/[^/?]+$/.test(new URL(req.url()).pathname)) detailReads++;
    });
    await page.getByRole('button', { name: new RegExp(PENDING_NAME) }).click();

    await expect(page.getByRole('img', { name: 'Front of the CNIC' })).toBeVisible();
    await expect(page.getByRole('img', { name: 'Back of the CNIC' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Warnings' })).toBeVisible();

    await page.getByRole('button', { name: 'Reject', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Reason').selectOption({ label: 'Image unclear' });
    await dialog.getByRole('button', { name: 'Reject' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('button', { name: new RegExp(PENDING_NAME) })).toHaveCount(0);
    await page.waitForLoadState('networkidle');
    expect(detailReads, 'reads of the decrypted detail').toBe(1);
  });

  test('"Ask for new documents" on an approved seller moves them off Approved', async ({ page, request }) => {
    const email = await approvedSeller(request);
    await signInAsAdmin(page);
    await page.goto('/admin/seller-verification');
    await page.getByLabel('Status').selectOption('APPROVED');
    await page.getByLabel('Search by name or email').fill(email);
    const row = page.getByRole('button', { name: new RegExp(email) });
    await row.click();

    await page.getByRole('button', { name: 'Ask for new documents' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Reason').selectOption({ label: 'CNIC expired' });
    await dialog.getByRole('button', { name: 'Ask for new documents' }).click();
    await expect(dialog).toBeHidden();
    await expect(row).toHaveCount(0);

    await page.getByLabel('Status').selectOption('REVERIFY_REQUIRED');
    await expect(page.getByRole('button', { name: new RegExp(email) })).toBeVisible();
  });
});
