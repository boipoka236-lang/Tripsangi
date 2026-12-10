import type { FormEvent } from 'react';
import { useState } from 'react';

type HotelOwner = {
  _id: string;
  name: string;
  email: string;
  role?: 'hotel_owner' | 'vehicle_owner';
  vendorBusinessName?: string;
  vendorKycStatus?: string;
  vendorBankVerificationStatus?: string;
  razorpayLinkedAccountStatus?: string;
  razorpayLinkedAccountId?: string;
  vendorSettlementStatus?: string;
  isBlocked?: boolean;
  documentsStatus?: string;
  documents?: Array<{ _id: string; documentType: string; originalName: string; contentType: string }>;
  bankVerification?: { status: string; accountNumberLast4?: string; reviewNote?: string };
};

type ManagerAssignment = {
  _id: string;
  assignmentStatus: 'active' | 'revoked';
  assignedAt: string;
  revokedAt?: string;
  managerId?: { name?: string; email?: string };
  hotelId?: { name?: string };
  ownerId?: { name?: string; email?: string };
};

type RouteAccountInput = { accountId: string; productId: string };
type DocumentInfo = NonNullable<HotelOwner['documents']>[number];
type BankDetails = { status: string; accountHolderName: string; accountNumber: string; ifscCode: string; bankName: string; reviewNote?: string; updatedAt?: string };
type VerificationEvent = { stage: string; action: string; status: string; reason?: string; createdAt: string; actor?: { name?: string; email?: string } };

type Props = {
  owners: HotelOwner[];
  assignments: ManagerAssignment[];
  routeInputs: Record<string, RouteAccountInput>;
  loading: boolean;
  error: string;
  onRetry: () => void;
  onOpenDocument: (owner: HotelOwner, document: DocumentInfo) => void;
  onReviewDocuments: (owner: HotelOwner, status: 'verified' | 'rejected' | 'pending') => void;
  onReviewBank: (owner: HotelOwner, status: 'verified' | 'rejected') => void;
  onToggleOwner: (owner: HotelOwner) => void;
  onChangeRouteInput: (ownerId: string, field: keyof RouteAccountInput, value: string) => void;
  onVerifyRouteAccount: (owner: HotelOwner) => void;
  onRevokeAssignment: (assignment: ManagerAssignment) => void;
  onLoadBankDetails: (owner: HotelOwner) => Promise<BankDetails>;
  onLoadHistory: (owner: HotelOwner) => Promise<VerificationEvent[]>;
};

export default function HotelOwnersSection({
  owners, assignments, routeInputs, loading, error, onRetry, onOpenDocument,
  onReviewDocuments, onReviewBank, onToggleOwner, onChangeRouteInput, onVerifyRouteAccount,
  onRevokeAssignment, onLoadBankDetails, onLoadHistory,
}: Props) {
  const [bankReview, setBankReview] = useState<{ owner: HotelOwner; details: BankDetails } | null>(null);
  const [history, setHistory] = useState<{ owner: HotelOwner; events: VerificationEvent[] } | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const openBankDetails = async (owner: HotelOwner) => { setDetailLoading(true); try { setBankReview({ owner, details: await onLoadBankDetails(owner) }); } catch { /* The parent reports the API error. */ } finally { setDetailLoading(false); } };
  const openHistory = async (owner: HotelOwner) => { setDetailLoading(true); try { setHistory({ owner, events: await onLoadHistory(owner) }); } catch { /* The parent reports the API error. */ } finally { setDetailLoading(false); } };
  return <div className='space-y-6'>
    {loading && <p className='rounded-xl border bg-white p-4 text-sm text-slate-500 dark:bg-gray-800'>Loading owners and manager assignments…</p>}
    {error && <div role='alert' className='flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200'><span>{error}</span><button onClick={onRetry} className='rounded-lg border border-current px-3 py-1.5 font-semibold'>Retry</button></div>}

    <OwnerVerificationTable owners={owners} onOpenDocument={onOpenDocument} onReviewDocuments={onReviewDocuments} onReviewBank={onReviewBank} onToggleOwner={onToggleOwner} onViewBankDetails={(owner) => void openBankDetails(owner)} onViewHistory={(owner) => void openHistory(owner)} />
    <RouteAccountForms owners={owners} routeInputs={routeInputs} onChangeRouteInput={onChangeRouteInput} onVerifyRouteAccount={onVerifyRouteAccount} />
    <ManagerAssignmentTable assignments={assignments} onRevokeAssignment={onRevokeAssignment} />
    {detailLoading && <p role='status' className='text-sm text-slate-500'>Loading protected verification information…</p>}
    {bankReview && <div role='dialog' aria-modal='true' aria-labelledby='bank-review-title' className='fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4' onClick={() => setBankReview(null)}><section className='max-h-[calc(100dvh-2rem)] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl bg-white p-5 shadow-xl dark:bg-gray-900' onClick={(event) => event.stopPropagation()}><div className='flex items-start justify-between gap-3'><div><h2 id='bank-review-title' className='text-lg font-bold'>Protected bank submission</h2><p className='text-sm text-slate-500'>{bankReview.owner.name} · {bankReview.owner.email}</p></div><button onClick={() => setBankReview(null)} className='rounded-lg border px-3 py-1.5 text-sm'>Close</button></div><dl className='grid gap-3 text-sm sm:grid-cols-2'>{[['Account holder', bankReview.details.accountHolderName], ['Bank', bankReview.details.bankName], ['Account number', bankReview.details.accountNumber], ['IFSC', bankReview.details.ifscCode], ['Status', bankReview.details.status], ['Updated', bankReview.details.updatedAt ? new Date(bankReview.details.updatedAt).toLocaleString() : '—']].map(([label, value]) => <div key={label}><dt className='text-xs text-slate-500'>{label}</dt><dd className='break-all font-semibold'>{value}</dd></div>)}</dl>{bankReview.details.reviewNote && <p className='rounded-lg bg-amber-50 p-3 text-sm text-amber-900'>{bankReview.details.reviewNote}</p>}<p className='text-xs text-slate-500'>Visible only to authorized Super Admins.</p></section></div>}
    {history && <div role='dialog' aria-modal='true' aria-labelledby='verification-history-title' className='fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4' onClick={() => setHistory(null)}><section className='max-h-[calc(100dvh-2rem)] w-full max-w-xl space-y-4 overflow-y-auto rounded-2xl bg-white p-5 shadow-xl dark:bg-gray-900' onClick={(event) => event.stopPropagation()}><div className='flex items-start justify-between gap-3'><div><h2 id='verification-history-title' className='text-lg font-bold'>Verification history</h2><p className='text-sm text-slate-500'>{history.owner.name} · {history.owner.email}</p></div><button onClick={() => setHistory(null)} className='rounded-lg border px-3 py-1.5 text-sm'>Close</button></div><ol className='max-h-[60vh] space-y-3 overflow-y-auto'>{history.events.map((event, index) => <li key={`${event.createdAt}-${index}`} className='rounded-xl border p-3 text-sm'><div className='flex flex-wrap justify-between gap-2'><strong className='capitalize'>{event.stage}: {event.action.replace(/_/g, ' ')} · {event.status.replace(/_/g, ' ')}</strong><time className='text-xs text-slate-500'>{new Date(event.createdAt).toLocaleString()}</time></div><p className='mt-1 text-xs text-slate-500'>By {event.actor?.name || event.actor?.email || 'system'}</p>{event.reason && <p className='mt-2'>{event.reason}</p>}</li>)}</ol>{history.events.length === 0 && <p className='text-sm text-slate-500'>No verification events recorded.</p>}</section></div>}
  </div>;
}

function OwnerVerificationTable({ owners, onOpenDocument, onReviewDocuments, onReviewBank, onToggleOwner, onViewBankDetails, onViewHistory }: Pick<Props, 'owners' | 'onOpenDocument' | 'onReviewDocuments' | 'onReviewBank' | 'onToggleOwner'> & { onViewBankDetails: (owner: HotelOwner) => void; onViewHistory: (owner: HotelOwner) => void }) {
  return <section className='overflow-x-auto rounded-xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800'>
    <h2 className='p-4 text-lg font-bold'>Hotel and vehicle owner verification</h2>
    <table className='w-full min-w-[1100px] text-left text-sm'>
      <thead className='bg-gray-50 text-xs uppercase text-gray-500 dark:bg-gray-900/50'><tr>{['Owner / business', 'Documents', 'KYC', 'Bank', 'Razorpay account', 'Access'].map((label) => <th key={label} className='p-3'>{label}</th>)}</tr></thead>
      <tbody className='divide-y dark:divide-gray-700'>{owners.map((owner) => <tr key={owner._id}>
        <td className='p-3'>{owner.name}<span className='block text-xs text-gray-500'>{owner.email} · {owner.vendorBusinessName || 'Business name missing'}</span></td>
        <td className='p-3'><span className='capitalize'>{owner.documentsStatus === 'verified' ? 'approved' : owner.documentsStatus || 'not submitted'}</span><div className='mt-1 flex flex-wrap gap-1'>{owner.documents?.map((document) => <button key={document._id} onClick={() => onOpenDocument(owner, document)} className='rounded border px-2 py-1 text-[10px]'>{document.documentType}: open</button>)}</div>{owner.documentsStatus === 'pending' && <div className='mt-2 flex gap-1'><button onClick={() => onReviewDocuments(owner, 'verified')} className='rounded bg-green-100 px-2 py-1 text-[10px] text-green-800'>Approve KYC</button><button onClick={() => onReviewDocuments(owner, 'rejected')} className='rounded bg-red-100 px-2 py-1 text-[10px] text-red-800'>Reject</button></div>}</td>
        <td className='p-3 capitalize'>{owner.vendorKycStatus === 'verified' ? 'approved' : owner.vendorKycStatus || 'not started'}</td><td className='p-3 capitalize'>{owner.bankVerification?.status || owner.vendorBankVerificationStatus || 'not started'}{owner.bankVerification?.accountNumberLast4 && <><span className='block text-xs'>••••{owner.bankVerification.accountNumberLast4}</span><button onClick={() => onViewBankDetails(owner)} className='mt-1 rounded border px-2 py-1 text-[10px]'>View protected details</button></>}{owner.documentsStatus === 'verified' && owner.bankVerification?.status === 'pending' && <div className='mt-2 flex gap-1'><button onClick={() => onReviewBank(owner, 'verified')} className='rounded bg-green-100 px-2 py-1 text-[10px] text-green-800'>Approve</button><button onClick={() => onReviewBank(owner, 'rejected')} className='rounded bg-red-100 px-2 py-1 text-[10px] text-red-800'>Reject</button></div>}{owner.bankVerification?.reviewNote && <span className='block text-xs text-rose-700'>{owner.bankVerification.reviewNote}</span>}</td>
        <td className='p-3 capitalize'>{owner.razorpayLinkedAccountStatus?.replace(/_/g, ' ') || 'not started'}<span className='block text-xs'>{owner.vendorSettlementStatus || 'pending'}</span>{owner.razorpayLinkedAccountId && <span className='block font-mono text-[10px] normal-case'>{owner.razorpayLinkedAccountId}</span>}</td>
        <td className='p-3'><div className='flex flex-col items-start gap-2'><button onClick={() => onViewHistory(owner)} className='rounded-lg border px-3 py-1.5 text-xs font-semibold'>History</button><button onClick={() => onToggleOwner(owner)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${owner.isBlocked ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>{owner.isBlocked ? 'Restore' : 'Suspend'}</button></div></td>
      </tr>)}</tbody>
    </table>
    {owners.length === 0 && <p className='p-5 text-sm text-gray-500'>No owner verification applications found.</p>}
    <p className='p-4 text-xs text-gray-500'>Sensitive identity and bank details are intentionally excluded. Status changes require verification in the relevant compliance/provider systems.</p>
  </section>;
}

function RouteAccountForms({ owners, routeInputs, onChangeRouteInput: onChange, onVerifyRouteAccount: onVerify }: Pick<Props, 'owners' | 'routeInputs' | 'onChangeRouteInput' | 'onVerifyRouteAccount'>) {
  const hotelOwners = owners.filter((owner) => owner.role === 'hotel_owner');
  return <section className='space-y-3 rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800'>
    <h2 className='text-lg font-bold'>Verify a Razorpay Route account</h2>
    <p className='text-sm text-gray-500'>Use account IDs from the TripSangi Razorpay Route dashboard. This checks the linked account and settlement configuration with Razorpay. It does not accept or display bank details.</p>
    {hotelOwners.map((owner) => {
      const values = routeInputs[owner._id] || { accountId: '', productId: '' };
      const submit = (event: FormEvent) => { event.preventDefault(); onVerify(owner); };
      return <form key={owner._id} onSubmit={submit} className='grid gap-2 rounded-lg border p-3 sm:grid-cols-2'>
        <div className='sm:col-span-2'><p className='font-semibold'>{owner.name}</p><p className='text-xs text-gray-500'>{owner.email} · KYC {owner.vendorKycStatus || 'not started'} · Route {owner.razorpayLinkedAccountStatus || 'not started'}</p></div>
        <input required pattern='acc_[A-Za-z0-9]+' aria-label={`Razorpay account ID for ${owner.name}`} placeholder='Linked account ID (acc_…)' value={values.accountId} onChange={(event) => onChange(owner._id, 'accountId', event.target.value)} className='rounded-lg border bg-transparent p-2 text-sm' />
        <input required pattern='acc_prd_[A-Za-z0-9]+' aria-label={`Razorpay product ID for ${owner.name}`} placeholder='Route product ID (acc_prd_…)' value={values.productId} onChange={(event) => onChange(owner._id, 'productId', event.target.value)} className='rounded-lg border bg-transparent p-2 text-sm' />
        <button className='rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white sm:col-span-2'>Verify with Razorpay and update payout status</button>
      </form>;
    })}
  </section>;
}

function ManagerAssignmentTable({ assignments, onRevokeAssignment: onRevoke }: Pick<Props, 'assignments' | 'onRevokeAssignment'>) {
  return <section className='overflow-x-auto rounded-xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800'>
    <h2 className='p-4 text-lg font-bold'>Manager assignment audit history</h2>
    <table className='w-full min-w-[800px] text-left text-sm'>
      <thead className='bg-gray-50 text-xs uppercase text-gray-500 dark:bg-gray-900/50'><tr>{['Manager', 'Hotel', 'Owner', 'Assigned', 'Status', 'Action'].map((label) => <th key={label} className='p-3'>{label}</th>)}</tr></thead>
      <tbody className='divide-y dark:divide-gray-700'>{assignments.map((assignment) => <tr key={assignment._id}>
        <td className='p-3'>{assignment.managerId?.name || assignment.managerId?.email || 'Manager'}<span className='block text-xs text-gray-500'>{assignment.managerId?.email}</span></td>
        <td className='p-3'>{assignment.hotelId?.name || 'Hotel'}</td><td className='p-3'>{assignment.ownerId?.name || assignment.ownerId?.email || 'Owner'}</td>
        <td className='p-3'>{new Date(assignment.assignedAt).toLocaleString()}</td><td className='p-3 capitalize'>{assignment.assignmentStatus}{assignment.revokedAt ? ` · revoked ${new Date(assignment.revokedAt).toLocaleDateString()}` : ''}</td>
        <td className='p-3'>{assignment.assignmentStatus === 'active' && <button onClick={() => onRevoke(assignment)} className='rounded-lg bg-red-100 px-3 py-1.5 text-xs font-semibold text-red-700'>Revoke</button>}</td>
      </tr>)}</tbody>
    </table>
    {assignments.length === 0 && <p className='p-5 text-sm text-gray-500'>No manager assignment history found.</p>}
  </section>;
}
