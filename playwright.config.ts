import { defineConfig, devices } from '@playwright/test';
import * as dotenv from 'dotenv';
dotenv.config({ path: '.env.test' });

/**
 * Default to the local dev server, not a deployment: the specs sign real accounts in and submit a
 * deliberate wrong password, and one backend and database sit behind every deployed frontend. A
 * deployed target has to be asked for by name.
 */
const BASE_URL = process.env.BASE_URL ?? 'http://localhost:5173';

// Mirrors backend/tests/setup.ts: refuse a target that is not obviously disposable unless the
// operator says so in the command.
const PRODUCTION_HOSTS = /(vercel\.app|railway\.app|bidvault\.tech)/;
if (PRODUCTION_HOSTS.test(BASE_URL) && process.env.ALLOW_PRODUCTION_E2E !== '1') {
  throw new Error(
    `Refusing to run the browser suite against "${BASE_URL}".\n\n` +
      `  These specs sign real accounts in and submit a deliberate wrong password.\n` +
      `  There is one backend and one database behind every deployed frontend.\n\n` +
      `  For local testing, leave BASE_URL unset (defaults to http://localhost:5173).\n` +
      `  If you genuinely mean to run against a deployment:\n\n` +
      `      ALLOW_PRODUCTION_E2E=1 BASE_URL=${BASE_URL} npm run test:e2e\n`,
  );
}

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  retries: 1,
  workers: 1,

  // Start the local dev server for a local run, and reuse one that is already up. Skipped
  // when an explicit BASE_URL points somewhere else.
  ...(BASE_URL === 'http://localhost:5173'
    ? {
        webServer: {
          command: 'npm run dev',
          url: 'http://localhost:5173',
          reuseExistingServer: true,
          timeout: 120_000,
        },
      }
    : {}),

  reporter: [['html', { open: 'never' }], ['list']],
  use: {
    baseURL: BASE_URL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'on-first-retry',
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
  projects: [
    // Auth setup runs first, saves storage state for each role
    { name: 'setup-buyer',  testMatch: '**/setup/buyer.setup.ts' },
    { name: 'setup-admin',  testMatch: '**/setup/admin.setup.ts' },
    { name: 'setup-seller', testMatch: '**/setup/seller.setup.ts' },

    {
      name: 'public',
      testMatch: ['**/landing.spec.ts', '**/auth.spec.ts'],
    },
    // Creates its own throwaway account on the local backend, so it needs no saved sign-in.
    {
      name: 'account',
      testMatch: '**/account.spec.ts',
    },
    // Paying and refund details: its own throwaway account on the local backend, My Wins stubbed.
    {
      name: 'payments',
      testMatch: '**/payment-methods.spec.ts',
    },
    // The bidder deposit, against a Safepay stub the spec starts. The only project that needs the local
    // backend started with made-up SAFEPAY_ settings (named at the top of the spec).
    {
      name: 'deposit',
      testMatch: '**/deposit.spec.ts',
    },
    // A visitor with no account: no saved sign-in. The few specs that sign in create their own
    // throwaway account on the local backend, like the account project.
    {
      name: 'guest',
      testMatch: '**/guest*.spec.ts',
    },
    // The seller's live monitor and End Now: lists its own item through a throwaway seller.
    {
      name: 'seller-end-now',
      testMatch: '**/seller-end-now.spec.ts',
    },
    // Edit & Resubmit and the reserve rule: lists and rejects its own item through a throwaway seller.
    {
      name: 'seller-edit-resubmit',
      testMatch: '**/seller-edit-resubmit.spec.ts',
    },
    // Seller KYC: throwaway sellers verify by choosing photos of a made-up card (e2e/fixtures).
    {
      name: 'seller-kyc',
      testMatch: '**/seller-kyc.spec.ts',
      use: { ...devices['Desktop Chrome'] },
    },
    // The admin's Seller verification screen: signs in by itself (no saved session), as the
    // backend tests' fixture admin, on the seeded local *_test database.
    {
      name: 'admin-kyc',
      testMatch: '**/admin-kyc.spec.ts',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'buyer',
      testMatch: '**/buyer.spec.ts',
      dependencies: ['setup-buyer'],
      use: { storageState: 'e2e/.auth/buyer.json' },
    },
    {
      name: 'admin',
      testMatch: '**/admin.spec.ts',
      dependencies: ['setup-admin'],
      use: { storageState: 'e2e/.auth/admin.json' },
    },
    {
      name: 'seller',
      testMatch: '**/seller.spec.ts',
      dependencies: ['setup-seller'],
      use: { storageState: 'e2e/.auth/seller.json' },
    },
    {
      name: 'visual',
      testMatch: '**/visual.spec.ts',
      dependencies: ['setup-buyer', 'setup-admin'],
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
