import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { Building2, CheckCircle2, CircleDashed, FileCheck2, Landmark, ShieldCheck } from 'lucide-react';
import { API_BASE } from '../config/api';

type DocumentInfo = { _id: string; documentType: 'identity' | 'business'; originalName: string; uploadedAt: string };
type PayoutAction = { message: string; ownerAction: string; adminAction: string };
type VerificationStatus = {
  vendorApplicationStatus: string;
  vendorKycStatus: string;
  vendorBankVerificationStatus: string;
  razorpayLinkedAccountStatus: string;
  vendorSettlementStatus: string;
  documentsStatus: string;
  isBlocked: boolean;
  documents: DocumentInfo[];
  payoutReadiness?: { payoutsBlocked: boolean; actions: PayoutAction[] };
  routeEnabled?: boolean;
};

const statusLabels: Record<string, string> = {
  not_submitted: 'Not submitted', not_started: 'Not started', pending: 'Under review',
  verified: 'Verified', active: 'Active', activated: 'Active', rejected: 'Needs attention',
  submitted: 'Submitted', under_review: 'Under review', needs_clarification: 'Needs attention',
  on_hold: 'On hold',
};
const statusLabel = (value?: string) => statusLabels[value || ''] || (value || 'Not started').replaceAll('_', ' ');

export default function OwnerVerificationPage({ ownerKind }: { ownerKind: 'hotel' | 'vehicle' }) {
  const [status, setStatus] = useState<VerificationStatus | null>(null);
  const [identityDocument, setIdentityDocument] = useState<File | null>(null);
  const [businessDocument, setBusinessDocument] = useState<File | null>(null);
  const [pan, setPan] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const token = localStorage.getItem('token');
  const load = useCallback(async () => {
    try {
      const response = await axios.get<VerificationStatus>(`${API_BASE}/api/marketplace-finance/compliance`, {
        headers: { Authorization: `Bearer ${token}` }, withCredentials: true,
      });
      setStatus(response.data);
    } catch {
      toast.error('Could not load your verification details.');
    } finally { setLoading(false); }
  }, [token]);

  useEffect(() => { void load(); }, [load]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!identityDocument || !businessDocument) return toast.error('Please attach both required documents.');
    const form = new FormData();
    form.append('pan', pan);
    form.append('identityDocument', identityDocument);
    form.append('businessDocument', businessDocument);
    setSubmitting(true);
    try {
      await axios.post(`${API_BASE}/api/marketplace-finance/compliance`, form, {
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'multipart/form-data' },
        withCredentials: true,
      });
      toast.success('Documents submitted securely for review.');
      setIdentityDocument(null);
      setBusinessDocument(null);
      setPan('');
      await load();
    } catch (error) {
      toast.error(axios.isAxiosError<{ message?: string }>(error) ? error.response?.data?.message || 'Could not submit your documents.' : 'Could not submit your documents.');
    } finally { setSubmitting(false); }
  };

  const accessStatus = status?.isBlocked ? 'Suspended' : statusLabel(status?.vendorApplicationStatus);
  const kycReady = status?.documentsStatus === 'verified' && status.vendorKycStatus === 'verified';
  const payoutReady = Boolean(status?.payoutReadiness && !status.payoutReadiness.payoutsBlocked);
  const needsAdminHelp = Boolean(status?.payoutReadiness?.actions.some((action) => /support|platform administrator|TripSangi/i.test(action.ownerAction)));
  const stages = [
    { title: 'Create owner account', detail: 'Your TripSangi owner account is active.', state: status ? 'Ready' : 'Action needed' },
    { title: 'Complete hotel KYC', detail: 'Submit identity and hotel business documents for review.', state: kycReady ? 'Ready' : status?.documentsStatus === 'pending' || status?.vendorKycStatus === 'pending' ? 'Under review' : 'Action needed' },
    { title: 'Set up payouts', detail: 'TripSangi support verifies the Razorpay Route linked account and settlement configuration.', state: payoutReady ? 'Ready' : needsAdminHelp ? 'Needs admin help' : 'Action needed' },
    { title: 'Ready to receive bookings', detail: 'Online checkout is enabled after Razorpay and TripSangi confirm payout readiness.', state: payoutReady ? 'Ready' : 'Blocked' },
  ];
  const rows = [
    { label: 'Documents', value: statusLabel(status?.documentsStatus), icon: <FileCheck2 className='h-5 w-5' /> },
    { label: 'KYC', value: statusLabel(status?.vendorKycStatus), icon: <ShieldCheck className='h-5 w-5' /> },
    { label: 'Bank', value: statusLabel(status?.vendorBankVerificationStatus), icon: <Landmark className='h-5 w-5' /> },
    { label: 'Razorpay account', value: statusLabel(status?.razorpayLinkedAccountStatus), icon: <Building2 className='h-5 w-5' /> },
    { label: 'Access', value: accessStatus, icon: status?.isBlocked ? <CircleDashed className='h-5 w-5' /> : <CheckCircle2 className='h-5 w-5' /> },
  ];
  const hasDocuments = status?.documentsStatus === 'pending' || status?.documentsStatus === 'verified';

  return <section className='mx-auto max-w-4xl space-y-5'>
    <header><p className='text-sm font-semibold capitalize text-blue-600'>{ownerKind} owner</p><h2 className='mt-1 text-2xl font-bold'>Verification & payouts</h2><p className='mt-2 max-w-3xl text-sm text-slate-600 dark:text-gray-300'>We review your business documents and complete payout onboarding before customer bookings can pay out to you.</p></header>

    <ol aria-label='Hotel owner setup progress' className='grid gap-3 sm:grid-cols-2'>
      {stages.map((stage, index) => <li key={stage.title} className='rounded-2xl border bg-white p-4 dark:bg-gray-900'>
        <p className='text-xs font-semibold uppercase tracking-wide text-slate-500'>Stage {index + 1} of 4 · {stage.state}</p>
        <h3 className='mt-1 font-semibold'>{stage.title}</h3>
        <p className='mt-1 text-sm text-slate-500'>{stage.detail}</p>
      </li>)}
    </ol>

    <div className='overflow-x-auto rounded-2xl border bg-white dark:bg-gray-900'>
      <table className='w-full min-w-[620px] text-left text-sm'><thead className='bg-slate-50 text-xs uppercase text-slate-500 dark:bg-gray-800'><tr>{['Documents', 'KYC', 'Bank', 'Razorpay account', 'Access'].map((label) => <th className='p-3' key={label}>{label}</th>)}</tr></thead>
        <tbody><tr className='divide-x dark:divide-gray-700'>{rows.map((row) => <td key={row.label} className='p-3 align-top'><span className='flex items-center gap-2 text-slate-500'>{row.icon}<span className='sr-only'>{row.label}: </span><span className='capitalize'>{row.value}</span></span></td>)}</tr></tbody>
      </table>
      {loading && <p className='border-t p-3 text-xs text-slate-500'>Refreshing verification status…</p>}
    </div>

    {status?.payoutReadiness?.payoutsBlocked && <aside className='space-y-3 rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100'>
      <div><h3 className='font-semibold'>Payouts and customer checkout are currently blocked</h3><p className='mt-1'>You can continue setting up your hotel and rooms. Customers cannot complete online bookings until each item below is cleared.</p></div>
      {status.payoutReadiness.actions.map((action, index) => <div key={`${action.message}-${index}`} className='rounded-xl bg-white/70 p-3 dark:bg-black/20'><p className='font-medium'>{action.message}</p><p className='mt-1'><strong>Your next step:</strong> {action.ownerAction}</p><p className='mt-1 text-xs'><strong>TripSangi support:</strong> {action.adminAction}</p></div>)}
      {!status.routeEnabled && <p className='rounded-xl border border-amber-300 p-3 font-medium'>TripSangi has not enabled Razorpay Route payouts yet. This requires platform administrator action.</p>}
    </aside>}
    {status?.payoutReadiness && !status.payoutReadiness.payoutsBlocked && <p className='rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-100'>Razorpay and TripSangi currently confirm your linked account and payout setup are active.</p>}

    {!hasDocuments && <form onSubmit={(event) => void submit(event)} className='space-y-4 rounded-2xl border bg-white p-5 dark:bg-gray-900'>
      <div><h3 className='font-semibold'>Submit your verification documents</h3><p className='mt-1 text-sm text-slate-500'>Upload a government identity document and proof of your {ownerKind === 'hotel' ? 'hotel business' : 'vehicle ownership/business'}, plus your PAN. Files are stored privately and encrypted.</p></div>
      <label className='block text-sm font-medium'>PAN<input required pattern='[A-Za-z]{5}[0-9]{4}[A-Za-z]' maxLength={10} value={pan} onChange={(event) => setPan(event.target.value.toUpperCase())} placeholder='ABCDE1234F' className='mt-1 w-full rounded-lg border bg-transparent px-3 py-2 uppercase sm:max-w-sm' /></label>
      <div className='grid gap-3 sm:grid-cols-2'>
        <label className='block text-sm font-medium'>Identity document<input required type='file' accept='.pdf,image/jpeg,image/png' onChange={(event) => setIdentityDocument(event.target.files?.[0] || null)} className='mt-1 block w-full text-xs' /><span className='text-xs text-slate-500'>PDF, JPG, PNG · up to 5 MB</span></label>
        <label className='block text-sm font-medium'>Business / ownership proof<input required type='file' accept='.pdf,image/jpeg,image/png' onChange={(event) => setBusinessDocument(event.target.files?.[0] || null)} className='mt-1 block w-full text-xs' /><span className='text-xs text-slate-500'>PDF, JPG, PNG · up to 5 MB</span></label>
      </div>
      <button disabled={submitting} className='rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50'>{submitting ? 'Submitting…' : 'Submit documents'}</button>
    </form>}

    {Boolean(status?.documents.length) && <div className='rounded-2xl border bg-white p-5 dark:bg-gray-900'><h3 className='font-semibold'>Submitted documents</h3><ul className='mt-3 space-y-2 text-sm'>{status?.documents.map((document) => <li key={document._id} className='flex justify-between gap-3'><span className='capitalize'>{document.documentType}: {document.originalName}</span><span className='text-slate-500'>{new Date(document.uploadedAt).toLocaleDateString()}</span></li>)}</ul>{status?.documentsStatus === 'rejected' && <p className='mt-3 text-sm text-rose-600'>The documents need an update. Submit corrected documents above.</p>}</div>}

    <aside className='space-y-2 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100'>
      <h3 className='font-semibold'>How can you receive your money?</h3>
      <p>A UPI ID can receive a payout only when the payout service is enabled and the recipient is verified. TripSangi currently uses Razorpay Route to split each booking, so your Razorpay linked account must be activated first. A QR-code image alone cannot be used as the automatic payout destination.</p>
      <p>To receive automatic booking splits, complete KYC and the bank/payout setup requested during Razorpay onboarding. If you only have a UPI ID, contact TripSangi support to confirm whether UPI payouts can be enabled for your account. Do not upload or share your UPI PIN or OTP.</p>
      <p className='text-xs'>Your bank verification and Razorpay account statuses are confirmed by the platform/provider after their checks; this page never asks you to enter bank credentials.</p>
    </aside>
  </section>;
}
