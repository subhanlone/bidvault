import { Link } from 'react-router-dom';
import { Gavel } from 'lucide-react';

const SECTIONS = [
  {
    title: '1. Acceptance of Terms',
    body: `By creating an account or using BidVault in any way, you agree to these Terms of Service. If you do not agree, do not use the platform. These terms apply to everyone who uses BidVault. One account can both buy and sell, and the seller terms you accept when you become a seller apply in addition to these.`,
  },
  {
    title: '2. Account Registration',
    body: `You must provide accurate, complete information when registering. You are responsible for maintaining the confidentiality of your password and for all activities under your account. BidVault reserves the right to suspend or terminate accounts that provide false information, engage in fraudulent activity, or violate these terms.`,
  },
  {
    title: '3. Buyer Responsibilities',
    body: `Placing a bid is a binding commitment to purchase if you win. Buyers must not place bids they do not intend to honor. BidVault is not responsible for the quality, condition, or accuracy of item descriptions — buyers are encouraged to review listing details carefully before bidding. You pay on BidVault after you win; once the seller ships, you confirm that the item arrived or raise a dispute within the confirmation window.`,
  },
  {
    title: '4. Bidder Deposit',
    body: `Some auctions ask for a deposit before you can bid. The auction page shows the amount, which is never more than half of the starting price. You pay it once per auction, through Safepay, and you cannot take it back while the auction is running. If you do not win, or the item is not sold, or the auction is cancelled, the deposit is returned to the way you paid it. If you win, it counts toward the price and you pay the rest. If you win and do not pay the rest by the payment deadline, you lose the deposit: 90% of it goes to the seller and 10% to BidVault. If your account is suspended when the deadline passes, or BidVault cancels the sale, the deposit is returned. If a sale you paid for is refunded, the deposit is refunded with it.`,
  },
  {
    title: '5. Seller Responsibilities',
    body: `Anyone can become a seller by accepting the seller terms and passing identity verification; BidVault may later pause selling on an account that breaks these rules. Sellers must maintain accurate account information. All listings must accurately describe the item, including its condition. Sellers may not list prohibited items (counterfeit goods, stolen property, weapons, restricted items). Sellers are responsible for honoring transactions when a listing receives winning bids. BidVault may remove listings and ban sellers who violate these rules.`,
  },
  {
    title: '6. Admin Review and Approval',
    body: `All seller listings are subject to admin review before going live. BidVault administrators may approve, reject, or request additional information for any listing. Approval decisions are final. Rejected listings may be resubmitted after addressing the stated concerns.`,
  },
  {
    title: '7. Prohibited Conduct',
    body: `Users may not engage in bid manipulation, shill bidding (artificially inflating prices through coordinated or fake bids), scraping or automated access to the platform, impersonating other users, or using BidVault for money laundering or any illegal activity. Violations may result in immediate permanent account termination and referral to relevant authorities.`,
  },
  {
    title: '8. Intellectual Property',
    body: `BidVault's name, logo, design, and platform code are the intellectual property of the BidVault development team and CUST Islamabad. You may not reproduce or distribute any part of the platform without prior written permission. Content you upload (photos, descriptions) remains yours; by uploading, you grant BidVault a non-exclusive license to display it on the platform.`,
  },
  {
    title: '9. Limitation of Liability',
    body: `BidVault provides the platform "as-is" and makes no guarantees about uptime, accuracy of listing data, or outcomes of transactions. To the maximum extent permitted by law, BidVault is not liable for any indirect, incidental, or consequential damages arising from use of the platform, including losses from disputed transactions or auction results.`,
  },
  {
    title: '10. Dispute Resolution',
    body: `A buyer who has a problem with an item can raise a dispute on BidVault, the seller can respond, and an administrator decides. Other disagreements between buyers and sellers are to be resolved between the parties. All disputes related to these terms are subject to the laws of Pakistan and the jurisdiction of courts in Islamabad.`,
  },
  {
    title: '11. Changes to Terms',
    body: `BidVault may update these terms at any time. Material changes will be communicated via email and a platform notice at least 7 days before taking effect. Continued use of BidVault after the effective date constitutes acceptance.`,
  },
];

export default function TermsOfService() {
  return (
    <div className="min-h-screen bg-surface">
      {/* Nav */}
      <nav className="sticky top-0 z-20 bg-navy border-b border-[rgba(255,255,255,0.08)]">
        <div className="max-w-[900px] mx-auto px-4 sm:px-6 h-[60px] flex items-center justify-between">
          <Link to="/" className="flex gap-[10px] items-center">
            <div className="bg-primary flex items-center justify-center rounded-sm size-[32px]">
              <Gavel size={16} strokeWidth={2} className="text-white" />
            </div>
            <span className="font-extrabold text-[18px] text-white tracking-[-0.3px]">
              Bid<span className="text-primary">Vault</span>
            </span>
          </Link>
          <div className="flex items-center gap-3">
            <Link to="/login" className="font-semibold text-[13px] text-[rgba(255,255,255,0.65)] hover:text-white">Sign in</Link>
            <Link to="/register" className="bg-primary font-bold text-[12px] text-white px-4 py-2 rounded-sm hover:bg-primary-dark">Get Started</Link>
          </div>
        </div>
      </nav>

      <main className="max-w-[760px] mx-auto px-4 sm:px-6 py-10 sm:py-14">
        {/* Header */}
        <div className="mb-10">
          <p className="font-bold text-[12px] text-primary uppercase tracking-[1.5px] mb-2">Legal</p>
          <h1 className="font-extrabold text-[28px] sm:text-[36px] text-navy tracking-[-0.5px] mb-3">Terms of Service</h1>
          <p className="text-[14px] text-muted">Last updated: December 2026 · Effective for all BidVault users</p>
          <div className="mt-4 bg-primary-surface border border-[rgba(208,2,27,0.2)] rounded-md px-4 py-3">
            <p className="text-[13px] text-secondary leading-[1.6]">
              <span className="font-bold">Please read these terms carefully.</span> By registering an account or using BidVault, you enter into a binding agreement with these Terms of Service. These terms define your rights and obligations as a platform user.
            </p>
          </div>
        </div>

        {/* Quick nav */}
        <div className="mb-8 bg-bg border border-border-light rounded-md p-4">
          <p className="font-bold text-[12px] text-muted uppercase tracking-[0.5px] mb-3">Jump to Section</p>
          <div className="flex flex-wrap gap-2">
            {SECTIONS.map(s => {
              const anchor = s.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
              return (
                <button
                  key={s.title}
                  onClick={() => document.getElementById(anchor)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                  className="font-medium text-[11px] text-tertiary bg-surface border border-border-light px-2.5 py-1 rounded-sm hover:border-primary hover:text-primary transition-colors"
                >
                  {s.title.split('. ')[1]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Sections */}
        <div className="flex flex-col gap-8">
          {SECTIONS.map(s => {
            const anchor = s.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
            return (
              <div key={s.title} id={anchor}>
                <h2 className="font-bold text-[16px] text-navy mb-3">{s.title}</h2>
                <p className="text-[14px] text-tertiary leading-[1.75]">{s.body}</p>
              </div>
            );
          })}
        </div>

        {/* Contact */}
        <div className="mt-10 bg-navy rounded-md px-5 py-5">
          <p className="font-bold text-[14px] text-white mb-1">Questions about these terms?</p>
          <p className="text-[13px] text-[rgba(255,255,255,0.55)]">
            Contact us at{' '}
            <a href="mailto:support@bidvault.tech" className="text-primary font-bold hover:underline">support@bidvault.tech</a>.
          </p>
        </div>

        <div className="mt-8 pt-6 border-t border-border-light flex flex-col sm:flex-row items-center justify-between gap-3 text-[12px] text-placeholder">
          <p>© 2026 BidVault · CUST Islamabad, Spring 2026 FYP</p>
          <div className="flex items-center gap-4">
            <Link to="/privacy" className="hover:text-primary">Privacy Policy</Link>
            <Link to="/" className="hover:text-primary">Home</Link>
          </div>
        </div>
      </main>
    </div>
  );
}
