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

/** Pauses selling for the seller (B5's revoke), as the fixture admin. */
async function pauseSelling(request: APIRequestContext, email: string) {
  const seller = await request.post(`${API}/auth/login`, { data: { email, password: PASSWORD } });
  const { data: who } = (await seller.json()) as { data: { user: { userId: string } } };
  const admin = await request.post(`${API}/auth/login`, { data: ADMIN });
  const { data: session } = (await admin.json()) as { data: { accessToken: string } };
  const res = await request.post(`${API}/admin/users/${who.user.userId}/revoke-seller`, {
    headers: { Authorization: `Bearer ${session.accessToken}` },
    data: { reason: 'Paused by the admin KYC browser spec.' },
  });
  expect(res.ok(), 'pause selling').toBeTruthy();
}

/** Opens the seller's approved verification in the admin screen. */
async function openApproved(page: Page, email: string) {
  await page.goto('/admin/seller-verification');
  await page.getByLabel('Status').selectOption('APPROVED');
  await page.getByLabel('Search by name or email').fill(email);
  await page.getByRole('button', { name: new RegExp(email) }).click();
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

test.describe('Seller verification (admin)', () => {
  // The first test reads the seeded submission the second one rejects.
  test.describe.configure({ mode: 'serial' });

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

test.describe('Seller verification (admin), details', () => {
  test('a paused seller\'s approved documents offer no "Ask for new documents"', async ({ page, request }) => {
    const email = await approvedSeller(request);
    await pauseSelling(request, email);
    await signInAsAdmin(page);
    await openApproved(page, email);

    await expect(page.getByText('Selling paused')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ask for new documents' })).toHaveCount(0);
  });

  test('the decision dialog stays open while its request runs', async ({ page, request }) => {
    const email = await approvedSeller(request);
    await signInAsAdmin(page);
    await openApproved(page, email);
    await page.route('**/request-reverification', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1_500));
      await route.continue();
    });

    await page.getByRole('button', { name: 'Ask for new documents' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Reason').selectOption({ label: 'CNIC expired' });
    await dialog.getByRole('button', { name: 'Ask for new documents' }).click();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();
    await expect(dialog).toBeHidden({ timeout: 10_000 });
  });

  test('on a phone, choosing a submission brings its detail into view', async ({ page, request }) => {
    await approvedSeller(request);
    await page.setViewportSize({ width: 390, height: 844 });
    await signInAsAdmin(page);
    await page.goto('/admin/seller-verification');
    await page.getByLabel('Status').selectOption('APPROVED');
    const rows = page.locator('main li button');
    await expect.poll(() => rows.count(), { message: 'a list long enough to push the detail down' }).toBeGreaterThan(3);

    await rows.first().click();
    await expect(page.getByRole('article').getByRole('heading', { level: 2 })).toBeInViewport();
  });
});
