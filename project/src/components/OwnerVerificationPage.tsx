import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { Building2, CheckCircle2, CircleDashed, FileCheck2, Landmark, ShieldCheck } from 'lucide-react';
import { API_BASE } from '../config/api';

type DocumentInfo = { _id: string; documentType: 'identity' | 'business'; originalName: string; uploadedAt: string };
type PayoutAction = { message: string; ownerAction: string; adminAction: string };
type VerificationEvent = { stage: 'kyc' | 'bank' | 'razorpay'; action: string; status: string; reason?: string; createdAt: string };
type VerificationStatus = {
  vendorBusinessName?: string;
  vendorLegalName?: string;
  vendorBusinessAddress?: string;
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
  reviewNote?: string;
  linkedAccountReference?: string;
  kycStatus?: 'not_submitted' | 'pending' | 'approved' | 'rejected';
  bankVerification?: { status: string; accountNumberLast4: string; reviewNote: string } | null;
  razorpayOnboardingRequestedAt?: string | null;
  verificationEvents?: VerificationEvent[];
};

const statusLabels: Record<string, string> = {
  not_submitted: 'Not submitted', not_started: 'Not started', pending: 'Under review',
  verified: 'Approved', active: 'Active', activated: 'Active', rejected: 'Rejected',
  submitted: 'Submitted', under_review: 'Under review', needs_clarification: 'Needs attention',
  on_hold: 'On hold',
};
const statusLabel = (value?: string) => statusLabels[value || ''] || (value || 'Not started').replace(/_/g, ' ');

export default function OwnerVerificationPage({ ownerKind, page = 'summary' }: { ownerKind: 'hotel' | 'vehicle'; page?: string }) {
  const [status, setStatus] = useState<VerificationStatus | null>(null);
  const [identityDocument, setIdentityDocument] = useState<File | null>(null);
  const [businessDocument, setBusinessDocument] = useState<File | null>(null);
  const [pan, setPan] = useState('');
  const [legalName, setLegalName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [businessAddress, setBusinessAddress] = useState('');
  const [bankForm, setBankForm] = useState({ accountHolderName: '', accountNumber: '', confirmAccountNumber: '', ifscCode: '', bankName: '' });
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [bankSubmitting, setBankSubmitting] = useState(false);
  const [routeRequesting, setRouteRequesting] = useState(false);
  const token = localStorage.getItem('token');
  const load = useCallback(async () => {
    try {
      const response = await axios.get<VerificationStatus>(`${API_BASE}/api/marketplace-finance/compliance`, {
        headers: { Authorization: `Bearer ${token}` }, withCredentials: true,
      });
      setStatus(response.data);
      setLegalName(response.data.vendorLegalName || '');
      setBusinessName(response.data.vendorBusinessName || '');
      setBusinessAddress(response.data.vendorBusinessAddress || '');
    } catch {
      toast.error('Could not load your verification details.');
    } finally { setLoading(false); }
  }, [token]);

  useEffect(() => { void load(); }, [load]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!legalName.trim() || !businessName.trim() || !businessAddress.trim()) return toast.error('Enter your legal name, business name and business address.');
    if (!identityDocument || !businessDocument) return toast.error('Please attach both required documents.');
    const form = new FormData();
    form.append('pan', pan);
    form.append('legalName', legalName.trim());
    form.append('businessName', businessName.trim());
    form.append('businessAddress', businessAddress.trim());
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

  const previewDocument = async (document: DocumentInfo) => {
    try {
      const response = await axios.get(`${API_BASE}/api/marketplace-finance/compliance/documents/${document._id}`, {
        headers: { Authorization: `Bearer ${token}` }, withCredentials: true, responseType: 'blob',
      });
      const url = URL.createObjectURL(response.data);
      window.open(url, '_blank', 'noopener,noreferrer');
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch { toast.error('Could not open this document.'); }
  };

  const submitBank = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!kycApproved) return toast.error('Bank verification unlocks after KYC approval.');
    if (bankForm.accountNumber !== bankForm.confirmAccountNumber) return toast.error('Account numbers do not match.');
    setBankSubmitting(true);
    try {
      await axios.post(`${API_BASE}/api/marketplace-finance/bank-verification`, { accountHolderName: bankForm.accountHolderName, accountNumber: bankForm.accountNumber, ifscCode: bankForm.ifscCode, bankName: bankForm.bankName }, { headers: { Authorization: `Bearer ${token}` }, withCredentials: true });
      toast.success('Bank details submitted for admin review.');
      setBankForm({ accountHolderName: '', accountNumber: '', confirmAccountNumber: '', ifscCode: '', bankName: '' });
      await load();
    } catch (error) { toast.error(axios.isAxiosError<{ message?: string }>(error) ? error.response?.data?.message || 'Could not submit bank details.' : 'Could not submit bank details.'); }
    finally { setBankSubmitting(false); }
  };

  const requestRouteOnboarding = async () => {
    if (!kycApproved) return toast.error('Razorpay onboarding unlocks after KYC approval.');
    setRouteRequesting(true);
    try {
      const response = await axios.post<{ message: string }>(`${API_BASE}/api/marketplace-finance/razorpay-route/onboarding-request`, {}, { headers: { Authorization: `Bearer ${token}` }, withCredentials: true });
      toast.success(response.data.message);
      await load();
    } catch (error) { toast.error(axios.isAxiosError<{ message?: string }>(error) ? error.response?.data?.message || 'Could not request Razorpay onboarding.' : 'Could not request Razorpay onboarding.'); }
    finally { setRouteRequesting(false); }
  };

  const accessStatus = status?.isBlocked ? 'Suspended' : statusLabel(status?.vendorApplicationStatus);
  const kycReady = status?.documentsStatus === 'verified' && status.vendorKycStatus === 'verified';
  const payoutReady = Boolean(status?.payoutReadiness && !status.payoutReadiness.payoutsBlocked);
  const kycApproved = status?.kycStatus === 'approved' || status?.documentsStatus === 'verified';
  const needsAdminHelp = Boolean(status?.payoutReadiness?.actions.some((action) => /support|platform administrator|TripSangi/i.test(`${action.ownerAction} ${action.adminAction}`)) || status?.routeEnabled === false);
  const stages = [
    { title: 'Create owner account', detail: 'Your TripSangi owner account is active.', state: status ? 'Ready' : 'Action needed' },
    { title: 'Complete hotel KYC', detail: 'Submit identity and hotel business documents for review.', state: kycApproved ? 'Approved' : status?.documentsStatus === 'pending' || status?.vendorKycStatus === 'pending' ? 'Under review' : status?.documentsStatus === 'rejected' ? 'Rejected' : 'Action needed' },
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
  const pages = [{ id: 'summary', label: 'Overview' }, { id: 'kyc', label: 'KYC verification' }, { id: 'bank', label: 'Bank verification' }, { id: 'linked-account', label: 'Razorpay account' }];
  const currentPage = pages.some((item) => item.id === page) ? page : 'summary';
  const pageUrl = (id: string) => `/hotel-owner/dashboard/verification${id === 'summary' ? '' : `/${id}`}`;

  return <section className='mx-auto max-w-5xl space-y-5'>
    <header><p className='text-sm font-semibold capitalize text-blue-600'>{ownerKind} owner</p><h2 className='mt-1 text-2xl font-bold'>Verification & payouts</h2><p className='mt-2 max-w-3xl text-sm text-slate-600 dark:text-gray-300'>We review your business documents and complete payout onboarding before customer bookings can pay out to you.</p></header>

    <nav aria-label='Verification pages' className='flex gap-2 overflow-x-auto rounded-2xl bg-slate-100 p-2 dark:bg-gray-800'>{pages.map((item) => <Link key={item.id} to={pageUrl(item.id)} className={`shrink-0 rounded-xl px-4 py-2 text-sm font-semibold ${currentPage === item.id ? 'bg-white text-blue-700 shadow-sm dark:bg-gray-900 dark:text-blue-300' : 'text-slate-600 dark:text-gray-300'}`}>{item.label}</Link>)}</nav>

    {currentPage === 'summary' && <ol aria-label='Hotel owner setup progress' className='grid gap-3 sm:grid-cols-2'>
      {stages.map((stage, index) => <li key={stage.title} className='rounded-2xl border bg-white p-4 dark:bg-gray-900'>
        <p className='text-xs font-semibold uppercase tracking-wide text-slate-500'>Stage {index + 1} of 4 · {stage.state}</p>
        <h3 className='mt-1 font-semibold'>{stage.title}</h3>
        <p className='mt-1 text-sm text-slate-500'>{stage.detail}</p>
      </li>)}
    </ol>}

    {status?.verificationEvents?.length ? <section aria-label='Verification updates' className='space-y-2 rounded-2xl border bg-white p-4 dark:border-gray-700 dark:bg-gray-900'>
      <h3 className='font-semibold'>Recent verification updates</h3>
      {status.verificationEvents.slice(0, 5).map((event, index) => <div key={`${event.stage}-${event.action}-${event.createdAt}-${index}`} className='rounded-xl bg-slate-50 p-3 text-sm dark:bg-gray-800'>
        <div className='flex flex-wrap items-center justify-between gap-2'><strong className='capitalize'>{event.stage === 'kyc' && event.action === 'approved' ? 'KYC approved' : `${event.stage} ${event.status.replace(/_/g, ' ')}`}</strong><time className='text-xs text-slate-500'>{new Date(event.createdAt).toLocaleString()}</time></div>
        {event.stage === 'kyc' && event.action === 'approved' && <p className='mt-1 text-emerald-700'>KYC is approved. Bank verification and Razorpay onboarding are now unlocked.</p>}
        {event.reason && <p className='mt-1 text-slate-600 dark:text-gray-300'>{event.reason}</p>}
      </div>)}
    </section> : null}

    {currentPage === 'summary' && <div className='overflow-x-auto rounded-2xl border bg-white dark:bg-gray-900'>
      <table className='w-full min-w-[620px] text-left text-sm'><thead className='bg-slate-50 text-xs uppercase text-slate-500 dark:bg-gray-800'><tr>{['Documents', 'KYC', 'Bank', 'Razorpay account', 'Access'].map((label) => <th className='p-3' key={label}>{label}</th>)}</tr></thead>
        <tbody><tr className='divide-x dark:divide-gray-700'>{rows.map((row) => <td key={row.label} className='p-3 align-top'><span className='flex items-center gap-2 text-slate-500'>{row.icon}<span className='sr-only'>{row.label}: </span><span className='capitalize'>{row.value}</span></span></td>)}</tr></tbody>
      </table>
      {loading && <p className='border-t p-3 text-xs text-slate-500'>Refreshing verification status…</p>}
    </div>}

    {currentPage === 'summary' && <div className='grid gap-3 md:grid-cols-3'>{[
      { id: 'kyc', label: 'KYC verification', value: statusLabel(status?.documentsStatus), ready: kycReady },
      { id: 'bank', label: 'Bank verification', value: statusLabel(status?.vendorBankVerificationStatus), ready: status?.vendorBankVerificationStatus === 'verified' },
      { id: 'linked-account', label: 'Razorpay linked account', value: statusLabel(status?.razorpayLinkedAccountStatus), ready: payoutReady },
    ].map((item) => <Link key={item.id} to={pageUrl(item.id)} className='rounded-2xl border bg-white p-4 shadow-sm dark:border-gray-700 dark:bg-gray-900'><p className='text-sm font-semibold'>{item.label}</p><p className={`mt-2 font-bold ${item.ready ? 'text-emerald-700' : 'text-amber-700'}`}>{item.value}</p><span className='mt-3 inline-block text-sm font-semibold text-blue-700'>Manage →</span></Link>)}</div>}

    {currentPage === 'summary' && status?.payoutReadiness?.payoutsBlocked && <aside className='space-y-3 rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100'>
      <div><h3 className='font-semibold'>Payouts and customer checkout are currently blocked</h3><p className='mt-1'>You can continue setting up your hotel and rooms. Customers cannot complete online bookings until each item below is cleared.</p></div>
      {status.payoutReadiness.actions.map((action, index) => <div key={`${action.message}-${index}`} className='rounded-xl bg-white/70 p-3 dark:bg-black/20'><p className='font-medium'>{action.message}</p><p className='mt-1'><strong>Your next step:</strong> {action.ownerAction}</p><p className='mt-1 text-xs'><strong>TripSangi support:</strong> {action.adminAction}</p></div>)}
      {!status.routeEnabled && <p className='rounded-xl border border-amber-300 p-3 font-medium'>TripSangi has not enabled Razorpay Route payouts yet. This requires platform administrator action.</p>}
    </aside>}
    {currentPage === 'summary' && status?.payoutReadiness && !status.payoutReadiness.payoutsBlocked && <p className='rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-100'>Razorpay and TripSangi currently confirm your linked account and payout setup are active.</p>}

    {currentPage === 'kyc' && <><h3 className='text-lg font-bold'>KYC verification</h3><div className='grid gap-2 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-3 dark:bg-gray-800'><p>Legal name: {status?.vendorLegalName || 'Not provided'}</p><p>Business: {status?.vendorBusinessName || 'Not provided'}</p><p>Business address: {status?.vendorBusinessAddress || 'Not provided'}</p></div>{status?.reviewNote && <p className='rounded-xl bg-rose-50 p-4 text-sm text-rose-800'>Review feedback: {status.reviewNote}</p>}{!hasDocuments && <form onSubmit={(event) => void submit(event)} className='space-y-4 rounded-2xl border bg-white p-5 dark:bg-gray-900'>
      <div><h3 className='font-semibold'>Submit your verification documents</h3><p className='mt-1 text-sm text-slate-500'>Upload a government identity document and proof of your {ownerKind === 'hotel' ? 'hotel business' : 'vehicle ownership/business'}, plus your PAN. Files are stored privately and encrypted.</p></div>
      <div className='grid gap-3 sm:grid-cols-2'><label className='block text-sm font-medium'>Legal name<input required maxLength={180} value={legalName} onChange={(event) => setLegalName(event.target.value)} className='mt-1 w-full rounded-lg border bg-transparent px-3 py-2' /></label><label className='block text-sm font-medium'>Business name<input required maxLength={180} value={businessName} onChange={(event) => setBusinessName(event.target.value)} className='mt-1 w-full rounded-lg border bg-transparent px-3 py-2' /></label><label className='block text-sm font-medium sm:col-span-2'>Business address<textarea required maxLength={500} value={businessAddress} onChange={(event) => setBusinessAddress(event.target.value)} className='mt-1 w-full rounded-lg border bg-transparent px-3 py-2' /></label></div>
      <label className='block text-sm font-medium'>PAN<input required pattern='[A-Za-z]{5}[0-9]{4}[A-Za-z]' maxLength={10} value={pan} onChange={(event) => setPan(event.target.value.toUpperCase())} placeholder='ABCDE1234F' className='mt-1 w-full rounded-lg border bg-transparent px-3 py-2 uppercase sm:max-w-sm' /></label>
      <div className='grid gap-3 sm:grid-cols-2'>
        <label className='block text-sm font-medium'>Identity document<input required type='file' accept='.pdf,image/jpeg,image/png' onChange={(event) => setIdentityDocument(event.target.files?.[0] || null)} className='mt-1 block w-full text-xs' /><span className='text-xs text-slate-500'>PDF, JPG, PNG · up to 5 MB</span></label>
        <label className='block text-sm font-medium'>Business / ownership proof<input required type='file' accept='.pdf,image/jpeg,image/png' onChange={(event) => setBusinessDocument(event.target.files?.[0] || null)} className='mt-1 block w-full text-xs' /><span className='text-xs text-slate-500'>PDF, JPG, PNG · up to 5 MB</span></label>
      </div>
      <button disabled={submitting} className='rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50'>{submitting ? 'Submitting…' : 'Submit documents'}</button>
    </form>}

    {Boolean(status?.documents.length) && <div className='rounded-2xl border bg-white p-5 dark:bg-gray-900'><h3 className='font-semibold'>Submitted documents</h3><ul className='mt-3 space-y-2 text-sm'>{status?.documents.map((document) => <li key={document._id} className='flex justify-between gap-3'><span className='capitalize'>{document.documentType}: {document.originalName}</span><button type='button' onClick={() => void previewDocument(document)} className='text-blue-700 underline'>Preview</button><span className='text-slate-500'>{new Date(document.uploadedAt).toLocaleDateString()}</span></li>)}</ul>{status?.documentsStatus === 'rejected' && <p className='mt-3 text-sm text-rose-600'>The documents need an update. Submit corrected documents above.</p>}</div>}</>}

    {currentPage === 'bank' && !kycApproved && <section className='rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900'><h3 className='font-bold'>Bank Verification is locked</h3><p className='mt-1'>Submit KYC and wait for an administrator to approve it before adding bank details.</p><Link to={pageUrl('kyc')} className='mt-3 inline-block underline'>Go to KYC verification</Link></section>}
    {currentPage === 'bank' && kycApproved && <section className='space-y-4 rounded-2xl border bg-white p-5 dark:border-gray-700 dark:bg-gray-900'><h3 className='text-lg font-bold'>Bank account verification</h3><p className='text-sm text-slate-600 dark:text-gray-300'>Account numbers are encrypted before storage. An administrator reviews the submission; submitting it does not mark it verified.</p><div className='rounded-xl bg-slate-50 p-4 text-sm dark:bg-gray-800'><strong className='capitalize'>Status: {statusLabel(status?.bankVerification?.status || status?.vendorBankVerificationStatus)}</strong>{status?.bankVerification?.accountNumberLast4 && <span className='ml-2'>Account ending {status.bankVerification.accountNumberLast4}</span>}{status?.bankVerification?.reviewNote && <p className='mt-1 text-rose-700'>{status.bankVerification.reviewNote}</p>}</div>{status?.bankVerification?.status !== 'pending' && status?.bankVerification?.status !== 'verified' && <form onSubmit={(event)=>void submitBank(event)} className='grid gap-3 sm:grid-cols-2'><label className='text-sm'>Account holder name<input required maxLength={180} value={bankForm.accountHolderName} onChange={e=>setBankForm({...bankForm,accountHolderName:e.target.value})} className='mt-1 w-full rounded-lg border bg-transparent p-2' /></label><label className='text-sm'>Bank name<input required maxLength={120} value={bankForm.bankName} onChange={e=>setBankForm({...bankForm,bankName:e.target.value})} className='mt-1 w-full rounded-lg border bg-transparent p-2' /></label><label className='text-sm'>Account number<input required inputMode='numeric' autoComplete='off' value={bankForm.accountNumber} onChange={e=>setBankForm({...bankForm,accountNumber:e.target.value})} className='mt-1 w-full rounded-lg border bg-transparent p-2' /></label><label className='text-sm'>Confirm account number<input required inputMode='numeric' autoComplete='off' value={bankForm.confirmAccountNumber} onChange={e=>setBankForm({...bankForm,confirmAccountNumber:e.target.value})} className='mt-1 w-full rounded-lg border bg-transparent p-2' /></label><label className='text-sm sm:col-span-2'>IFSC code<input required maxLength={11} value={bankForm.ifscCode} onChange={e=>setBankForm({...bankForm,ifscCode:e.target.value.toUpperCase()})} className='mt-1 w-full rounded-lg border bg-transparent p-2 sm:max-w-sm' /></label><button disabled={bankSubmitting} className='rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white disabled:opacity-50 sm:col-span-2'>{bankSubmitting?'Submitting…':'Submit bank details for review'}</button></form>}</section>}

    {currentPage === 'linked-account' && !kycApproved && <section className='rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900'><h3 className='font-bold'>Razorpay onboarding is locked</h3><p className='mt-1'>Submit KYC and wait for an administrator to approve it first.</p><Link to={pageUrl('kyc')} className='mt-3 inline-block underline'>Go to KYC verification</Link></section>}
    {currentPage === 'linked-account' && kycApproved && <section className='space-y-4 rounded-2xl border bg-white p-5 dark:border-gray-700 dark:bg-gray-900'><h3 className='text-lg font-bold'>Razorpay Route linked account</h3><div className='grid gap-3 sm:grid-cols-2'><p className='rounded-xl bg-slate-50 p-4 text-sm dark:bg-gray-800'>Account status<strong className='block capitalize'>{statusLabel(status?.razorpayLinkedAccountStatus)}</strong></p><p className='rounded-xl bg-slate-50 p-4 text-sm dark:bg-gray-800'>Settlement status<strong className='block capitalize'>{statusLabel(status?.vendorSettlementStatus)}</strong></p><p className='rounded-xl bg-slate-50 p-4 text-sm dark:bg-gray-800'>Account reference<strong className='block'>{status?.linkedAccountReference || 'Not linked'}</strong></p><p className='rounded-xl bg-slate-50 p-4 text-sm dark:bg-gray-800'>TripSangi Route<strong className='block'>{status?.routeEnabled ? 'Enabled' : 'Needs platform setup'}</strong></p></div><p className='text-sm text-slate-600 dark:text-gray-300'>Onboarding requests go to the platform team. Creation and activation remain pending until Razorpay confirms the linked account and settlement configuration.</p>{!status?.linkedAccountReference && <button onClick={()=>void requestRouteOnboarding()} disabled={routeRequesting || !status?.routeEnabled || Boolean(status?.razorpayOnboardingRequestedAt)} className='rounded-xl bg-blue-600 px-4 py-2.5 font-semibold text-white disabled:opacity-50'>{routeRequesting?'Sending request…':status?.razorpayOnboardingRequestedAt?'Request sent':'Request Razorpay onboarding'}</button>}</section>}

    {currentPage === 'summary' && <aside className='space-y-2 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100'>
      <h3 className='font-semibold'>How can you receive your money?</h3>
      <p>A UPI ID can receive a payout only when the payout service is enabled and the recipient is verified. TripSangi currently uses Razorpay Route to split each booking, so your Razorpay linked account must be activated first. A QR-code image alone cannot be used as the automatic payout destination.</p>
      <p>To receive automatic booking splits, complete KYC and the bank/payout setup requested during Razorpay onboarding. If you only have a UPI ID, contact TripSangi support to confirm whether UPI payouts can be enabled for your account. Do not upload or share your UPI PIN or OTP.</p>
      <p className='text-xs'>Your bank verification and Razorpay account statuses are confirmed by the platform/provider after their checks; this page never asks you to enter bank credentials.</p>
    </aside>}
  </section>;
}
