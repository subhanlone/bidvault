import { useId, useState } from 'react';
import { Menu, Search, ShieldCheck } from 'lucide-react';
import AdminLayout from '../../components/ui/AdminLayout';
import { Button, ErrorState, NotificationBell } from '../../components/ui';
import KycReviewDetail from '../../components/admin/KycReviewDetail';
import BankChangeReview from '../../components/admin/BankChangeReview';
import { useBankQueue, useKycQueue } from '../../queries/adminKyc';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { useTabKeys } from '../../hooks/useTabKeys';
import type { BankAccountStatus, BankChangeQueueItem, KycQueueItem, KycVerificationStatus } from '../../types/api';
import { dateMedium } from '../../utils/format';
import { BANK_ACCOUNT_STATUSES, BANK_STATUS_LABEL, KYC_KIND_LABEL, KYC_STATUS_LABEL, KYC_VERIFICATION_STATUSES } from '../../utils/kyc';

/**
 * Seller KYC (spec 6.8): the admin reviews sellers' identity documents and their payout account
 * changes. Each tab is a queue (Pending first, oldest first; other statuses with a search) and the
 * chosen row's detail, where the decision is made.
 */

type Tab = 'identity' | 'bank';
const TABS: readonly Tab[] = ['identity', 'bank'];
const TAB_LABEL: Record<Tab, string> = { identity: 'Identity', bank: 'Bank changes' };

function Filters<S extends string>({ statuses, labels, status, onStatus, search, onSearch }: {
  statuses: readonly S[];
  labels: Record<S, string>;
  status: S;
  onStatus: (s: S) => void;
  search: string;
  onSearch: (q: string) => void;
}) {
  const statusId = useId();
  return (
    <div className="flex flex-wrap items-end gap-3 mb-4">
      <div className="flex flex-col gap-1">
        <label htmlFor={statusId} className="text-[12px] font-semibold text-body">Status</label>
        <select
          id={statusId}
          value={status}
          onChange={(e) => { const next = statuses.find((s) => s === e.target.value); if (next) onStatus(next); }}
          className="h-10 px-3 rounded-lg border border-border text-sm text-body bg-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {statuses.map((s) => <option key={s} value={s}>{labels[s]}</option>)}
        </select>
      </div>
      <label className="relative block flex-1 min-w-[200px] max-w-[340px]">
        <span className="sr-only">Search by name or email</span>
        <Search size={16} className="absolute left-3 top-3 text-muted pointer-events-none" aria-hidden="true" />
        <input
          type="search"
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          maxLength={100}
          placeholder="Search by name or email"
          className="box-border w-full h-10 pl-9 pr-3 border border-border-strong rounded-md bg-surface text-[13px] text-navy placeholder:text-placeholder focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        />
      </label>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className="bg-surface border border-border-light rounded-md flex flex-col items-center justify-center py-14 px-6 text-center">
      <ShieldCheck size={40} strokeWidth={1.3} className="text-placeholder mb-3" aria-hidden="true" />
      <p className="text-[13px] text-muted">{text}</p>
    </div>
  );
}

function rowClass(selected: boolean) {
  return `w-full text-left px-4 py-3 flex flex-col gap-1 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary ${selected ? 'bg-primary/5' : 'hover:bg-bg'}`;
}

function IdentityTab() {
  const [status, setStatus] = useState<KycVerificationStatus>('PENDING');
  const [searchText, setSearchText] = useState('');
  const search = useDebouncedValue(searchText.trim(), 300);
  const [selected, setSelected] = useState<string | null>(null);
  const queue = useKycQueue(status, search);
  const items: KycQueueItem[] = queue.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)] gap-4 items-start">
      <div>
        <Filters statuses={KYC_VERIFICATION_STATUSES} labels={KYC_STATUS_LABEL} status={status} onStatus={(s) => { setStatus(s); setSelected(null); }} search={searchText} onSearch={(q) => { setSearchText(q); setSelected(null); }} />
        {queue.isPending ? (
          <Empty text="Loading…" />
        ) : queue.isError ? (
          <ErrorState title="Could not load the queue" onRetry={() => void queue.refetch()} retrying={queue.isFetching} />
        ) : items.length === 0 ? (
          <Empty text={status === 'PENDING' && !search ? 'No documents are waiting for review.' : 'Nothing matches.'} />
        ) : (
          <div className="flex flex-col gap-3">
            <ul className="bg-surface border border-border-light rounded-md divide-y divide-bg m-0 p-0 list-none overflow-hidden">
              {items.map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => setSelected(r.id)} aria-current={selected === r.id ? 'true' : undefined} className={rowClass(selected === r.id)}>
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[13px] text-navy truncate">{r.name}</span>
                      <span className={`shrink-0 text-[11px] font-bold px-2 py-0.5 rounded-full ${r.kind === 'APPEAL' ? 'bg-warning-bg text-warning' : r.kind === 'REVERIFY' ? 'bg-info-bg text-info' : 'bg-bg text-secondary'}`}>
                        {KYC_KIND_LABEL[r.kind]}
                      </span>
                    </span>
                    <span className="text-[12px] text-muted truncate">{r.email}</span>
                    <span className="text-[11px] text-placeholder">Sent {dateMedium(r.submittedAt)} · attempt {r.attempt}</span>
                    {r.paused && r.pauseReason && <span className="text-[11px] text-warning">Paused: {r.pauseReason}</span>}
                  </button>
                </li>
              ))}
            </ul>
            {queue.hasNextPage && (
              <Button variant="outline" size="sm" className="self-center" loading={queue.isFetchingNextPage} onClick={() => void queue.fetchNextPage()}>Show more</Button>
            )}
          </div>
        )}
      </div>
      {selected ? (
        <KycReviewDetail key={selected} id={selected} onDecided={() => setSelected(null)} />
      ) : (
        <div className="hidden lg:block"><Empty text="Choose a submission to review it." /></div>
      )}
    </div>
  );
}

function BankTab() {
  const [status, setStatus] = useState<BankAccountStatus>('PENDING');
  const [searchText, setSearchText] = useState('');
  const search = useDebouncedValue(searchText.trim(), 300);
  const [selected, setSelected] = useState<string | null>(null);
  const queue = useBankQueue(status, search);
  const items: BankChangeQueueItem[] = queue.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)] gap-4 items-start">
      <div>
        <Filters statuses={BANK_ACCOUNT_STATUSES} labels={BANK_STATUS_LABEL} status={status} onStatus={(s) => { setStatus(s); setSelected(null); }} search={searchText} onSearch={(q) => { setSearchText(q); setSelected(null); }} />
        {queue.isPending ? (
          <Empty text="Loading…" />
        ) : queue.isError ? (
          <ErrorState title="Could not load the queue" onRetry={() => void queue.refetch()} retrying={queue.isFetching} />
        ) : items.length === 0 ? (
          <Empty text={status === 'PENDING' && !search ? 'No payout account changes are waiting.' : 'Nothing matches.'} />
        ) : (
          <div className="flex flex-col gap-3">
            <ul className="bg-surface border border-border-light rounded-md divide-y divide-bg m-0 p-0 list-none overflow-hidden">
              {items.map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => setSelected(r.id)} aria-current={selected === r.id ? 'true' : undefined} className={rowClass(selected === r.id)}>
                    <span className="font-semibold text-[13px] text-navy truncate">{r.name}</span>
                    <span className="text-[12px] text-muted truncate">{r.email}</span>
                    <span className="text-[11px] text-placeholder">
                      Asked {dateMedium(r.submittedAt)} · {r.bankName}{r.ibanLast4 && ` ending ${r.ibanLast4}`}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {queue.hasNextPage && (
              <Button variant="outline" size="sm" className="self-center" loading={queue.isFetchingNextPage} onClick={() => void queue.fetchNextPage()}>Show more</Button>
            )}
          </div>
        )}
      </div>
      {selected ? (
        <BankChangeReview key={selected} id={selected} onDecided={() => setSelected(null)} />
      ) : (
        <div className="hidden lg:block"><Empty text="Choose a change to review it." /></div>
      )}
    </div>
  );
}

export default function AdminSellerVerification() {
  const [tab, setTab] = useState<Tab>('identity');
  const onTabKeys = useTabKeys(TABS, tab, setTab);

  return (
    <AdminLayout active="Seller Verification">
      {({ openMobileMenu }) => (
        <>
          <header className="bg-surface border-b border-border-light flex items-center justify-between px-4 sm:px-6 py-4 gap-3">
            <div className="flex items-center gap-3">
              <button
                className="md:hidden p-2 rounded-sm border border-border-light hover:bg-bg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                onClick={openMobileMenu}
                aria-label="Open navigation menu"
              >
                <Menu size={18} className="text-tertiary" />
              </button>
              <div>
                <h1 className="font-extrabold text-[18px] sm:text-[20px] text-navy">Seller Verification</h1>
                <p className="text-[12px] text-muted">Sellers&apos; identity documents and payout account changes</p>
              </div>
            </div>
            <NotificationBell iconClass="text-tertiary hover:text-navy" align="right" />
          </header>

          <div role="tablist" aria-label="Seller verification" onKeyDown={onTabKeys} className="flex items-center gap-1 px-4 sm:px-6 pt-4 border-b border-border-light bg-surface">
            {TABS.map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                id={`kyc-tab-${t}`}
                aria-selected={tab === t}
                aria-controls="kyc-panel"
                tabIndex={tab === t ? 0 : -1}
                onClick={() => setTab(t)}
                className={`px-4 py-2.5 text-[13px] font-semibold border-b-2 transition-colors cursor-pointer
                  ${tab === t ? 'border-primary text-primary' : 'border-transparent text-muted hover:text-secondary'}`}
              >
                {TAB_LABEL[t]}
              </button>
            ))}
          </div>

          <div id="kyc-panel" role="tabpanel" aria-labelledby={`kyc-tab-${tab}`} className="flex-1 overflow-auto p-4 sm:p-6">
            {tab === 'identity' ? <IdentityTab /> : <BankTab />}
          </div>
        </>
      )}
    </AdminLayout>
  );
}
