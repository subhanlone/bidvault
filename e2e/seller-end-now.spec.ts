import { test, expect, type APIRequestContext, type BrowserContext, type Page, type WebSocketRoute } from '@playwright/test';
import { approveKycFor, sellerTermsVersion } from './helpers/kyc';
import { waitForRequestAllowance } from './helpers/rate-limit';

/**
 * The seller's live monitor and Conclude Now (End Now until 2026-11-28): the seller watches their auction's bids
 * arrive by name and, once it has a bid and its reserve is met, ends it at once; the highest
 * bidder wins as at any close. Runs against a LOCAL backend on the *_test database: each test lists
 * its own item through the API (a throwaway seller, approved by the fixture admin) so the seeded
 * auctions the other specs read are never ended.
 */

const API = process.env.VITE_API_URL ?? 'http://localhost:4000/api/v1';
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(API)) {
  throw new Error(`seller-end-now.spec.ts only runs against a local backend, not "${API}".`);
}

// The fixture accounts of the backend tests (backend/tests/helpers/world.ts); the local test DB only.
const FIXTURE_PASSWORD = 'test-password-123';
const ADMIN = 'admin@test.local';
const BIDDER = { email: 'buyer@test.local', name: 'Test Buyer' };
const OTHER_SELLER = 'seller@test.local';
const PASSWORD = `Bv!${crypto.randomUUID()}x9`;
let n = 0;

interface Seller { email: string; token: string }

// One sign-in per account for the whole file. The backend's global limit is 300 requests a minute
// per IP, and every request here and in the browsers comes from this machine: signing the bidder
// and the admin in again for every bid and every approval spent that allowance for nothing.
const tokens = new Map<string, string>();

async function login(request: APIRequestContext, email: string, password: string) {
  const cached = tokens.get(email);
  if (cached) return cached;
  const res = await request.post(`${API}/auth/login`, { data: { email, password } });
  expect(res.ok(), `login ${email}`).toBeTruthy();
  const token = ((await res.json()) as { data: { accessToken: string } }).data.accessToken;
  tokens.set(email, token);
  return token;
}

/** A new account that has just become a seller. */
async function newSeller(request: APIRequestContext): Promise<Seller> {
  const email = `endnow-${Date.now()}-${++n}@test.local`;
  const reg = await request.post(`${API}/auth/register`, { data: { name: 'End Now Seller', email, password: PASSWORD } });
  expect(reg.ok(), 'register').toBeTruthy();
  const { data } = (await reg.json()) as { data: { verificationCode: string } };
  expect((await request.post(`${API}/auth/verify-email`, { data: { email, otp: data.verificationCode } })).ok()).toBeTruthy();
  const token = await login(request, email, PASSWORD);
  const enrol = await request.post(`${API}/seller/enroll`, {
    headers: { Authorization: `Bearer ${token}` },
    data: { acceptTerms: true, termsVersion: await sellerTermsVersion(request), city: 'Lahore', province: 'Punjab' },
  });
  expect(enrol.ok(), 'enrol').toBeTruthy();
  // Seller KYC: listing waits for an approved identity check.
  approveKycFor(email);
  return { email, token };
}

/** Lists an item at PKR 10,000 with a reserve of 12,000 and has the admin approve it: it goes live. */
async function liveAuction(request: APIRequestContext, seller: Seller) {
  const title = `End Now Spec Item ${Date.now()}-${++n}`;
  const listed = await request.post(`${API}/listings`, {
    headers: { Authorization: `Bearer ${seller.token}` },
    data: {
      title, category: 'Electronics & Gadgets', condition: 'USED', description: 'Listed by the End Now browser specs.',
      startPrice: 10_000, reservePrice: 12_000, minIncrement: 500, durationDays: 5, attributes: { brand: 'Canon', model: 'AE-1' },
    },
  });
  expect(listed.status(), 'list an item').toBe(201);
  const { data: listing } = (await listed.json()) as { data: { listingId: string } };
  const approved = await request.post(`${API}/listings/${listing.listingId}/approve`, {
    headers: { Authorization: `Bearer ${await login(request, ADMIN, FIXTURE_PASSWORD)}` },
  });
  expect(approved.ok(), 'approve').toBeTruthy();
  const { data } = (await approved.json()) as { data: { auctionId: string } };
  return { auctionId: data.auctionId, title };
}

async function bid(request: APIRequestContext, auctionId: string, amount: number) {
  const res = await request.post(`${API}/auctions/${auctionId}/bids`, {
    headers: { Authorization: `Bearer ${await login(request, BIDDER.email, FIXTURE_PASSWORD)}` },
    data: { amount },
  });
  expect(res.status(), `bid ${amount}`).toBe(201);
}

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByPlaceholder('you@email.com').fill(email);
  await page.getByPlaceholder('Your password').fill(password);
  await page.getByRole('button', { name: /sign in|log in/i }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

/**
 * The auction page asks for the AI price comparison and, while a run is pending, asks again every
 * four seconds. Locally no worker ever runs it, so every open auction page polls for as long as it
 * is open: requests that count against the backend's 300-a-minute per-IP limit and pushed the last
 * test of a full run into 429s. Nothing here is about the AI panel, so the browser is told the
 * request failed (the panel shows its error state and stops asking).
 */
async function withoutAiPolling(context: BrowserContext) {
  await context.route('**/api/v1/ai/valuations/**', (route) => route.abort());
}

test.describe('The seller live monitor', () => {
  test.beforeEach(async ({ context, request }) => {
    await waitForRequestAllowance(request);
    await withoutAiPolling(context);
  });

  test('offers Conclude Now only once there is a bid and the reserve is met, and shows each bid by name as it arrives', async ({ page, request }) => {
    const seller = await newSeller(request);
    const { auctionId } = await liveAuction(request, seller);
    await signIn(page, seller.email, PASSWORD);
    await page.goto(`/seller/auctions/${auctionId}/live`);

    await expect(page.getByRole('heading', { name: 'Live Monitor' })).toBeVisible();
    await expect(page.getByText(/^No bids yet\. An auction can be concluded early once it has a bid/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Conclude now and sell' })).toHaveCount(0);

    // A bid under the reserve arrives over the socket, by name; still nothing to end.
    await bid(request, auctionId, 10_000);
    await expect(page.getByText(BIDDER.name)).toBeVisible();
    await expect(page.getByText('Reserve not met yet')).toBeVisible();
    await expect(page.getByText('The reserve price has not been met, so the auction cannot be concluded early yet.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Conclude now and sell' })).toHaveCount(0);

    await bid(request, auctionId, 12_000);
    await expect(page.getByText('Reserve met')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Conclude now and sell' })).toBeVisible();

    // Leave no live auction behind: the guest specs count the live ones.
    const ended = await request.post(`${API}/auctions/${auctionId}/end-now`, {
      headers: { Authorization: `Bearer ${seller.token}` },
      data: { expectedBid: 12_000 },
    });
    expect(ended.ok(), `end it (${ended.status()})`).toBeTruthy();
  });

  test('Conclude Now sells it to the highest bidder, and the bidder watching the auction is taken to the result', async ({ page, request, browser }) => {
    const seller = await newSeller(request);
    const { auctionId } = await liveAuction(request, seller);
    await bid(request, auctionId, 12_000);

    // The bidder has the auction page open with time still on the clock.
    const bidderContext = await browser.newContext();
    await withoutAiPolling(bidderContext);
    const bidderPage = await bidderContext.newPage();
    await signIn(bidderPage, BIDDER.email, FIXTURE_PASSWORD);
    await bidderPage.goto(`/auctions/${auctionId}`);
    await expect(bidderPage.getByText('You are the highest bidder')).toBeVisible();

    await signIn(page, seller.email, PASSWORD);
    await page.goto(`/seller/auctions/${auctionId}/live`);
    await page.getByRole('button', { name: 'Conclude now and sell' }).click();

    const dialog = page.getByRole('dialog', { name: 'Conclude the auction now?' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(BIDDER.name)).toBeVisible();
    await expect(dialog.getByText('PKR 12,000')).toBeVisible();
    await dialog.getByRole('button', { name: 'Conclude now and sell' }).click();

    await expect(dialog).toHaveCount(0);
    await expect(page.getByText(/This auction has ended\. Sold to Test Buyer for PKR 12,000/)).toBeVisible();
    await expect(page.getByText('Ended', { exact: true })).toBeVisible();

    // The `auction:ended` event refetches the bidder's auction: its clock runs out and they are
    // taken to their result.
    await expect(bidderPage).toHaveURL(new RegExp(`/buyer/auction-won/${auctionId}$`), { timeout: 15_000 });
    await bidderContext.close();
  });

  test('the auction page shows the reserve become met live, without a reload', async ({ page, request }) => {
    const seller = await newSeller(request);
    const { auctionId } = await liveAuction(request, seller);

    // A guest is told the price and the count over the socket; whether the reserve is met is
    // refetched while it still reads "not met".
    await page.goto(`/auctions/${auctionId}`);
    await bid(request, auctionId, 10_000);
    await expect(page.getByText(/^Reserve not met/)).toBeVisible();
    await bid(request, auctionId, 12_000);
    await expect(page.getByText('Reserve met — this item will sell')).toBeVisible();
    await expect(page.getByText(/^Reserve not met/)).toHaveCount(0);

    // Leave no live auction behind: the guest specs count the live ones.
    const ended = await request.post(`${API}/auctions/${auctionId}/end-now`, {
      headers: { Authorization: `Bearer ${seller.token}` },
      data: { expectedBid: 12_000 },
    });
    expect(ended.ok(), `end it (${ended.status()})`).toBeTruthy();
  });

  for (const when of ['before the live connection first opens', 'while the live connection is down'] as const) {
    test(`a rival bid placed ${when} is shown without a reload`, async ({ page, request }) => {
      const seller = await newSeller(request);
      const { auctionId } = await liveAuction(request, seller);
      await bid(request, auctionId, 10_000);

      // Socket.IO opens every connection with plain requests, so holding those keeps the page
      // loaded but not yet live; the WebSocket it moves to is kept here so that it can be cut.
      const sockets: WebSocketRoute[] = [];
      await page.routeWebSocket(/\/socket\.io\//, (ws) => {
        const server = ws.connectToServer();
        ws.onMessage((message) => {
          if (message === '5') sockets.push(ws); // "upgrade": from here on the connection is this one
          server.send(message);
        });
      });
      let hold: Promise<void> | null = null;
      let held = 0;
      let release = () => {};
      const holdConnections = () => { hold = new Promise((resolve) => { release = resolve; }); };
      await page.route('**/socket.io/**', async (route) => {
        if (hold) { held++; await hold; }
        await route.continue();
      });

      const first = when === 'before the live connection first opens';
      if (first) holdConnections();
      await page.goto(`/auctions/${auctionId}`);
      await expect(page.getByText('PKR 10,000').first()).toBeVisible();
      if (!first) {
        await bid(request, auctionId, 10_500);
        await expect(page.getByText('PKR 10,500').first()).toBeVisible();
        await expect.poll(() => sockets.length).toBeGreaterThan(0);
        holdConnections();
        for (const ws of sockets) await ws.close();
      }
      // The page is asking for a connection and has none.
      await expect.poll(() => held, { timeout: 15_000 }).toBeGreaterThan(0);

      await bid(request, auctionId, 13_700);
      await expect(page.getByText('PKR 13,700')).toHaveCount(0);
      release();
      await expect(page.getByText('PKR 13,700').first()).toBeVisible({ timeout: 10_000 });

      // Leave no live auction behind: the guest specs count the live ones.
      const ended = await request.post(`${API}/auctions/${auctionId}/end-now`, {
        headers: { Authorization: `Bearer ${seller.token}` },
        data: { expectedBid: 13_700 },
      });
      expect(ended.ok(), `end it (${ended.status()})`).toBeTruthy();
    });
  }

  test('a bid that arrives while the page is still loading is not overwritten by the older answer', async ({ page, request }) => {
    const seller = await newSeller(request);
    const { auctionId } = await liveAuction(request, seller);
    await bid(request, auctionId, 10_000);

    // The server answers before the bid, and that answer reaches the page after it.
    let bidPlaced = false;
    let release = () => {};
    const held = new Promise<void>((resolve) => { release = resolve; });
    await page.route(`**/api/v1/auctions/${auctionId}`, async (route) => {
      const response = await route.fetch();
      if (!bidPlaced) await held;
      await route.fulfill({ response });
    });
    let live = false;
    let told = false;
    page.on('websocket', (ws) => {
      ws.on('framesent', ({ payload }) => { if (payload === '5') live = true; }); // moved to the WebSocket
      ws.on('framereceived', ({ payload }) => { if (String(payload).includes('auction:price')) told = true; });
    });

    await page.goto(`/auctions/${auctionId}`);
    await expect.poll(() => live).toBe(true);
    bidPlaced = true;
    await bid(request, auctionId, 13_700);
    await expect.poll(() => told).toBe(true);
    release();
    await expect(page.getByText('PKR 13,700').first()).toBeVisible({ timeout: 10_000 });

    // Leave no live auction behind: the guest specs count the live ones.
    const ended = await request.post(`${API}/auctions/${auctionId}/end-now`, {
      headers: { Authorization: `Bearer ${seller.token}` },
      data: { expectedBid: 13_700 },
    });
    expect(ended.ok(), `end it (${ended.status()})`).toBeTruthy();
  });

  test('the custom bid button names the typed amount, and no amount while the box is empty', async ({ page, request }) => {
    const seller = await newSeller(request);
    const { auctionId } = await liveAuction(request, seller);
    await signIn(page, OTHER_SELLER, FIXTURE_PASSWORD);
    await page.goto(`/auctions/${auctionId}`);

    await expect(page.getByRole('button', { name: 'Place custom bid' })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Place bid of PKR 10,000$/ })).toHaveCount(0);
    await page.getByLabel('Custom amount (PKR)').fill('15500');
    await expect(page.getByRole('button', { name: 'Place bid of PKR 15,500' })).toBeVisible();

    const cancelled = await request.post(`${API}/auctions/${auctionId}/cancel`, {
      headers: { Authorization: `Bearer ${seller.token}` },
      data: { reason: 'Cleaning up after the End Now spec.' },
    });
    expect(cancelled.ok(), `cancel it (${cancelled.status()})`).toBeTruthy();
  });

  test('the custom amount takes digits only, and a bad amount is explained in a popup', async ({ page, request }) => {
    const seller = await newSeller(request);
    const { auctionId } = await liveAuction(request, seller);
    await signIn(page, OTHER_SELLER, FIXTURE_PASSWORD);
    await page.goto(`/auctions/${auctionId}`);
    const field = page.getByLabel('Custom amount (PKR)');

    // A minus sign, a decimal point and an exponent cannot be typed.
    await field.pressSequentially('-5e.3');
    await expect(field).toHaveValue('53');

    // Empty: the popup asks for an amount, and "Enter amount" puts the cursor back in the field.
    await field.fill('');
    await page.getByRole('button', { name: 'Place custom bid' }).click();
    const empty = page.getByRole('alertdialog', { name: 'Enter a bid amount' });
    await expect(empty).toContainText('The minimum for this auction is PKR 10,000.');
    await empty.getByRole('button', { name: 'Enter amount' }).click();
    await expect(empty).toHaveCount(0);
    await expect(field).toBeFocused();

    // Too high: starting price 10,000, so the server's ceiling is 100 times that.
    await field.fill('2500000');
    await page.getByRole('button', { name: 'Place bid of PKR 2,500,000' }).click();
    const high = page.getByRole('alertdialog', { name: 'Bid too high' });
    await expect(high).toContainText('accepts bids up to PKR 1,000,000');
    await high.getByRole('button', { name: 'Change amount' }).click();
    await expect(high).toHaveCount(0);

    // Too low: the popup sets out the minimum and offers to bid it.
    await field.fill('9000');
    await expect(page.getByText('Minimum bid is PKR 10,000')).toBeVisible();
    await page.getByRole('button', { name: 'Place bid of PKR 9,000' }).click();
    const low = page.getByRole('alertdialog', { name: 'Bid too low' });
    await expect(low).toContainText('PKR 9,000');
    await expect(low).toContainText('Minimum you can bid');
    await low.getByRole('button', { name: 'Bid PKR 10,000' }).click();
    const confirm = page.getByRole('dialog', { name: 'Confirm Your Bid' });
    await confirm.getByRole('button', { name: /Confirm Bid/ }).click();
    await expect(page.getByText('Your bid of PKR 10,000 was placed successfully.')).toBeVisible();
    // The placed amount does not linger in the field (it would now read as too low).
    await expect(field).toHaveValue('');
    await expect(page.getByText(/^Minimum bid is PKR/)).toHaveCount(0);

    // Leave no live auction behind: the guest specs count the live ones.
    await bid(request, auctionId, 12_000);
    const ended = await request.post(`${API}/auctions/${auctionId}/end-now`, {
      headers: { Authorization: `Bearer ${seller.token}` },
      data: { expectedBid: 12_000 },
    });
    expect(ended.ok(), `end it (${ended.status()})`).toBeTruthy();
  });

  test('a bid the server refuses because another landed first is explained in a popup, not a toast', async ({ page, request }) => {
    const seller = await newSeller(request);
    const { auctionId } = await liveAuction(request, seller);
    await signIn(page, OTHER_SELLER, FIXTURE_PASSWORD);
    await page.goto(`/auctions/${auctionId}`);

    await page.getByLabel('Custom amount (PKR)').fill('10000');
    await page.getByRole('button', { name: 'Place bid of PKR 10,000' }).click();
    const confirm = page.getByRole('dialog', { name: 'Confirm Your Bid' });
    await expect(confirm).toBeVisible();
    // Someone else bids the same amount while the confirmation is open.
    await bid(request, auctionId, 10_000);
    await confirm.getByRole('button', { name: /Confirm Bid/ }).click();

    const refused = page.getByRole('alertdialog', { name: 'Bid not placed' });
    await expect(refused).toContainText('Bid must be at least PKR 10,500.');
    await refused.getByRole('button', { name: 'OK' }).click();
    await expect(refused).toHaveCount(0);
    // The panel has caught up with the bid that landed first.
    await expect(page.getByText('Min next: PKR 10,500')).toBeVisible();

    await bid(request, auctionId, 12_000);
    const ended = await request.post(`${API}/auctions/${auctionId}/end-now`, {
      headers: { Authorization: `Bearer ${seller.token}` },
      data: { expectedBid: 12_000 },
    });
    expect(ended.ok(), `end it (${ended.status()})`).toBeTruthy();
  });

  test('the seller changes the increment, and a bidder watching sees the new minimum at once', async ({ page, request, browser }) => {
    const seller = await newSeller(request);
    const { auctionId } = await liveAuction(request, seller);
    await bid(request, auctionId, 10_000);

    // A bidder (here the fixture seller account, bidding) has the auction open: 10,000 + 500.
    const bidderContext = await browser.newContext();
    await withoutAiPolling(bidderContext);
    const bidderPage = await bidderContext.newPage();
    await signIn(bidderPage, OTHER_SELLER, FIXTURE_PASSWORD);
    await bidderPage.goto(`/auctions/${auctionId}`);
    await expect(bidderPage.getByText('Min next: PKR 10,500')).toBeVisible();

    await signIn(page, seller.email, PASSWORD);
    await page.goto(`/seller/auctions/${auctionId}/live`);
    const rules = page.getByRole('region', { name: 'Bidding rules' });
    await rules.getByRole('button', { name: 'Change' }).click();
    await rules.getByLabel('New increment (PKR)').fill('2000');
    await rules.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Each new bid must now beat the last by PKR 2,000.')).toBeVisible();
    await expect(rules.getByText('PKR 2,000', { exact: true })).toBeVisible();

    // `auction:updated` refetches the bidder's auction: the minimum, the quick bids and a notice.
    await expect(bidderPage.getByText('Min next: PKR 12,000')).toBeVisible();
    await expect(bidderPage.getByRole('button', { name: /PKR 12,000/ }).first()).toBeVisible();
    await expect(bidderPage.getByText('The seller changed the minimum increment to PKR 2,000.')).toBeVisible();
    await bidderContext.close();

    await bid(request, auctionId, 12_000);
    const ended = await request.post(`${API}/auctions/${auctionId}/end-now`, {
      headers: { Authorization: `Bearer ${seller.token}` },
      data: { expectedBid: 12_000 },
    });
    expect(ended.ok(), `end it (${ended.status()})`).toBeTruthy();
  });

  test('in the final hour the increment is shown locked', async ({ page, request }) => {
    const seller = await newSeller(request);
    const { auctionId } = await liveAuction(request, seller);
    const res = await request.get(`${API}/auctions/${auctionId}`);
    const { data } = (await res.json()) as { data: { endTime: string } };

    // The browser's clock 30 minutes before the end: the page counts down from there. (The server
    // keeps real time; its own lock is covered by the backend's live-auction-edits tests.)
    await page.clock.install({ time: new Date(new Date(data.endTime).getTime() - 30 * 60 * 1000) });
    await signIn(page, seller.email, PASSWORD);
    await page.goto(`/seller/auctions/${auctionId}/live`);
    const rules = page.getByRole('region', { name: 'Bidding rules' });
    await expect(rules.getByText('Locked in the final hour')).toBeVisible();
    await expect(rules.getByRole('button', { name: 'Change' })).toHaveCount(0);

    const cancelled = await request.post(`${API}/auctions/${auctionId}/cancel`, {
      headers: { Authorization: `Bearer ${seller.token}` },
      data: { reason: 'Cleaning up after the End Now spec.' },
    });
    expect(cancelled.ok(), `cancel it (${cancelled.status()})`).toBeTruthy();
  });

  test('in the last minute an auction is not called ended before it is', async ({ page, request }) => {
    const seller = await newSeller(request);
    const { auctionId, title } = await liveAuction(request, seller);
    const res = await request.get(`${API}/auctions/${auctionId}`);
    const { data } = (await res.json()) as { data: { endTime: string } };
    const end = new Date(data.endTime).getTime();

    // Only the browser's date is moved; the server keeps real time, and the page's timers keep running.
    await page.clock.setFixedTime(new Date(end - 30_000));
    await signIn(page, seller.email, PASSWORD);

    await page.goto(`/browse?search=${encodeURIComponent(title)}`);
    await expect(page.getByRole('article').filter({ hasText: title })).toContainText('less than a minute left');
    await page.goto('/seller/items?tab=live');
    await expect(page.getByText('Ends in less than a minute')).toBeVisible();
    await page.goto(`/auctions/${auctionId}`);
    await expect(page.getByText(/Ends in less than a minute/)).toBeVisible();

    // The time is up and the server has not closed it yet.
    await page.clock.setFixedTime(new Date(end + 1_000));
    await page.reload();
    await expect(page.getByText(/0 bids · Ended/)).toBeVisible();

    const cancelled = await request.post(`${API}/auctions/${auctionId}/cancel`, {
      headers: { Authorization: `Bearer ${seller.token}` },
      data: { reason: 'Listed by the browser specs.' },
    });
    expect(cancelled.ok(), `cancel it (${cancelled.status()})`).toBeTruthy();
  });

  test('lowering an unmet reserve to the current bid lets the seller conclude the sale', async ({ page, request }) => {
    const seller = await newSeller(request);
    const { auctionId } = await liveAuction(request, seller);
    await bid(request, auctionId, 10_000);

    await signIn(page, seller.email, PASSWORD);
    await page.goto(`/seller/auctions/${auctionId}/live`);
    await expect(page.getByText(/^The reserve price has not been met, so the auction cannot be concluded early yet/)).toBeVisible();
    const rules = page.getByRole('region', { name: 'Bidding rules' });
    await expect(rules.getByText('PKR 12,000', { exact: true })).toBeVisible();

    // A reserve can only go down.
    await rules.getByRole('button', { name: 'Lower' }).click();
    await rules.getByLabel('New reserve (PKR)').fill('13000');
    await rules.getByRole('button', { name: 'Lower' }).click();
    await expect(rules.getByText('Enter less than your current reserve of PKR 12,000.')).toBeVisible();

    await rules.getByRole('button', { name: /Use the current bid/ }).click();
    await expect(rules.getByLabel('New reserve (PKR)')).toHaveValue('10000');
    await rules.getByRole('button', { name: 'Lower' }).click();
    await expect(page.getByText('The reserve is now PKR 10,000. You can conclude the sale.')).toBeVisible();
    // On the monitor itself (the toast's title says it too).
    await expect(page.getByRole('main').getByText('Reserve met', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Conclude now and sell' }).click();
    await page.getByRole('dialog', { name: 'Conclude the auction now?' }).getByRole('button', { name: 'Conclude now and sell' }).click();
    await expect(page.getByText(/This auction has ended\. Sold to Test Buyer for PKR 10,000/)).toBeVisible();
  });

  test('another seller cannot open it, and My Items links to it from a live item', async ({ page, request }) => {
    const seller = await newSeller(request);
    const { auctionId, title } = await liveAuction(request, seller);

    await signIn(page, OTHER_SELLER, FIXTURE_PASSWORD);
    await page.goto(`/seller/auctions/${auctionId}/live`);
    await expect(page.getByText('Auction not found')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Conclude now and sell' })).toHaveCount(0);

    await page.context().clearCookies();
    await signIn(page, seller.email, PASSWORD);
    await page.goto('/seller/items?tab=live');
    const row = page.locator('article, li, div').filter({ hasText: title }).filter({ has: page.getByRole('link', { name: 'Watch live' }) }).last();
    await row.getByRole('link', { name: 'Watch live' }).click();
    await expect(page).toHaveURL(new RegExp(`/seller/auctions/${auctionId}/live$`));
    await expect(page.getByRole('heading', { name: 'Live Monitor' })).toBeVisible();

    // Leave no live auction behind: the guest specs count the live ones.
    const cancelled = await request.post(`${API}/auctions/${auctionId}/cancel`, {
      headers: { Authorization: `Bearer ${seller.token}` },
      data: { reason: 'Cleaning up after the End Now spec.' },
    });
    expect(cancelled.ok(), `cancel it (${cancelled.status()})`).toBeTruthy();
  });
});
