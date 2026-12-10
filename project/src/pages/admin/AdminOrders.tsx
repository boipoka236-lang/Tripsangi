import { useState, useEffect, useCallback } from 'react';
import { Search, Filter } from 'lucide-react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { API_BASE } from '../../config/api';

interface AdminOrder {
  _id: string;
  orderType?: string;
  user?: { name?: string };
  hotel?: { name?: string };
  transport?: { name?: string };
  roomName?: string;
  paymentMethod?: string;
  paymentStatus?: string;
  totalPrice?: number;
  status?: string;
}

const getHeaders = () => {
  const token = localStorage.getItem('token');
  return {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    withCredentials: true,
  };
};

export default function AdminOrders() {
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const fetchOrders = useCallback(async () => {
    try {
      const response = await axios.get<AdminOrder[]>(`${API_BASE}/api/admin/orders`, getHeaders());
      setOrders(Array.isArray(response.data) ? response.data : []);
    } catch {
      toast.error('Failed to fetch orders');
    }
  }, []);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const updateOrderStatus = async (orderId: string, status: string) => {
    try {
      await axios.patch(`${API_BASE}/api/admin/orders/${orderId}`, { status }, getHeaders());
      toast.success('Order status updated successfully');
      fetchOrders();
    } catch {
      toast.error('Failed to update order status');
    }
  };

  const filteredOrders = orders.filter((order) => {
    const userName = (order.user?.name || '').toLowerCase();
    const itemName = (order.hotel?.name || order.transport?.name || '').toLowerCase();
    const q = searchQuery.toLowerCase();
    const matchesSearch = userName.includes(q) || itemName.includes(q);
    const matchesStatus = statusFilter === 'all' || order.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className='space-y-6'>
      <h1 className='text-2xl font-bold text-gray-900 dark:text-white'>Manage Orders</h1>

      <div className='flex flex-col sm:flex-row gap-4'>
        <div className='relative flex-1'>
          <input
            type='text'
            placeholder='Search by customer or hotel/transport...'
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className='w-full px-4 py-2 pl-10 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-white'
          />
          <Search className='absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 h-5 w-5' />
        </div>

        <div className='relative'>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className='appearance-none w-48 px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-white'
          >
            <option value='all'>All Status</option>
            <option value='pending'>Pending</option>
            <option value='approved'>Approved</option>
            <option value='confirmed'>Confirmed</option>
            <option value='cancelled'>Cancelled</option>
          </select>
          <Filter className='absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 h-4 w-4 pointer-events-none' />
        </div>
      </div>

      <div className='bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 overflow-x-auto'>
        <table className='min-w-full divide-y divide-gray-200 dark:divide-gray-700 text-sm'>
          <thead className='bg-gray-50 dark:bg-gray-900/50 text-xs uppercase text-gray-500 dark:text-gray-400'>
            <tr>
              <th className='px-6 py-3 text-left'>Type</th>
              <th className='px-6 py-3 text-left'>Customer</th>
              <th className='px-6 py-3 text-left'>Item & Room</th>
              <th className='px-6 py-3 text-left'>Payment</th>
              <th className='px-6 py-3 text-left'>Total</th>
              <th className='px-6 py-3 text-left'>Status</th>
              <th className='px-6 py-3 text-left'>Action</th>
            </tr>
          </thead>
          <tbody className='divide-y divide-gray-200 dark:divide-gray-700'>
            {filteredOrders.length === 0 ? (
              <tr>
                <td colSpan={7} className='px-6 py-8 text-center text-gray-500 dark:text-gray-400'>
                  No orders found.
                </td>
              </tr>
            ) : (
              filteredOrders.map((order) => (
                <tr key={order._id}>
                  <td className='px-6 py-4 capitalize font-medium text-gray-900 dark:text-white'>
                    {order.orderType || 'order'}
                  </td>
                  <td className='px-6 py-4 text-gray-700 dark:text-gray-300'>
                    {order.user?.name || 'Guest'}
                  </td>
                  <td className='px-6 py-4 text-gray-700 dark:text-gray-300'>
                    <p className='font-medium'>{order.hotel?.name || order.transport?.name || 'Booking'}</p>
                    {order.roomName && <p className='text-xs text-gray-500'>{order.roomName}</p>}
                  </td>
                  <td className='px-6 py-4 text-xs'>
                    <span className='uppercase font-semibold'>{order.paymentMethod || 'card'}</span>
                    <span
                      className={`ml-1.5 px-2 py-0.5 rounded-full font-bold ${
                        order.paymentStatus === 'paid'
                          ? 'bg-green-100 text-green-700'
                          : 'bg-yellow-100 text-yellow-700'
                      }`}
                    >
                      {order.paymentStatus || 'pending'}
                    </span>
                  </td>
                  <td className='px-6 py-4 font-bold text-gray-900 dark:text-white'>
                    ₹{order.totalPrice || 0}
                  </td>
                  <td className='px-6 py-4 capitalize text-gray-700 dark:text-gray-300'>
                    {order.status}
                  </td>
                  <td className='px-6 py-4'>
                    <select
                      value={order.status}
                      onChange={(e) => updateOrderStatus(order._id, e.target.value)}
                      className='px-2 py-1 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-xs'
                    >
                      <option value='pending'>Pending</option>
                      <option value='approved'>Approved</option>
                      <option value='confirmed'>Confirmed</option>
                      <option value='cancelled'>Cancelled</option>
                    </select>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
