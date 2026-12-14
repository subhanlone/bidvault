import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import { approveKycFor, sellerTermsVersion } from './helpers/kyc';

/**
 * Edit & Resubmit and the reserve rule. Since backend PR #67 the server refuses a reserve that is not
 * above the starting price, on PATCH as well as POST. The create form always checked it; the edit
 * form did not, so a seller who raised the start price above the old reserve got a bare
 * "Validation error" toast with no field marked. Runs against a LOCAL backend on the *_test
 * database: each test lists and rejects its own item through a throwaway seller.
 */

const API = process.env.VITE_API_URL ?? 'http://localhost:4000/api/v1';
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(API)) {
  throw new Error(`seller-edit-resubmit.spec.ts only runs against a local backend, not "${API}".`);
}

// The fixture admin of the backend tests (backend/tests/helpers/world.ts); the local test DB only.
const FIXTURE_PASSWORD = 'test-password-123';
const ADMIN = 'admin@test.local';
const PASSWORD = `Bv!${crypto.randomUUID()}x9`;
const RULE = 'Reserve price must be higher than starting price';
let n = 0;

async function login(request: APIRequestContext, email: string, password: string) {
  const res = await request.post(`${API}/auth/login`, { data: { email, password } });
  expect(res.ok(), `login ${email}`).toBeTruthy();
  return ((await res.json()) as { data: { accessToken: string } }).data.accessToken;
}

/** A new seller with one listing (start 10,000, reserve 12,000) that the admin has rejected. */
async function sellerWithRejectedListing(request: APIRequestContext) {
  const email = `edit-${Date.now()}-${++n}@test.local`;
  const reg = await request.post(`${API}/auth/register`, { data: { name: 'Edit Spec Seller', email, password: PASSWORD } });
  expect(reg.ok(), 'register').toBeTruthy();
  const { data } = (await reg.json()) as { data: { verificationCode: string } };
  expect((await request.post(`${API}/auth/verify-email`, { data: { email, otp: data.verificationCode } })).ok()).toBeTruthy();
  const token = await login(request, email, PASSWORD);
  const auth = { Authorization: `Bearer ${token}` };
  const enrol = await request.post(`${API}/seller/enroll`, {
    headers: auth,
    data: { acceptTerms: true, termsVersion: await sellerTermsVersion(request), city: 'Lahore', province: 'Punjab' },
  });
  expect(enrol.ok(), 'enrol').toBeTruthy();
  // Seller KYC: listing waits for an approved identity check.
  approveKycFor(email);

  const listed = await request.post(`${API}/listings`, {
    headers: auth,
    data: {
      title: `Edit Spec Item ${Date.now()}-${n}`, category: 'Electronics & Gadgets', condition: 'USED',
      description: 'Listed by the edit and resubmit browser specs.', startPrice: 10_000, reservePrice: 12_000,
      minIncrement: 500, durationDays: 5, attributes: { brand: 'Canon', model: 'AE-1' },
    },
  });
  expect(listed.status(), 'list an item').toBe(201);
  const { data: listing } = (await listed.json()) as { data: { listingId: string } };
  const rejected = await request.post(`${API}/listings/${listing.listingId}/reject`, {
    headers: { Authorization: `Bearer ${await login(request, ADMIN, FIXTURE_PASSWORD)}` },
    data: { reason: 'The starting price is too low for this item.' },
  });
  expect(rejected.ok(), 'reject').toBeTruthy();
  return { email, listingId: listing.listingId };
}

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByPlaceholder('you@email.com').fill(email);
  await page.getByPlaceholder('Your password').fill(password);
  await page.getByRole('button', { name: /sign in|log in/i }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

test.describe('Edit & Resubmit: the reserve rule', () => {
  test('a reserve not above the new starting price is marked on the field and never sent', async ({ page, request }) => {
    const { email, listingId } = await sellerWithRejectedListing(request);
    await signIn(page, email, PASSWORD);
    await page.goto(`/seller/listings/${listingId}/edit`);
    await expect(page.getByRole('heading', { name: 'Edit & Resubmit' })).toBeVisible();

    const patches: string[] = [];
    page.on('request', (r) => {
      if (r.method() === 'PATCH' && r.url().includes(`/listings/${listingId}`)) patches.push(r.url());
    });

    await page.getByLabel('Starting Price (PKR)').fill('15000');
    await page.getByRole('button', { name: 'Resubmit for Review' }).click();

    await expect(page.getByText(RULE)).toBeVisible();
    await expect(page.getByLabel('Reserve Price (optional)')).toHaveAttribute('aria-invalid', 'true');
    expect(patches).toEqual([]);
  });

  test("the server's reason is shown on the field it names, not as a bare \"Validation error\"", async ({ page, request }) => {
    const { email, listingId } = await sellerWithRejectedListing(request);
    await signIn(page, email, PASSWORD);
    await page.goto(`/seller/listings/${listingId}/edit`);
    await expect(page.getByRole('heading', { name: 'Edit & Resubmit' })).toBeVisible();

    // A refusal the form cannot foresee (a rule the server adds later): stand in for the server.
    await page.route(`**/api/v1/listings/${listingId}`, (route) =>
      route.request().method() === 'PATCH'
        ? route.fulfill({
            status: 400,
            contentType: 'application/json',
            body: JSON.stringify({ success: false, error: 'Validation error', details: { reservePrice: ['Reserve is not allowed here'] } }),
          })
        : route.fallback(),
    );

    await page.getByRole('button', { name: 'Resubmit for Review' }).click();

    await expect(page.getByLabel('Reserve Price (optional)')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByText('Reserve is not allowed here').first()).toBeVisible();
    await expect(page.getByText('Validation error')).toHaveCount(0);
  });
});
