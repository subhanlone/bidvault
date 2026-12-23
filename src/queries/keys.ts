/**
 * Query keys, arranged as a hierarchy rather than a flat list of strings. Every cache entry that
 * holds an auction (the live list, a single auction, the watchlist, the auctions embedded in my
 * bids) sits under `['auctions', …]`, so one call, queryClient.setQueriesData({ queryKey:
 * keys.auctions.all }, fold), updates every copy at once and no copy can show a stale price.
 */
export const keys = {
  auctions: {
    all: ['auctions'] as const,
    /** GET /auctions?status=ACTIVE — the live list. */
    active: ['auctions', 'active'] as const,
    /** GET /auctions/{id} — authoritative for one auction, whatever its status. */
    detail: (auctionId: string) => ['auctions', 'detail', auctionId] as const,
    /** GET /watchlist — full auction rows, closed ones included. */
    watchlist: ['auctions', 'watchlist'] as const,
    /** GET /auctions?sellerId=&status= — one seller's live or ended items, on their profile. */
    bySeller: (sellerId: string, status: 'ACTIVE' | 'CLOSED') => ['auctions', 'seller', sellerId, status] as const,
  },
  /**
   * GET /ai/valuations/{auctionId}: the AI price comparison. Outside `['auctions', …]` on purpose: a
   * socket price update folds every entry under that prefix, and this is not an auction.
   */
  aiValuation: (auctionId: string) => ['aiValuation', auctionId] as const,
  sellers: {
    /** GET /sellers/{sellerId} — the public profile. */
    profile: (sellerId: string) => ['sellers', 'profile', sellerId] as const,
    /** GET /reviews/seller/{sellerId} */
    reviews: (sellerId: string) => ['sellers', 'reviews', sellerId] as const,
  },
  bids: {
    all: ['bids'] as const,
    /** GET /auctions/{id}/bids */
    forAuction: (auctionId: string) => ['bids', 'auction', auctionId] as const,
    /** GET /auctions/mine/bids */
    mine: ['bids', 'mine'] as const,
  },
  /**
   * GET /auctions/facets: the counts beside the browse filters. Outside `['auctions', …]` on
   * purpose: a socket price update folds every cache entry under that prefix, and counts are not
   * auctions.
   */
  auctionFacets: (query: string) => ['auctionFacets', query] as const,
  /** GET /settings/public. */
  publicSettings: ['publicSettings'] as const,
  notifications: ['notifications'] as const,
  sellerItems: {
    /** Every seller-items cache entry; one invalidation after any action on an item refreshes the
     * list, the tab counts and the other tabs together, since an action moves an item between tabs. */
    all: ['sellerItems'] as const,
    /** GET /seller/items — one tab, narrowed by the search text. */
    list: (tab: string, search: string) => ['sellerItems', 'list', { tab, search }] as const,
    /** GET /seller/items/summary — the tab badges. */
    summary: ['sellerItems', 'summary'] as const,
  },
  kyc: {
    /** GET /seller/kyc — the seller's own verification state, payout account and the bank list. */
    status: ['kyc', 'status'] as const,
  },
  admin: {
    /**
     * GET /admin/users: cursor-paginated and unbounded, so keyed per search term like
     * auctions.active rather than drained.
     */
    users: (search: string) => ['admin', 'users', { search }] as const,
    /** GET /listings/pending, every page -- the review queue the sidebar badge, the dashboard and the
     * review screens all read, so a change made on one is seen by the others. */
    pendingListings: ['admin', 'pendingListings'] as const,
    /** GET /admin/reports?status= — one tab of the Reports queue (G5/F3). */
    reports: (status: string) => ['admin', 'reports', status] as const,
    /** GET /admin/deposit-returns: the deposit payments an admin has to send back. */
    depositReturns: ['admin', 'depositReturns'] as const,
    /** Seller KYC review (spec 6.8): everything under `kyc` is re-read after a decision. */
    kyc: {
      queues: ['admin', 'kyc', 'queue'] as const,
      queue: (status: string, search: string) => ['admin', 'kyc', 'queue', { status, search }] as const,
      detail: (id: string) => ['admin', 'kyc', 'detail', id] as const,
    },
    bank: {
      queues: ['admin', 'bank', 'queue'] as const,
      queue: (status: string, search: string) => ['admin', 'bank', 'queue', { status, search }] as const,
      detail: (id: string) => ['admin', 'bank', 'detail', id] as const,
    },
  },
} as const;
