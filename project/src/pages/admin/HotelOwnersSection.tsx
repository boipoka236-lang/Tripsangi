import type { FormEvent } from 'react';

type HotelOwner = {
  _id: string;
  name: string;
  email: string;
  role?: 'hotel_owner' | 'vehicle_owner';
  vendorBusinessName?: string;
  vendorKycStatus?: string;
  vendorBankVerificationStatus?: string;
  razorpayLinkedAccountStatus?: string;
  vendorSettlementStatus?: string;
  isBlocked?: boolean;
  documentsStatus?: string;
  documents?: Array<{ _id: string; documentType: string; originalName: string; contentType: string }>;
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

type Props = {
  owners: HotelOwner[];
  assignments: ManagerAssignment[];
  routeInputs: Record<string, RouteAccountInput>;
  loading: boolean;
  error: string;
  onRetry: () => void;
  onOpenDocument: (owner: HotelOwner, document: DocumentInfo) => void;
  onReviewDocuments: (owner: HotelOwner, status: 'verified' | 'rejected' | 'pending') => void;
  onToggleOwner: (owner: HotelOwner) => void;
  onChangeRouteInput: (ownerId: string, field: keyof RouteAccountInput, value: string) => void;
  onVerifyRouteAccount: (owner: HotelOwner) => void;
  onRevokeAssignment: (assignment: ManagerAssignment) => void;
};

export default function HotelOwnersSection({
  owners, assignments, routeInputs, loading, error, onRetry, onOpenDocument,
  onReviewDocuments, onToggleOwner, onChangeRouteInput, onVerifyRouteAccount,
  onRevokeAssignment,
}: Props) {
  return <div className='space-y-6'>
    {loading && <p className='rounded-xl border bg-white p-4 text-sm text-slate-500 dark:bg-gray-800'>Loading owners and manager assignments…</p>}
    {error && <div role='alert' className='flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200'><span>{error}</span><button onClick={onRetry} className='rounded-lg border border-current px-3 py-1.5 font-semibold'>Retry</button></div>}

    <OwnerVerificationTable owners={owners} onOpenDocument={onOpenDocument} onReviewDocuments={onReviewDocuments} onToggleOwner={onToggleOwner} />
    <RouteAccountForms owners={owners} routeInputs={routeInputs} onChange={onChangeRouteInput} onVerify={onVerifyRouteAccount} />
    <ManagerAssignmentTable assignments={assignments} onRevoke={onRevokeAssignment} />
  </div>;
}

function OwnerVerificationTable({ owners, onOpenDocument, onReviewDocuments, onToggleOwner }: Pick<Props, 'owners' | 'onOpenDocument' | 'onReviewDocuments' | 'onToggleOwner'>) {
  return <section className='overflow-x-auto rounded-xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800'>
    <h2 className='p-4 text-lg font-bold'>Hotel and vehicle owner verification</h2>
    <table className='w-full min-w-[1100px] text-left text-sm'>
      <thead className='bg-gray-50 text-xs uppercase text-gray-500 dark:bg-gray-900/50'><tr>{['Owner / business', 'Documents', 'KYC', 'Bank', 'Razorpay account', 'Access'].map((label) => <th key={label} className='p-3'>{label}</th>)}</tr></thead>
      <tbody className='divide-y dark:divide-gray-700'>{owners.map((owner) => <tr key={owner._id}>
        <td className='p-3'>{owner.name}<span className='block text-xs text-gray-500'>{owner.email} · {owner.vendorBusinessName || 'Business name missing'}</span></td>
        <td className='p-3'><span className='capitalize'>{owner.documentsStatus || 'not submitted'}</span><div className='mt-1 flex flex-wrap gap-1'>{owner.documents?.map((document) => <button key={document._id} onClick={() => onOpenDocument(owner, document)} className='rounded border px-2 py-1 text-[10px]'>{document.documentType}: open</button>)}</div>{owner.documentsStatus === 'pending' && <div className='mt-2 flex gap-1'><button onClick={() => onReviewDocuments(owner, 'verified')} className='rounded bg-green-100 px-2 py-1 text-[10px] text-green-800'>Verify docs</button><button onClick={() => onReviewDocuments(owner, 'rejected')} className='rounded bg-red-100 px-2 py-1 text-[10px] text-red-800'>Reject</button></div>}</td>
        <td className='p-3 capitalize'>{owner.vendorKycStatus || 'not started'}</td><td className='p-3 capitalize'>{owner.vendorBankVerificationStatus || 'not started'}</td>
        <td className='p-3 capitalize'>{owner.razorpayLinkedAccountStatus?.replaceAll('_', ' ') || 'not started'}<span className='block text-xs'>{owner.vendorSettlementStatus || 'pending'}</span></td>
        <td className='p-3'><button onClick={() => onToggleOwner(owner)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${owner.isBlocked ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>{owner.isBlocked ? 'Restore' : 'Suspend'}</button></td>
      </tr>)}</tbody>
    </table>
    {owners.length === 0 && <p className='p-5 text-sm text-gray-500'>No owner verification applications found.</p>}
    <p className='p-4 text-xs text-gray-500'>Sensitive identity and bank details are intentionally excluded. Status changes require verification in the relevant compliance/provider systems.</p>
  </section>;
}

function RouteAccountForms({ owners, routeInputs, onChange, onVerify }: Pick<Props, 'owners' | 'routeInputs' | 'onChangeRouteInput' | 'onVerifyRouteAccount'>) {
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

function ManagerAssignmentTable({ assignments, onRevoke }: Pick<Props, 'assignments' | 'onRevokeAssignment'>) {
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
