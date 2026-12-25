import type { Server } from 'node:http';
import { test, expect, type APIRequestContext, type Browser, type Page, type Route } from '@playwright/test';
import type { Auction, StuckDepositReturn, WonTransaction } from '../src/types/api';
import { approveKycFor, sellerTermsVersion } from './helpers/kyc';
import { waitForRequestAllowance } from './helpers/rate-limit';
import { startSafepayStub, STUB_PORT } from './helpers/safepay-stub';

/**
 * The bidder deposit: paying it on Safepay before the first bid, and coming back. Safepay is a stub
 * this file starts itself. Needs the LOCAL test backend started with made-up Safepay settings:
 *
 *   SAFEPAY_ENVIRONMENT=sandbox SAFEPAY_PUBLIC_KEY=stub SAFEPAY_SECRET_KEY=stub
 *   SAFEPAY_API_HOST=http://127.0.0.1:4010
 *
 * The other projects need it started WITHOUT them: with them every new auction asks for a deposit.
 */

const API = process.env.VITE_API_URL ?? 'http://localhost:4000/api/v1';
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(API)) {
  throw new Error(`deposit.spec.ts only runs against a local backend, not "${API}".`);
}

// The backend tests' fixture admin (backend/tests/helpers/world.ts); the local test DB only.
const ADMIN = { email: 'admin@test.local', password: 'test-password-123' };
const PASSWORD = `Bv!${crypto.randomUUID()}x9`;
const RUN = Date.now();
const BUYER = `deposit-buyer-${RUN}@test.local`;
const TERMS = /Returned if you don't win\. Counts toward the price if you do\. Lost if you win and don't pay in time\./;
const PAY = 'Pay PKR 5,000 deposit with Safepay';
const NOT_YET = "Safepay has not confirmed yet. This page will update; you don't need to pay again.";
const TOO_LATE = 'The auction ended before your payment arrived. Your deposit is on its way back.';

let safepay: Server;
let member: Page;
let sellerPage: Page;
let sellerToken = '';
let adminToken = '';
let n = 0;
/** Nobody starts a deposit on this one. Shared, because a new seller may only list a few items a month. */
let unpaid = '';

async function tokenFor(request: APIRequestContext, email: string, password: string): Promise<string> {
  const res = await request.post(`${API}/auth/login`, { data: { email, password } });
  expect(res.ok(), `login ${email}`).toBeTruthy();
  return ((await res.json()) as { data: { accessToken: string } }).data.accessToken;
}

async function register(request: APIRequestContext, name: string, email: string) {
  const res = await request.post(`${API}/auth/register`, { data: { name, email, password: PASSWORD } });
  expect(res.ok(), `register ${email}`).toBeTruthy();
  const { data } = (await res.json()) as { data: { verificationCode: string } };
  expect((await request.post(`${API}/auth/verify-email`, { data: { email, otp: data.verificationCode } })).ok()).toBeTruthy();
}

async function signedInPage(browser: Browser, email: string): Promise<Page> {
  const context = await browser.newContext();
  // The AI panel polls while a run is pending, and no worker runs one here (see seller-end-now).
  await context.route('**/api/v1/ai/valuations/**', (route) => route.abort());
  const page = await context.newPage();
  await page.goto('/login');
  await fillSignIn(page, email);
  return page;
}

async function fillSignIn(page: Page, email: string, password = PASSWORD) {
  await page.getByPlaceholder('you@email.com').fill(email);
  await page.getByPlaceholder('Your password').fill(password);
  await page.getByRole('button', { name: /sign in|log in/i }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

/** Lists an item at PKR 20,000 and has the admin approve it: a live auction that needs a PKR 5,000 deposit. */
async function depositAuction(request: APIRequestContext): Promise<string> {
  const listed = await request.post(`${API}/listings`, {
    headers: { Authorization: `Bearer ${sellerToken}` },
    data: {
      title: `Deposit Spec Item ${RUN}-${++n}`, category: 'Electronics & Gadgets', condition: 'USED',
      description: 'Listed by the deposit browser specs.', startPrice: 20_000, minIncrement: 500, durationDays: 5,
      attributes: { brand: 'Canon', model: 'AE-1' },
    },
  });
  expect(listed.status(), 'list an item').toBe(201);
  const { data: listing } = (await listed.json()) as { data: { listingId: string } };
  const approved = await request.post(`${API}/listings/${listing.listingId}/approve`, { headers: { Authorization: `Bearer ${adminToken}` } });
  expect(approved.ok(), 'approve').toBeTruthy();
  const { data } = (await approved.json()) as { data: { auctionId: string } };
  const { data: auction } = (await (await request.get(`${API}/auctions/${data.auctionId}`)).json()) as { data: Auction };
  expect(auction.depositAmount, 'the test backend runs with the SAFEPAY_ settings named at the top of this file').toBe(5_000);
  return data.auctionId;
}

/** Answers the auction with changes on top of what the server says. Takes effect at the next fetch. */
async function withAuction(page: Page, auctionId: string, change: () => Partial<Auction>) {
  await page.route(`**/api/v1/auctions/${auctionId}`, async (route) => {
    const response = await route.fetch();
    const body = (await response.json()) as { data: Auction };
    await route.fulfill({ response, json: { ...body, data: { ...body.data, ...change() } } });
  });
}

test.describe.configure({ mode: 'serial' });

test.beforeAll(async ({ browser, request }) => {
  safepay = await startSafepayStub();
  const seller = `deposit-seller-${RUN}@test.local`;
  await register(request, 'Spec Seller', seller);
  await register(request, 'Spec Buyer', BUYER);
  sellerToken = await tokenFor(request, seller, PASSWORD);
  adminToken = await tokenFor(request, ADMIN.email, ADMIN.password);
  const enrol = await request.post(`${API}/seller/enroll`, {
    headers: { Authorization: `Bearer ${sellerToken}` },
    data: { acceptTerms: true, termsVersion: await sellerTermsVersion(request), city: 'Lahore', province: 'Punjab' },
  });
  expect(enrol.ok(), 'enrol').toBeTruthy();
  approveKycFor(seller);
  unpaid = await depositAuction(request);
  sellerPage = await signedInPage(browser, seller);
  member = await signedInPage(browser, BUYER);
});
test.beforeEach(async ({ request }) => {
  await waitForRequestAllowance(request);
});
test.afterEach(async () => {
  await member.unrouteAll({ behavior: 'ignoreErrors' });
  await member.context().route('**/api/v1/ai/valuations/**', (route) => route.abort());
});
test.afterAll(async () => {
  await member?.context().close();
  await sellerPage?.context().close();
  await new Promise((resolve) => safepay ? safepay.close(resolve) : resolve(null));
});

test.describe('Paying the deposit', () => {
  test('a guest reads what it is and what it costs, with nothing to pay', async ({ page }) => {
    await page.goto(`/auctions/${unpaid}`);
    await expect(page.getByText('Deposit to bid: PKR 5,000')).toBeVisible();
    await expect(page.getByText(TERMS)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Sign in to bid' })).toBeVisible();
    await expect(page.getByRole('button', { name: /deposit with Safepay/ })).toHaveCount(0);
  });

  test('a member pays on Safepay, comes back, and only then bids', async ({ request }) => {
    const id = await depositAuction(request);
    await member.goto(`/auctions/${id}`);
    await expect(member.getByText('Deposit to bid: PKR 5,000')).toBeVisible();
    await expect(member.getByText('Test mode: use a Safepay test card. No real money moves.')).toBeVisible();
    await expect(member.getByLabel('Custom amount (PKR)')).toHaveCount(0);

    await member.getByRole('button', { name: PAY }).click();
    await expect(member).toHaveURL(new RegExp(`:${STUB_PORT}/`));
    await expect(member.getByRole('heading', { name: 'Pay PKR 5,000' })).toBeVisible();
    await member.getByRole('button', { name: 'Pay', exact: true }).click();

    await expect(member.getByText('Deposit paid: PKR 5,000')).toBeVisible();
    await expect(member).toHaveURL(new RegExp(`/auctions/${id}$`));
    await expect(member.getByText('Deposit to bid: PKR 5,000')).toHaveCount(0);
    // Nothing was bid for them.
    await expect(member.getByText(/^0 bids/).first()).toBeVisible();

    await member.getByLabel('Custom amount (PKR)').fill('20000');
    await member.getByRole('button', { name: 'Place bid of PKR 20,000' }).click();
    await member.getByRole('button', { name: 'Confirm Bid' }).click();
    await expect(member.getByText('You are the highest bidder')).toBeVisible();

    // Still paid on a cold load, when the page is first fetched before the session is restored.
    await member.reload();
    await expect(member.getByText('Deposit paid: PKR 5,000')).toBeVisible();
    await expect(member.getByRole('button', { name: PAY })).toHaveCount(0);
  });

  test('a declined card can be followed by a good one', async ({ request }) => {
    await member.goto(`/auctions/${await depositAuction(request)}`);
    await member.getByRole('button', { name: PAY }).click();
    await member.getByRole('button', { name: 'Fail card' }).click();
    await expect(member.getByText('Your card was declined.')).toBeVisible();
    await member.getByRole('button', { name: 'Pay', exact: true }).click();
    await expect(member.getByText('Deposit paid: PKR 5,000')).toBeVisible();
  });

  test('cancelling on Safepay says nothing was charged and offers the button again', async ({ request }) => {
    const id = await depositAuction(request);
    await member.goto(`/auctions/${id}`);
    await member.getByRole('button', { name: PAY }).click();
    await member.getByRole('button', { name: 'Cancel' }).click();
    await expect(member.getByText('Payment cancelled. You have not been charged.')).toBeVisible();
    await expect(member).toHaveURL(new RegExp(`/auctions/${id}$`));
    await expect(member.getByRole('button', { name: PAY })).toBeEnabled();
  });

  test('says why when Safepay cannot start the payment', async () => {
    const id = unpaid;
    await member.route('**/deposit/checkout', (route) =>
      route.fulfill({ status: 502, json: { success: false, error: 'Safepay could not start the payment. Try again.' } }));
    await member.goto(`/auctions/${id}`);
    await member.getByRole('button', { name: PAY }).click();
    await expect(member.getByRole('alert')).toHaveText('Safepay could not start the payment. Try again.');
    await expect(member.getByRole('button', { name: PAY })).toBeEnabled();
  });

  test('a bid refused for want of a deposit closes the dialog and shows the deposit', async () => {
    const id = unpaid;
    // An old page: it believes the deposit is paid until it asks again.
    let paid = true;
    await withAuction(member, id, () => (paid ? { myDeposit: { amount: 5_000, status: 'HELD' } } : {}));
    await member.goto(`/auctions/${id}`);
    await member.getByLabel('Custom amount (PKR)').fill('20000');
    await member.getByRole('button', { name: 'Place bid of PKR 20,000' }).click();
    paid = false;
    await member.getByRole('button', { name: 'Confirm Bid' }).click();
    await expect(member.getByRole('dialog')).toHaveCount(0);
    await expect(member.getByText('Pay the PKR 5,000 deposit to bid on this auction.')).toBeVisible();
    await expect(member.getByRole('button', { name: PAY })).toBeVisible();
  });

  test('an auction without a deposit says nothing about one', async ({ request }) => {
    const { data } = (await (await request.get(`${API}/auctions?status=ACTIVE&limit=50`)).json()) as { data: { items: Auction[] } };
    const plain = data.items.find((a) => a.depositAmount === null);
    expect(plain, 'a seeded auction without a deposit').toBeTruthy();
    await member.goto(`/auctions/${plain!.auctionId}`);
    await expect(member.getByLabel('Custom amount (PKR)')).toBeVisible();
    await expect(member.getByText(/deposit/i)).toHaveCount(0);
  });

  test('the seller is not asked for one on their own auction', async () => {
    await sellerPage.goto(`/auctions/${unpaid}`);
    await expect(sellerPage.getByText('This is your auction')).toBeVisible();
    await expect(sellerPage.getByText(/Deposit to bid/)).toHaveCount(0);
    await expect(sellerPage.getByRole('button', { name: /deposit with Safepay/ })).toHaveCount(0);
  });

  test('fits a 390 px screen', async () => {
    await member.setViewportSize({ width: 390, height: 800 });
    try {
      await member.goto(`/auctions/${unpaid}`);
      await expect(member.getByRole('button', { name: PAY })).toBeVisible();
      expect(await member.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
    } finally {
      await member.setViewportSize({ width: 1280, height: 720 });
    }
  });
});

test.describe('Coming back from Safepay', () => {
  /** Counts the confirm calls and answers each with whatever `answer` says at the time. */
  async function stubConfirm(answer: () => { status: string; amount?: number } | 'down') {
    const calls = { count: 0 };
    await member.route('**/deposit/confirm', (route: Route) => {
      calls.count++;
      const now = answer();
      return now === 'down'
        ? route.fulfill({ status: 502, json: { success: false, error: 'down' } })
        : route.fulfill({ json: { success: true, data: { amount: 5_000, ...now } } });
    });
    return calls;
  }

  for (const back of ['?deposit=return', '?deposit=return?tracker=track_x']) {
    test(`${back} starts checking, and the address is cleaned after an answer`, async () => {
      const id = unpaid;
      let status = 'PENDING';
      const calls = await stubConfirm(() => ({ status }));
      await withAuction(member, id, () => ({ myDeposit: { amount: 5_000, status: status as 'PENDING' | 'HELD' } }));
      await member.goto(`/auctions/${id}${back}`);
      await expect(member.getByText('Checking your payment…')).toBeVisible();
      await expect(member.getByRole('button', { name: PAY })).toHaveCount(0);
      status = 'HELD';
      await expect(member.getByText('Deposit paid: PKR 5,000')).toBeVisible();
      await expect(member).toHaveURL(new RegExp(`/auctions/${id}$`));

      const before = calls.count;
      await member.reload();
      await expect(member.getByText('Deposit paid: PKR 5,000')).toBeVisible();
      expect(calls.count).toBe(before);
    });
  }

  test('asks every 2 seconds for 30 seconds, then every 15, and updates by itself', async () => {
    const id = unpaid;
    const page = await member.context().newPage();
    await page.clock.install();
    let status = 'PENDING';
    let calls = 0;
    await page.route('**/deposit/confirm', (route) => {
      calls++;
      // An answer that never came is no answer: it must not end the wait.
      return calls === 3
        ? route.fulfill({ status: 502, json: { success: false, error: 'down' } })
        : route.fulfill({ json: { success: true, data: { amount: 5_000, status } } });
    });
    await withAuction(page, id, () => ({ myDeposit: { amount: 5_000, status: status as 'PENDING' | 'HELD' } }));
    try {
      await page.goto(`/auctions/${id}?deposit=return`);
      await expect(page.getByText('Checking your payment…')).toBeVisible();
      const first = await settled(() => calls);
      for (let i = 1; i <= 14; i++) {
        await page.clock.runFor(2_000);
        await expect.poll(() => calls).toBe(first + i);
        await page.waitForTimeout(50);
      }
      await expect(page.getByText(NOT_YET)).toHaveCount(0);
      await page.clock.runFor(4_000);
      await expect(page.getByText(NOT_YET)).toBeVisible();
      await expect(page.getByRole('button', { name: PAY })).toHaveCount(0);

      const soFar = await settled(() => calls);
      await page.clock.runFor(10_000);
      await page.waitForTimeout(300);
      expect(calls).toBe(soFar);
      status = 'HELD';
      await page.clock.runFor(6_000);
      await expect(page.getByText('Deposit paid: PKR 5,000')).toBeVisible();
      await expect(page).toHaveURL(new RegExp(`/auctions/${id}$`));
    } finally {
      await page.close();
    }
  });

  test('a payment that arrived after the end is on its way back', async () => {
    const id = unpaid;
    await stubConfirm(() => ({ status: 'RETURNING' }));
    await withAuction(member, id, () => ({ status: 'CLOSED', endTime: new Date(Date.now() - 60_000).toISOString(), myDeposit: { amount: 5_000, status: 'RETURNING' } }));
    await member.goto(`/auctions/${id}?deposit=return`);
    await expect(member.getByText(TOO_LATE)).toBeVisible();
    await expect(member).toHaveURL(new RegExp(`/auctions/${id}$`));
  });

  test('an address nobody paid behind asks once and offers the button', async () => {
    const id = unpaid;
    await member.goto(`/auctions/${id}?deposit=return`);
    await expect(member.getByRole('button', { name: PAY })).toBeVisible();
    await expect(member).toHaveURL(new RegExp(`/auctions/${id}$`));
  });

  test('a visitor whose sign-in was lost on the way is asked nothing until they sign in again', async ({ page }) => {
    const id = unpaid;
    const asked: string[] = [];
    page.on('request', (r) => { if (r.url().includes('/deposit/')) asked.push(r.url()); });
    await page.goto(`/auctions/${id}?deposit=return`);
    await expect(page.getByRole('link', { name: 'Sign in to bid' })).toBeVisible();
    await expect(page).toHaveURL(/deposit=return/);
    expect(asked).toEqual([]);

    await page.getByRole('link', { name: 'Sign in to bid' }).click();
    await fillSignIn(page, BUYER);
    await expect(page).toHaveURL(new RegExp(`/auctions/${id}$`));
    expect(asked.length).toBeGreaterThan(0);
  });

  test('"not charged" is said only once the server has checked: a payment already made is shown as paid', async () => {
    const id = unpaid;
    let status: 'PENDING' | 'HELD' = 'PENDING';
    await withAuction(member, id, () => ({ myDeposit: { amount: 5_000, status } }));
    const calls = await stubConfirm(() => { status = 'HELD'; return { status }; });
    await member.goto(`/auctions/${id}?deposit=cancelled?tracker=track_x`);
    await expect(member.getByText('Deposit paid: PKR 5,000')).toBeVisible();
    await expect(member.getByText(/You have not been charged/)).toHaveCount(0);
    await expect(member).toHaveURL(new RegExp(`/auctions/${id}$`));
    expect(calls.count).toBeGreaterThan(0);
  });

  test('when the server cannot check a cancelled payment, the page claims nothing', async () => {
    const calls = await stubConfirm(() => 'down');
    await member.goto(`/auctions/${unpaid}?deposit=cancelled`);
    await expect(member).toHaveURL(new RegExp(`/auctions/${unpaid}$`));
    await expect(member.getByRole('button', { name: PAY })).toBeEnabled();
    await expect(member.getByText(/You have not been charged/)).toHaveCount(0);
    expect(calls.count).toBeGreaterThan(0);
  });

  const ENDED = [
    { status: 'RETURNING', cardHint: 'Visa •••1005', says: 'Your deposit of PKR 5,000 is on its way back to your Visa •••1005.' },
    { status: 'RETURNED', cardHint: 'Visa •••1005', says: 'Your deposit of PKR 5,000 has been returned.' },
    { status: 'FORFEITED', says: 'Your deposit of PKR 5,000 was kept, because the item was not paid for in time.' },
  ] as const;
  for (const { says, ...myDeposit } of ENDED) {
    test(`an ended auction tells its bidder: ${myDeposit.status}`, async () => {
      const id = unpaid;
      await withAuction(member, id, () => ({ status: 'CANCELLED', myDeposit: { amount: 5_000, ...myDeposit } }));
      await member.goto(`/auctions/${id}`);
      await expect(member.getByText(says)).toBeVisible();
      await expect(member.getByText('No one bought this item. Any deposit paid for it goes back.')).toBeVisible();
    });
  }
});

test.describe('After the auction', () => {
  test('the buying rules explain the deposit, only where there is one', async ({ page, request }) => {
    await page.goto(`/auctions/${unpaid}`);
    const rules = page.getByRole('region', { name: 'Buying on BidVault' });
    await expect(rules).toContainText('You pay PKR 5,000 on Safepay once, before your first bid on this auction');
    await expect(rules).toContainText('90% goes to the seller and 10% to BidVault');
    await page.getByRole('link', { name: 'How deposits work' }).click();
    await expect(rules.getByText('Deposit', { exact: true })).toBeInViewport();

    const { data } = (await (await request.get(`${API}/auctions?status=ACTIVE&limit=50`)).json()) as { data: { items: Auction[] } };
    await page.goto(`/auctions/${data.items.find((a) => a.depositAmount === null)!.auctionId}`);
    await expect(rules).toBeVisible();
    await expect(rules).not.toContainText(/deposit/i);
  });

  const RESULTS = [
    {
      name: 'won', reserveMet: true, isMine: true, deposit: { status: 'HELD' as const },
      says: [/Deposit paid\s*PKR 5,000/, /Left to pay\s*PKR 16,000/],
    },
    {
      name: 'lost', reserveMet: true, isMine: false, deposit: { status: 'RETURNING' as const, cardHint: 'Visa •••1005' },
      says: ['Your deposit of PKR 5,000 is on its way back to your Visa •••1005.'],
    },
    {
      name: 'under the reserve', reserveMet: false, isMine: true, deposit: { status: 'RETURNED' as const },
      says: ['No payment is due', 'Your deposit of PKR 5,000 has been returned.'],
    },
  ];
  for (const r of RESULTS) {
    test(`the result page speaks of the deposit: ${r.name}`, async () => {
      await withAuction(member, unpaid, () => ({
        status: 'CLOSED', endTime: new Date(Date.now() - 60_000).toISOString(), currentBid: 21_000, bidCount: 1,
        reserveMet: r.reserveMet, myDeposit: { amount: 5_000, ...r.deposit },
      }));
      await member.route(`**/api/v1/auctions/${unpaid}/bids*`, (route) => route.fulfill({ json: { success: true, data: {
        items: [{ bidId: 'b1', auctionId: unpaid, isMine: r.isMine, buyerName: 'Spec Buyer', amount: 21_000, timestamp: new Date().toISOString() }],
        nextCursor: null,
      } } }));
      await member.goto(`/buyer/auction-won/${unpaid}`);
      for (const text of r.says) await expect(member.getByRole('main')).toContainText(text);
      await expect(member.getByText(/nothing has been charged/)).toHaveCount(0);
    });
  }

  for (const [status, says, never] of [
    ['PENDING', /Left to pay\s*PKR 16,000/, /Payment\s*Paid/],
    ['COMPLETED', /Payment\s*Paid/, /Left to pay|Complete payment/i],
    ['VOIDED', /Payment\s*Cancelled/, /Left to pay|Complete payment/i],
  ] as const) {
    test(`the winner's result page follows the sale: ${status}`, async () => {
      await withAuction(member, unpaid, () => ({
        status: 'CLOSED', endTime: new Date(Date.now() - 60_000).toISOString(), currentBid: 21_000, bidCount: 1,
        reserveMet: true, myDeposit: { amount: 5_000, status: 'APPLIED' },
      }));
      await member.route(`**/api/v1/auctions/${unpaid}/bids*`, (route) => route.fulfill({ json: { success: true, data: {
        items: [{ bidId: 'b1', auctionId: unpaid, isMine: true, buyerName: 'Spec Buyer', amount: 21_000, timestamp: new Date().toISOString() }],
        nextCursor: null,
      } } }));
      const sale: WonTransaction = {
        transactionId: 'tx-1', auctionId: unpaid, auctionTitle: 'Canon AE-1 Camera', auctionEmoji: '', auctionImageUrl: '', sellerName: 'Spec Seller',
        finalAmount: 21_000, depositApplied: 5_000, amountDue: 16_000, status, createdAt: new Date().toISOString(), reviewed: false,
      };
      await member.route('**/api/v1/payments/my-wins', (route) => route.fulfill({ json: { success: true, data: [sale] } }));
      await member.goto(`/buyer/auction-won/${unpaid}`);
      const main = member.getByRole('main');
      await expect(main).toContainText(says);
      await expect(main).not.toContainText(never);
    });
  }

  test("a seller's earnings name a forfeited deposit and what BidVault kept", async () => {
    // The same sale twice: the first winner did not pay, a later one did.
    const entry = { transactionId: 'tx-9', auctionTitle: 'Canon AE-1 Camera', createdAt: new Date().toISOString() };
    await sellerPage.route('**/api/v1/payments/earnings', (route) => route.fulfill({ json: { success: true, data: {
      ledgerBalance: 25_500,
      entries: [
        { ...entry, kind: 'SALE', amount: 21_000, platformShare: 0 },
        { ...entry, kind: 'FORFEITED_DEPOSIT', amount: 4_500, platformShare: 500 },
      ],
    } } }));
    await sellerPage.goto('/seller/profile');
    const forfeited = sellerPage.getByRole('link', { name: /Forfeited deposit/ });
    await expect(forfeited).toContainText('PKR 4,500');
    await expect(forfeited).toContainText('BidVault kept PKR 500');
    await expect(sellerPage.getByText('+PKR 21,000')).toBeVisible();
    await expect(sellerPage.getByText(/BidVault kept/)).toHaveCount(1);
  });

  test('an admin retries a stuck return, or marks it done by hand with a note', async ({ page }) => {
    const stuck = (paymentId: string, auctionTitle: string): StuckDepositReturn => ({
      paymentId, auctionId: 'a-1', auctionTitle, bidderName: 'Bilal Bidder', amount: 5_000, tracker: 'track_abc',
      tries: 8, lastError: 'cannot refund tracker', createdAt: new Date().toISOString(),
    });
    let items = [stuck('p-1', 'Canon AE-1 Camera'), stuck('p-2', 'Nikon FM2')];
    const calls: string[] = [];
    await page.route('**/api/v1/admin/deposit-returns', (route) => route.fulfill({ json: { success: true, data: { items } } }));
    await page.route('**/api/v1/admin/deposit-returns/*/*', (route) => {
      const url = new URL(route.request().url());
      const [paymentId, action] = url.pathname.split('/').slice(-2);
      calls.push(`${action} ${paymentId} ${route.request().postData() ?? ''}`.trim());
      items = items.filter((i) => i.paymentId !== paymentId);
      return route.fulfill({ json: { success: true, data: { paymentId, status: action === 'retry' ? 'PENDING' : 'DONE' } } });
    });
    await page.goto('/login');
    await fillSignIn(page, ADMIN.email, ADMIN.password);
    await page.goto('/admin/transactions');
    await page.getByRole('tab', { name: 'Deposit returns (2)' }).click();
    const panel = page.getByRole('tabpanel');
    await expect(panel).toContainText('Bilal Bidder');
    await expect(panel).toContainText('PKR 5,000');
    await expect(panel).toContainText('track_abc');
    await expect(panel).toContainText('cannot refund tracker');

    await page.getByRole('button', { name: 'Retry the return for Canon AE-1 Camera' }).click();
    await expect(panel).not.toContainText('Canon AE-1 Camera');

    await page.getByRole('button', { name: 'Mark the return for Nikon FM2 done by hand' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('textbox').fill('Sent by bank transfer');
    await dialog.getByRole('button', { name: 'Mark done' }).click();
    await expect(panel).toContainText('No returns need you');
    expect(calls).toEqual(['retry p-1', 'mark-done p-2 {"note":"Sent by bank transfer"}']);
  });

  test('a kept deposit\'s notification opens the sale it was for', async () => {
    await member.route('**/api/v1/notifications', (route) => route.fulfill({ json: { success: true, data: [{
      id: 'n-1', type: 'DEPOSIT_FORFEITED', title: 'Your deposit was kept', message: 'You did not pay in time.',
      isRead: true, createdAt: new Date().toISOString(),
    }] } }));
    await member.goto('/browse');
    await member.getByRole('button', { name: /^Notifications/ }).click();
    await member.getByText('Your deposit was kept').click();
    await expect(member).toHaveURL(/\/buyer\/my-wins$/);
  });

  test('the terms and the privacy policy cover the deposit', async ({ page }) => {
    await page.goto('/terms');
    await expect(page.getByRole('heading', { name: /Bidder Deposit$/ })).toBeVisible();
    await expect(page.getByText(/90% of it goes to the seller and 10% to BidVault/)).toBeVisible();
    await page.goto('/privacy');
    await expect(page.getByText(/we keep only the type of card, its last four digits/)).toBeVisible();
  });
});

/** A number once it has stopped changing. */
async function settled(read: () => number): Promise<number> {
  for (let last = -1; ;) {
    if (read() === last && last > 0) return last;
    last = read();
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
}
