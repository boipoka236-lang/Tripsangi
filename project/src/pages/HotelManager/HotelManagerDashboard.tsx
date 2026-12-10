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
  Home,
  BedDouble,
  CalendarCheck,
  CalendarDays,
  CircleUserRound,
  BarChart3,
  Clock3,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import NearestHotelsSection from '../../components/NearestHotelsSection';
import PartnerDashboardNav from '../../components/PartnerDashboardNav';
import ManagerAvailabilityPanel, { type AvailabilityDates, type AvailabilityResult } from './ManagerAvailabilityPanel';

import { API_BASE } from '../../config/api';

interface RoomVariety {
  _id: string;
  name: string;
  type: string;
  price: number;
  availableRooms: number;
  amenities?: string[];
  images?: string[];
  physicalRooms?: { _id: string; roomNumber: string; floor?: string; maxCapacity?: number; status: string; housekeepingStatus?: string; notes?: string; maintenanceDetails?: string }[];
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
  status?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  pinCode?: string;
  contactNumber?: string;
  contactEmail?: string;
  amenities?: string[];
  checkInTime?: string;
  checkOutTime?: string;
  cancellationPolicy?: string;
  owner?: string | { _id: string; name?: string; email?: string };
  owners?: Array<string | { _id: string; name?: string; email?: string }>;
}

interface HotelBooking {
  _id: string;
  hotel?: { _id: string; name: string; location: string; price: number; allowEarlyCheckIn?: boolean; allowLateCheckOut?: boolean };
  user?: { _id: string; name: string; email: string };
  checkInDate: string;
  checkOutDate: string;
  guests: number;
  roomName?: string;
  paymentMethod?: string;
  paymentStatus?: string;
  totalPrice: number;
  status: 'pending' | 'approved' | 'confirmed' | 'completed' | 'rejected' | 'cancelled' | 'checked_in' | 'checked_out';
  cancellationRequested?: boolean;
}

export default function HotelManagerDashboard() {
  const { user, loading: authLoading } = useAuth();
  const [activeTab, setActiveTab] = useState<'overview' | 'rooms' | 'availability' | 'checkins' | 'checkouts' | 'orders' | 'housekeeping' | 'maintenance' | 'reports' | 'profile' | 'nearest'>('overview');
  const [hotels, setHotels] = useState<ManagedHotel[]>([]);
  const [orders, setOrders] = useState<HotelBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [availabilityDates, setAvailabilityDates] = useState<AvailabilityDates>({ checkIn: new Date().toISOString().slice(0, 10), checkOut: new Date(Date.now() + 86400000).toISOString().slice(0, 10), adults: '1', children: '0' });
  const [availabilityResults, setAvailabilityResults] = useState<Record<string, AvailabilityResult>>({});
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [availabilityError, setAvailabilityError] = useState('');
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({});

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [roomModalHotelId, setRoomModalHotelId] = useState<string | null>(null);
  const [hotelImageFile, setHotelImageFile] = useState<File | null>(null);
  const [roomForm, setRoomForm] = useState({
    name: '',
    type: 'Deluxe',
    price: '',
    roomNumbers: '',
    amenities: 'Free Wi-Fi, Breakfast',
    maxAdults: '2',
    maxChildren: '0',
    floor: '',
    maxCapacity: '2',
    bedType: 'Queen',
    bedCount: '1',
    extraPersonCharge: '0',
  });
  const [form, setForm] = useState({
    name: '',
    location: '',
    description: '',
    price: '',
    rating: '',
    availableRooms: '',
    image: '',
    lat: '',
    lng: '',
    address: '', city: '', state: '', country: 'India', pinCode: '',
    contactNumber: '', contactEmail: '', amenities: '', checkInTime: '', checkOutTime: '', cancellationPolicy: '',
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

  const searchAvailability = async () => {
    if (!availabilityDates.checkIn || !availabilityDates.checkOut || availabilityDates.checkOut <= availabilityDates.checkIn) {
      setAvailabilityError('Choose a check-out date after check-in.'); return;
    }
    setAvailabilityLoading(true); setAvailabilityError('');
    try {
      const entries = await Promise.all(hotels.map(async (hotel) => {
        const response = await axios.get<AvailabilityResult>(`${API_BASE}/api/hotel-manager/hotels/${hotel._id}/availability`, { ...getAuthHeader(), params: { checkInDate: availabilityDates.checkIn, checkOutDate: availabilityDates.checkOut } });
        return [hotel._id, response.data] as const;
      }));
      setAvailabilityResults(Object.fromEntries(entries));
    } catch (error) {
      setAvailabilityError(axios.isAxiosError<{ message?: string }>(error) ? error.response?.data?.message || 'Could not check availability.' : 'Could not check availability.');
    } finally { setAvailabilityLoading(false); }
  };

  const changeAvailabilityDate = (field: keyof AvailabilityDates, value: string) => {
    setAvailabilityDates((current) => ({ ...current, [field]: value }));
  };

  useEffect(() => {
    if (user && ['hotel_manager', 'hotel_owner', 'admin', 'superadmin'].includes(user.role)) {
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

  if (user?.role === 'hotel_owner') {
    return <Navigate to='/hotel-owner/dashboard' replace />;
  }

  if (!user || !['hotel_manager', 'hotel_owner', 'admin', 'superadmin'].includes(user.role)) {
    return <Navigate to='/login' replace />;
  }

  const openCreateModal = () => {
    setEditingId(null);
    setForm({
      name: '',
      location: '',
      description: '',
      price: '',
      rating: '',
      availableRooms: '',
      image: '',
      lat: '',
      lng: '',
      address: '', city: '', state: '', country: 'India', pinCode: '',
      contactNumber: '', contactEmail: '', amenities: '', checkInTime: '', checkOutTime: '', cancellationPolicy: '',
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
      rating: String(h.rating ?? 0),
      availableRooms: String(h.availableRooms ?? 0),
      image: h.images?.[0] || '',
      lat: h.coordinates?.lat !== undefined ? String(h.coordinates.lat) : '',
      lng: h.coordinates?.lng !== undefined ? String(h.coordinates.lng) : '',
      address: h.address || '', city: h.city || h.location || '', state: h.state || '', country: h.country || 'India',
      pinCode: h.pinCode || '', contactNumber: h.contactNumber || '', contactEmail: h.contactEmail || '',
      amenities: Array.isArray(h.amenities) ? h.amenities.join(', ') : '',
      checkInTime: h.checkInTime || '', checkOutTime: h.checkOutTime || '', cancellationPolicy: h.cancellationPolicy || '',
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
      address: form.address, city: form.city, state: form.state, country: form.country,
      pinCode: form.pinCode, contactNumber: form.contactNumber, contactEmail: form.contactEmail,
      amenities: form.amenities.split(',').map((value) => value.trim()).filter(Boolean),
      checkInTime: form.checkInTime, checkOutTime: form.checkOutTime, cancellationPolicy: form.cancellationPolicy,
      ...(!hotelImageFile ? { image: form.image } : {}),
      coordinates:
        form.lat && form.lng ? { lat: Number(form.lat), lng: Number(form.lng) } : undefined,
    };

    try {
      let hotelId = editingId;
      if (editingId) {
        await axios.put(`${API_BASE}/api/hotel-manager/hotels/${editingId}`, payload, getAuthHeader());
        toast.success('Hotel updated');
      } else {
        const response = await axios.post(`${API_BASE}/api/hotel-manager/hotels`, payload, getAuthHeader());
        hotelId = response.data._id;
        toast.success('Hotel created');
      }
      if (hotelImageFile && hotelId) {
        const upload = new FormData();
        upload.append('images', hotelImageFile);
        await axios.post(`${API_BASE}/api/hotel-manager/hotels/${hotelId}/images`, upload, getAuthHeader());
      }
      setHotelImageFile(null);
      setModalOpen(false);
      fetchManagerData();
    } catch (err) {
      toast.error(axios.isAxiosError<{ message?: string }>(err) ? err.response?.data?.message || 'Failed to save hotel' : 'Failed to save hotel');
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
          roomNumbers: roomForm.roomNumbers.split(/[,\n]/).map((value) => value.trim()).filter(Boolean),
          amenities: roomForm.amenities,
          maxAdults: Number(roomForm.maxAdults),
          maxChildren: Number(roomForm.maxChildren),
          floor: roomForm.floor,
          maxCapacity: Number(roomForm.maxCapacity),
          bedType: roomForm.bedType,
          bedCount: Number(roomForm.bedCount),
          extraPersonCharge: Number(roomForm.extraPersonCharge),
        },
        getAuthHeader(),
      );
      toast.success('Room variety added!');
      setRoomModalHotelId(null);
      setRoomForm({
        name: '',
        type: 'Deluxe',
        price: '',
        roomNumbers: '',
        amenities: 'Free Wi-Fi, Breakfast',
        maxAdults: '2',
        maxChildren: '0',
        floor: '',
        maxCapacity: '2',
        bedType: 'Queen',
        bedCount: '1',
        extraPersonCharge: '0',
      });
      fetchManagerData();
    } catch (err) {
      toast.error(axios.isAxiosError<{ message?: string }>(err) ? err.response?.data?.message || 'Failed to add room' : 'Failed to add room');
    }
  };

  const updatePhysicalRoom = async (hotelId: string, roomId: string, physicalRoomId: string, update: { status?: string; housekeepingStatus?: string; maintenanceDetails?: string }) => {
    try {
      await axios.patch(
        `${API_BASE}/api/hotel-manager/hotels/${hotelId}/rooms/${roomId}/physical-rooms/${physicalRoomId}`,
        update,
        getAuthHeader(),
      );
      fetchManagerData();
    } catch (error) {
      toast.error(axios.isAxiosError<{ message?: string }>(error) ? error.response?.data?.message || 'Could not update room status' : 'Could not update room status');
    }
  };

  const roomRows = hotels.flatMap((hotel) => (hotel.rooms ?? []).flatMap((room) => (room.physicalRooms ?? []).map((unit) => ({ hotel, room, unit }))));
  const physicalRooms = roomRows.map(({ unit }) => unit);
  const today = new Date().toISOString().slice(0, 10);
  const todaysArrivals = orders.filter((order) => order.checkInDate?.slice(0, 10) === today && order.status === 'confirmed' && order.paymentStatus === 'paid');
  const todaysDepartures = orders.filter((order) => order.checkOutDate?.slice(0, 10) === today && order.status === 'checked_in');
  const visibleOrders = activeTab === 'checkins' ? todaysArrivals
    : activeTab === 'checkouts' ? todaysDepartures
      : orders;
  const dashboardStats = [
    ['Total rooms', physicalRooms.length],
    ['Available', physicalRooms.filter((room) => room.status === 'available' && ['clean', 'inspected', undefined].includes(room.housekeepingStatus)).length],
    ['Occupied', physicalRooms.filter((room) => room.status === 'occupied').length],
    ['Reserved', physicalRooms.filter((room) => room.status === 'reserved').length],
    ['Maintenance', physicalRooms.filter((room) => room.status === 'maintenance').length],
    ["Today's check-ins", orders.filter((order) => order.checkInDate?.slice(0, 10) === today).length],
    ["Today's check-outs", orders.filter((order) => order.checkOutDate?.slice(0, 10) === today).length],
    ['Upcoming bookings', orders.filter((order) => ['pending', 'confirmed', 'approved'].includes(order.status)).length],
    ['Collected revenue', orders.filter((order) => order.paymentStatus === 'paid').reduce((sum, order) => sum + order.totalPrice, 0)],
  ] as const;

  return (
    <main className='safe-bottom-content min-h-screen bg-gray-50 pb-24 text-gray-900 dark:bg-gray-900 dark:text-white md:pl-64 md:pb-8'>
      <PartnerDashboardNav activeId={activeTab} onChange={(id) => setActiveTab(id as typeof activeTab)} primaryIds={['overview', 'rooms', 'orders', 'checkins']} items={[
        { id: 'overview', label: 'Home', icon: <Home className='h-5 w-5' /> },
        { id: 'rooms', label: 'Rooms', icon: <BedDouble className='h-5 w-5' /> },
        { id: 'availability', label: 'Availability', icon: <Clock3 className='h-5 w-5' /> },
        { id: 'checkins', label: 'Arrivals', icon: <CalendarCheck className='h-5 w-5' /> },
        { id: 'checkouts', label: 'Departures', icon: <CalendarDays className='h-5 w-5' /> },
        { id: 'orders', label: 'Bookings', icon: <ClipboardList className='h-5 w-5' /> },
        { id: 'housekeeping', label: 'Clean rooms', icon: <Sparkles className='h-5 w-5' /> },
        { id: 'maintenance', label: 'Repairs', icon: <Wrench className='h-5 w-5' /> },
        { id: 'reports', label: 'Reports', icon: <BarChart3 className='h-5 w-5' /> },
        { id: 'profile', label: 'My account', icon: <CircleUserRound className='h-5 w-5' /> },
        { id: 'nearest', label: 'Nearby hotels', icon: <Compass className='h-5 w-5' /> },
      ]} />
      <div className='mx-auto max-w-7xl space-y-5 sm:space-y-6 px-3 sm:px-4 py-4 sm:py-6 md:px-8'>
        {/* Top Banner */}
        <div className='bg-gradient-to-r from-indigo-600 to-blue-600 rounded-2xl p-4 sm:p-6 text-white shadow-lg flex flex-col md:flex-row md:items-center md:justify-between gap-4'>
          <div>
            <p className='text-xs uppercase tracking-wider font-semibold text-indigo-100'>
              Hotel team
            </p>
            <h1 className='text-2xl sm:text-3xl font-extrabold mt-1 break-words'>Welcome, {user.name}</h1>
            <p className='text-indigo-100 text-sm mt-1'>
              See today’s arrivals, bookings and room tasks.
            </p>
            {user.role === 'hotel_manager' && <div className='mt-3 space-y-1 text-sm text-white/95'>
              {hotels.map((hotel) => {
                const ownerRef = hotel.owner || hotel.owners?.[0];
                const ownerName = typeof ownerRef === 'string' ? 'Hotel owner' : ownerRef?.name || 'Hotel owner';
                const ownerEmail = typeof ownerRef === 'string' ? '' : ownerRef?.email || '';
                return <p key={hotel._id} className='rounded-lg bg-white/10 px-3 py-2'>You manage <strong>{hotel.name}</strong> · Access provided by {ownerName}{ownerEmail ? ` (${ownerEmail})` : ''}</p>;
              })}
              {hotels.length === 0 && <p className='rounded-lg bg-white/10 px-3 py-2'>No hotel is connected to your account. Ask your hotel owner to send an invitation, or contact TripSangi support.</p>}
            </div>}
          </div>
          <div className='flex gap-3'>
            {user.role !== 'hotel_manager' && <button
              onClick={openCreateModal}
              className='inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-indigo-700 font-semibold hover:bg-indigo-50 transition shadow'
            >
              <Plus className='h-4 w-4' />
              Add Property
            </button>}
          </div>
        </div>

        {activeTab === 'overview' && <section aria-label='Hotel operations overview' className='grid grid-cols-2 gap-2 sm:gap-3 sm:grid-cols-3 lg:grid-cols-5'>
          {dashboardStats.map(([label, value]) => (
            <div key={label} className='rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800'>
              <p className='text-xs text-gray-500'>{label}</p>
              <p className='mt-1 text-xl font-bold text-gray-900 dark:text-white'>{label === 'Collected revenue' ? `₹${value.toLocaleString('en-IN')}` : value}</p>
            </div>
          ))}
        </section>}

        {/* Tab Content */}
        {activeTab === 'availability' && (
          <ManagerAvailabilityPanel
            hotelCount={hotels.length}
            dates={availabilityDates}
            onDateChange={changeAvailabilityDate}
            results={availabilityResults}
            loading={availabilityLoading}
            error={availabilityError}
            onSearch={() => void searchAvailability()}
            expandedCategories={expandedCategories}
            onToggleCategory={(categoryId) => setExpandedCategories((current) => ({ ...current, [categoryId]: !current[categoryId] }))}
          />
        )}

        {activeTab === 'rooms' && (
          <div className='grid grid-cols-1 gap-5 xl:grid-cols-2 xl:gap-7'>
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
                  className='group bg-white dark:bg-gray-800 rounded-3xl border border-slate-100 dark:border-gray-700 overflow-hidden shadow-[0_12px_40px_rgba(15,23,42,0.06)] transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_18px_50px_rgba(15,23,42,0.12)] flex flex-col'
                >
                  <img
                    src={
                      h.images?.[0] ||
                      'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=800&q=80'
                    }
                    alt={h.name}
                    className='h-52 sm:h-60 w-full object-cover transition duration-500 group-hover:scale-[1.02]'
                  />
                  <div className='p-4 sm:p-6 flex-1 flex flex-col justify-between space-y-5'>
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
                            Room Varieties ({h.rooms?.length || 0}) â€¢{' '}
                            <span className='text-green-600 dark:text-green-400'>
                              {h.rooms?.reduce((total, room) => total + (room.physicalRooms?.filter((unit) => unit.status === 'available' && ['clean', 'inspected', undefined].includes(unit.housekeepingStatus)).length ?? 0), 0) ?? 0} free
                            </span>
                          </span>
                          <button
                            type='button'
                            onClick={() => setRoomModalHotelId(h._id)}
                            className='text-blue-600 dark:text-blue-400 font-semibold hover:underline'
                          >
                            + Add Room
                          </button>
                        </div>
                        {h.rooms?.length ? <div className='mt-4 grid gap-4 sm:grid-cols-2'>
                          {h.rooms.map((room) => <section key={room._id} className='min-w-0 overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-900/60'>
                            {room.images?.[0] && <img src={room.images[0]} alt={room.name} className='h-36 w-full object-cover' />}<div className='p-4'><div className='mb-3 flex items-start justify-between gap-2'>
                              <div className='min-w-0'><h4 className='truncate text-sm font-bold text-gray-900 dark:text-white'>{room.name || room.type}</h4><p className='text-xs text-gray-500'>{room.type} · ₹{room.price} / night</p></div>
                              <div className='shrink-0 text-right'><p className='text-sm font-bold text-green-700 dark:text-green-400'>{room.availableRooms} available</p><p className='text-[11px] text-gray-500'>{room.physicalRooms?.length ?? 0} total</p></div>
                            </div>
                            <div className='space-y-2'>
                              {(room.physicalRooms ?? []).map((unit) => <div key={unit._id} className='flex flex-col gap-2 rounded-lg border border-gray-200 bg-white p-2 dark:border-gray-700 dark:bg-gray-800 sm:flex-row sm:items-center sm:justify-between'>
                                <span className='text-sm font-semibold'>Room {unit.roomNumber}</span>
                                <div className='grid grid-cols-1 gap-2 sm:grid-cols-2'>
                                  {activeTab === 'rooms' && <select value={unit.status} onChange={(event) => updatePhysicalRoom(h._id, room._id, unit._id, { status: event.target.value })} aria-label={`Status of room ${unit.roomNumber}`} className='w-full rounded-lg border bg-white px-2 py-1.5 text-xs dark:border-gray-600 dark:bg-gray-800'>
                                    {['occupied', 'reserved'].includes(unit.status) && <option value={unit.status} disabled>{unit.status}</option>}{['available', 'maintenance', 'blocked'].map((status) => <option key={status} value={status}>{status}</option>)}
                                  </select>}
                                  {activeTab === 'rooms' && <select value={unit.housekeepingStatus || 'clean'} onChange={(event) => updatePhysicalRoom(h._id, room._id, unit._id, { housekeepingStatus: event.target.value })} aria-label={`Housekeeping status of room ${unit.roomNumber}`} className='w-full rounded-lg border bg-white px-2 py-1.5 text-xs dark:border-gray-600 dark:bg-gray-800'>{['clean', 'dirty', 'cleaning_in_progress', 'inspected'].map((status) => <option key={status} value={status}>{status.replace(/_/g, ' ')}</option>)}</select>}
                                </div>
                              </div>)}
                              {!room.physicalRooms?.length && <p className='text-xs text-gray-500'>No physical rooms have been added to this category.</p>}
                            </div></div>
                          </section>)}
                        </div> : <p className='mt-3 text-xs text-gray-500'>No room categories yet.</p>}
                      </div>
                    </div>
                    <div className='pt-3 border-t border-gray-200 dark:border-gray-700 flex items-center justify-between'>
                      <div>
                        <span className='font-bold text-blue-600 dark:text-blue-400'>â‚¹{h.price}</span>
                        <span className='text-xs text-gray-500'> / night · Status: {h.status || 'pending'}</span>
                      </div>
                      {user.role !== 'hotel_manager' && <div className='flex gap-2'>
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
                      </div>}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {(activeTab === 'orders' || activeTab === 'checkins' || activeTab === 'checkouts') && (
          <div className='bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-x-auto'>
            {visibleOrders.length === 0 ? (
              <p className='p-8 text-center text-gray-500 dark:text-gray-400'>
                No bookings found for your properties yet.
              </p>
            ) : (
              <table className='w-full min-w-[850px] text-left border-collapse'>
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
                  {visibleOrders.map((order) => (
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
                        {new Date(order.checkInDate).toLocaleDateString()} â†’{' '}
                        {new Date(order.checkOutDate).toLocaleDateString()}
                      </td>
                      <td className='p-4 text-xs'>
                        <span className='uppercase font-semibold text-gray-800 dark:text-gray-200'>
                          {order.paymentMethod || 'not selected'}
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
                      <td className='p-4 font-bold text-gray-900 dark:text-white'>â‚¹{order.totalPrice}</td>
                      <td className='p-4'>
                        <span className='px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300 capitalize'>
                          {order.status}
                        </span>
                      </td>
                      <td className='p-4'>
                        <select
                          value={['checked_in', 'checked_out'].includes(order.status) ? order.status : ''}
                          onChange={(e) => e.target.value && handleOrderStatus(order._id, e.target.value)}
                          className='px-2 py-1 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-xs'
                        >
                          <option value=''>Operations</option>
                          {order.status === 'confirmed' && order.paymentStatus === 'paid' && <option value='checked_in'>Check in</option>}
                          {order.status === 'checked_in' && <option value='checked_out'>Check out</option>}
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

        {activeTab === 'housekeeping' && (
          <section className='space-y-3 rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800'>
            <h2 className='text-lg font-bold'>Housekeeping queue</h2>
            {roomRows.filter(({ unit }) => unit.status !== 'occupied' && unit.status !== 'maintenance' && !['clean', 'inspected'].includes(unit.housekeepingStatus || 'clean')).map(({ hotel, room, unit }) => <div key={unit._id} className='flex flex-wrap items-center justify-between gap-3 border-b py-3 last:border-0'><div><p className='font-semibold'>{hotel.name} · {unit.roomNumber}</p><p className='text-xs text-gray-500'>{room.name} · {unit.status} · {unit.housekeepingStatus || 'clean'}</p></div><select value={unit.housekeepingStatus || 'clean'} onChange={(event) => updatePhysicalRoom(hotel._id, room._id, unit._id, { housekeepingStatus: event.target.value })} className='rounded-lg border bg-transparent px-3 py-2 text-sm'>{['dirty', 'cleaning_in_progress', 'inspected', 'clean'].map((status) => <option key={status} value={status}>{status.replace(/_/g, ' ')}</option>)}</select></div>)}
            {!roomRows.some(({ unit }) => unit.status !== 'occupied' && unit.status !== 'maintenance' && !['clean', 'inspected'].includes(unit.housekeepingStatus || 'clean')) && <p className='py-5 text-center text-sm text-gray-500'>No rooms need housekeeping.</p>}
          </section>
        )}

        {activeTab === 'maintenance' && (
          <section className='space-y-3 rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800'>
            <h2 className='text-lg font-bold'>Maintenance rooms</h2>
            {roomRows.map(({ hotel, room, unit }) => <div key={unit._id} className='flex flex-wrap items-center justify-between gap-3 border-b py-3 last:border-0'><div><p className='font-semibold'>{hotel.name} · {unit.roomNumber}</p><p className='text-xs text-gray-500'>{room.name} · {unit.maintenanceDetails || unit.notes || 'No maintenance note'}</p></div><div className='flex gap-2'><button onClick={() => { const details = window.prompt('Describe the maintenance issue:', unit.maintenanceDetails || ''); if (details !== null) void updatePhysicalRoom(hotel._id, room._id, unit._id, { maintenanceDetails: details }); }} className='rounded-lg border px-3 py-2 text-sm'>Update issue</button>{unit.status === 'maintenance' && <button onClick={() => { const clear = window.confirm('Has maintenance been completed? This returns the room to housekeeping before it can be sold.'); if (clear) void updatePhysicalRoom(hotel._id, room._id, unit._id, { maintenanceDetails: '' }); }} className='rounded-lg bg-blue-600 px-3 py-2 text-sm text-white'>Complete maintenance</button>}</div></div>)}
            {!roomRows.some(({ unit }) => unit.status === 'maintenance' || unit.maintenanceDetails) && <p className='py-5 text-center text-sm text-gray-500'>No maintenance items.</p>}
          </section>
        )}

        {activeTab === 'reports' && <section className='grid gap-3 sm:grid-cols-2 lg:grid-cols-3'>{dashboardStats.map(([label, value]) => <article key={label} className='rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800'><p className='text-xs text-gray-500'>{label}</p><p className='mt-1 text-2xl font-bold'>{label === 'Collected revenue' ? `₹${value.toLocaleString('en-IN')}` : value}</p></article>)}</section>}

        {activeTab === 'profile' && <section className='max-w-xl space-y-2 rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-800'><h2 className='text-lg font-bold'>Staff profile</h2><p><span className='text-gray-500'>Name:</span> {user.name}</p><p><span className='text-gray-500'>Email:</span> {user.email}</p><p className='text-sm text-gray-500'>Hotel managers cannot change hotel ownership, payouts or account role. Contact the hotel owner to update your access.</p></section>}
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className='fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50'>
          <div className='max-h-[calc(100dvh-2rem)] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl bg-white p-4 shadow-xl sm:p-6 dark:bg-gray-800'>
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
              <input type='text' placeholder='Street address' value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white' />
              <div className='grid grid-cols-2 gap-2'>
                <input placeholder='State' value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white' />
                <input required placeholder='Country' value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white' />
                <input placeholder='PIN code' value={form.pinCode} onChange={(e) => setForm({ ...form, pinCode: e.target.value })} className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white' />
                <input type='tel' placeholder='Contact number' value={form.contactNumber} onChange={(e) => setForm({ ...form, contactNumber: e.target.value })} className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white' />
                <input type='email' placeholder='Contact email' value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white' />
                <input type='time' aria-label='Check-in time' value={form.checkInTime} onChange={(e) => setForm({ ...form, checkInTime: e.target.value })} className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white' />
                <input type='time' aria-label='Check-out time' value={form.checkOutTime} onChange={(e) => setForm({ ...form, checkOutTime: e.target.value })} className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white' />
              </div>
              <input placeholder='Amenities (comma separated)' value={form.amenities} onChange={(e) => setForm({ ...form, amenities: e.target.value })} className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white' />
              <textarea placeholder='Cancellation policy' rows={2} value={form.cancellationPolicy} onChange={(e) => setForm({ ...form, cancellationPolicy: e.target.value })} className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white' />
              <input
                type='text'
                placeholder='City / Location (e.g. Darjeeling, West Bengal)'
                required
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white'
              />
              <div className='grid grid-cols-1 gap-2'>
                <input
                  type='number'
                  placeholder='Price/night'
                  required
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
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
              <label className='block rounded-lg border border-dashed border-gray-300 p-3 text-sm text-gray-600 dark:border-gray-600 dark:text-gray-300'>
                Upload a hotel image (JPG, PNG, WebP · up to 5 MB)
                <input type='file' accept='image/jpeg,image/png,image/webp' className='mt-2 block w-full text-xs' onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (!file) return;
                  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
                    toast.error('Choose a JPG, PNG, or WebP image up to 5 MB');
                    return;
                  }
                  setHotelImageFile(file);
                }} />
                {hotelImageFile && <span className='mt-1 block text-xs'>{hotelImageFile.name}</span>}
              </label>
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
          <div className='max-h-[calc(100dvh-2rem)] w-full max-w-md space-y-4 overflow-y-auto rounded-2xl bg-white p-4 shadow-xl sm:p-6 dark:bg-gray-800'>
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
              </div>
              <textarea
                required
                rows={2}
                placeholder='Unique room numbers (e.g. 101, 102, 103)'
                value={roomForm.roomNumbers}
                onChange={(e) => setRoomForm({ ...roomForm, roomNumbers: e.target.value })}
                className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm'
              />
              <div className='grid grid-cols-2 gap-3'>
                <input placeholder='Floor (optional)' value={roomForm.floor} onChange={(e) => setRoomForm({ ...roomForm, floor: e.target.value })} className='w-full rounded-lg border border-gray-300 bg-white px-2 py-2 text-sm dark:border-gray-600 dark:bg-gray-700 dark:text-white' />
                <label className='text-xs text-gray-500'>Capacity per room<input type='number' min={1} max={30} value={roomForm.maxCapacity} onChange={(e) => setRoomForm({ ...roomForm, maxCapacity: e.target.value })} className='mt-1 w-full rounded-lg border border-gray-300 bg-white px-2 py-2 text-sm dark:border-gray-600 dark:bg-gray-700 dark:text-white' /></label>
              </div>
              <div className='grid grid-cols-2 gap-2'>
                <label className='text-xs text-gray-500'>Max adults<input type='number' min={1} value={roomForm.maxAdults} onChange={(e) => setRoomForm({ ...roomForm, maxAdults: e.target.value })} className='mt-1 w-full rounded-lg border border-gray-300 bg-white px-2 py-2 text-sm dark:border-gray-600 dark:bg-gray-700 dark:text-white' /></label>
                <label className='text-xs text-gray-500'>Max children<input type='number' min={0} value={roomForm.maxChildren} onChange={(e) => setRoomForm({ ...roomForm, maxChildren: e.target.value })} className='mt-1 w-full rounded-lg border border-gray-300 bg-white px-2 py-2 text-sm dark:border-gray-600 dark:bg-gray-700 dark:text-white' /></label>
                <input placeholder='Bed type' value={roomForm.bedType} onChange={(e) => setRoomForm({ ...roomForm, bedType: e.target.value })} className='w-full rounded-lg border border-gray-300 bg-white px-2 py-2 text-sm dark:border-gray-600 dark:bg-gray-700 dark:text-white' />
                <label className='text-xs text-gray-500'>Beds<input type='number' min={1} value={roomForm.bedCount} onChange={(e) => setRoomForm({ ...roomForm, bedCount: e.target.value })} className='mt-1 w-full rounded-lg border border-gray-300 bg-white px-2 py-2 text-sm dark:border-gray-600 dark:bg-gray-700 dark:text-white' /></label>
                <label className='text-xs text-gray-500'>Extra guest charge<input type='number' min={0} value={roomForm.extraPersonCharge} onChange={(e) => setRoomForm({ ...roomForm, extraPersonCharge: e.target.value })} className='mt-1 w-full rounded-lg border border-gray-300 bg-white px-2 py-2 text-sm dark:border-gray-600 dark:bg-gray-700 dark:text-white' /></label>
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
    </main>
  );
}
