import { useEffect, useState, useCallback } from 'react';
import { Navigate } from 'react-router-dom';
import axios from 'axios';
import toast from 'react-hot-toast';
import {
  Hotel as HotelIcon,
  Plus,
  Edit,
  Trash2,
  ClipboardList,
  Compass,
  MapPin,
  Navigation,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import NearestHotelsSection from '../../components/NearestHotelsSection';

import { API_BASE } from '../../config/api';

interface RoomVariety {
  _id: string;
  name: string;
  type: string;
  price: number;
  availableRooms: number;
  amenities?: string[];
}

interface ManagedHotel {
  _id: string;
  name: string;
  location: string;
  description: string;
  price: number;
  rating: number;
  availableRooms: number;
  images: string[];
  coordinates?: { lat: number; lng: number };
  rooms?: RoomVariety[];
}

interface HotelBooking {
  _id: string;
  hotel?: { _id: string; name: string; location: string; price: number };
  user?: { _id: string; name: string; email: string };
  checkInDate: string;
  checkOutDate: string;
  guests: number;
  roomName?: string;
  paymentMethod?: string;
  paymentStatus?: string;
  totalPrice: number;
  status: 'pending' | 'approved' | 'confirmed' | 'completed' | 'rejected' | 'cancelled';
  cancellationRequested?: boolean;
}

export default function HotelManagerDashboard() {
  const { user, loading: authLoading } = useAuth();
  const [activeTab, setActiveTab] = useState<'hotels' | 'orders' | 'nearest'>('hotels');
  const [hotels, setHotels] = useState<ManagedHotel[]>([]);
  const [orders, setOrders] = useState<HotelBooking[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [roomModalHotelId, setRoomModalHotelId] = useState<string | null>(null);
  const [roomForm, setRoomForm] = useState({
    name: '',
    type: 'Deluxe',
    price: '',
    availableRooms: '5',
    amenities: 'Free Wi-Fi, Breakfast',
  });
  const [form, setForm] = useState({
    name: '',
    location: '',
    description: '',
    price: '',
    rating: '4.2',
    availableRooms: '10',
    image: '',
    lat: '',
    lng: '',
  });

  const getAuthHeader = () => ({
    headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
    withCredentials: true,
  });

  const fetchManagerData = useCallback(async () => {
    try {
      setLoading(true);
      const [hotelsRes, ordersRes] = await Promise.all([
        axios.get(`${API_BASE}/api/hotel-manager/hotels`, getAuthHeader()),
        axios.get(`${API_BASE}/api/hotel-manager/orders`, getAuthHeader()),
      ]);
      setHotels(hotelsRes.data || []);
      setOrders(ordersRes.data || []);
    } catch (err) {
      console.error('Manager data error:', err);
      toast.error('Failed to load hotel manager data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user && ['hotel_manager', 'admin', 'superadmin'].includes(user.role)) {
      fetchManagerData();
    }
  }, [user, fetchManagerData]);

  if (authLoading) {
    return (
      <div className='flex items-center justify-center min-h-screen bg-white dark:bg-gray-900'>
        <div className='animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600' />
      </div>
    );
  }

  if (!user || !['hotel_manager', 'admin', 'superadmin'].includes(user.role)) {
    return <Navigate to='/login' replace />;
  }

  const openCreateModal = () => {
    setEditingId(null);
    setForm({
      name: '',
      location: '',
      description: '',
      price: '',
      rating: '4.2',
      availableRooms: '10',
      image: '',
      lat: '',
      lng: '',
    });
    setModalOpen(true);
  };

  const openEditModal = (h: ManagedHotel) => {
    setEditingId(h._id);
    setForm({
      name: h.name,
      location: h.location,
      description: h.description || '',
      price: String(h.price),
      rating: String(h.rating),
      availableRooms: String(h.availableRooms ?? 10),
      image: h.images?.[0] || '',
      lat: h.coordinates?.lat !== undefined ? String(h.coordinates.lat) : '',
      lng: h.coordinates?.lng !== undefined ? String(h.coordinates.lng) : '',
    });
    setModalOpen(true);
  };

  const fillCurrentCoords = () => {
    if (!navigator.geolocation) {
      toast.error('Geolocation not supported');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((prev) => ({
          ...prev,
          lat: pos.coords.latitude.toFixed(6),
          lng: pos.coords.longitude.toFixed(6),
        }));
        toast.success('Coordinates filled from your current location');
      },
      () => toast.error('Could not detect GPS coordinates'),
    );
  };

  const handleSaveHotel = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      name: form.name,
      location: form.location,
      description: form.description,
      price: Number(form.price),
      rating: Number(form.rating),
      availableRooms: Number(form.availableRooms),
      image: form.image,
      coordinates:
        form.lat && form.lng ? { lat: Number(form.lat), lng: Number(form.lng) } : undefined,
    };

    try {
      if (editingId) {
        await axios.put(`${API_BASE}/api/hotel-manager/hotels/${editingId}`, payload, getAuthHeader());
        toast.success('Hotel updated');
      } else {
        await axios.post(`${API_BASE}/api/hotel-manager/hotels`, payload, getAuthHeader());
        toast.success('Hotel created');
      }
      setModalOpen(false);
      fetchManagerData();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to save hotel');
    }
  };

  const handleDeleteHotel = async (id: string) => {
    if (!confirm('Delete this hotel?')) return;
    try {
      await axios.delete(`${API_BASE}/api/hotel-manager/hotels/${id}`, getAuthHeader());
      toast.success('Hotel deleted');
      fetchManagerData();
    } catch {
      toast.error('Failed to delete hotel');
    }
  };

  const handleOrderStatus = async (orderId: string, status: string) => {
    try {
      await axios.patch(
        `${API_BASE}/api/hotel-manager/orders/${orderId}/status`,
        { status },
        getAuthHeader(),
      );
      toast.success(`Booking marked as ${status}`);
      fetchManagerData();
    } catch {
      toast.error('Failed to update booking status');
    }
  };

  const handleAddRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomModalHotelId) return;
    try {
      await axios.post(
        `${API_BASE}/api/hotel-manager/hotels/${roomModalHotelId}/rooms`,
        {
          name: roomForm.name,
          type: roomForm.type,
          price: Number(roomForm.price),
          availableRooms: Number(roomForm.availableRooms) || 1,
          amenities: roomForm.amenities,
        },
        getAuthHeader(),
      );
      toast.success('Room variety added!');
      setRoomModalHotelId(null);
      setRoomForm({
        name: '',
        type: 'Deluxe',
        price: '',
        availableRooms: '5',
        amenities: 'Free Wi-Fi, Breakfast',
      });
      fetchManagerData();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to add room');
    }
  };

  const handleDeleteRoom = async (hotelId: string, roomId: string) => {
    try {
      await axios.delete(
        `${API_BASE}/api/hotel-manager/hotels/${hotelId}/rooms/${roomId}`,
        getAuthHeader(),
      );
      toast.success('Room variety removed');
      fetchManagerData();
    } catch {
      toast.error('Failed to remove room');
    }
  };

  return (
    <div className='min-h-screen bg-gray-50 dark:bg-gray-900 py-8 px-4'>
      <div className='max-w-7xl mx-auto space-y-6'>
        {/* Top Banner */}
        <div className='bg-gradient-to-r from-indigo-600 to-blue-600 rounded-2xl p-6 text-white shadow-lg flex flex-col md:flex-row md:items-center md:justify-between gap-4'>
          <div>
            <p className='text-xs uppercase tracking-wider font-semibold text-indigo-100'>
              Hotel Manager Portal
            </p>
            <h1 className='text-3xl font-extrabold mt-1'>Welcome, {user.name}</h1>
            <p className='text-indigo-100 text-sm mt-1'>
              Manage your properties, guest bookings, and discover nearest hotels around you.
            </p>
          </div>
          <div className='flex gap-3'>
            <button
              onClick={openCreateModal}
              className='inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-indigo-700 font-semibold hover:bg-indigo-50 transition shadow'
            >
              <Plus className='h-4 w-4' />
              Add Property
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className='flex flex-wrap gap-2 border-b border-gray-200 dark:border-gray-700 pb-3'>
          <button
            onClick={() => setActiveTab('hotels')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl font-medium text-sm transition ${
              activeTab === 'hotels'
                ? 'bg-blue-600 text-white'
                : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700'
            }`}
          >
            <HotelIcon className='h-4 w-4' />
            My Hotels ({hotels.length})
          </button>
          <button
            onClick={() => setActiveTab('orders')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl font-medium text-sm transition ${
              activeTab === 'orders'
                ? 'bg-blue-600 text-white'
                : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700'
            }`}
          >
            <ClipboardList className='h-4 w-4' />
            Bookings ({orders.length})
          </button>
          <button
            onClick={() => setActiveTab('nearest')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl font-medium text-sm transition ${
              activeTab === 'nearest'
                ? 'bg-blue-600 text-white'
                : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700'
            }`}
          >
            <Compass className='h-4 w-4' />
            Nearest Hotels (Current Location)
          </button>
        </div>

        {/* Tab Content */}
        {activeTab === 'hotels' && (
          <div className='grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6'>
            {loading ? (
              <p className='text-gray-500'>Loading your hotels...</p>
            ) : hotels.length === 0 ? (
              <div className='col-span-full bg-white dark:bg-gray-800 rounded-xl p-10 text-center border border-gray-200 dark:border-gray-700'>
                <HotelIcon className='h-12 w-12 text-gray-400 mx-auto mb-3' />
                <p className='text-gray-700 dark:text-gray-300 font-semibold'>
                  You have not added any hotels yet.
                </p>
                <button
                  onClick={openCreateModal}
                  className='mt-4 px-5 py-2 rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700'
                >
                  Add Your First Hotel
                </button>
              </div>
            ) : (
              hotels.map((h) => (
                <div
                  key={h._id}
                  className='bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden shadow-sm flex flex-col'
                >
                  <img
                    src={
                      h.images?.[0] ||
                      'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=800&q=80'
                    }
                    alt={h.name}
                    className='h-44 w-full object-cover'
                  />
                  <div className='p-5 flex-1 flex flex-col justify-between space-y-4'>
                    <div>
                      <h3 className='text-lg font-bold text-gray-900 dark:text-white'>{h.name}</h3>
                      <p className='text-sm text-gray-600 dark:text-gray-400 flex items-center gap-1 mt-1'>
                        <MapPin className='h-4 w-4 text-blue-500' />
                        {h.location}
                      </p>
                      <p className='text-sm text-gray-500 dark:text-gray-400 mt-2 line-clamp-2'>
                        {h.description}
                      </p>
                      <div className='mt-3 space-y-1.5'>
                        <div className='flex items-center justify-between text-xs'>
                          <span className='font-semibold text-gray-700 dark:text-gray-300'>
                            Room Varieties ({h.rooms?.length || 0})
                          </span>
                          <button
                            type='button'
                            onClick={() => setRoomModalHotelId(h._id)}
                            className='text-blue-600 dark:text-blue-400 font-semibold hover:underline'
                          >
                            + Add Room
                          </button>
                        </div>
                        {h.rooms && h.rooms.length > 0 && (
                          <div className='flex flex-wrap gap-1.5'>
                            {h.rooms.map((r) => (
                              <span
                                key={r._id}
                                className='inline-flex items-center gap-1 px-2 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-[11px] text-gray-800 dark:text-gray-200'
                              >
                                {r.name} (₹{r.price})
                                <button
                                  type='button'
                                  onClick={() => handleDeleteRoom(h._id, r._id)}
                                  className='text-red-500 hover:text-red-700 font-bold ml-0.5'
                                  title='Delete room'
                                >
                                  ×
                                </button>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className='pt-3 border-t border-gray-200 dark:border-gray-700 flex items-center justify-between'>
                      <div>
                        <span className='font-bold text-blue-600 dark:text-blue-400'>₹{h.price}</span>
                        <span className='text-xs text-gray-500'> / night • {h.availableRooms ?? 10} rooms</span>
                      </div>
                      <div className='flex gap-2'>
                        <button
                          onClick={() => openEditModal(h)}
                          className='p-2 rounded-lg text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30'
                          aria-label='Edit hotel'
                        >
                          <Edit className='h-4 w-4' />
                        </button>
                        <button
                          onClick={() => handleDeleteHotel(h._id)}
                          className='p-2 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30'
                          aria-label='Delete hotel'
                        >
                          <Trash2 className='h-4 w-4' />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'orders' && (
          <div className='bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-x-auto'>
            {orders.length === 0 ? (
              <p className='p-8 text-center text-gray-500 dark:text-gray-400'>
                No bookings found for your properties yet.
              </p>
            ) : (
              <table className='w-full text-left border-collapse'>
                <thead>
                  <tr className='border-b border-gray-200 dark:border-gray-700 text-xs uppercase text-gray-500 dark:text-gray-400'>
                    <th className='p-4'>Hotel & Room</th>
                    <th className='p-4'>Guest</th>
                    <th className='p-4'>Dates</th>
                    <th className='p-4'>Payment</th>
                    <th className='p-4'>Total</th>
                    <th className='p-4'>Status</th>
                    <th className='p-4'>Action</th>
                  </tr>
                </thead>
                <tbody className='divide-y divide-gray-200 dark:divide-gray-700 text-sm'>
                  {orders.map((order) => (
                    <tr key={order._id}>
                      <td className='p-4'>
                        <p className='font-semibold text-gray-900 dark:text-white'>
                          {order.hotel?.name || 'Hotel'}
                        </p>
                        <p className='text-xs text-gray-500'>{order.roomName || 'Standard Room'}</p>
                      </td>
                      <td className='p-4 text-gray-600 dark:text-gray-300'>
                        {order.user?.name} ({order.user?.email})
                      </td>
                      <td className='p-4 text-gray-600 dark:text-gray-300'>
                        {new Date(order.checkInDate).toLocaleDateString()} →{' '}
                        {new Date(order.checkOutDate).toLocaleDateString()}
                      </td>
                      <td className='p-4 text-xs'>
                        <span className='uppercase font-semibold text-gray-800 dark:text-gray-200'>
                          {order.paymentMethod || 'card'}
                        </span>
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
                      <td className='p-4 font-bold text-gray-900 dark:text-white'>₹{order.totalPrice}</td>
                      <td className='p-4'>
                        <span className='px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300 capitalize'>
                          {order.status}
                        </span>
                      </td>
                      <td className='p-4'>
                        <select
                          value={order.status}
                          onChange={(e) => handleOrderStatus(order._id, e.target.value)}
                          className='px-2 py-1 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-xs'
                        >
                          <option value='pending'>Pending</option>
                          <option value='approved'>Approved</option>
                          <option value='confirmed'>Confirmed</option>
                          <option value='completed'>Completed</option>
                          <option value='rejected'>Rejected</option>
                          <option value='cancelled'>Cancelled</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {activeTab === 'nearest' && (
          <NearestHotelsSection title='Nearest Competitor & Nearby Hotels (Current Location)' />
        )}
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className='fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50'>
          <div className='bg-white dark:bg-gray-800 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl'>
            <div className='flex items-center justify-between'>
              <h2 className='text-xl font-bold text-gray-900 dark:text-white'>
                {editingId ? 'Edit Hotel' : 'Add New Hotel'}
              </h2>
              <button onClick={() => setModalOpen(false)} className='p-1 text-gray-500'>
                <X className='h-5 w-5' />
              </button>
            </div>
            <form onSubmit={handleSaveHotel} className='space-y-3'>
              <input
                type='text'
                placeholder='Hotel Name'
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white'
              />
              <input
                type='text'
                placeholder='City / Location (e.g. Darjeeling, West Bengal)'
                required
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white'
              />
              <div className='grid grid-cols-3 gap-2'>
                <input
                  type='number'
                  placeholder='Price/night'
                  required
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                  className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white'
                />
                <input
                  type='number'
                  step='0.1'
                  max='5'
                  placeholder='Rating'
                  value={form.rating}
                  onChange={(e) => setForm({ ...form, rating: e.target.value })}
                  className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white'
                />
                <input
                  type='number'
                  placeholder='Rooms'
                  value={form.availableRooms}
                  onChange={(e) => setForm({ ...form, availableRooms: e.target.value })}
                  className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white'
                />
              </div>
              <div className='flex gap-2 items-center'>
                <input
                  type='text'
                  placeholder='Latitude (e.g. 22.5726)'
                  value={form.lat}
                  onChange={(e) => setForm({ ...form, lat: e.target.value })}
                  className='flex-1 px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm'
                />
                <input
                  type='text'
                  placeholder='Longitude (e.g. 88.3639)'
                  value={form.lng}
                  onChange={(e) => setForm({ ...form, lng: e.target.value })}
                  className='flex-1 px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm'
                />
                <button
                  type='button'
                  onClick={fillCurrentCoords}
                  className='px-3 py-2 rounded-lg bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 text-xs font-semibold flex items-center gap-1'
                  title='Use my current location'
                >
                  <Navigation className='h-3.5 w-3.5' />
                  GPS
                </button>
              </div>
              <input
                type='url'
                placeholder='Image URL (optional)'
                value={form.image}
                onChange={(e) => setForm({ ...form, image: e.target.value })}
                className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white'
              />
              <textarea
                placeholder='Description'
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white'
              />
              <button
                type='submit'
                className='w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold'
              >
                {editingId ? 'Save Changes' : 'Create Hotel'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Add Room Variety Modal */}
      {roomModalHotelId && (
        <div className='fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50'>
          <div className='bg-white dark:bg-gray-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl'>
            <div className='flex items-center justify-between'>
              <h2 className='text-xl font-bold text-gray-900 dark:text-white'>Add Room Variety</h2>
              <button onClick={() => setRoomModalHotelId(null)} className='p-1 text-gray-500'>
                <X className='h-5 w-5' />
              </button>
            </div>
            <form onSubmit={handleAddRoom} className='space-y-3'>
              <input
                type='text'
                required
                placeholder='Room Name (e.g. Executive Mountain Suite)'
                value={roomForm.name}
                onChange={(e) => setRoomForm({ ...roomForm, name: e.target.value })}
                className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white'
              />
              <div className='grid grid-cols-3 gap-2'>
                <select
                  value={roomForm.type}
                  onChange={(e) => setRoomForm({ ...roomForm, type: e.target.value })}
                  className='w-full px-2 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm'
                >
                  <option value='Standard'>Standard</option>
                  <option value='Deluxe'>Deluxe</option>
                  <option value='Suite'>Suite</option>
                  <option value='Family'>Family</option>
                </select>
                <input
                  type='number'
                  required
                  placeholder='Price/night'
                  value={roomForm.price}
                  onChange={(e) => setRoomForm({ ...roomForm, price: e.target.value })}
                  className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm'
                />
                <input
                  type='number'
                  placeholder='Rooms'
                  value={roomForm.availableRooms}
                  onChange={(e) => setRoomForm({ ...roomForm, availableRooms: e.target.value })}
                  className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm'
                />
              </div>
              <input
                type='text'
                placeholder='Amenities (comma separated)'
                value={roomForm.amenities}
                onChange={(e) => setRoomForm({ ...roomForm, amenities: e.target.value })}
                className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm'
              />
              <button
                type='submit'
                className='w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold'
              >
                Save Room Variety
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
