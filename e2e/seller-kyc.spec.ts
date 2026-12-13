import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import { API, approveKycFor, sellerTermsVersion } from './helpers/kyc';

/**
 * Seller KYC (spec 6.4-6.6, 6.12): a seller verifies with photos of their CNIC and a payout
 * account, and cannot list until an admin approves. Runs against a LOCAL backend on the *_test
 * database, in the `seller-kyc` project. The photos (a made-up card, e2e/fixtures) go to the
 * development Cloudinary account's test folder, as private uploads.
 */

const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures');
const CARD_PHOTO = path.join(FIXTURES, 'cnic-sample.jpg');
const NOT_A_PHOTO = path.join(FIXTURES, 'not-an-image.txt');

if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(API)) {
  throw new Error(`seller-kyc.spec.ts only runs against a local backend, not "${API}".`);
}

// The fixture admin of the backend tests (backend/tests/helpers/world.ts); the local test DB only.
const ADMIN = { email: 'admin@test.local', password: 'test-password-123' };
const PASSWORD = `Bv!${crypto.randomUUID()}x9`;
const VALID_IBAN = 'PK36SCBL0000001123456702';
const PAUSE_REASON = 'Buyers reported items that were not as described.';
let n = 0;

async function login(request: APIRequestContext, email: string, password: string) {
  const res = await request.post(`${API}/auth/login`, { data: { email, password } });
  expect(res.ok(), `login ${email}`).toBeTruthy();
  return ((await res.json()) as { data: { accessToken: string } }).data.accessToken;
}

/** A new, verified account; enrolled as a seller through the API unless `enrol` is false. */
async function newAccount(request: APIRequestContext, enrol = true) {
  const email = `kyc-${Date.now()}-${++n}@test.local`;
  const reg = await request.post(`${API}/auth/register`, { data: { name: 'KYC Spec Seller', email, password: PASSWORD } });
  expect(reg.ok(), 'register').toBeTruthy();
  const { data } = (await reg.json()) as { data: { verificationCode: string } };
  expect((await request.post(`${API}/auth/verify-email`, { data: { email, otp: data.verificationCode } })).ok()).toBeTruthy();
  const token = await login(request, email, PASSWORD);
  if (enrol) {
    const res = await request.post(`${API}/seller/enroll`, {
      headers: { Authorization: `Bearer ${token}` },
      data: { acceptTerms: true, termsVersion: await sellerTermsVersion(request), city: 'Lahore', province: 'Punjab' },
    });
    expect(res.ok(), 'enrol').toBeTruthy();
  }
  return { email, token };
}

/** A CNIC no other run has used: 13 digits. */
function freshCnic(): string {
  return `42${String(Date.now()).slice(-9)}${String(++n % 100).padStart(2, '0')}`;
}

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByPlaceholder('you@email.com').fill(email);
  await page.getByPlaceholder('Your password').fill(password);
  await page.getByRole('button', { name: /sign in|log in/i }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

async function fillForm(page: Page, iban: string) {
  await page.getByLabel('CNIC number').fill(freshCnic());
  await page.getByLabel('Front of your CNIC').setInputFiles(CARD_PHOTO);
  await expect(page.getByRole('img', { name: 'Front of your CNIC, as it will be sent' })).toBeVisible();
  await page.getByLabel('Back of your CNIC').setInputFiles(CARD_PHOTO);
  await expect(page.getByRole('img', { name: 'Back of your CNIC, as it will be sent' })).toBeVisible();
  await page.getByLabel('Bank').selectOption('Meezan Bank Limited');
  await page.getByLabel('Account title').fill('KYC Spec Seller');
  await page.getByLabel('IBAN').fill(iban);
}

test.describe('Seller verification', () => {
  test('a new seller enrols, verifies with photos of the CNIC and waits for review; listing waits too', async ({ page, request }) => {
    const { email } = await newAccount(request, false);
    await signIn(page, email, PASSWORD);

    await page.goto('/become-a-seller');
    await page.getByLabel('City').fill('Lahore');
    await page.getByLabel('Province').selectOption('Punjab');
    await page.getByLabel(/I accept the seller terms/).check();
    await page.getByRole('button', { name: 'Become a seller' }).click();
    await expect(page).toHaveURL(/\/seller\/verify$/);
    await expect(page.getByRole('heading', { name: 'Verify your identity' })).toBeVisible();

    await fillForm(page, VALID_IBAN);
    await page.getByRole('button', { name: 'Submit for review' }).click();
    await expect(page.getByRole('heading', { name: 'Verification pending' })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText('6702')).toBeVisible();

    await page.goto('/seller/create-listing/step-1');
    await expect(page.getByRole('link', { name: 'Go to verification' })).toBeVisible();
  });

  test('a file that is not a photo is refused on the photo field, and nothing is sent', async ({ page, request }) => {
    const { email } = await newAccount(request);
    await signIn(page, email, PASSWORD);
    await page.goto('/seller/verify');

    await page.getByLabel('Front of your CNIC').setInputFiles(NOT_A_PHOTO);
    await expect(page.getByText('Choose a JPG, PNG or WebP photo.')).toBeVisible();
    await expect(page.getByRole('img', { name: 'Front of your CNIC, as it will be sent' })).toHaveCount(0);
  });

  test('an IBAN that fails its check is shown on the IBAN field', async ({ page, request }) => {
    const { email } = await newAccount(request);
    await signIn(page, email, PASSWORD);
    await page.goto('/seller/verify');

    await fillForm(page, 'PK36SCBL0000001123456703');
    await page.getByRole('button', { name: 'Submit for review' }).click();
    await expect(page.getByLabel('IBAN')).toHaveAttribute('aria-invalid', 'true', { timeout: 30_000 });
    await expect(page.getByRole('heading', { name: 'Verify your identity' })).toBeVisible();
  });

  test('a paused seller is offered the appeal, with the reason, without being sent away', async ({ page }) => {
    const email = process.env.TEST_PAUSED_SELLER_EMAIL;
    const password = process.env.TEST_PAUSED_SELLER_PASSWORD;
    test.skip(!email || !password, 'TEST_PAUSED_SELLER_EMAIL / _PASSWORD are not set (frontend/.env.test)');
    await signIn(page, email!, password!);

    await page.goto('/seller/verify');
    await expect(page).toHaveURL(/\/seller\/verify$/);
    await expect(page.getByRole('heading', { name: 'Appeal with new documents' })).toBeVisible();
    await expect(page.getByText(PAUSE_REASON)).toBeVisible();
  });

  test('a seller asked for new documents sees the verification banner on a rejected listing\'s edit screen', async ({ page, request }) => {
    const { email, token } = await newAccount(request);
    approveKycFor(email);
    const listed = await request.post(`${API}/listings`, {
      headers: { Authorization: `Bearer ${token}` },
      data: {
        title: `KYC Spec Item ${Date.now()}`, category: 'Electronics & Gadgets', condition: 'USED',
        description: 'Listed by the seller KYC browser spec.', startPrice: 10_000, minIncrement: 500, durationDays: 5,
        attributes: { brand: 'Canon', model: 'AE-1' },
      },
    });
    expect(listed.status(), 'list an item').toBe(201);
    const { data: listing } = (await listed.json()) as { data: { listingId: string } };

    const admin = { Authorization: `Bearer ${await login(request, ADMIN.email, ADMIN.password)}` };
    expect((await request.post(`${API}/listings/${listing.listingId}/reject`, {
      headers: admin, data: { reason: 'The photos do not show the item clearly.' },
    })).ok(), 'reject').toBeTruthy();
    const queue = await request.get(`${API}/admin/seller-verifications?status=APPROVED&q=${encodeURIComponent(email)}`, { headers: admin });
    const { data: page1 } = (await queue.json()) as { data: { items: Array<{ id: string }> } };
    expect((await request.post(`${API}/admin/seller-verifications/${page1.items[0].id}/request-reverification`, {
      headers: admin, data: { reason: 'CNIC_EXPIRED' },
    })).ok(), 'ask for new documents').toBeTruthy();

    await signIn(page, email, PASSWORD);
    await page.goto(`/seller/listings/${listing.listingId}/edit`);
    await expect(page.getByRole('link', { name: 'Go to verification' })).toBeVisible();
  });
});
