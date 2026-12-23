import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';

/**
 * A stand-in for Safepay's sandbox: the four API calls the backend makes and the page a bidder pays on.
 * The backend must run with made-up SAFEPAY_ keys and SAFEPAY_API_HOST set to this address (it refuses
 * that setting in production). Answers have the shape the real sandbox gave on 2026-12-23, and like the
 * real one it returns people to the address it was given with `?tracker=...` appended, whether or not the
 * address already has a question mark.
 */
export const STUB_PORT = 4010;

interface Payment { amount: number; state: string; attempts: { is_success: boolean; payment_method: { scheme: string; last_four: string } }[] }

const payments = new Map<string, Payment>();
let next = 0;

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  let text = '';
  for await (const chunk of req) text += String(chunk);
  return text ? (JSON.parse(text) as Record<string, unknown>) : {};
}

function json(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

function trackerAnswer(token: string, p: Payment) {
  const money = { currency: 'PKR', amount: p.amount };
  return {
    ok: true,
    data: {
      token,
      state: p.state,
      purchase_totals: { quote_amount: money },
      ...(p.state === 'TRACKER_ENDED' ? { charge: { amount: money, fees: { currency: 'PKR', amount: 6_335 } } } : {}),
      attempts: p.attempts,
    },
  };
}

const escapeHtml = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

function checkoutPage(url: URL, p: Payment, said = ''): string {
  const button = (action: string, label: string) =>
    `<form method="post" action="${escapeHtml(`/pay-page/${action}${url.search}`)}"><button>${label}</button></form>`;
  return `<!doctype html><title>Safepay stub</title><h1>Pay PKR ${(p.amount / 100).toLocaleString('en-US')}</h1><p>${said}</p>${
    button('pay', 'Pay')}${button('fail', 'Fail card')}${button('cancel', 'Cancel')}`;
}

async function handle(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? '/', `http://127.0.0.1:${STUB_PORT}`);
  const { pathname } = url;

  if (req.method === 'POST' && /\/payments\/v3\/?$/.test(pathname)) {
    const token = `track_stub_${Date.now()}_${++next}`;
    payments.set(token, { amount: Number((await readJson(req)).amount), state: 'TRACKER_STARTED', attempts: [] });
    return json(res, 200, { data: { tracker: { token } } });
  }
  if (req.method === 'POST' && pathname.endsWith('/passport/v1/token')) return json(res, 200, { data: 'stub-passport' });

  const read = /\/api\/v1\/payments\/([^/]+)$/.exec(pathname);
  if (read) {
    const p = payments.get(read[1]);
    return p ? json(res, 200, trackerAnswer(read[1], p)) : json(res, 500, { message: 'cannot find tracker' });
  }
  const refund = /\/payments\/v3\/([^/]+)\/refund$/.exec(pathname);
  if (refund) {
    const p = payments.get(refund[1]);
    if (p?.state !== 'TRACKER_ENDED') return json(res, 400, { message: 'cannot refund tracker' });
    p.state = 'TRACKER_REFUNDED';
    return json(res, 200, { data: {} });
  }

  const tracker = url.searchParams.get('tracker') ?? '';
  const payment = payments.get(tracker);
  if (!payment) return json(res, 404, { message: 'not found' });
  const goTo = (address: string | null) => {
    res.writeHead(303, { Location: `${address ?? ''}?tracker=${tracker}` });
    res.end();
  };
  if (pathname === '/pay-page/cancel') return goTo(url.searchParams.get('cancel_url'));
  if (pathname === '/pay-page/pay') {
    payment.state = 'TRACKER_ENDED';
    payment.attempts.push({ is_success: true, payment_method: { scheme: 'Visa', last_four: '1005' } });
    return goTo(url.searchParams.get('redirect_url'));
  }
  const failed = pathname === '/pay-page/fail';
  if (failed) payment.attempts.push({ is_success: false, payment_method: { scheme: 'Visa', last_four: '1070' } });
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(checkoutPage(url, payment, failed ? 'Your card was declined.' : ''));
}

export function startSafepayStub(): Promise<Server> {
  return new Promise((resolve, reject) => {
    const server = createServer((req, res) => {
      handle(req, res).catch((err: unknown) => json(res, 500, { message: String(err) }));
    });
    server.once('error', reject);
    server.listen(STUB_PORT, '127.0.0.1', () => resolve(server));
  });
}
