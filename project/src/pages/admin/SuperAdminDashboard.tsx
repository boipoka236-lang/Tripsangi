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

interface AdminUser {
  _id: string;
  name: string;
  email: string;
  role: 'user' | 'hotel_manager' | 'admin' | 'superadmin';
  isBlocked?: boolean;
  serviceChargePercent?: number;
  permissions?: string[];
}

interface CouponItem {
  _id: string;
  code: string;
  discountPercent?: number;
  discount?: number;
  expiresAt?: string;
}

export default function SuperAdminDashboard() {
  const { user, loading: authLoading } = useAuth();
  const [tab, setTab] = useState<'admins' | 'users' | 'coupons' | 'orders'>('admins');
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [allUsers, setAllUsers] = useState<AdminUser[]>([]);
  const [coupons, setCoupons] = useState<CouponItem[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [orderStats, setOrderStats] = useState({
    totalOrders: 0,
    totalAmount: 0,
    totalCommission: 0,
  });
  const [couponCode, setCouponCode] = useState('');
  const [couponDiscount, setCouponDiscount] = useState('10');

  const getHeaders = () => ({
    headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
    withCredentials: true,
  });

  const loadData = useCallback(async () => {
    try {
      const [adminsRes, usersRes, couponsRes, statsRes, ordersRes] = await Promise.all([
        axios.get(`${API_BASE}/api/superadmin/admins`, getHeaders()),
        axios.get(`${API_BASE}/api/superadmin/users`, getHeaders()),
        axios.get(`${API_BASE}/api/superadmin/coupons`, getHeaders()),
        axios.get(`${API_BASE}/api/superadmin/orders/stats`, getHeaders()),
        axios.get(`${API_BASE}/api/superadmin/orders`, getHeaders()),
      ]);
      setAdmins(adminsRes.data || []);
      setAllUsers(usersRes.data || []);
      setCoupons(couponsRes.data || []);
      setOrderStats(statsRes.data || { totalOrders: 0, totalAmount: 0, totalCommission: 0 });
      setOrders(ordersRes.data || []);
    } catch {
      toast.error('Failed to load Super Admin data');
    }
  }, []);

  useEffect(() => {
    if (user?.role === 'superadmin') {
      loadData();
    }
  }, [user, loadData]);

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

  return (
    <div className='min-h-screen bg-gray-50 dark:bg-gray-900 py-8 px-4'>
      <div className='max-w-7xl mx-auto space-y-6'>
        <div className='bg-gradient-to-r from-purple-700 to-indigo-700 rounded-2xl p-6 text-white shadow-lg flex flex-col md:flex-row md:items-center md:justify-between gap-4'>
          <div>
            <div className='flex items-center gap-2 text-purple-200 text-xs font-bold uppercase'>
              <ShieldAlert className='h-4 w-4' />
              <span>Super Admin Control Center</span>
            </div>
            <h1 className='text-3xl font-extrabold mt-1'>Platform Governance</h1>
            <p className='text-purple-100 text-sm mt-1'>
              Manage admins, user roles, platform coupons, and revenue commissions.
            </p>
          </div>
          <div className='grid grid-cols-3 gap-3 text-center'>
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
        </div>

        {tab === 'admins' && (
          <div className='bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-x-auto'>
            <table className='w-full text-left text-sm'>
              <thead className='bg-gray-50 dark:bg-gray-900/50 text-xs uppercase text-gray-500'>
                <tr>
                  <th className='p-4'>Name</th>
                  <th className='p-4'>Email</th>
                  <th className='p-4'>Status</th>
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
                        <option value='hotel_manager'>Hotel Manager</option>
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
                  <th className='p-4'>Hotel / Room</th>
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
                    <td className='p-4 capitalize'>{o.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
