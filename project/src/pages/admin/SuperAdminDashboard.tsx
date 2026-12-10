import { useEffect, useState, useCallback } from 'react';
import { Navigate } from 'react-router-dom';
import axios from 'axios';
import toast from 'react-hot-toast';
import {
  ShieldAlert,
  Users,
  Ticket,
  DollarSign,
  Plus,
  Trash2,
  Ban,
  CheckCircle,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { API_BASE } from '../../config/api';
import HotelOwnersSection from './HotelOwnersSection';

interface AdminUser {
  _id: string;
  name: string;
  email: string;
  role: 'user' | 'hotel_manager' | 'hotel_owner' | 'vehicle_owner' | 'admin' | 'superadmin';
  isBlocked?: boolean;
  serviceChargePercent?: number;
  permissions?: string[];
}

interface EligibleHotelVendor {
  _id: string;
  name: string;
  email: string;
}

interface HotelOwnerRecord {
  _id: string; name: string; email: string; role?: 'hotel_owner' | 'vehicle_owner'; vendorBusinessName?: string; vendorApplicationStatus?: string;
  vendorKycStatus?: string; vendorBankVerificationStatus?: string; razorpayLinkedAccountStatus?: string;
  vendorSettlementStatus?: string; isBlocked?: boolean; documentsStatus?: string;
  bankVerification?: { status: string; accountNumberLast4?: string; reviewNote?: string };
  documents?: Array<{ _id: string; documentType: string; originalName: string; contentType: string }>;
}

interface OwnerBankReviewDetails {
  status: string; accountHolderName: string; accountNumber: string; ifscCode: string; bankName: string; reviewNote?: string; updatedAt?: string;
}

interface OwnerVerificationEvent {
  stage: string; action: string; status: string; reason?: string; createdAt: string; actor?: { name?: string; email?: string };
}

interface ManagerAssignmentRecord {
  _id: string; assignmentStatus: 'active' | 'revoked'; assignedAt: string; revokedAt?: string; revokeReason?: string;
  managerId?: { name?: string; email?: string };
  hotelId?: { name?: string };
  ownerId?: { name?: string; email?: string };
}

interface CouponItem {
  _id: string;
  code: string;
  discountPercent?: number;
  discount?: number;
  expiresAt?: string;
}

interface PlatformHotel {
  _id: string;
  name: string;
  location: string;
  status?: string;
  admin?: { name?: string; email?: string };
  manager?: { name?: string; email?: string };
  owner?: { _id?: string; name?: string; email?: string; role?: string };
  owners?: Array<{ _id: string; name?: string; email?: string; role?: string } | string>;
}

interface ModerationReview {
  _id: string;
  rating: number;
  text: string;
  status: 'published' | 'hidden';
  hotel?: { name?: string };
  user?: { name?: string; email?: string };
}

interface AdminHotelOrder {
  _id: string;
  orderType?: string;
  user?: { name?: string };
  hotel?: { name?: string; admin?: { name?: string }; manager?: { name?: string } };
  admin?: { name?: string };
  roomName?: string;
  paymentMethod?: string;
  paymentStatus?: string;
  totalAmount?: number;
  totalAmountPaise?: number;
  totalPrice?: number;
  status?: string;
  refundAmountPaise?: number;
  refundStatus?: string;
}

export default function SuperAdminDashboard() {
  const { user, loading: authLoading } = useAuth();
  const [tab, setTab] = useState<'admins' | 'users' | 'coupons' | 'orders' | 'hotels' | 'reviews' | 'finance' | 'hotelOwners'>('admins');
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [allUsers, setAllUsers] = useState<AdminUser[]>([]);
  const [coupons, setCoupons] = useState<CouponItem[]>([]);
  const [orders, setOrders] = useState<AdminHotelOrder[]>([]);
  const [hotels, setHotels] = useState<PlatformHotel[]>([]);
  const [eligibleHotelVendors, setEligibleHotelVendors] = useState<EligibleHotelVendor[]>([]);
  const [hotelOwners, setHotelOwners] = useState<HotelOwnerRecord[]>([]);
  const [managerAssignments, setManagerAssignments] = useState<ManagerAssignmentRecord[]>([]);
  const [ownerManagerLoading, setOwnerManagerLoading] = useState(false);
  const [ownerManagerError, setOwnerManagerError] = useState('');
  const [reviews, setReviews] = useState<ModerationReview[]>([]);
  const [finance, setFinance] = useState<{ totals: Record<string, number>; entries: Array<{ _id: string; entryType: string; bookingId: string; category: string; amountPaise: number; vendor?: { name?: string; email?: string; role?: string }; transferStatus?: string; settlementStatus?: string; createdAt: string }> }>({ totals: {}, entries: [] });
  const [commissionPercent, setCommissionPercent] = useState('');
  const [orderStats, setOrderStats] = useState({
    totalOrders: 0,
    totalAmount: 0,
    totalCommission: 0,
  });
  const [couponCode, setCouponCode] = useState('');
  const [couponDiscount, setCouponDiscount] = useState('10');
  const [routeAccountInputs, setRouteAccountInputs] = useState<Record<string, { accountId: string; productId: string }>>({});
  const [hotelOwnersDraft, setHotelOwnersDraft] = useState<Record<string, string[]>>({});

  const getHeaders = () => ({
    headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
    withCredentials: true,
  });

  const loadOwnerManagerData = useCallback(async () => {
    setOwnerManagerLoading(true);
    const [ownersResult, assignmentsResult] = await Promise.allSettled([
      axios.get<HotelOwnerRecord[]>(`${API_BASE}/api/superadmin/hotel-owners`, getHeaders()),
      axios.get<ManagerAssignmentRecord[]>(`${API_BASE}/api/superadmin/hotel-manager-assignments`, getHeaders()),
    ]);
    const errors: string[] = [];
    if (ownersResult.status === 'fulfilled' && Array.isArray(ownersResult.value.data)) {
      setHotelOwners(ownersResult.value.data);
    } else {
      setHotelOwners([]);
      errors.push(ownersResult.status === 'rejected' && axios.isAxiosError<{ message?: string }>(ownersResult.reason)
        ? ownersResult.reason.response?.data?.message || `Owner list request failed (${ownersResult.reason.response?.status || 'network error'}).`
        : 'Owner list returned an unexpected response.');
    }
    if (assignmentsResult.status === 'fulfilled' && Array.isArray(assignmentsResult.value.data)) {
      setManagerAssignments(assignmentsResult.value.data);
    } else {
      setManagerAssignments([]);
      errors.push(assignmentsResult.status === 'rejected' && axios.isAxiosError<{ message?: string }>(assignmentsResult.reason)
        ? assignmentsResult.reason.response?.data?.message || `Manager assignment request failed (${assignmentsResult.reason.response?.status || 'network error'}).`
        : 'Manager assignment request returned an unexpected response.');
    }
    setOwnerManagerError(errors.join(' '));
    setOwnerManagerLoading(false);
  }, []);

  const loadData = useCallback(async () => {
    try {
      const [adminsRes, usersRes, couponsRes, statsRes, ordersRes, hotelsRes, reviewsRes, commissionRes, financeRes, hotelVendorsRes] = await Promise.all([
        axios.get(`${API_BASE}/api/superadmin/admins`, getHeaders()),
        axios.get(`${API_BASE}/api/superadmin/users`, getHeaders()),
        axios.get(`${API_BASE}/api/superadmin/coupons`, getHeaders()),
        axios.get(`${API_BASE}/api/superadmin/orders/stats`, getHeaders()),
        axios.get(`${API_BASE}/api/superadmin/orders`, getHeaders()),
        axios.get(`${API_BASE}/api/superadmin/hotels`, getHeaders()),
        axios.get(`${API_BASE}/api/superadmin/hotel-reviews`, getHeaders()),
        axios.get(`${API_BASE}/api/superadmin/hotel-commission`, getHeaders()),
        axios.get(`${API_BASE}/api/marketplace-finance/superadmin`, getHeaders()),
        axios.get(`${API_BASE}/api/superadmin/hotel-vendors`, getHeaders()),
      ]);
      setAdmins(adminsRes.data || []);
      setAllUsers(usersRes.data || []);
      setCoupons(couponsRes.data || []);
      setOrderStats(statsRes.data || { totalOrders: 0, totalAmount: 0, totalCommission: 0 });
      setOrders(ordersRes.data || []);
      setHotels(Array.isArray(hotelsRes.data) ? hotelsRes.data : []);
      setEligibleHotelVendors(Array.isArray(hotelVendorsRes.data) ? hotelVendorsRes.data : []);
      setReviews(Array.isArray(reviewsRes.data) ? reviewsRes.data : []);
      setFinance(financeRes.data || { totals: {}, entries: [] });
      const defaultCommission = Array.isArray(commissionRes.data)
        ? commissionRes.data.find((setting: { key?: string }) => setting.key === 'default')
        : null;
      setCommissionPercent(defaultCommission ? String(defaultCommission.commissionPercent) : '15');
    } catch {
      toast.error('Failed to load Super Admin data');
    }
  }, []);

  useEffect(() => {
    if (user?.role === 'superadmin') {
      void loadData();
      void loadOwnerManagerData();
    }
  }, [user, loadData, loadOwnerManagerData]);

  if (authLoading) {
    return (
      <div className='flex items-center justify-center min-h-screen bg-white dark:bg-gray-900'>
        <div className='animate-spin rounded-full h-12 w-12 border-b-2 border-purple-600' />
      </div>
    );
  }

  if (!user || user.role !== 'superadmin') {
    return <Navigate to='/login' replace />;
  }

  const toggleBlockAdmin = async (admin: AdminUser) => {
    try {
      await axios.put(
        `${API_BASE}/api/superadmin/admins/${admin._id}/status`,
        { isBlocked: !admin.isBlocked },
        getHeaders(),
      );
      toast.success(admin.isBlocked ? 'Admin unblocked' : 'Admin blocked');
      loadData();
    } catch {
      toast.error('Failed to update admin status');
    }
  };

  const updateUserRole = async (userId: string, role: string) => {
    try {
      await axios.put(
        `${API_BASE}/api/superadmin/users/${userId}/role`,
        { role },
        getHeaders(),
      );
      toast.success(`Role updated to ${role}`);
      loadData();
    } catch {
      toast.error('Failed to update role');
    }
  };

  const createCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponCode.trim()) return;
    try {
      await axios.post(
        `${API_BASE}/api/superadmin/coupons`,
        { code: couponCode.trim().toUpperCase(), discountPercent: Number(couponDiscount) || 10 },
        getHeaders(),
      );
      setCouponCode('');
      toast.success('Coupon created');
      loadData();
    } catch {
      toast.error('Failed to create coupon');
    }
  };

  const deleteCoupon = async (id: string) => {
    try {
      await axios.delete(`${API_BASE}/api/superadmin/coupons/${id}`, getHeaders());
      toast.success('Coupon deleted');
      loadData();
    } catch {
      toast.error('Failed to delete coupon');
    }
  };

  const updateHotelStatus = async (hotel: PlatformHotel, status: 'approved' | 'rejected' | 'suspended') => {
    try {
      await axios.patch(`${API_BASE}/api/superadmin/hotels/${hotel._id}/status`, { status }, getHeaders());
      toast.success(`Hotel ${status}`);
      await loadData();
    } catch {
      toast.error('Could not update hotel status');
    }
  };

  const assignHotelVendor = async (hotel: PlatformHotel, vendorId: string) => {
    try {
      await axios.patch(
        `${API_BASE}/api/superadmin/hotels/${hotel._id}/vendor`,
        { vendorId: vendorId || null },
        getHeaders(),
      );
      toast.success(vendorId ? 'Hotel marketplace vendor assigned' : 'Hotel marketplace vendor removed');
      await loadData();
    } catch (error) {
      const message = axios.isAxiosError<{ message?: string }>(error)
        ? error.response?.data?.message
        : undefined;
      toast.error(message || 'Could not assign hotel marketplace vendor');
    }
  };

  const saveHotelOwners = async (hotel: PlatformHotel) => {
    const ownerIds = hotelOwnersDraft[hotel._id] || [
      ...(hotel.owner?._id ? [hotel.owner._id] : []),
      ...(hotel.owners || []).map((owner) => typeof owner === 'string' ? owner : owner._id),
    ];
    try {
      await axios.patch(`${API_BASE}/api/superadmin/hotels/${hotel._id}/owners`, { ownerIds: [...new Set(ownerIds)] }, getHeaders());
      toast.success('Hotel owners updated.');
      await loadData();
    } catch (error) {
      toast.error(axios.isAxiosError<{ message?: string }>(error) ? error.response?.data?.message || 'Could not update hotel owners.' : 'Could not update hotel owners.');
    }
  };

  const setOwnerBlocked = async (owner: HotelOwnerRecord) => {
    try {
      await axios.patch(`${API_BASE}/api/superadmin/hotel-owners/${owner._id}/status`, { isBlocked: !owner.isBlocked }, getHeaders());
      toast.success(owner.isBlocked ? 'Hotel owner access restored.' : 'Hotel owner suspended.');
      loadData();
      void loadOwnerManagerData();
    } catch {
      toast.error('Could not update hotel owner status.');
    }
  };

  const revokeManagerAssignment = async (assignment: ManagerAssignmentRecord) => {
    if (!window.confirm('Revoke this active manager assignment?')) return;
    try {
      await axios.patch(`${API_BASE}/api/superadmin/hotel-manager-assignments/${assignment._id}/revoke`, {}, getHeaders());
      toast.success('Manager assignment revoked.');
      loadData();
      void loadOwnerManagerData();
    } catch {
      toast.error('Could not revoke this assignment.');
    }
  };

  const reviewOwnerDocuments = async (owner: HotelOwnerRecord, status: 'verified' | 'rejected' | 'pending') => {
    const note = window.prompt(status === 'rejected' ? 'Required rejection reason:' : 'Optional compliance review note:', '');
    if (note === null) return;
    if (status === 'rejected' && !note.trim()) return toast.error('A rejection reason is required.');
    try {
      await axios.patch(`${API_BASE}/api/superadmin/hotel-owners/${owner._id}/compliance`, { status, note }, getHeaders());
      toast.success(`Owner documents marked ${status}.`);
      loadData();
      void loadOwnerManagerData();
    } catch (error) {
      toast.error(axios.isAxiosError<{ message?: string }>(error) ? error.response?.data?.message || 'Could not update compliance review.' : 'Could not update compliance review.');
    }
  };

  const reviewOwnerBank = async (owner: HotelOwnerRecord, status: 'verified' | 'rejected') => {
    const note = window.prompt(status === 'verified' ? 'Describe the bank verification check completed:' : 'Required rejection reason:', '');
    if (note === null) return;
    if (!note.trim()) return toast.error('A review note is required.');
    try {
      await axios.patch(`${API_BASE}/api/superadmin/hotel-owners/${owner._id}/bank-verification`, { status, note }, getHeaders());
      toast.success(`Bank verification ${status}.`);
      await loadOwnerManagerData();
    } catch (error) {
      toast.error(axios.isAxiosError<{ message?: string }>(error) ? error.response?.data?.message || 'Could not update bank verification.' : 'Could not update bank verification.');
    }
  };

  const loadOwnerBankDetails = async (owner: HotelOwnerRecord) => {
    try {
      const response = await axios.get<OwnerBankReviewDetails>(`${API_BASE}/api/superadmin/hotel-owners/${owner._id}/bank-verification/details`, getHeaders());
      return response.data;
    } catch (error) {
      toast.error(axios.isAxiosError<{ message?: string }>(error) ? error.response?.data?.message || 'Could not load protected bank details.' : 'Could not load protected bank details.');
      throw error;
    }
  };

  const loadOwnerVerificationHistory = async (owner: HotelOwnerRecord) => {
    try {
      const response = await axios.get<OwnerVerificationEvent[]>(`${API_BASE}/api/superadmin/hotel-owners/${owner._id}/verification-events`, getHeaders());
      return response.data;
    } catch (error) {
      toast.error(axios.isAxiosError<{ message?: string }>(error) ? error.response?.data?.message || 'Could not load verification history.' : 'Could not load verification history.');
      throw error;
    }
  };

  const verifyOwnerRouteAccount = async (owner: HotelOwnerRecord) => {
    const input = routeAccountInputs[owner._id] || { accountId: '', productId: '' };
    try {
      const response = await axios.post<{ message: string }>(`${API_BASE}/api/superadmin/hotel-owners/${owner._id}/razorpay-route-account`, input, getHeaders());
      toast.success(response.data.message);
      await loadData();
      void loadOwnerManagerData();
    } catch (error) {
      toast.error(axios.isAxiosError<{ message?: string }>(error) ? error.response?.data?.message || 'Razorpay could not confirm this linked account.' : 'Razorpay could not confirm this linked account.');
    }
  };

  const changeRouteAccountInput = (ownerId: string, field: 'accountId' | 'productId', value: string) => {
    setRouteAccountInputs((current) => ({
      ...current,
      [ownerId]: { ...(current[ownerId] || { accountId: '', productId: '' }), [field]: value },
    }));
  };

  const downloadOwnerDocument = async (owner: HotelOwnerRecord, document: NonNullable<HotelOwnerRecord['documents']>[number]) => {
    try {
      const response = await axios.get(`${API_BASE}/api/superadmin/hotel-owners/${owner._id}/documents/${document._id}`, { ...getHeaders(), responseType: 'blob' });
      const url = URL.createObjectURL(response.data);
      const link = window.document.createElement('a');
      link.href = url;
      link.download = document.originalName;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      toast.error('Could not retrieve the protected owner document.');
    }
  };

  const refundHotelBooking = async (order: AdminHotelOrder) => {
    const total = Number(order.totalAmountPaise) || Math.round(Number(order.totalPrice || 0) * 100);
    const answer = window.prompt(`Refund amount in rupees (remaining maximum ₹${(total - Number(order.refundAmountPaise || 0)) / 100}):`, String((total - Number(order.refundAmountPaise || 0)) / 100));
    if (answer === null) return;
    const amountPaise = Math.round(Number(answer) * 100);
    if (!Number.isSafeInteger(amountPaise) || amountPaise < 100) return toast.error('Enter a valid refund amount of at least ₹1.');
    try {
      await axios.post(`${API_BASE}/api/superadmin/hotel-orders/${String(order._id)}/refund`, { amountPaise }, getHeaders());
      toast.success('Refund submitted to Razorpay. Its final status will update from the payment response/webhook.');
      loadData();
    } catch (error) {
      toast.error(axios.isAxiosError<{ message?: string }>(error) ? error.response?.data?.message || 'Could not submit refund.' : 'Could not submit refund.');
    }
  };

  const moderateReview = async (review: ModerationReview, status: 'published' | 'hidden') => {
    try {
      await axios.patch(
        `${API_BASE}/api/superadmin/hotel-reviews/${review._id}/moderation`,
        { status },
        getHeaders(),
      );
      toast.success(status === 'hidden' ? 'Review hidden' : 'Review restored');
      await loadData();
    } catch {
      toast.error('Could not update review moderation');
    }
  };

  const saveDefaultCommission = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      await axios.put(
        `${API_BASE}/api/superadmin/hotel-commission`,
        { commissionPercent: Number(commissionPercent) },
        getHeaders(),
      );
      toast.success('Default hotel commission updated');
      await loadData();
    } catch (error: unknown) {
      toast.error(axios.isAxiosError<{ message?: string }>(error)
        ? error.response?.data?.message || 'Could not update commission'
        : 'Could not update commission');
    }
  };

  return (
    <div className='min-h-screen bg-gray-50 dark:bg-gray-900 py-8 px-4'>
      <div className='max-w-7xl mx-auto space-y-6'>
        <div className='bg-gradient-to-r from-purple-700 to-indigo-700 rounded-2xl p-6 text-white shadow-lg flex flex-col md:flex-row md:items-center md:justify-between gap-4'>
          <div>
            <div className='flex items-center gap-2 text-purple-200 text-xs font-bold uppercase'>
              <ShieldAlert className='h-4 w-4' />
              <span>Super Admin Control Center</span>
            </div>
          <h1 className='mt-1 text-2xl font-extrabold sm:text-3xl'>Platform Governance</h1>
            <p className='text-purple-100 text-sm mt-1'>
              Manage admins, user roles, platform coupons, and revenue commissions.
            </p>
          </div>
          <div className='grid grid-cols-1 gap-3 text-center sm:grid-cols-3'>
            <div className='bg-white/15 rounded-xl px-4 py-2'>
              <p className='text-xs text-purple-100'>Orders</p>
              <p className='text-xl font-bold'>{orderStats.totalOrders}</p>
            </div>
            <div className='bg-white/15 rounded-xl px-4 py-2'>
              <p className='text-xs text-purple-100'>Volume</p>
              <p className='text-xl font-bold'>₹{orderStats.totalAmount}</p>
            </div>
            <div className='bg-white/15 rounded-xl px-4 py-2'>
              <p className='text-xs text-purple-100'>Commission</p>
              <p className='text-xl font-bold'>₹{orderStats.totalCommission}</p>
            </div>
          </div>
        </div>

        <div className='flex flex-wrap gap-2'>
          <button
            onClick={() => setTab('admins')}
            className={`px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 ${
              tab === 'admins'
                ? 'bg-purple-600 text-white'
                : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700'
            }`}
          >
            <DollarSign className='h-4 w-4' /> Admins ({admins.length})
          </button>
          <button
            onClick={() => setTab('users')}
            className={`px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 ${
              tab === 'users'
                ? 'bg-purple-600 text-white'
                : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700'
            }`}
          >
            <Users className='h-4 w-4' /> All Users & Roles ({allUsers.length})
          </button>
          <button
            onClick={() => setTab('coupons')}
            className={`px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 ${
              tab === 'coupons'
                ? 'bg-purple-600 text-white'
                : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700'
            }`}
          >
            <Ticket className='h-4 w-4' /> Coupons ({coupons.length})
          </button>
          <button
            onClick={() => setTab('orders')}
            className={`px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 ${
              tab === 'orders'
                ? 'bg-purple-600 text-white'
                : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700'
            }`}
          >
            <DollarSign className='h-4 w-4' /> Orders & Payments ({orders.length})
          </button>
          <button onClick={() => setTab('finance')} className={`px-4 py-2 rounded-xl text-sm font-semibold ${tab === 'finance' ? 'bg-purple-600 text-white' : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700'}`}>
            Marketplace Finance ({finance.entries.length})
          </button>
          <button onClick={() => setTab('hotelOwners')} className={`px-4 py-2 rounded-xl text-sm font-semibold ${tab === 'hotelOwners' ? 'bg-purple-600 text-white' : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700'}`}>
            Hotel Owners & Managers ({hotelOwners.length} / {managerAssignments.length})
          </button>
          <button
            onClick={() => setTab('hotels')}
            className={`px-4 py-2 rounded-xl text-sm font-semibold ${tab === 'hotels' ? 'bg-purple-600 text-white' : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700'}`}
          >
            Hotels ({hotels.length})
          </button>
          <button
            onClick={() => setTab('reviews')}
            className={`px-4 py-2 rounded-xl text-sm font-semibold ${tab === 'reviews' ? 'bg-purple-600 text-white' : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700'}`}
          >
            Reviews ({reviews.length})
          </button>
        </div>

        {tab === 'admins' && (
          <div className='bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-x-auto'>
            <table className='w-full text-left text-sm'>
              <thead className='bg-gray-50 dark:bg-gray-900/50 text-xs uppercase text-gray-500'>
                <tr>
                  <th className='p-4'>Name</th>
                  <th className='p-4'>Email</th>
                  <th className='p-4'>Status / refund</th>
                  <th className='p-4'>Action</th>
                  <th className='p-4'>Action</th>
                </tr>
              </thead>
              <tbody className='divide-y divide-gray-200 dark:divide-gray-700'>
                {admins.map((a) => (
                  <tr key={a._id}>
                    <td className='p-4 font-semibold text-gray-900 dark:text-white'>{a.name}</td>
                    <td className='p-4 text-gray-600 dark:text-gray-300'>{a.email}</td>
                    <td className='p-4'>
                      {a.isBlocked ? (
                        <span className='text-red-600 font-semibold'>Blocked</span>
                      ) : (
                        <span className='text-green-600 font-semibold'>Active</span>
                      )}
                    </td>
                    <td className='p-4'>
                      <button
                        onClick={() => toggleBlockAdmin(a)}
                        className={`inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-semibold ${
                          a.isBlocked ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {a.isBlocked ? <CheckCircle className='h-3.5 w-3.5' /> : <Ban className='h-3.5 w-3.5' />}
                        {a.isBlocked ? 'Unblock' : 'Block'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'users' && (
          <div className='bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-x-auto'>
            <table className='w-full text-left text-sm'>
              <thead className='bg-gray-50 dark:bg-gray-900/50 text-xs uppercase text-gray-500'>
                <tr>
                  <th className='p-4'>Name</th>
                  <th className='p-4'>Email</th>
                  <th className='p-4'>Role</th>
                </tr>
              </thead>
              <tbody className='divide-y divide-gray-200 dark:divide-gray-700'>
                {allUsers.map((u) => (
                  <tr key={u._id}>
                    <td className='p-4 font-semibold text-gray-900 dark:text-white'>{u.name}</td>
                    <td className='p-4 text-gray-600 dark:text-gray-300'>{u.email}</td>
                    <td className='p-4'>
                      <select
                        value={u.role}
                        onChange={(e) => updateUserRole(u._id, e.target.value)}
                        className='px-2 py-1 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-xs'
                      >
                        <option value='user'>User</option>
                        {['hotel_manager', 'hotel_owner'].includes(u.role) && <option value={u.role} disabled>{u.role === 'hotel_owner' ? 'Hotel Owner' : 'Hotel Manager'} · managed by owner workflow</option>}
                        <option value='vehicle_owner'>Vehicle Owner</option>
                        <option value='admin'>Admin</option>
                        <option value='superadmin'>Super Admin</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'coupons' && (
          <div className='space-y-4'>
            <form onSubmit={saveDefaultCommission} className='flex flex-wrap items-center gap-3 rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800'>
              <label htmlFor='hotel-commission' className='text-sm font-semibold'>Default marketplace commission (%)</label>
              <input id='hotel-commission' type='number' min='0' max='100' step='0.1' value={commissionPercent} onChange={(event) => setCommissionPercent(event.target.value)} className='w-28 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-700' />
              <button type='submit' className='rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold text-white'>Save commission</button>
            </form>
            <form
              onSubmit={createCoupon}
              className='bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-200 dark:border-gray-700 flex flex-wrap gap-3 items-center'
            >
              <input
                type='text'
                placeholder='Coupon Code (e.g. TRIP20)'
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value)}
                className='px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm'
              />
              <input
                type='number'
                placeholder='Discount %'
                value={couponDiscount}
                onChange={(e) => setCouponDiscount(e.target.value)}
                className='w-28 px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm'
              />
              <button
                type='submit'
                className='inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold'
              >
                <Plus className='h-4 w-4' /> Create Coupon
              </button>
            </form>

            <div className='grid sm:grid-cols-2 lg:grid-cols-3 gap-4'>
              {coupons.map((c) => (
                <div
                  key={c._id}
                  className='bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-200 dark:border-gray-700 flex items-center justify-between'
                >
                  <div>
                    <p className='font-mono font-bold text-lg text-purple-600 dark:text-purple-400'>
                      {c.code}
                    </p>
                    <p className='text-xs text-gray-500'>
                      {c.discountPercent ?? c.discount ?? 10}% off
                    </p>
                  </div>
                  <button
                    onClick={() => deleteCoupon(c._id)}
                    className='p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg'
                  >
                    <Trash2 className='h-4 w-4' />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'orders' && (
          <div className='bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-x-auto'>
            <table className='w-full text-left text-sm'>
              <thead className='bg-gray-50 dark:bg-gray-900/50 text-xs uppercase text-gray-500'>
                <tr>
                  <th className='p-4'>Customer</th>
                  <th className='p-4'>Hotel & Room</th>
                  <th className='p-4'>Hotel Admin / Manager</th>
                  <th className='p-4'>Payment</th>
                  <th className='p-4'>Amount</th>
                  <th className='p-4'>Status</th>
                </tr>
              </thead>
              <tbody className='divide-y divide-gray-200 dark:divide-gray-700'>
                {orders.map((o) => (
                  <tr key={o._id}>
                    <td className='p-4 text-gray-900 dark:text-white font-medium'>
                      {o.user?.name || 'Guest'}
                    </td>
                    <td className='p-4 text-gray-600 dark:text-gray-300'>
                      {o.hotel?.name || o.orderType || 'Order'}
                      {o.roomName && <span className='block text-xs text-gray-400'>{o.roomName}</span>}
                    </td>
                    <td className='p-4 text-xs text-gray-600 dark:text-gray-300'>
                      {o.hotel?.admin?.name || o.hotel?.manager?.name || o.admin?.name || 'Platform'}
                    </td>
                    <td className='p-4 text-xs'>
                      <span className='uppercase font-semibold'>{o.paymentMethod || 'card'}</span>
                      <span
                        className={`ml-1.5 px-2 py-0.5 rounded-full font-bold ${
                          o.paymentStatus === 'paid'
                            ? 'bg-green-100 text-green-700'
                            : 'bg-yellow-100 text-yellow-700'
                        }`}
                      >
                        {o.paymentStatus || 'pending'}
                      </span>
                    </td>
                    <td className='p-4 font-bold text-gray-900 dark:text-white'>
                      ₹{o.totalAmount || o.totalPrice || 0}
                    </td>
                    <td className='p-4 capitalize'>{o.status}<span className='block text-xs text-gray-500'>{o.refundAmountPaise ? `Refunded ₹${(o.refundAmountPaise / 100).toLocaleString('en-IN')} · ${o.refundStatus || 'processed'}` : o.refundStatus || ''}</span></td>
                    <td className='p-4'>{o.orderType === 'hotel' && o.paymentStatus === 'paid' && <button onClick={() => void refundHotelBooking(o)} className='rounded-lg bg-amber-100 px-3 py-1.5 text-xs font-semibold text-amber-800'>Refund</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'finance' && (
          <section className='space-y-4'>
            <div className='grid grid-cols-2 gap-3 md:grid-cols-4'>
              {[
                ['Platform commission', finance.totals.platformCommissionPaise],
                ['Vendor earnings', finance.totals.vendorEarningsPaise],
                ['Gateway fees', finance.totals.gatewayFeesPaise],
                ['Gateway taxes', finance.totals.gatewayTaxesPaise],
                ['Pending transfers', finance.totals.pendingTransfersPaise],
                ['Settled', finance.totals.settledPaise],
                ['Successful transfers', finance.totals.successfulTransfersPaise],
                ['Failed transfers', finance.totals.failedTransfersPaise],
                ['Refunds', finance.totals.refundsPaise],
                ['Reversed transfers', finance.totals.reversedTransfersPaise],
              ].map(([label, amount]) => (
                <div key={String(label)} className='rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800'>
                  <p className='text-xs text-gray-500'>{label}</p>
                  <p className='mt-1 text-lg font-bold'>₹{(Number(amount || 0) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</p>
                </div>
              ))}
            </div>
            <div className='overflow-x-auto rounded-xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800'>
              <table className='w-full text-left text-sm'>
                <thead className='bg-gray-50 text-xs uppercase text-gray-500 dark:bg-gray-900/50'><tr><th className='p-3'>Time</th><th className='p-3'>Booking</th><th className='p-3'>Category</th><th className='p-3'>Vendor</th><th className='p-3'>Entry</th><th className='p-3'>Amount</th><th className='p-3'>Transfer / settlement</th></tr></thead>
                <tbody className='divide-y divide-gray-200 dark:divide-gray-700'>
                  {finance.entries.map((entry) => <tr key={entry._id}><td className='p-3'>{new Date(entry.createdAt).toLocaleString()}</td><td className='p-3 font-mono'>{entry.bookingId}</td><td className='p-3'>{entry.category}</td><td className='p-3'>{entry.vendor?.name || '—'}<span className='block text-xs text-gray-500'>{entry.vendor?.role || ''}</span></td><td className='p-3'>{entry.entryType}</td><td className='p-3'>₹{(entry.amountPaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td><td className='p-3'>{entry.transferStatus || '—'} / {entry.settlementStatus || '—'}</td></tr>)}
                  {finance.entries.length === 0 && <tr><td className='p-4 text-gray-500' colSpan={7}>No Route ledger entries yet.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {tab === 'hotelOwners' && <HotelOwnersSection
          owners={hotelOwners}
          assignments={managerAssignments}
          routeInputs={routeAccountInputs}
          loading={ownerManagerLoading}
          error={ownerManagerError}
          onRetry={() => void loadOwnerManagerData()}
          onOpenDocument={(owner, document) => void downloadOwnerDocument(owner, document)}
          onReviewDocuments={(owner, status) => void reviewOwnerDocuments(owner, status)}
          onReviewBank={(owner, status) => void reviewOwnerBank(owner, status)}
          onLoadBankDetails={loadOwnerBankDetails}
          onLoadHistory={loadOwnerVerificationHistory}
          onToggleOwner={(owner) => void setOwnerBlocked(owner)}
          onChangeRouteInput={changeRouteAccountInput}
          onVerifyRouteAccount={(owner) => void verifyOwnerRouteAccount(owner)}
          onRevokeAssignment={(assignment) => void revokeManagerAssignment(assignment)}
        />}

        {tab === 'hotels' && (
          <div className='overflow-x-auto rounded-xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800'>
            <table className='w-full text-left text-sm'>
              <thead className='bg-gray-50 text-xs uppercase text-gray-500 dark:bg-gray-900/50'>
                <tr><th className='p-4'>Hotel</th><th className='p-4'>Owner / Manager</th><th className='p-4'>Marketplace vendor</th><th className='p-4'>Status</th><th className='p-4'>Review action</th></tr>
              </thead>
              <tbody className='divide-y divide-gray-200 dark:divide-gray-700'>
                {hotels.map((hotel) => (
                  <tr key={hotel._id}>
                    <td className='p-4'><span className='font-semibold'>{hotel.name}</span><span className='block text-xs text-gray-500'>{hotel.location}</span></td>
                    <td className='p-4 text-xs text-gray-600 dark:text-gray-300'>{hotel.admin?.name || hotel.manager?.name || 'Unassigned'}<span className='block'>{hotel.admin?.email || hotel.manager?.email || ''}</span><details className='mt-2'><summary className='cursor-pointer font-semibold text-blue-700'>Manage hotel owners</summary><p className='mt-1'>Select all people who can manage this hotel. Only platform administrators can change this list.</p><select multiple aria-label={`Hotel owners for ${hotel.name}`} value={hotelOwnersDraft[hotel._id] || [...new Set([...(hotel.owner?._id ? [hotel.owner._id] : []), ...(hotel.owners || []).map((owner) => typeof owner === 'string' ? owner : owner._id)])]} onChange={(event) => setHotelOwnersDraft((current) => ({ ...current, [hotel._id]: Array.from(event.target.selectedOptions, (option) => option.value) }))} className='mt-2 w-full rounded-lg border bg-white p-2 dark:bg-gray-800'>{hotelOwners.filter((candidate) => candidate.role === 'hotel_owner' && !candidate.isBlocked).map((candidate) => <option key={candidate._id} value={candidate._id}>{candidate.name} · {candidate.email}</option>)}</select><button type='button' onClick={() => void saveHotelOwners(hotel)} className='mt-2 rounded bg-blue-600 px-2 py-1 text-xs font-semibold text-white'>Save owners</button></details></td>
                    <td className='p-4'>
                      <select
                        aria-label={`Marketplace vendor for ${hotel.name}`}
                        value={hotel.owner?._id || ''}
                        onChange={(event) => void assignHotelVendor(hotel, event.target.value)}
                        className='max-w-64 rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-xs dark:border-gray-600 dark:bg-gray-800'
                      >
                        <option value='' disabled={eligibleHotelVendors.length === 0}>
                          {eligibleHotelVendors.length ? 'Unassigned' : 'No payout-ready vendors'}
                        </option>
                        {hotel.owner?._id && !eligibleHotelVendors.some((vendor) => vendor._id === hotel.owner?._id) && (
                          <option value={hotel.owner._id} disabled>
                            {hotel.owner.name || hotel.owner.email || 'Assigned vendor'} (not payout-ready)
                          </option>
                        )}
                        {eligibleHotelVendors.map((vendor) => (
                          <option key={vendor._id} value={vendor._id}>
                            {vendor.name} · {vendor.email}
                          </option>
                        ))}
                      </select>
                      <span className='mt-1 block text-xs text-gray-500'>Only active, verified Razorpay vendors can receive hotel bookings.</span>
                    </td>
                    <td className='p-4 capitalize'>{hotel.status || 'approved'}</td>
                    <td className='p-4'><div className='flex flex-wrap gap-2'>
                      {hotel.status !== 'approved' && <button type='button' onClick={() => updateHotelStatus(hotel, 'approved')} className='rounded-lg bg-green-100 px-2.5 py-1 text-xs font-semibold text-green-700'>Approve</button>}
                      {hotel.status !== 'rejected' && <button type='button' onClick={() => updateHotelStatus(hotel, 'rejected')} className='rounded-lg bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-700'>Reject</button>}
                      {hotel.status !== 'suspended' && <button type='button' onClick={() => updateHotelStatus(hotel, 'suspended')} className='rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-700'>Suspend</button>}
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'reviews' && (
          <div className='space-y-3'>
            {reviews.map((review) => (
              <article key={review._id} className='flex flex-wrap items-start justify-between gap-4 rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800'>
                <div><p className='font-semibold'>{review.hotel?.name || 'Hotel'} · {review.rating}/5</p><p className='text-xs text-gray-500'>{review.user?.name || review.user?.email || 'Traveler'}</p><p className='mt-2 text-sm'>{review.text || 'Rating only'}</p><span className='text-xs capitalize text-gray-500'>{review.status}</span></div>
                <button type='button' onClick={() => moderateReview(review, review.status === 'hidden' ? 'published' : 'hidden')} className='rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold dark:border-gray-600'>
                  {review.status === 'hidden' ? 'Restore review' : 'Hide review'}
                </button>
              </article>
            ))}
            {reviews.length === 0 && <p className='rounded-xl bg-white p-6 text-center text-sm text-gray-500 dark:bg-gray-800'>No verified reviews to moderate.</p>}
          </div>
        )}
      </div>
    </div>
  );
}
