/**
 * Generated from the backend contract. Do not edit.
 *
 * Source: backend/src/openapi/schemas.ts -> backend/openapi.json -> this file.
 * Regenerate: in the backend, `npm run api:contract && npm run api:types`.
 *
 * Emitted by backend/scripts/generate-client-types.ts, which has no dependencies —
 * see that file for why no third-party generator is used.
 */

export type AdminDispute = {
  disputeId: string;
  transactionId: string;
  auctionTitle: string;
  buyerId: string;
  buyerName: string;
  sellerId: string;
  sellerName: string;
  finalAmount: number;
  reason: string;
  createdAt: string;
  sellerResponse?: string;
  sellerRespondedAt?: string;
  responseDueAt: string;
};

export type AdminListingReport = {
  reportId: string;
  auction: {
    auctionId: string;
    title: string;
    listingCode: string;
    status: AuctionStatus;
    sellerName: string;
  };
  reason: ReportReason;
  note?: string;
  reporterName: string;
  status: ReportStatus;
  createdAt: string;
  resolvedAt?: string;
};

export type AdminTransaction = {
  transactionId: string;
  auctionId: string;
  auctionTitle: string;
  buyerId: string;
  buyerName: string;
  sellerId: string;
  sellerName: string;
  finalAmount: number;
  status: TransactionStatus;
  lastPaymentError?: string;
  createdAt: string;
  paidAt?: string;
  shipByAt?: string;
  notShippedReportedAt?: string;
  payment?: PaymentInfo;
};

export type AdminUser = {
  userId: string;
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  deleted: boolean;
  sellerStatus: "NONE" | "ACTIVE" | "REVOKED";
  sellerLimitOverrideItems: number | null;
  sellerLimitOverrideValue: number | null;
  createdAt: string;
};

export type AiValuation = {
  configured: boolean;
  status: AiValuationStatus | null;
  averagePricePkr: number | null;
  listingsUsed: number | null;
  listingsConsidered: number | null;
  source: string | null;
  computedAt: string | null;
  refreshing: boolean;
};

export type AiValuationStatus = "QUEUED" | "RUNNING" | "READY" | "INSUFFICIENT_DATA" | "FAILED" | "PAUSED";

export type Analytics = {
  totalRevenue: number;
  totalBids: number;
  avgBidValue: number;
  sellerConversionRate: number;
  monthlyRevenue: {
    month: string;
    value: number;
    bids: number;
  }[];
  categoryBreakdown: {
    name: string;
    count: number;
    pct: number;
  }[];
  topSellers: {
    sellerId: string;
    sellerName: string;
    sales: number;
    revenue: number;
  }[];
};

export type AnonymizeUserRequest = {
  reason: string;
};

export type Approval = {
  listingId: string;
  status: "APPROVED";
  auctionId?: string;
  warning?: string;
};

export type Auction = {
  auctionId: string;
  listingId: string;
  listingCode: string;
  title: string;
  category: string;
  condition: ItemCondition;
  description: string;
  emoji: string;
  sellerId: string;
  sellerName: string;
  sellerRating: number | null;
  sellerSales: number | null;
  sellerMemberSince: string;
  sellerCity: string | null;
  sellerProvince: string | null;
  startPrice: number;
  currentBid: number;
  minIncrement: number;
  depositAmount: number | null;
  myDeposit?: Deposit;
  reserveMet: boolean | null;
  reservePrice?: number;
  bidCount: number;
  watcherCount: number;
  startTime: string;
  endTime: string;
  status: AuctionStatus;
  imageUrl: string;
  images: string[];
  attributes?: CategoryAttributes;
};

export type AuctionFacets = {
  categories: {
    name: string;
    count: number;
  }[];
  conditions: {
    value: ItemCondition;
    count: number;
  }[];
  priceBands: ({
    id: "under-5000" | "5000-25000" | "over-25000";
    count: number;
  })[];
  withBids: number;
};

export type AuctionStatus = "ACTIVE" | "CLOSED" | "CANCELLED";

export type BankAccountStatus = "PENDING" | "APPROVED" | "REJECTED" | "REPLACED" | "ENDED";

export type BankAccountView = {
  bankName: string;
  isOtherBank: boolean;
  accountTitle: string | null;
  iban: string | null;
};

export type BankChangeDetail = {
  id: string;
  status: BankAccountStatus;
  submittedAt: string;
  rejectReason: KycRejectReason | null;
  rejectNote: string | null;
  accountName: string;
  requested: BankAccountView;
  current: BankAccountView | null;
};

export type BankChangeQueueItem = {
  id: string;
  userId: string;
  name: string;
  email: string;
  submittedAt: string;
  bankName: string;
  accountTitle: string | null;
  ibanLast4: string | null;
};

export type BankChangeRequest = {
  bankName: string;
  bankNameOther?: string;
  accountTitle: string;
  iban: string;
};

export type BankDecision = {
  status: BankAccountStatus;
};

export type BankDecisionRequest = {
  reason: "NAME_MISMATCH" | "IBAN_INVALID" | "OTHER";
  note?: string;
};

export type Bid = {
  bidId: string;
  auctionId: string;
  buyerId: string;
  buyerName: string;
  amount: number;
  timestamp: string;
};

export type BidWithAuction = {
  bidId: string;
  auctionId: string;
  buyerId: string;
  buyerName: string;
  amount: number;
  timestamp: string;
  auction: Auction;
};

export type BulkApproval = {
  approved: number;
  failed: number;
  failures: {
    listingId: string;
    error: string;
  }[];
  remaining: number;
};

export type CancelAuctionRequest = {
  reason: string;
};

/** Category-specific fields; keys vary by category. */
export type CategoryAttributes = Record<string, string | number>;

export type ChangeMinIncrementRequest = {
  minIncrement: number;
};

export type ChangePasswordRequest = {
  currentPassword: string;
  /**
   * 8-128 characters. Additionally scored with zxcvbn and rejected below score 2, which refuses common passwords, keyboard walks and dictionary words regardless of length.
   */
  newPassword: string;
};

export type CreateReviewRequest = {
  transactionId: string;
  stars: number;
  comment?: string;
};

export type DeleteAccountRequest = {
  password: string;
};

export type Deposit = {
  amount: number;
  status: "PENDING" | "HELD" | "APPLIED" | "RETURNING" | "RETURNED" | "FORFEITED";
  cardHint?: string;
};

export type Earnings = {
  ledgerBalance: number;
  entries: {
    transactionId: string;
    auctionTitle: string;
    kind: LedgerEntryKind;
    amount: number;
    platformShare: number;
    createdAt: string;
  }[];
};

export type EndAuctionNowRequest = {
  expectedBid: number;
};

export type EnrollSellerRequest = {
  acceptTerms: true;
  termsVersion: string;
  city: string;
  province: "Punjab" | "Sindh" | "Khyber Pakhtunkhwa" | "Balochistan" | "Islamabad Capital Territory" | "Gilgit-Baltistan" | "Azad Jammu and Kashmir";
  phone?: string;
  bio?: string;
};

export type ErrorResponse = {
  success: false;
  error: string;
  code?: string;
  details?: Record<string, string[]>;
};

export type ForgotPasswordRequest = {
  email: string;
};

export type Health = {
  status: "ok";
  service: string;
  version: string;
  commit: string;
  dependencies: {
    database: {
      state: "up" | "down";
      latencyMs: number;
    };
    redis: {
      state: "up" | "down";
      latencyMs: number;
    };
  };
  contractViolations: number;
  workerHeartbeatAgeSeconds: number | null;
};

export type Invoice = {
  transactionId: string;
  invoiceNumber: string;
  auctionTitle: string;
  category: string;
  buyerName: string;
  buyerEmail: string;
  sellerName: string;
  sellerEmail: string;
  sellerPhone?: string;
  amount: number;
  depositApplied: number;
  amountDue: number;
  paymentDueAt?: string;
  status: TransactionStatus;
  paymentReference?: string;
  deliveryAddress?: string;
  deliveryPhone?: string;
  createdAt: string;
  shipByAt?: string;
  shippedAt?: string;
  disputeStatus?: "OPEN" | "RESOLVED_REFUNDED" | "RESOLVED_RELEASED";
  disputeReason?: string;
  disputeResolutionNote?: string;
  payment?: PaymentInfo;
  refund?: RefundSummary;
};

export type ItemCondition = "NEW" | "LIKE_NEW" | "USED";

export type KycDecision = {
  status: KycVerificationStatus;
};

export type KycDecisionRequest = {
  reason: "IMAGE_UNCLEAR" | "CNIC_NUMBER_MISMATCH" | "CNIC_EXPIRED" | "NAME_MISMATCH" | "IBAN_INVALID" | "OTHER";
  note?: string;
};

export type KycDetail = {
  id: string;
  kind: KycSubmissionKind;
  status: KycVerificationStatus;
  cnicNumber: string | null;
  cnicFrontUrl: string | null;
  cnicBackUrl: string | null;
  bank: {
    bankName: string;
    isOtherBank: boolean;
    accountTitle: string | null;
    iban: string | null;
  };
  accountName: string;
  paused: boolean;
  pauseReason: string | null;
  rejectReason: KycRejectReason | null;
  rejectNote: string | null;
  reverifyReason: KycRejectReason | null;
  reverifyNote: string | null;
  earlier: ({
    id: string;
    kind: KycSubmissionKind;
    status: KycVerificationStatus;
    rejectReason: KycRejectReason | null;
    rejectNote: string | null;
    submittedAt: string;
  })[];
  warnings: ({
    kind: "cnic-seen-on-ended" | "cnic-seen-on-rejected";
    at: string;
  })[];
};

export type KycQueueItem = {
  id: string;
  userId: string;
  name: string;
  email: string;
  kind: KycSubmissionKind;
  submittedAt: string;
  attempt: number;
  paused: boolean;
  pauseReason: string | null;
};

export type KycRejectReason = "IMAGE_UNCLEAR" | "CNIC_NUMBER_MISMATCH" | "CNIC_EXPIRED" | "NAME_MISMATCH" | "IBAN_INVALID" | "OTHER";

export type KycStatus = {
  state: "NOT_SUBMITTED" | "PENDING" | "REJECTED" | "APPROVED" | "REVERIFY_REQUIRED";
  underReview: boolean;
  kind: KycSubmissionKind | null;
  submittedAt: string | null;
  rejectReason: KycRejectReason | null;
  rejectNote: string | null;
  reverifyReason: KycRejectReason | null;
  reverifyNote: string | null;
  cnicLast4: string | null;
  paused: boolean;
  pauseReason: string | null;
  appealPending: boolean;
  bank: SellerBankAccountSummary | null;
  pendingBank: SellerBankAccountSummary | null;
  banks: string[];
};

export type KycSubmissionKind = "FIRST" | "REVERIFY" | "APPEAL";

export type KycUploadSignature = {
  signature: string;
  timestamp: number;
  apiKey: string;
  cloudName: string;
  folder: string;
  publicId: string;
  format: "jpg";
  type: "authenticated";
  allowedFormats: string;
  headers: string;
};

export type KycVerificationStatus = "PENDING" | "APPROVED" | "REJECTED" | "REVERIFY_REQUIRED" | "SUPERSEDED" | "ENDED";

export type LedgerEntryKind = "SALE" | "FORFEITED_DEPOSIT";

export type Listing = {
  listingId: string;
  listingCode: string;
  sellerId: string;
  sellerName: string;
  title: string;
  category: string;
  condition: ItemCondition;
  description: string;
  startPrice: number;
  reservePrice?: number;
  minIncrement: number;
  durationDays: number;
  status: ListingStatus;
  rejectionReason?: string;
  submittedAt: string;
  emoji: string;
  imageUrl?: string;
  sellerEmail: string;
  attributes?: CategoryAttributes;
  isLive: boolean;
  auctionId?: string;
};

export type ListingLimits = {
  minListingPrice: number;
  maxBidIncrement: number;
};

export type ListingReport = {
  reportId: string;
  auctionId: string;
  reason: ReportReason;
  note?: string;
  status: ReportStatus;
  createdAt: string;
};

export type ListingStatus = "DRAFT" | "PENDING" | "APPROVED" | "REJECTED" | "REMOVED";

export type LoginRequest = {
  email: string;
  password: string;
  /**
   * false for a session that should end with the browser session instead of lasting 14 days. Default true.
   */
  remember?: boolean;
};

export type LowerReserveRequest = {
  reservePrice: number;
};

export type MarkDepositReturnDoneRequest = {
  note: string;
};

export type Message = {
  message: string;
};

export type Notification = {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
};

export type NotificationPreferences = {
  notifyOutbid?: boolean;
  notifyWins?: boolean;
  notifyNews?: boolean;
};

export type NotificationPrefs = {
  notifyOutbid: boolean;
  notifyWins: boolean;
  notifyNews: boolean;
};

export type NotificationRead = {
  id: string;
  isRead: true;
};

export type NotificationType = "BID_OUTBID" | "AUCTION_WON" | "RESERVE_NOT_MET" | "LISTING_APPROVED" | "LISTING_REJECTED" | "NEW_REVIEW" | "ITEM_SHIPPED" | "PAYOUT_RECEIVED" | "DISPUTE_RAISED" | "DISPUTE_RESOLVED" | "AUCTION_CANCELLED" | "SECOND_CHANCE_OFFER" | "LISTING_RELISTED" | "REVIEW_REPLY" | "LISTING_REMOVED" | "BID_RECEIVED" | "NOT_SHIPPED_REPORTED" | "SALE_REFUNDED" | "SELLER_WELCOME" | "SELLER_LIMIT_NEAR" | "SELLER_GRADUATED" | "SELLER_LIMIT_RETURNED" | "SELLER_REVOKED" | "SELLER_RESTORED" | "SELLER_LIMIT_CHANGED" | "SELLER_LIMIT_REQUESTED" | "SELLER_KYC_SUBMITTED" | "SELLER_KYC_APPROVED" | "SELLER_KYC_REJECTED" | "SELLER_KYC_REVERIFY_REQUESTED" | "SELLER_APPEAL_RECEIVED" | "SELLER_APPEAL_APPROVED" | "SELLER_APPEAL_REJECTED" | "SELLER_BANK_CHANGE_REQUESTED" | "SELLER_BANK_CHANGE_APPROVED" | "SELLER_BANK_CHANGE_REJECTED" | "DEPOSIT_RETURNING" | "DEPOSIT_RETURNED" | "DEPOSIT_FORFEITED" | "DEPOSIT_NEEDS_ADMIN" | (string & Record<never, never>);

export type OtpIssued = {
  message: string;
  resetCode?: string;
  verificationCode?: string;
  codeExpiresAt?: string;
};

export type PaginatedAdminReports = {
  items: AdminListingReport[];
  nextCursor: string | null;
};

export type PaginatedAdminUsers = {
  items: AdminUser[];
  nextCursor: string | null;
};

export type PaginatedAuctions = {
  items: Auction[];
  nextCursor: string | null;
};

export type PaginatedBankChanges = {
  items: BankChangeQueueItem[];
  nextCursor: string | null;
};

export type PaginatedBids = {
  items: PublicBid[];
  nextCursor: string | null;
};

export type PaginatedBidsWithAuction = {
  items: BidWithAuction[];
  nextCursor: string | null;
};

export type PaginatedKycQueue = {
  items: KycQueueItem[];
  nextCursor: string | null;
};

export type PaginatedListings = {
  items: Listing[];
  nextCursor: string | null;
};

export type PaginatedSellerItems = {
  items: SellerItem[];
  nextCursor: string | null;
};

export type PaginatedSellerSales = {
  items: SellerSale[];
  nextCursor: string | null;
};

export type PasswordChanged = {
  message: string;
  accessToken: string;
};

export type PayResult = {
  transactionId: string;
  status: "COMPLETED" | "PENDING";
  lastPaymentError?: string;
};

export type PayTransactionRequest = {
  method: "CARD";
  cardNumber: string;
  deliveryAddress: string;
  deliveryPhone: string;
} | {
  method: "JAZZCASH" | "EASYPAISA";
  walletNumber: string;
  deliveryAddress: string;
  deliveryPhone: string;
} | {
  method: "BANK_TRANSFER";
  bankReference: string;
  deliveryAddress: string;
  deliveryPhone: string;
};

export type PaymentInfo = {
  method: PaymentMethod;
  methodLabel: string;
  accountHint?: string;
  bankTransferReference?: string;
};

export type PaymentMethod = "CARD" | "JAZZCASH" | "EASYPAISA" | "BANK_TRANSFER";

export type PlaceBidRequest = {
  amount: number;
};

export type PlatformSettings = {
  emailNotifsEnabled: boolean;
  maintenanceMode: boolean;
  maxBidIncrement: number;
  minListingPrice: number;
  reviewTimeoutHours: number;
  paymentDeadlineHours: number;
  reviewEditWindowHours: number;
  shipByHours: number;
  newSellerMonthlyItems: number;
  newSellerMonthlyValue: number;
  sellerGraduationSales: number;
  usdToPkrRate: number;
  supportEmail: string;
};

export type PlatformStats = {
  userCount: number;
  activeAuctionCount: number;
  transactionTotal: number;
  listingCount: number;
  completedSalesCount: number;
};

export type PublicBid = {
  bidId: string;
  auctionId: string;
  isMine: boolean;
  buyerName: string;
  amount: number;
  timestamp: string;
};

export type PublicSettings = {
  maintenanceMode: boolean;
  supportEmail: string;
  sellerTermsVersion: string;
  paymentDeadlineHours: number;
  reviewTimeoutHours: number;
  shipByHours: number;
};

export type RaiseDisputeRequest = {
  reason: string;
};

export type RefreshRequest = {
  /**
   * Omit it to use the HttpOnly refresh cookie, which the browser sends by itself. Sending it in the body is for clients that still hold the token, and moves their session onto the cookie.
   */
  refreshToken?: string;
};

export type RefreshedTokens = {
  accessToken: string;
};

export type RefundReason = "NOT_SHIPPED_SELLER" | "NOT_SHIPPED_ADMIN" | "NOT_SHIPPED_AUTO" | "DISPUTE_UPHELD" | "LISTING_TAKEN_DOWN";

export type RefundSaleRequest = {
  reason: string;
};

export type RefundSummary = {
  amount: number;
  depositAmount?: number;
  reason?: RefundReason;
  reasonText?: string;
  refundedBy?: RefundedBy;
  note?: string;
  refundedAt?: string;
  refundReference?: string;
  paymentReference?: string;
  paidTo?: string;
  expectedArrival?: string;
};

export type RefundedBy = "SELLER" | "ADMIN" | "SYSTEM";

export type RegisterRequest = {
  name: string;
  email: string;
  /**
   * 8-128 characters. Additionally scored with zxcvbn and rejected below score 2, which refuses common passwords, keyboard walks and dictionary words regardless of length.
   */
  password: string;
  role?: "BUYER" | "SELLER";
};

export type Registration = {
  message: string;
  verificationCode?: string;
  codeExpiresAt: string;
};

export type RejectListingRequest = {
  reason: string;
};

export type Rejection = {
  listingId: string;
  status: ListingStatus;
  rejectionReason: string | null;
};

export type ReplyToReviewRequest = {
  reply: string;
};

export type ReportListingRequest = {
  reason: "PROHIBITED_ITEM" | "MISLEADING" | "COUNTERFEIT" | "OTHER";
  note?: string;
};

export type ReportNotShippedRequest = {
  note?: string;
};

export type ReportReason = "PROHIBITED_ITEM" | "MISLEADING" | "COUNTERFEIT" | "OTHER";

export type ReportStatus = "OPEN" | "ACTIONED" | "DISMISSED";

export type ResendVerificationRequest = {
  email: string;
};

export type ResetPasswordRequest = {
  email: string;
  otp: string;
  /**
   * 8-128 characters. Additionally scored with zxcvbn and rejected below score 2, which refuses common passwords, keyboard walks and dictionary words regardless of length.
   */
  password: string;
};

export type ResolveDisputeRequest = {
  resolution: "REFUND" | "RELEASE";
  note: string;
};

export type ResolveReportRequest = {
  status: "ACTIONED" | "DISMISSED";
};

export type RespondToDisputeRequest = {
  response: string;
};

export type Review = {
  reviewId: string;
  stars: number;
  comment: string | null;
  createdAt: string;
  updatedAt?: string;
  sellerReply?: string;
  sellerReplyAt?: string;
};

export type RevokeSellerRequest = {
  reason: string;
  endLiveAuctions?: boolean;
};

export type SellerBankAccountSummary = {
  bankName: string;
  accountTitle: string | null;
  ibanLast4: string | null;
  status: BankAccountStatus;
};

export type SellerItem = {
  itemId: string;
  listingCode: string;
  title: string;
  category: string;
  condition: ItemCondition;
  emoji: string;
  imageUrl?: string;
  tab: SellerItemTab;
  stage: SellerItemStage;
  actions: SellerItemAction[];
  listing: {
    description: string;
    startPrice: number;
    reservePrice?: number;
    minIncrement: number;
    durationDays: number;
    submittedAt: string;
    rejectionReason?: string;
    attributes?: CategoryAttributes;
  };
  auction?: {
    auctionId: string;
    status: AuctionStatus;
    currentBid: number;
    bidCount: number;
    watcherCount: number;
    reserveMet: boolean | null;
    minIncrement: number;
    reservePrice?: number;
    startTime: string;
    endTime: string;
  };
  sale?: {
    transactionId: string;
    status: TransactionStatus;
    finalAmount: number;
    buyerName: string;
    deliveryAddress?: string;
    deliveryPhone?: string;
    paidAt?: string;
    shippedAt?: string;
    reviewDeadlineAt?: string;
    shipByAt?: string;
    notShippedReportedAt?: string;
    autoRefundAt?: string;
    disputeReason?: string;
    disputeResponseDueAt?: string;
    disputeSellerResponse?: string;
    disputeSellerRespondedAt?: string;
    payoutAt?: string;
    reviewStars?: number;
    nextBidderOffer: number | null;
    refund?: RefundSummary;
  };
  relistedAs?: {
    listingId: string;
    listingCode: string;
  };
};

export type SellerItemAction = "WITHDRAW" | "EDIT_RESUBMIT" | "CANCEL_AUCTION" | "MARK_SHIPPED" | "REFUND_BUYER" | "RESPOND_TO_DISPUTE" | "OFFER_NEXT_BIDDER" | "RELIST" | "LIST_AGAIN" | "VIEW_INVOICE";

export type SellerItemStage = "UNDER_REVIEW" | "REJECTED" | "REMOVED" | "LIVE" | "AWAITING_PAYMENT" | "NEEDS_SHIPPING" | "SHIPPED" | "DELIVERED" | "DISPUTE_AWAITING_RESPONSE" | "DISPUTED" | "REFUNDED" | "PAYMENT_DEFAULTED" | "RELISTED" | "ENDED_RESERVE_NOT_MET" | "ENDED_NO_BIDS" | "CANCELLED";

export type SellerItemTab = "action" | "review" | "live" | "sold" | "unsold" | "closed";

export type SellerItemsSummary = {
  counts: {
    action: number;
    review: number;
    live: number;
    sold: number;
    unsold: number;
    closed: number;
  };
  limits: SellerLimits;
};

export type SellerLimitRequest = {
  note?: string;
};

export type SellerLimits = {
  items: {
    used: number;
    limit: number | null;
  };
  value: {
    used: number;
    limit: number | null;
  };
  resetsAt: string;
  completedSales: number;
  salesToGraduate: number;
  standing: "NEW" | "ESTABLISHED" | "RESTRICTED";
  paidSales: number;
  refunds: number;
  refundBuyers: number;
};

export type SellerProfile = {
  id: string;
  displayName: string;
  memberSince: string;
  city: string | null;
  province: string | null;
  bio: string | null;
  itemsSold: number;
  rating: number | null;
  ratingCount: number;
};

export type SellerReviews = {
  sellerId: string;
  average: number | null;
  count: number;
  reviews: ({
    reviewId: string;
    stars: number;
    comment: string | null;
    createdAt: string;
    updatedAt?: string;
    sellerReply?: string;
    sellerReplyAt?: string;
    buyerName: string;
    itemTitle: string;
    verifiedPurchase: boolean;
  })[];
};

export type SellerSale = {
  transactionId: string;
  auctionId: string;
  auctionTitle: string;
  auctionEmoji: string;
  auctionImageUrl: string;
  buyerName: string;
  finalAmount: number;
  status: TransactionStatus;
  deliveryAddress?: string;
  deliveryPhone?: string;
  shippedAt?: string;
  reviewDeadlineAt?: string;
  shipByAt?: string;
  notShippedReportedAt?: string;
  autoRefundAt?: string;
  disputeReason?: string;
  createdAt: string;
};

export type SellerStats = {
  totalRevenue: number;
  itemsSold: number;
};

export type Session = {
  accessToken: string;
  user: User;
};

export type SetSellerLimitRequest = {
  items: number | null;
  value: number | null;
};

export type StuckDepositReturn = {
  paymentId: string;
  auctionId: string;
  auctionTitle: string;
  bidderName: string;
  amount: number;
  tracker: string;
  tries: number;
  lastError: string | null;
  createdAt: string;
};

export type SubmitKycRequest = {
  cnicNumber: string;
  cnicFrontPublicId: string;
  cnicBackPublicId: string;
  bankName: string;
  bankNameOther?: string;
  accountTitle: string;
  iban: string;
};

export type SubmitListingRequest = {
  title: string;
  category: "Electronics & Gadgets" | "Vehicles" | "Clothing & Fashion" | "Books & Education" | "Home & Furniture" | "Sports & Fitness" | "Art & Collectibles";
  condition: "NEW" | "LIKE_NEW" | "USED";
  description: string;
  startPrice: number;
  reservePrice?: number;
  minIncrement: number;
  durationDays: number;
  imageUrl?: string;
  /**
   * At most two emoji, measured as grapheme clusters.
   */
  emoji?: string;
  attributes?: Record<string, unknown>;
};

export type SuspendUserRequest = {
  reason: string;
};

export type TakedownListingRequest = {
  reason: string;
};

export type TransactionStatus = "PENDING" | "COMPLETED" | "FAILED" | "VOIDED" | "SHIPPED" | "DELIVERED" | "DISPUTED" | "REFUNDED";

export type UpdateReviewRequest = {
  stars?: number;
  comment?: string;
};

export type UpdateSettingsRequest = {
  emailNotifsEnabled?: boolean;
  maintenanceMode?: boolean;
  maxBidIncrement?: number;
  minListingPrice?: number;
  reviewTimeoutHours?: number;
  paymentDeadlineHours?: number;
  reviewEditWindowHours?: number;
  shipByHours?: number;
  newSellerMonthlyItems?: number;
  newSellerMonthlyValue?: number;
  sellerGraduationSales?: number;
  usdToPkrRate?: number;
  supportEmail?: string;
};

export type UploadSignature = {
  signature: string;
  timestamp: number;
  apiKey: string;
  cloudName: string;
  folder: string;
  format: string;
  publicId: string;
  allowedFormats: string;
};

export type User = {
  userId: string;
  name: string;
  email: string;
  role: UserRole;
  isEmailVerified: boolean;
  isSeller: boolean;
  sellerSince: string | null;
  sellerRevokedAt: string | null;
  createdAt: string;
};

export type UserRole = "BUYER" | "SELLER" | "ADMIN";

export type UserStatus = "ACTIVE" | "SUSPENDED";

export type ValidationError = {
  success: false;
  error: "Validation error";
  details: Record<string, string[]>;
};

export type VerifyEmailRequest = {
  email: string;
  otp: string;
};

export type VerifyResetOtpRequest = {
  email: string;
  otp: string;
};

export type VoidTransactionRequest = {
  reason: string;
};

export type WatchToggle = {
  auctionId: string;
  watched: boolean;
};

export type WonTransaction = {
  transactionId: string;
  auctionId: string;
  auctionTitle: string;
  auctionEmoji: string;
  auctionImageUrl: string;
  sellerName: string;
  sellerPhone?: string;
  finalAmount: number;
  depositApplied: number;
  amountDue: number;
  paymentDueAt?: string;
  status: TransactionStatus;
  lastPaymentError?: string;
  shippedAt?: string;
  reviewDeadlineAt?: string;
  shipByAt?: string;
  notShippedReportedAt?: string;
  autoRefundAt?: string;
  disputeReason?: string;
  createdAt: string;
  reviewed: boolean;
  reviewId?: string;
  reviewStars?: number;
  reviewComment?: string;
  payment?: PaymentInfo;
  refund?: RefundSummary;
};

/** What each documented GET returns, unwrapped from the response envelope. */
export interface GetEndpoints {
  "/admin/analytics": Analytics;
  "/admin/deposit-returns": {
    items: StuckDepositReturn[];
  };
  "/admin/disputes": AdminDispute[];
  "/admin/reports": PaginatedAdminReports;
  "/admin/seller-bank-accounts": PaginatedBankChanges;
  "/admin/seller-bank-accounts/{id}": BankChangeDetail;
  "/admin/seller-verifications": PaginatedKycQueue;
  "/admin/seller-verifications/{id}": KycDetail;
  "/admin/transactions": AdminTransaction[];
  "/admin/transactions/unshipped": AdminTransaction[];
  "/admin/users": PaginatedAdminUsers;
  "/ai/valuations/{auctionId}": AiValuation;
  "/auctions": PaginatedAuctions;
  "/auctions/facets": AuctionFacets;
  "/auctions/mine": PaginatedAuctions;
  "/auctions/mine/bids": PaginatedBidsWithAuction;
  "/auctions/{auctionId}": Auction;
  "/auctions/{auctionId}/bids": PaginatedBids;
  "/auth/me": {
    user: User;
  };
  "/auth/me/preferences": NotificationPrefs;
  "/health": Health;
  "/listings/limits": ListingLimits;
  "/listings/mine": PaginatedListings;
  "/listings/pending": PaginatedListings;
  "/notifications": Notification[];
  "/payments/earnings": Earnings;
  "/payments/my-sales": PaginatedSellerSales;
  "/payments/my-wins": WonTransaction[];
  "/payments/seller-stats": SellerStats;
  "/payments/{transactionId}/invoice": Invoice;
  "/reviews/seller/{sellerId}": SellerReviews;
  "/seller/items": PaginatedSellerItems;
  "/seller/items/summary": SellerItemsSummary;
  "/seller/kyc": KycStatus;
  "/sellers/{sellerId}": SellerProfile;
  "/settings": PlatformSettings;
  "/settings/public": PublicSettings;
  "/stats": PlatformStats;
  "/watchlist": PaginatedAuctions;
}

/** What each documented POST returns, unwrapped from the response envelope. */
export interface PostEndpoints {
  "/admin/auctions/{auctionId}/cancel": {
    auctionId: string;
    status: "CANCELLED";
  };
  "/admin/deposit-returns/{paymentId}/mark-done": {
    paymentId: string;
    status: "DONE";
  };
  "/admin/deposit-returns/{paymentId}/retry": {
    paymentId: string;
    status: "PENDING";
  };
  "/admin/disputes/{disputeId}/resolve": {
    disputeId: string;
    resolution: "REFUND" | "RELEASE";
  };
  "/admin/listings/{listingId}/takedown": {
    listingId: string;
    status: "REMOVED";
  };
  "/admin/seller-bank-accounts/{id}/approve": BankDecision;
  "/admin/seller-bank-accounts/{id}/reject": BankDecision;
  "/admin/seller-verifications/{id}/approve": KycDecision;
  "/admin/seller-verifications/{id}/reject": KycDecision;
  "/admin/seller-verifications/{id}/request-reverification": KycDecision;
  "/admin/transactions/{transactionId}/refund": {
    transactionId: string;
    status: "REFUNDED";
  };
  "/admin/transactions/{transactionId}/void": {
    transactionId: string;
    status: "VOIDED";
  };
  "/admin/users/{userId}/anonymize": {
    userId: string;
    status: "ANONYMIZED";
  };
  "/admin/users/{userId}/reinstate": {
    userId: string;
    status: "ACTIVE";
  };
  "/admin/users/{userId}/restore-seller": {
    userId: string;
    sellerStatus: "ACTIVE";
  };
  "/admin/users/{userId}/revoke-seller": {
    userId: string;
    sellerStatus: "REVOKED";
    withdrawnListings: number;
    cancelledAuctions: number;
  };
  "/admin/users/{userId}/suspend": {
    userId: string;
    status: "SUSPENDED";
  };
  "/auctions/{auctionId}/bids": Bid;
  "/auctions/{auctionId}/cancel": {
    auctionId: string;
    status: "CANCELLED";
  };
  "/auctions/{auctionId}/deposit/checkout": {
    checkoutUrl: string;
  };
  "/auctions/{auctionId}/deposit/confirm": Deposit;
  "/auctions/{auctionId}/end-now": {
    auctionId: string;
    status: "CLOSED";
    sold: boolean;
    finalAmount: number | null;
  };
  "/auctions/{auctionId}/report": {
    report: ListingReport;
    alreadyReported: boolean;
  };
  "/auth/change-password": PasswordChanged;
  "/auth/delete-account": {
    message: string;
  };
  "/auth/forgot-password": OtpIssued;
  "/auth/login": Session;
  "/auth/logout": Message;
  "/auth/refresh": RefreshedTokens;
  "/auth/register": Registration;
  "/auth/resend-verification": OtpIssued;
  "/auth/reset-password": Message;
  "/auth/verify-email": Message;
  "/auth/verify-reset-otp": Message;
  "/listings": Listing;
  "/listings/approve-all": BulkApproval;
  "/listings/upload-signature": UploadSignature;
  "/listings/{listingId}/approve": Approval;
  "/listings/{listingId}/reject": Rejection;
  "/notifications/read-all": Message;
  "/notifications/{notificationId}/read": NotificationRead;
  "/payments/webhooks/safepay": {
    received: true;
  };
  "/payments/{transactionId}/confirm-receipt": {
    transactionId: string;
    status: "DELIVERED";
  };
  "/payments/{transactionId}/dispute": {
    transactionId: string;
    status: "DISPUTED";
  };
  "/payments/{transactionId}/dispute/response": {
    transactionId: string;
    sellerRespondedAt: string;
  };
  "/payments/{transactionId}/offer-next-bidder": {
    transactionId: string;
    status: "PENDING";
  };
  "/payments/{transactionId}/pay": PayResult;
  "/payments/{transactionId}/refund": {
    transactionId: string;
    status: "REFUNDED";
  };
  "/payments/{transactionId}/relist": {
    listingId: string;
    auctionId: string;
  };
  "/payments/{transactionId}/report-not-shipped": {
    transactionId: string;
    notShippedReportedAt: string;
    autoRefundAt: string;
  };
  "/reviews": Review;
  "/reviews/{reviewId}/reply": {
    reviewId: string;
    sellerReply: string;
    sellerReplyAt: string;
  };
  "/seller/bank-account": KycStatus;
  "/seller/enroll": {
    user: User;
  };
  "/seller/kyc": KycStatus;
  "/seller/kyc/upload-signature": KycUploadSignature;
  "/seller/limit-request": {
    requestedAt: string;
    alreadyRequested: boolean;
  };
  "/watchlist/{auctionId}": WatchToggle;
}

/** What each documented PUT returns, unwrapped from the response envelope. */
export interface PutEndpoints {
  "/admin/users/{userId}/seller-limit": {
    userId: string;
    items: number | null;
    value: number | null;
  };
  "/settings": PlatformSettings;
}

/** What each documented PATCH returns, unwrapped from the response envelope. */
export interface PatchEndpoints {
  "/admin/reports/{reportId}": {
    report: ListingReport;
  };
  "/auctions/{auctionId}/min-increment": {
    auctionId: string;
    minIncrement: number;
  };
  "/auctions/{auctionId}/reserve": {
    auctionId: string;
    reservePrice: number;
    reserveMet: boolean;
  };
  "/auth/me/preferences": NotificationPrefs;
  "/listings/{listingId}": Listing;
  "/payments/{transactionId}/ship": {
    transactionId: string;
    status: "SHIPPED";
  };
  "/reviews/{reviewId}": Review;
}

/** What each documented DELETE returns, unwrapped from the response envelope. */
export interface DeleteEndpoints {
  "/listings/{listingId}": {
    listingId: string;
    status: "WITHDRAWN";
  };
  "/reviews/{reviewId}": {
    reviewId: string;
    status: "DELETED";
  };
  "/watchlist/{auctionId}": WatchToggle;
}

/** The body each documented POST expects. */
export interface PostRequests {
  "/admin/auctions/{auctionId}/cancel": CancelAuctionRequest;
  "/admin/deposit-returns/{paymentId}/mark-done": MarkDepositReturnDoneRequest;
  "/admin/disputes/{disputeId}/resolve": ResolveDisputeRequest;
  "/admin/listings/{listingId}/takedown": TakedownListingRequest;
  "/admin/seller-bank-accounts/{id}/reject": BankDecisionRequest;
  "/admin/seller-verifications/{id}/reject": KycDecisionRequest;
  "/admin/seller-verifications/{id}/request-reverification": KycDecisionRequest;
  "/admin/transactions/{transactionId}/refund": RefundSaleRequest;
  "/admin/transactions/{transactionId}/void": VoidTransactionRequest;
  "/admin/users/{userId}/anonymize": AnonymizeUserRequest;
  "/admin/users/{userId}/revoke-seller": RevokeSellerRequest;
  "/admin/users/{userId}/suspend": SuspendUserRequest;
  "/auctions/{auctionId}/bids": PlaceBidRequest;
  "/auctions/{auctionId}/cancel": CancelAuctionRequest;
  "/auctions/{auctionId}/end-now": EndAuctionNowRequest;
  "/auctions/{auctionId}/report": ReportListingRequest;
  "/auth/change-password": ChangePasswordRequest;
  "/auth/delete-account": DeleteAccountRequest;
  "/auth/forgot-password": ForgotPasswordRequest;
  "/auth/login": LoginRequest;
  "/auth/logout": RefreshRequest;
  "/auth/refresh": RefreshRequest;
  "/auth/register": RegisterRequest;
  "/auth/resend-verification": ResendVerificationRequest;
  "/auth/reset-password": ResetPasswordRequest;
  "/auth/verify-email": VerifyEmailRequest;
  "/auth/verify-reset-otp": VerifyResetOtpRequest;
  "/listings": SubmitListingRequest;
  "/listings/{listingId}/reject": RejectListingRequest;
  "/payments/{transactionId}/dispute": RaiseDisputeRequest;
  "/payments/{transactionId}/dispute/response": RespondToDisputeRequest;
  "/payments/{transactionId}/pay": PayTransactionRequest;
  "/payments/{transactionId}/refund": RefundSaleRequest;
  "/payments/{transactionId}/report-not-shipped": ReportNotShippedRequest;
  "/reviews": CreateReviewRequest;
  "/reviews/{reviewId}/reply": ReplyToReviewRequest;
  "/seller/bank-account": BankChangeRequest;
  "/seller/enroll": EnrollSellerRequest;
  "/seller/kyc": SubmitKycRequest;
  "/seller/limit-request": SellerLimitRequest;
}

/** The body each documented PUT expects. */
export interface PutRequests {
  "/admin/users/{userId}/seller-limit": SetSellerLimitRequest;
  "/settings": UpdateSettingsRequest;
}

/** The body each documented PATCH expects. */
export interface PatchRequests {
  "/admin/reports/{reportId}": ResolveReportRequest;
  "/auctions/{auctionId}/min-increment": ChangeMinIncrementRequest;
  "/auctions/{auctionId}/reserve": LowerReserveRequest;
  "/auth/me/preferences": NotificationPreferences;
  "/listings/{listingId}": SubmitListingRequest;
  "/reviews/{reviewId}": UpdateReviewRequest;
}
