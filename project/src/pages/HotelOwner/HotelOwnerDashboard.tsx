import { useCallback, useEffect, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';
import toast from 'react-hot-toast';
import { BarChart3, Building2, CalendarDays, CircleDollarSign, Hotel, Home, Loader2, MapPin, Navigation, Plus, RefreshCw, Settings, Trash2, UploadCloud, Users, Wallet, Pencil, X } from 'lucide-react';
import { API_BASE } from '../../config/api';
import { useAuth } from '../../contexts/AuthContext';
import PartnerDashboardNav from '../../components/PartnerDashboardNav';
import OwnerVerificationPage from '../../components/OwnerVerificationPage';
import HotelOwnerManagersSection from './HotelOwnerManagersSection';

interface OwnerHotel {
  _id: string;
  name: string;
  location: string;
  address?: string;
  description?: string;
  locationId?: string;
  googleMapsLink?: string;
  coordinates?: { lat?: number; lng?: number };
  images?: string[];
  amenities?: string[];
  price?: number;
  status?: string;
  checkInTime?: string;
  checkOutTime?: string;
  allowEarlyCheckIn?: boolean;
  allowLateCheckOut?: boolean;
  manager?: string | { _id: string; name?: string; email?: string };
  managers?: Array<string | { _id: string; name?: string; email?: string }>;
  owners?: Array<string | { _id: string; name?: string; email?: string }>;
  rooms?: OwnerRoom[];
}

interface OwnerRoom {
  _id?: string;
  name?: string;
  type?: string;
  price?: number;
  roomNumbers?: string[];
  physicalRooms?: Array<{ roomNumber?: string }>;
  totalRooms?: number;
  availableRooms?: number;
  maxAdults?: number;
  maxChildren?: number;
  bedType?: string;
  bedCount?: number;
  extraPersonCharge?: number;
  facilities?: string[];
}

interface OwnerProfile {
  name: string; email: string; phone: string; vendorBusinessName: string; vendorLegalName?: string;
  vendorBusinessAddress: string; vendorGstin?: string; vendorApplicationStatus: string;
  vendorKycStatus: string; vendorBankVerificationStatus: string; razorpayLinkedAccountStatus: string;
  vendorSettlementStatus: string;
  documentsStatus: string;
}

interface FinanceEntry {
  _id: string; entryType: string; bookingId: string; category: string; amountPaise: number;
  transferStatus?: string; settlementStatus?: string; createdAt: string;
}

interface OwnerStats {
  totalHotels: number;
  verifiedHotels: number;
  pendingHotels: number;
  totalBookings: number;
  arrivalsToday: number;
  departuresToday: number;
  grossBookingValuePaise: number;
  platformCommissionPaise: number;
  providerEarningsPaise: number;
  pendingTransfers: number;
  successfulTransfers: number;
  refunds: number;
}

interface OwnerBooking {
  _id: string;
  hotel?: { name?: string; location?: string };
  user?: { name?: string; email?: string };
  roomName?: string;
  checkInDate: string;
  checkOutDate: string;
  totalPrice: number;
  status: string;
  paymentStatus: string;
  transferStatus?: string;
  settlementStatus?: string;
}

interface ManagerInvite {
  _id: string;
  email: string;
  employeeName: string;
  status: 'pending' | 'accepted' | 'revoked' | 'expired';
  expiresAt: string;
  hotelId?: { _id: string; name?: string } | string;
}

interface ManagerAssignment {
  _id: string;
  assignmentStatus: 'active' | 'revoked';
  assignedAt: string;
  revokedAt?: string;
  managerId?: { _id: string; name?: string; email?: string; phone?: string } | string;
  assignedBy?: { _id: string; name?: string; email?: string } | string;
  ownerId?: { _id: string; name?: string; email?: string } | string;
  hotelId?: { _id: string; name?: string } | string;
}

type OwnerData = { hotels: OwnerHotel[]; stats: OwnerStats };
type LocationOption = { _id?: string; name: string; city?: string };
type RoomDraft = { name: string; type: string; price: string; maxAdults: string; maxChildren: string; bedType: string; bedCount: string; extraPersonCharge: string; roomNumbers: string; facilities: string };

const defaultLocations: LocationOption[] = ['Goa Beach Area', 'Jaipur', 'Kerala Backwaters', 'Kolkata', 'Manali', 'Mumbai', 'Varanasi'].map((name) => ({ name }));
const emptyHotelForm = () => ({ name: '', location: '', locationId: '', address: '', description: '', checkInTime: '', checkOutTime: '', allowEarlyCheckIn: false, allowLateCheckOut: false, googleMapsLink: '', lat: '', lng: '', price: '', amenities: '' });
const emptyRoom = (): RoomDraft => ({ name: '', type: 'Standard', price: '', maxAdults: '2', maxChildren: '0', bedType: 'Queen', bedCount: '1', extraPersonCharge: '0', roomNumbers: '', facilities: '' });
const ownerSectionToTab: Record<string, 'overview' | 'hotels' | 'bookings' | 'managers' | 'finance' | 'reports' | 'profile' | 'verification'> = {
  home: 'overview', hotels: 'hotels', bookings: 'bookings', managers: 'managers',
  finance: 'finance', reports: 'reports', profile: 'profile', verification: 'verification',
};

const emptyStats: OwnerStats = {
  totalHotels: 0, verifiedHotels: 0, pendingHotels: 0, totalBookings: 0,
  arrivalsToday: 0, departuresToday: 0, grossBookingValuePaise: 0,
  platformCommissionPaise: 0, providerEarningsPaise: 0, pendingTransfers: 0,
  successfulTransfers: 0, refunds: 0,
};

const normalizeManagerPhone = (value: string): string => {
  const normalized = value.trim().replace(/[\s()-]/g, '');
  return /^\+[1-9]\d{7,14}$/.test(normalized) ? normalized : '';
};

export default function HotelOwnerDashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { section } = useParams<{ section: string }>();
  const [data, setData] = useState<OwnerData>({ hotels: [], stats: emptyStats });
  const [bookings, setBookings] = useState<OwnerBooking[]>([]);
  const [invitations, setInvitations] = useState<ManagerInvite[]>([]);
  const [assignments, setAssignments] = useState<ManagerAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [addingRoomCategories, setAddingRoomCategories] = useState(false);
  const [creatingHotel, setCreatingHotel] = useState(false);
  const [editingHotelId, setEditingHotelId] = useState<string | null>(null);
  const [profile, setProfile] = useState<OwnerProfile | null>(null);
  const [profileForm, setProfileForm] = useState({ businessName: '', legalName: '', businessAddress: '', gstin: '' });
  const [financeEntries, setFinanceEntries] = useState<FinanceEntry[]>([]);
  const [financeTotals, setFinanceTotals] = useState<Record<string, number>>({});
  const [hotelForm, setHotelForm] = useState(emptyHotelForm);
  const [locations, setLocations] = useState<LocationOption[]>(defaultLocations);
  const [hotelPhotos, setHotelPhotos] = useState<File[]>([]);
  const [photoUrls, setPhotoUrls] = useState('');
  const [roomCategories, setRoomCategories] = useState<RoomDraft[]>([emptyRoom()]);
  const [editingRoom, setEditingRoom] = useState<{ hotelId: string; roomId: string } | null>(null);
  const [roomDraft, setRoomDraft] = useState<RoomDraft>(emptyRoom());
  const [inviteForm, setInviteForm] = useState({ hotelId: '', name: '', email: '', phone: '', password: '' });
  const [managerEdit, setManagerEdit] = useState<{ hotelId: string; managerId: string; name: string; email: string; phone: string; password: string } | null>(null);
  const [linkExistingManager, setLinkExistingManager] = useState(false);
  const [inviteLink, setInviteLink] = useState('');
  const token = localStorage.getItem('token');
  const tab = ownerSectionToTab[section || ''] || 'overview';

  useEffect(() => {
    if (!ownerSectionToTab[section || '']) navigate('/hotel-owner/dashboard/home', { replace: true });
  }, [section, navigate]);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    const config = { headers: { Authorization: `Bearer ${token}` }, withCredentials: true };
    try {
      const [dashboard, ownerBookings, invites, managerAssignments, profileResponse, financeResponse] = await Promise.all([
        axios.get<OwnerData>(`${API_BASE}/api/hotel-owner/dashboard`, config),
        axios.get<OwnerBooking[]>(`${API_BASE}/api/hotel-owner/bookings`, config),
        axios.get<ManagerInvite[]>(`${API_BASE}/api/hotel-owner/invitations`, config),
        axios.get<ManagerAssignment[]>(`${API_BASE}/api/hotel-owner/assignments`, config),
        axios.get<OwnerProfile>(`${API_BASE}/api/hotel-owner/profile`, config),
        axios.get<{ totals: Record<string, number>; entries: FinanceEntry[] }>(`${API_BASE}/api/marketplace-finance/vendor`, config),
      ]);
      setData({ hotels: Array.isArray(dashboard.data.hotels) ? dashboard.data.hotels : [], stats: { ...emptyStats, ...dashboard.data.stats } });
      setBookings(Array.isArray(ownerBookings.data) ? ownerBookings.data : []);
      setInvitations(Array.isArray(invites.data) ? invites.data : []);
      setAssignments(Array.isArray(managerAssignments.data) ? managerAssignments.data : []);
      setProfile(profileResponse.data);
      setProfileForm({ businessName: profileResponse.data.vendorBusinessName || '', legalName: profileResponse.data.vendorLegalName || '', businessAddress: profileResponse.data.vendorBusinessAddress || '', gstin: profileResponse.data.vendorGstin || '' });
      setFinanceTotals(financeResponse.data?.totals || {});
      setFinanceEntries(Array.isArray(financeResponse.data?.entries) ? financeResponse.data.entries : []);
    } catch (error) {
      const message = axios.isAxiosError<{ message?: string }>(error) ? error.response?.data?.message : undefined;
      toast.error(message || 'Could not load your hotel owner dashboard.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    axios.get<unknown>(`${API_BASE}/api/locations`).then(({ data: response }) => {
      const options = Array.isArray(response) ? response : typeof response === 'object' && response !== null && Array.isArray((response as { locations?: unknown }).locations) ? (response as { locations: LocationOption[] }).locations : [];
      if (options.length) {
        const merged = new Map<string, LocationOption>();
        [...defaultLocations, ...options.filter((item): item is LocationOption => Boolean(item && typeof item.name === 'string'))]
          .forEach((item) => merged.set(item.name.toLowerCase(), item));
        setLocations([...merged.values()]);
      }
    }).catch(() => undefined);
  }, []);

  const detectHotelGps = () => {
    if (!navigator.geolocation) return toast.error('Location is not available in this browser.');
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      const lat = coords.latitude.toFixed(6);
      const lng = coords.longitude.toFixed(6);
      setHotelForm((current) => ({ ...current, lat, lng, googleMapsLink: `https://maps.google.com/?q=${lat},${lng}` }));
      toast.success('Map location added.');
    }, () => toast.error('Could not detect your location. Allow location access and try again.'));
  };

  const saveHotel = async (event: FormEvent) => {
    event.preventDefault();
    let savedHotelId: string | null = null;
    const images = photoUrls.split(/[\n,]/).map((url) => url.trim()).filter(Boolean);
    if ((!editingHotelId || addingRoomCategories) && (!roomCategories.length || roomCategories.some((room) => !room.name.trim() || !room.price || !room.roomNumbers.trim()))) {
      return toast.error('Complete each room with a category name, nightly price, and room numbers.');
    }
    const existingImages = editingHotelId ? data.hotels.find((hotel) => hotel._id === editingHotelId)?.images?.length || 0 : 0;
    if (images.some((url) => !/^https:\/\//i.test(url)) || existingImages + images.length + hotelPhotos.length > 10) {
      return toast.error('Use secure photo URLs and add no more than 10 hotel photos.');
    }
    try {
      const auth = { headers: { Authorization: `Bearer ${token}` }, withCredentials: true };
      const serializeRoom = (room: RoomDraft) => ({
        ...room,
        price: Number(room.price), maxAdults: Number(room.maxAdults), maxChildren: Number(room.maxChildren),
        bedCount: Number(room.bedCount), extraPersonCharge: Number(room.extraPersonCharge || 0),
        roomNumbers: room.roomNumbers.split(/[\n,]/).map((value) => value.trim()).filter(Boolean),
        facilities: room.facilities.split(',').map((item) => item.trim()).filter(Boolean),
      });
      const payload = editingHotelId ? {
        ...hotelForm,
        amenities: hotelForm.amenities.split(',').map((item) => item.trim()).filter(Boolean),
        coordinates: hotelForm.lat && hotelForm.lng ? { lat: Number(hotelForm.lat), lng: Number(hotelForm.lng) } : undefined,
        ...(images.length ? { images } : {}),
      } : {
        name: hotelForm.name,
        location: hotelForm.location,
        locationId: hotelForm.locationId || undefined,
        address: hotelForm.address,
        description: hotelForm.description,
        price: hotelForm.price ? Number(hotelForm.price) : 0,
        checkInTime: hotelForm.checkInTime,
        checkOutTime: hotelForm.checkOutTime,
        allowEarlyCheckIn: hotelForm.allowEarlyCheckIn,
        allowLateCheckOut: hotelForm.allowLateCheckOut,
        googleMapsLink: hotelForm.googleMapsLink,
        coordinates: hotelForm.lat && hotelForm.lng ? { lat: Number(hotelForm.lat), lng: Number(hotelForm.lng) } : undefined,
        images,
        amenities: hotelForm.amenities.split(',').map((item) => item.trim()).filter(Boolean),
        rooms: roomCategories.map(serializeRoom),
      };
      const response = await axios.request<{ _id: string }>({
        method: editingHotelId ? 'PUT' : 'POST',
        url: editingHotelId ? `${API_BASE}/api/hotel-owner/hotels/${editingHotelId}` : `${API_BASE}/api/hotel-owner/hotels`,
        data: payload,
        ...auth,
      });
      savedHotelId = response.data._id;
      if (editingHotelId && addingRoomCategories) {
        await axios.post(`${API_BASE}/api/hotel-owner/hotels/${editingHotelId}/rooms`,
          { rooms: roomCategories.map(serializeRoom) }, auth);
      }
      setPhotoUrls('');
      if (hotelPhotos.length) {
        const upload = new FormData();
        hotelPhotos.forEach((file) => upload.append('images', file));
        await axios.post(`${API_BASE}/api/hotel-owner/hotels/${response.data._id}/images`, upload, {
          ...auth,
        });
      }
      setHotelForm(emptyHotelForm());
      setHotelPhotos([]);
      setPhotoUrls('');
      setRoomCategories([emptyRoom()]);
      setAddingRoomCategories(false);
      setCreatingHotel(false);
      setEditingHotelId(null);
      toast.success(editingHotelId ? 'Hotel updated.' : 'Hotel submitted for review.');
      await load();
    } catch (error) {
      const message = axios.isAxiosError<{ message?: string }>(error) ? error.response?.data?.message || 'Could not save hotel.' : 'Could not save hotel.';
      if (savedHotelId) {
        toast.error(`Hotel details were saved, but a follow-up step failed: ${message}`);
        setEditingHotelId(savedHotelId);
        await load();
      } else {
        toast.error(message);
      }
    }
  };

  const submitRoomUpdate = async (event: FormEvent) => {
    event.preventDefault();
    if (!editingRoom) return;
    const roomNumbers = roomDraft.roomNumbers.split(/[\n,]/).map((value) => value.trim()).filter(Boolean);
    if (!roomDraft.name.trim() || !roomNumbers.length || !roomDraft.price) return toast.error('Add a category name, price and at least one room number.');
    try {
      await axios.put(`${API_BASE}/api/hotel-owner/hotels/${editingRoom.hotelId}/rooms/${editingRoom.roomId}`, {
        ...roomDraft,
        price: Number(roomDraft.price), maxAdults: Number(roomDraft.maxAdults), maxChildren: Number(roomDraft.maxChildren),
        bedCount: Number(roomDraft.bedCount), extraPersonCharge: Number(roomDraft.extraPersonCharge || 0), roomNumbers,
        facilities: roomDraft.facilities.split(',').map((item) => item.trim()).filter(Boolean),
      }, { headers: { Authorization: `Bearer ${token}` }, withCredentials: true });
      toast.success('Room category updated.');
      setEditingRoom(null);
      await load();
    } catch (error) {
      toast.error(axios.isAxiosError<{ message?: string }>(error) ? error.response?.data?.message || 'Could not update room category.' : 'Could not update room category.');
    }
  };

  const deleteRoomCategory = async (hotelId: string, roomId: string) => {
    if (!window.confirm('Delete this room category? Categories linked to bookings cannot be deleted.')) return;
    try {
      await axios.delete(`${API_BASE}/api/hotel-owner/hotels/${hotelId}/rooms/${roomId}`, { headers: { Authorization: `Bearer ${token}` }, withCredentials: true });
      toast.success('Room category deleted.');
      await load();
    } catch (error) {
      toast.error(axios.isAxiosError<{ message?: string }>(error) ? error.response?.data?.message || 'Could not delete room category.' : 'Could not delete room category.');
    }
  };

  const createManagerAccount = async (event: FormEvent) => {
    event.preventDefault();
    if (!inviteForm.hotelId) return toast.error('Choose one of your hotels.');
    const phone = normalizeManagerPhone(inviteForm.phone);
    if (!phone) return toast.error('Enter a valid international phone number, including the + country code (for example, +919876543210).');
    try {
      if (linkExistingManager) {
        const response = await axios.post<{ invitationUrl: string; delivery: string }>(
          `${API_BASE}/api/hotel-owner/hotels/${inviteForm.hotelId}/invitations`,
          { name: inviteForm.name, email: inviteForm.email, phone },
          { headers: { Authorization: `Bearer ${token}` }, withCredentials: true },
        );
        setInviteLink(response.data.invitationUrl);
        toast.success(response.data.delivery === 'email' ? 'Invitation email sent. The manager must accept using their existing login.' : 'Invitation link created. The manager must accept using their existing login.');
        setInviteForm({ hotelId: '', name: '', email: '', phone: '', password: '' });
        await load();
        return;
      }
      const response = await axios.post<{ manager: { email: string; name: string } }>(
        `${API_BASE}/api/hotel-owner/hotels/${inviteForm.hotelId}/managers`,
        { name: inviteForm.name, email: inviteForm.email, phone, password: inviteForm.password },
        { headers: { Authorization: `Bearer ${token}` }, withCredentials: true },
      );
      toast.success(`Manager account created for ${response.data.manager.email}. Share the login details privately.`);
      setInviteForm({ hotelId: '', name: '', email: '', phone: '', password: '' });
      setInviteLink('');
      await load();
    } catch (error) {
      toast.error(axios.isAxiosError<{ message?: string }>(error) ? error.response?.data?.message || 'Could not create invitation.' : 'Could not create invitation.');
    }
  };

  const updateManagerAccount = async (event: FormEvent) => {
    event.preventDefault();
    if (!managerEdit) return;
    const phone = normalizeManagerPhone(managerEdit.phone);
    if (!phone) return toast.error('Enter a valid international phone number, including the + country code (for example, +919876543210).');
    try {
      await axios.put(`${API_BASE}/api/hotel-owner/hotels/${managerEdit.hotelId}/managers/${managerEdit.managerId}`, {
        name: managerEdit.name, email: managerEdit.email, phone, password: managerEdit.password || undefined,
      }, { headers: { Authorization: `Bearer ${token}` }, withCredentials: true });
      toast.success('Manager details updated. Give the manager their new login email or password privately.');
      setManagerEdit(null);
      await load();
    } catch (error) {
      toast.error(axios.isAxiosError<{ message?: string }>(error) ? error.response?.data?.message || 'Could not update manager details.' : 'Could not update manager details.');
    }
  };

  const revokeManager = async (hotelId: string, managerId: string) => {
    if (!window.confirm('Remove this manager from the hotel? Their manager access will stop immediately. The account and booking history will be kept.')) return;
    try {
      await axios.delete(`${API_BASE}/api/hotel-owner/hotels/${hotelId}/managers/${managerId}`, {
        headers: { Authorization: `Bearer ${token}` }, withCredentials: true,
      });
      toast.success('Manager access removed from this hotel.');
      await load();
    } catch (error) {
      toast.error(axios.isAxiosError<{ message?: string }>(error) ? error.response?.data?.message || 'Could not revoke manager.' : 'Could not revoke manager.');
    }
  };

  const revokeInvitation = async (id: string) => {
    try {
      await axios.delete(`${API_BASE}/api/hotel-owner/invitations/${id}`, {
        headers: { Authorization: `Bearer ${token}` }, withCredentials: true,
      });
      toast.success('Invitation revoked.');
      await load();
    } catch (error) {
      toast.error(axios.isAxiosError<{ message?: string }>(error) ? error.response?.data?.message || 'Could not revoke invitation.' : 'Could not revoke invitation.');
    }
  };

  const saveProfile = async (event: FormEvent) => {
    event.preventDefault();
    try {
      await axios.put(`${API_BASE}/api/hotel-owner/profile`, profileForm, { headers: { Authorization: `Bearer ${token}` }, withCredentials: true });
      toast.success('Business profile updated.');
      await load();
    } catch (error) {
      toast.error(axios.isAxiosError<{ message?: string }>(error) ? error.response?.data?.message || 'Could not update business profile.' : 'Could not update business profile.');
    }
  };

  const money = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

  if (loading && data.hotels.length === 0) return <div className='flex min-h-screen items-center justify-center'><Loader2 className='h-8 w-8 animate-spin text-blue-600' /></div>;

  return (
    <main className='min-h-screen bg-slate-50 pb-24 text-slate-900 dark:bg-gray-950 dark:text-white md:pl-64 md:pb-8'>
      <PartnerDashboardNav activeId={tab} onChange={(id) => navigate(`/hotel-owner/dashboard/${id === 'overview' ? 'home' : id}`)} primaryIds={['overview', 'hotels', 'bookings', 'managers']} items={[
        { id: 'overview', label: 'Home', icon: <Home className='h-5 w-5' /> },
        { id: 'hotels', label: 'My hotels', icon: <Hotel className='h-5 w-5' /> },
        { id: 'bookings', label: 'Bookings', icon: <CalendarDays className='h-5 w-5' /> },
        { id: 'managers', label: 'My team', icon: <Users className='h-5 w-5' /> },
        { id: 'finance', label: 'Earnings', icon: <Wallet className='h-5 w-5' /> },
        { id: 'reports', label: 'Reports', icon: <BarChart3 className='h-5 w-5' /> },
        { id: 'profile', label: 'Profile & help', icon: <Settings className='h-5 w-5' /> },
        { id: 'verification', label: 'Verification & payouts', icon: <Building2 className='h-5 w-5' /> },
      ]} />
      <div className='mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8'>
        <header className='flex flex-wrap items-center justify-between gap-3'>
          <div><p className='text-sm text-blue-600'>Hotel owner</p><h1 className='text-3xl font-bold'>Welcome, {user?.name}</h1><p className='mt-1 text-sm text-slate-500'>See how your hotel is doing and take care of today’s tasks.</p></div>
          <div className='flex gap-2'><button onClick={() => void load()} className='rounded-xl border px-3 py-2 text-sm'><RefreshCw className='mr-2 inline h-4 w-4' />Refresh</button><button onClick={logout} className='rounded-xl border px-3 py-2 text-sm'>Sign out</button></div>
        </header>
        {tab === 'overview' && <>
          <section className='grid gap-4 sm:grid-cols-2 lg:grid-cols-4'>
            <Stat label='Hotels' value={`${data.stats.totalHotels}`} detail={`${data.stats.verifiedHotels} verified · ${data.stats.pendingHotels} pending`} icon={<Hotel />} />
            <Stat label='Bookings' value={`${data.stats.totalBookings}`} detail={`${data.stats.arrivalsToday} arrivals · ${data.stats.departuresToday} departures today`} icon={<CalendarDays />} />
            <Stat label='Gross booking value' value={money(data.stats.grossBookingValuePaise)} detail={`${data.stats.refunds} refunds`} icon={<CircleDollarSign />} />
            <Stat label='Provider earnings' value={money(data.stats.providerEarningsPaise)} detail={`${data.stats.pendingTransfers} transfers pending · ${data.stats.successfulTransfers} processed`} icon={<Building2 />} />
          </section>
          <section className='grid gap-4 md:grid-cols-3'>
            <Stat label='Platform commission' value={money(data.stats.platformCommissionPaise)} detail='Historical commission snapshots' icon={<CircleDollarSign />} />
            <Stat label='Rooms across hotels' value={`${data.hotels.reduce((sum, hotel) => sum + (hotel.rooms?.length || 0), 0)}`} detail='Room categories' icon={<Hotel />} />
            <Stat label='Active managers' value={`${assignments.filter((assignment) => assignment.assignmentStatus === 'active').length}`} detail='Managers connected to your hotels' icon={<Users />} />
          </section>
        </>}

        {tab === 'hotels' && <section className='space-y-4'>
          <div className='flex flex-wrap items-center justify-between gap-2'><h2 className='text-xl font-bold'>My Hotels</h2><button onClick={() => { setEditingHotelId(null); setHotelForm(emptyHotelForm()); setHotelPhotos([]); setPhotoUrls(''); setRoomCategories([emptyRoom()]); setCreatingHotel((value) => !value); }} className='rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white'><Plus className='mr-1 inline h-4 w-4' />Add hotel</button></div>
          {creatingHotel && <form onSubmit={saveHotel} className='space-y-5 rounded-2xl border bg-white p-4 dark:bg-gray-900 md:p-6'>
            <section className='space-y-3'><h3 className='font-semibold'>Hotel details</h3><div className='grid gap-3 md:grid-cols-2'>
              <label className='text-sm font-medium'>Hotel name<input required maxLength={180} placeholder='Hotel name' value={hotelForm.name} onChange={(e) => setHotelForm({ ...hotelForm, name: e.target.value })} className='mt-1 w-full rounded-lg border bg-transparent p-2' /></label>
              <label className='text-sm font-medium'>Select Location<select required value={hotelForm.locationId || hotelForm.location} onChange={(event) => { const choice = locations.find((item) => (item._id || item.name) === event.target.value); setHotelForm({ ...hotelForm, location: choice?.name || event.target.value, locationId: choice?._id || '' }); }} className='mt-1 w-full rounded-lg border bg-white p-2 dark:border-gray-700 dark:bg-gray-800'><option value=''>Choose a location</option>{locations.map((item) => <option key={item._id || item.name} value={item._id || item.name}>{item.name}{item.city && item.city !== item.name ? ` · ${item.city}` : ''}</option>)}</select></label>
              <label className='text-sm font-medium md:col-span-2'>Street address<input required maxLength={500} placeholder='Street address' value={hotelForm.address} onChange={(e) => setHotelForm({ ...hotelForm, address: e.target.value })} className='mt-1 w-full rounded-lg border bg-transparent p-2' /></label>
              <label className='text-sm font-medium md:col-span-2'>Description<textarea maxLength={2000} rows={3} placeholder='Tell guests about your hotel' value={hotelForm.description} onChange={(e) => setHotelForm({ ...hotelForm, description: e.target.value })} className='mt-1 w-full rounded-lg border bg-transparent p-2' /></label>
              <label className='text-sm font-medium'>Starting price per night (₹)<input type='number' min='0' step='0.01' value={hotelForm.price} onChange={(e) => setHotelForm({ ...hotelForm, price: e.target.value })} className='mt-1 w-full rounded-lg border bg-transparent p-2' /></label>
              <label className='text-sm font-medium'>Hotel facilities<input placeholder='Wi-Fi, parking, restaurant' value={hotelForm.amenities} onChange={(e) => setHotelForm({ ...hotelForm, amenities: e.target.value })} className='mt-1 w-full rounded-lg border bg-transparent p-2' /><span className='text-xs text-slate-500'>Separate facilities with commas.</span></label>
              <label className='text-sm font-medium'>Check-in time<input type='time' value={hotelForm.checkInTime} onChange={(e) => setHotelForm({ ...hotelForm, checkInTime: e.target.value })} className='mt-1 w-full rounded-lg border bg-transparent p-2' /></label>
              <label className='text-sm font-medium'>Check-out time<input type='time' value={hotelForm.checkOutTime} onChange={(e) => setHotelForm({ ...hotelForm, checkOutTime: e.target.value })} className='mt-1 w-full rounded-lg border bg-transparent p-2' /></label>
            </div><div className='flex flex-wrap gap-5 text-sm'><label className='flex items-center gap-2'><input type='checkbox' checked={hotelForm.allowEarlyCheckIn} onChange={(e) => setHotelForm({ ...hotelForm, allowEarlyCheckIn: e.target.checked })} />Allow early check-in requests</label><label className='flex items-center gap-2'><input type='checkbox' checked={hotelForm.allowLateCheckOut} onChange={(e) => setHotelForm({ ...hotelForm, allowLateCheckOut: e.target.checked })} />Allow late checkout requests</label></div></section>

              <section className='space-y-3 rounded-xl border p-4'><h3 className='font-semibold'>Hotel Photos</h3><p className='text-xs text-slate-500'>Upload JPG, PNG or WebP (up to 10 photos, 5 MB each), or paste secure image URLs.</p><label className='flex cursor-pointer items-center gap-2 rounded-xl border border-dashed p-4 text-sm'><UploadCloud className='h-5 w-5 text-blue-600' />Upload Image<input type='file' accept='image/jpeg,image/png,image/webp' multiple className='sr-only' onChange={(event) => { const selected = Array.from(event.target.files || []); setHotelPhotos((current) => [...current, ...selected].slice(0, 10)); event.target.value = ''; }} /></label>{hotelPhotos.length > 0 && <div className='flex flex-wrap gap-2'>{hotelPhotos.map((file, index) => <span key={`${file.name}-${index}`} className='rounded-full bg-slate-100 px-3 py-1 text-xs dark:bg-gray-800'>{file.name}<button type='button' onClick={() => setHotelPhotos((current) => current.filter((_, i) => i !== index))} className='ml-2 text-rose-600' aria-label={`Remove ${file.name}`}>×</button></span>)}</div>}<textarea value={photoUrls} onChange={(event) => setPhotoUrls(event.target.value)} rows={2} placeholder='Paste image URL(s), one per line' className='w-full rounded-lg border bg-transparent p-3 text-sm' /></section>

            {!editingHotelId && <>

              <section className='space-y-3 rounded-xl border p-4'><div className='flex flex-wrap items-center justify-between gap-3'><div><h3 className='font-semibold'>Google Map Location</h3><p className='text-xs text-slate-500'>Use GPS, or add coordinates from Google Maps.</p></div><button type='button' onClick={detectHotelGps} className='rounded-lg border px-3 py-2 text-sm'><Navigation className='mr-1 inline h-4 w-4' />GPS</button></div><div className='grid gap-3 sm:grid-cols-3'><label className='text-sm font-medium'>Latitude<input type='number' step='any' value={hotelForm.lat} onChange={(event) => setHotelForm({ ...hotelForm, lat: event.target.value })} className='mt-1 w-full rounded-lg border bg-transparent p-2' /></label><label className='text-sm font-medium'>Longitude<input type='number' step='any' value={hotelForm.lng} onChange={(event) => setHotelForm({ ...hotelForm, lng: event.target.value })} className='mt-1 w-full rounded-lg border bg-transparent p-2' /></label><label className='text-sm font-medium'>Google Maps URL<input value={hotelForm.googleMapsLink} onChange={(event) => setHotelForm({ ...hotelForm, googleMapsLink: event.target.value })} className='mt-1 w-full rounded-lg border bg-transparent p-2' /></label></div><p className='text-xs text-slate-500'><MapPin className='mr-1 inline h-3.5 w-3.5' />Location helps guests find the property.</p></section>

              <section className='space-y-3'><div className='flex flex-wrap items-center justify-between gap-2'><div><h3 className='font-semibold'>Add Room Category</h3><p className='text-xs text-slate-500'>Add bookable room types and each room number to track availability.</p></div><button type='button' onClick={() => setRoomCategories((current) => current.length < 20 ? [...current, emptyRoom()] : current)} disabled={roomCategories.length >= 20} className='rounded-lg border px-3 py-2 text-sm disabled:opacity-50'><Plus className='mr-1 inline h-4 w-4' />Add category</button></div>
                {roomCategories.map((room, index) => <div key={index} className='space-y-3 rounded-xl border p-4'><div className='flex items-center justify-between'><h4 className='font-medium'>Room category {index + 1}</h4>{roomCategories.length > 1 && <button type='button' onClick={() => setRoomCategories((current) => current.filter((_, i) => i !== index))} aria-label='Remove room category' className='rounded-lg p-2 text-rose-600'><Trash2 className='h-4 w-4' /></button>}</div><div className='grid gap-3 sm:grid-cols-2 lg:grid-cols-3'>
                  <label className='text-sm font-medium'>Category name<input required value={room.name} onChange={(e) => setRoomCategories((current) => current.map((item, i) => i === index ? { ...item, name: e.target.value } : item))} placeholder='Deluxe King' className='mt-1 w-full rounded-lg border bg-transparent p-2' /></label>
                  <label className='text-sm font-medium'>Room type<select value={room.type} onChange={(e) => setRoomCategories((current) => current.map((item, i) => i === index ? { ...item, type: e.target.value } : item))} className='mt-1 w-full rounded-lg border bg-white p-2 dark:border-gray-700 dark:bg-gray-800'>{['Standard', 'Deluxe', 'Suite', 'Family', 'Executive'].map((type) => <option key={type}>{type}</option>)}</select></label>
                  <label className='text-sm font-medium'>Price per night (₹)<input required type='number' min='0' step='0.01' value={room.price} onChange={(e) => setRoomCategories((current) => current.map((item, i) => i === index ? { ...item, price: e.target.value } : item))} className='mt-1 w-full rounded-lg border bg-transparent p-2' /></label>
                  <label className='text-sm font-medium'>Max adults<input required type='number' min='1' value={room.maxAdults} onChange={(e) => setRoomCategories((current) => current.map((item, i) => i === index ? { ...item, maxAdults: e.target.value } : item))} className='mt-1 w-full rounded-lg border bg-transparent p-2' /></label>
                  <label className='text-sm font-medium'>Max children<input required type='number' min='0' value={room.maxChildren} onChange={(e) => setRoomCategories((current) => current.map((item, i) => i === index ? { ...item, maxChildren: e.target.value } : item))} className='mt-1 w-full rounded-lg border bg-transparent p-2' /></label>
                  <label className='text-sm font-medium'>Beds<input required type='number' min='1' value={room.bedCount} onChange={(e) => setRoomCategories((current) => current.map((item, i) => i === index ? { ...item, bedCount: e.target.value } : item))} className='mt-1 w-full rounded-lg border bg-transparent p-2' /></label>
                  <label className='text-sm font-medium'>Bed type<input value={room.bedType} onChange={(e) => setRoomCategories((current) => current.map((item, i) => i === index ? { ...item, bedType: e.target.value } : item))} className='mt-1 w-full rounded-lg border bg-transparent p-2' /></label>
                  <label className='text-sm font-medium'>Extra guest charge (₹)<input type='number' min='0' step='0.01' value={room.extraPersonCharge} onChange={(e) => setRoomCategories((current) => current.map((item, i) => i === index ? { ...item, extraPersonCharge: e.target.value } : item))} className='mt-1 w-full rounded-lg border bg-transparent p-2' /></label>
                  <label className='text-sm font-medium'>Facilities<input value={room.facilities} onChange={(e) => setRoomCategories((current) => current.map((item, i) => i === index ? { ...item, facilities: e.target.value } : item))} placeholder='Wi-Fi, AC, balcony' className='mt-1 w-full rounded-lg border bg-transparent p-2' /></label>
                  <label className='text-sm font-medium sm:col-span-2 lg:col-span-3'>Room numbers<input required value={room.roomNumbers} onChange={(e) => setRoomCategories((current) => current.map((item, i) => i === index ? { ...item, roomNumbers: e.target.value } : item))} placeholder='101, 102, 103' className='mt-1 w-full rounded-lg border bg-transparent p-2' /><span className='text-xs text-slate-500'>Separate numbers with commas. These are used to track room availability.</span></label>
                </div></div>)}
              </section>
            </>}
            {editingHotelId && <section className='space-y-3 rounded-xl border p-4'>
              <div className='flex flex-wrap items-center justify-between gap-2'><div><h3 className='font-semibold'>Room categories</h3><p className='text-xs text-slate-500'>Add categories and room numbers to this hotel. Existing categories stay unchanged.</p></div>{!addingRoomCategories && <button type='button' onClick={() => { setRoomCategories([emptyRoom()]); setAddingRoomCategories(true); }} className='rounded-lg border px-3 py-2 text-sm'><Plus className='mr-1 inline h-4 w-4' />Add room category</button>}</div>
              {(data.hotels.find((hotel) => hotel._id === editingHotelId)?.rooms || []).map((room, index) => <div key={room._id || `${room.name}-${index}`} className='rounded-lg bg-slate-50 p-3 text-sm dark:bg-gray-800'><strong>{room.name || room.type || `Room category ${index + 1}`}</strong><span className='ml-2 text-slate-500'>₹{room.price ?? '—'} · {(room.physicalRooms?.length || room.roomNumbers?.length || 0)} rooms</span></div>)}
              {addingRoomCategories && <>
                <div className='grid gap-3 sm:grid-cols-2 lg:grid-cols-3'>
                  <label className='text-sm'>Category name<input required value={roomCategories[0]?.name || ''} onChange={(event) => setRoomCategories([{ ...roomCategories[0], name: event.target.value }])} className='mt-1 w-full rounded-lg border bg-transparent p-2' /></label>
                  <label className='text-sm'>Room type<select value={roomCategories[0]?.type || 'Standard'} onChange={(event) => setRoomCategories([{ ...roomCategories[0], type: event.target.value }])} className='mt-1 w-full rounded-lg border bg-white p-2 dark:bg-gray-800'>{['Standard', 'Deluxe', 'Suite', 'Family', 'Executive'].map((type) => <option key={type}>{type}</option>)}</select></label>
                  <label className='text-sm'>Price per night<input required type='number' min='0' step='0.01' value={roomCategories[0]?.price || ''} onChange={(event) => setRoomCategories([{ ...roomCategories[0], price: event.target.value }])} className='mt-1 w-full rounded-lg border bg-transparent p-2' /></label>
                  <label className='text-sm'>Max adults<input required type='number' min='1' value={roomCategories[0]?.maxAdults || '2'} onChange={(event) => setRoomCategories([{ ...roomCategories[0], maxAdults: event.target.value }])} className='mt-1 w-full rounded-lg border bg-transparent p-2' /></label>
                  <label className='text-sm'>Max children<input required type='number' min='0' value={roomCategories[0]?.maxChildren || '0'} onChange={(event) => setRoomCategories([{ ...roomCategories[0], maxChildren: event.target.value }])} className='mt-1 w-full rounded-lg border bg-transparent p-2' /></label>
                  <label className='text-sm'>Beds<input required type='number' min='1' value={roomCategories[0]?.bedCount || '1'} onChange={(event) => setRoomCategories([{ ...roomCategories[0], bedCount: event.target.value }])} className='mt-1 w-full rounded-lg border bg-transparent p-2' /></label>
                  <label className='text-sm'>Bed type<input value={roomCategories[0]?.bedType || 'Queen'} onChange={(event) => setRoomCategories([{ ...roomCategories[0], bedType: event.target.value }])} className='mt-1 w-full rounded-lg border bg-transparent p-2' /></label>
                  <label className='text-sm'>Extra guest charge<input type='number' min='0' step='0.01' value={roomCategories[0]?.extraPersonCharge || '0'} onChange={(event) => setRoomCategories([{ ...roomCategories[0], extraPersonCharge: event.target.value }])} className='mt-1 w-full rounded-lg border bg-transparent p-2' /></label>
                  <label className='text-sm'>Facilities<input value={roomCategories[0]?.facilities || ''} onChange={(event) => setRoomCategories([{ ...roomCategories[0], facilities: event.target.value }])} placeholder='Wi-Fi, AC, balcony' className='mt-1 w-full rounded-lg border bg-transparent p-2' /></label>
                  <label className='text-sm sm:col-span-2 lg:col-span-3'>Room numbers<input required value={roomCategories[0]?.roomNumbers || ''} onChange={(event) => setRoomCategories([{ ...roomCategories[0], roomNumbers: event.target.value }])} placeholder='101, 102' className='mt-1 w-full rounded-lg border bg-transparent p-2' /></label>
                </div>
                <button type='button' onClick={() => { setAddingRoomCategories(false); setRoomCategories([emptyRoom()]); }} className='rounded-lg border px-3 py-2 text-sm'>Cancel room addition</button>
              </>}
            </section>}
            <button className='w-full rounded-lg bg-blue-600 p-3 font-semibold text-white'>{editingHotelId ? (addingRoomCategories ? 'Save hotel and add room category' : 'Save hotel settings') : 'Submit hotel for verification'}</button>
          </form>}
          <div className='grid gap-3 md:grid-cols-2'>
            {data.hotels.map((hotel) => {
              const rooms = Array.isArray(hotel.rooms) ? hotel.rooms : [];
              const physicalRoomCount = rooms.reduce((sum, room) => sum + (room.physicalRooms?.length || room.roomNumbers?.length || room.totalRooms || 0), 0);
              const assignedManagers = hotel.managers?.length ? hotel.managers : hotel.manager ? [hotel.manager] : [];
              return <article key={hotel._id} className='rounded-2xl border bg-white p-5 dark:bg-gray-900'>
                <div className='flex justify-between gap-3'><div><h3 className='font-bold'>{hotel.name}</h3><p className='text-sm text-slate-500'>{hotel.location}</p></div><span className='h-fit rounded-full bg-blue-50 px-3 py-1 text-xs capitalize text-blue-700'>{hotel.status || 'pending'}</span></div>
                <p className='mt-4 text-sm text-slate-500'>{rooms.length} room categories · {physicalRoomCount} rooms · {assignedManagers.length ? `${assignedManagers.length} manager${assignedManagers.length === 1 ? '' : 's'} connected` : 'No manager connected'}</p>
                <p className='mt-1 text-xs text-slate-500'>Check-in {hotel.checkInTime || 'not set'} · Checkout {hotel.checkOutTime || 'not set'}</p>
                <button onClick={() => { setEditingHotelId(hotel._id); setHotelForm({ ...emptyHotelForm(), name: hotel.name, location: hotel.location, locationId: hotel.locationId || '', address: hotel.address || '', description: hotel.description || '', checkInTime: hotel.checkInTime || '', checkOutTime: hotel.checkOutTime || '', allowEarlyCheckIn: hotel.allowEarlyCheckIn || false, allowLateCheckOut: hotel.allowLateCheckOut || false, googleMapsLink: hotel.googleMapsLink || '', lat: hotel.coordinates?.lat === undefined ? '' : String(hotel.coordinates.lat), lng: hotel.coordinates?.lng === undefined ? '' : String(hotel.coordinates.lng), price: hotel.price === undefined ? '' : String(hotel.price), amenities: (hotel.amenities || []).join(', ') }); setCreatingHotel(true); }} className='mt-3 rounded-lg border px-3 py-1 text-sm'>Edit hotel</button>
                <div className='mt-4 space-y-3 border-t pt-3'>
                  <h4 className='font-semibold'>Rooms & categories</h4>
                  {rooms.map((room) => {
                    const roomCount = room.physicalRooms?.length || room.roomNumbers?.length || room.totalRooms || 0;
                    const isEditing = editingRoom?.hotelId === hotel._id && editingRoom.roomId === room._id;
                    return <div key={room._id || room.name} className='rounded-xl border p-3'>
                      <div className='flex flex-wrap items-center justify-between gap-2'><div><p className='font-medium'>{room.name || room.type || 'Room category'}</p><p className='text-xs text-slate-500'>{roomCount} rooms · {room.availableRooms ?? roomCount} available · ₹{Number(room.price || 0).toLocaleString('en-IN')} per night</p></div>{room._id && <div className='flex gap-2'><button type='button' onClick={() => { setEditingRoom({ hotelId: hotel._id, roomId: room._id! }); setRoomDraft({ name: room.name || '', type: room.type || 'Standard', price: String(room.price ?? ''), maxAdults: String(room.maxAdults ?? 2), maxChildren: String(room.maxChildren ?? 0), bedType: room.bedType || '', bedCount: String(room.bedCount ?? 1), extraPersonCharge: String(room.extraPersonCharge ?? 0), roomNumbers: (room.roomNumbers || room.physicalRooms?.map((unit) => unit.roomNumber).filter((value): value is string => Boolean(value)) || []).join(', '), facilities: (room.facilities || []).join(', ') }); }} className='rounded-lg border px-2 py-1 text-xs'><Pencil className='mr-1 inline h-3.5 w-3.5' />Edit room</button><button type='button' onClick={() => void deleteRoomCategory(hotel._id, room._id!)} className='rounded-lg border px-2 py-1 text-xs text-rose-600'><Trash2 className='mr-1 inline h-3.5 w-3.5' />Delete</button></div>}</div>
                      {isEditing && <form onSubmit={submitRoomUpdate} className='mt-3 grid gap-2 sm:grid-cols-2'>
                        <input required aria-label='Category name' value={roomDraft.name} onChange={(event) => setRoomDraft({ ...roomDraft, name: event.target.value })} placeholder='Category name' className='rounded-lg border bg-transparent p-2 text-sm' />
                        <select aria-label='Room type' value={roomDraft.type} onChange={(event) => setRoomDraft({ ...roomDraft, type: event.target.value })} className='rounded-lg border bg-white p-2 text-sm dark:bg-gray-800'>{['Standard', 'Deluxe', 'Suite', 'Family', 'Executive'].map((type) => <option key={type}>{type}</option>)}</select>
                        <input required type='number' min='0' step='0.01' aria-label='Price per night' value={roomDraft.price} onChange={(event) => setRoomDraft({ ...roomDraft, price: event.target.value })} placeholder='Price per night' className='rounded-lg border bg-transparent p-2 text-sm' />
                        <input required type='number' min='1' aria-label='Max adults' value={roomDraft.maxAdults} onChange={(event) => setRoomDraft({ ...roomDraft, maxAdults: event.target.value })} placeholder='Max adults' className='rounded-lg border bg-transparent p-2 text-sm' />
                        <input type='number' min='0' aria-label='Max children' value={roomDraft.maxChildren} onChange={(event) => setRoomDraft({ ...roomDraft, maxChildren: event.target.value })} placeholder='Max children' className='rounded-lg border bg-transparent p-2 text-sm' />
                        <input type='number' min='1' aria-label='Bed count' value={roomDraft.bedCount} onChange={(event) => setRoomDraft({ ...roomDraft, bedCount: event.target.value })} placeholder='Beds' className='rounded-lg border bg-transparent p-2 text-sm' />
                        <input aria-label='Bed type' value={roomDraft.bedType} onChange={(event) => setRoomDraft({ ...roomDraft, bedType: event.target.value })} placeholder='Bed type' className='rounded-lg border bg-transparent p-2 text-sm' />
                        <input type='number' min='0' step='0.01' aria-label='Extra guest charge' value={roomDraft.extraPersonCharge} onChange={(event) => setRoomDraft({ ...roomDraft, extraPersonCharge: event.target.value })} placeholder='Extra guest charge' className='rounded-lg border bg-transparent p-2 text-sm' />
                        <input aria-label='Facilities' value={roomDraft.facilities} onChange={(event) => setRoomDraft({ ...roomDraft, facilities: event.target.value })} placeholder='Facilities, separated by commas' className='rounded-lg border bg-transparent p-2 text-sm sm:col-span-2' />
                        <input required aria-label='Room numbers' value={roomDraft.roomNumbers} onChange={(event) => setRoomDraft({ ...roomDraft, roomNumbers: event.target.value })} placeholder='Room numbers, e.g. 101, 102' className='rounded-lg border bg-transparent p-2 text-sm sm:col-span-2' />
                        <div className='flex gap-2 sm:col-span-2'><button className='rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white'>Save room</button><button type='button' onClick={() => setEditingRoom(null)} className='rounded-lg border px-3 py-2 text-sm'><X className='mr-1 inline h-4 w-4' />Cancel</button></div>
                      </form>}
                    </div>;
                  })}
                  {rooms.length === 0 && <p className='text-sm text-slate-500'>No room categories yet. Use Edit hotel to add rooms.</p>}
                </div>
              </article>;
            })}
            {data.hotels.length === 0 && <Empty message='You have not added a hotel yet.' />}
          </div>
        </section>}

        {tab === 'finance' && <section className='space-y-4'>
          <div className='grid gap-3 sm:grid-cols-2 lg:grid-cols-4'>
            {Object.entries(financeTotals).map(([key, value]) => <Stat key={key} label={key.replace(/Paise$/, '').replace(/([A-Z])/g, ' $1')} value={money(value)} detail='Ledger total; settlement shown separately' icon={<CircleDollarSign />} />)}
          </div>
          <div className='overflow-x-auto rounded-2xl border bg-white dark:bg-gray-900'><table className='w-full min-w-[760px] text-left text-sm'><thead className='bg-slate-100 text-xs uppercase dark:bg-gray-800'><tr>{['Date', 'Booking', 'Type', 'Amount', 'Transfer', 'Settlement'].map((heading) => <th key={heading} className='p-3'>{heading}</th>)}</tr></thead><tbody className='divide-y dark:divide-gray-800'>{financeEntries.map((entry) => <tr key={entry._id}><td className='p-3'>{new Date(entry.createdAt).toLocaleString()}</td><td className='p-3 font-mono text-xs'>{entry.bookingId}</td><td className='p-3 capitalize'>{entry.entryType.replaceAll('_', ' ')}</td><td className='p-3'>{money(entry.amountPaise)}</td><td className='p-3 capitalize'>{entry.transferStatus || '—'}</td><td className='p-3 capitalize'>{entry.settlementStatus || '—'}</td></tr>)}</tbody></table>{financeEntries.length === 0 && <Empty message='No hotel payment ledger entries yet.' />}</div>
          <p className='text-xs text-slate-500'>A transfer marked processed is not shown as settled unless Razorpay confirms settlement.</p>
        </section>}

        {tab === 'reports' && <section className='grid gap-3 sm:grid-cols-2 lg:grid-cols-3'>
          <Stat label='Bookings' value={String(data.stats.totalBookings)} detail='All owned hotels' icon={<CalendarDays />} />
          <Stat label='Gross booking value' value={money(data.stats.grossBookingValuePaise)} detail='Paid hotel bookings' icon={<CircleDollarSign />} />
          <Stat label='Platform commission' value={money(data.stats.platformCommissionPaise)} detail='Historical commission snapshots' icon={<CircleDollarSign />} />
          <Stat label='Vendor share' value={money(data.stats.providerEarningsPaise)} detail='Before separate fees or adjustments' icon={<Building2 />} />
          <Stat label='Refunds' value={String(data.stats.refunds)} detail='Refunded bookings' icon={<CircleDollarSign />} />
          <Stat label='Payouts pending' value={String(data.stats.pendingTransfers)} detail='Awaiting transfer processing' icon={<CircleDollarSign />} />
        </section>}

        {tab === 'profile' && <section className='max-w-2xl space-y-4 rounded-2xl border bg-white p-5 dark:bg-gray-900'>
          <h2 className='text-xl font-bold'>Business profile & compliance</h2>
          {profile && <div className='grid gap-2 text-sm sm:grid-cols-2'><p>Name: {profile.name}</p><p>Email: {profile.email}</p><p>Business: {profile.vendorBusinessName}</p><p>Phone: {profile.phone}</p><p>Application: <span className='capitalize'>{profile.vendorApplicationStatus}</span></p><p>KYC: <span className='capitalize'>{profile.vendorKycStatus}</span></p><p>Bank verification: <span className='capitalize'>{profile.vendorBankVerificationStatus}</span></p><p>Razorpay Linked Account: <span className='capitalize'>{profile.razorpayLinkedAccountStatus.replaceAll('_', ' ')}</span></p><p>Settlement: <span className='capitalize'>{profile.vendorSettlementStatus}</span></p></div>}
          <form onSubmit={saveProfile} className='grid gap-3 sm:grid-cols-2'><input required placeholder='Business name' value={profileForm.businessName} onChange={(e) => setProfileForm({ ...profileForm, businessName: e.target.value })} className='rounded-lg border bg-transparent p-2 text-sm' /><input placeholder='Legal name' value={profileForm.legalName} onChange={(e) => setProfileForm({ ...profileForm, legalName: e.target.value })} className='rounded-lg border bg-transparent p-2 text-sm' /><input required placeholder='Business address' value={profileForm.businessAddress} onChange={(e) => setProfileForm({ ...profileForm, businessAddress: e.target.value })} className='rounded-lg border bg-transparent p-2 text-sm' /><input placeholder='GSTIN (if applicable)' maxLength={15} value={profileForm.gstin} onChange={(e) => setProfileForm({ ...profileForm, gstin: e.target.value.toUpperCase() })} className='rounded-lg border bg-transparent p-2 text-sm' /><button className='rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white sm:col-span-2'>Save business profile</button></form>
          <p className='rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200'>Payout readiness is controlled by verified compliance and Razorpay account status. This portal does not collect or display bank account numbers or identity documents.</p>
        </section>}

        {tab === 'verification' && <OwnerVerificationPage ownerKind='hotel' />}

        {tab === 'bookings' && <section className='overflow-x-auto rounded-2xl border bg-white dark:bg-gray-900'><table className='w-full min-w-[800px] text-left text-sm'><thead className='bg-slate-100 text-xs uppercase text-slate-500 dark:bg-gray-800'><tr>{['Hotel / room', 'Guest', 'Dates', 'Total', 'Payment', 'Transfer / settlement'].map((head) => <th key={head} className='p-3'>{head}</th>)}</tr></thead><tbody className='divide-y dark:divide-gray-800'>{bookings.map((booking) => <tr key={booking._id}><td className='p-3'>{booking.hotel?.name || 'Hotel'}<span className='block text-xs text-slate-500'>{booking.roomName}</span></td><td className='p-3'>{booking.user?.name || 'Guest'}<span className='block text-xs text-slate-500'>{booking.user?.email}</span></td><td className='p-3'>{new Date(booking.checkInDate).toLocaleDateString()} – {new Date(booking.checkOutDate).toLocaleDateString()}</td><td className='p-3'>₹{booking.totalPrice.toLocaleString('en-IN')}</td><td className='p-3 capitalize'>{booking.paymentStatus} · {booking.status}</td><td className='p-3 capitalize'>{booking.transferStatus || 'pending'} / {booking.settlementStatus || 'pending'}</td></tr>)}</tbody></table>{bookings.length === 0 && <Empty message='No bookings yet.' />}</section>}

        {tab === 'managers' && <HotelOwnerManagersSection
          hotels={data.hotels}
          assignments={assignments}
          invitations={invitations}
          inviteForm={inviteForm}
          managerEdit={managerEdit}
          linkExistingManager={linkExistingManager}
          inviteLink={inviteLink}
          onCreate={(event) => void createManagerAccount(event)}
          onInviteChange={(field, value) => setInviteForm((current) => ({ ...current, [field]: value }))}
          onToggleExisting={() => { setLinkExistingManager((value) => !value); setInviteLink(''); }}
          onCopyInviteLink={() => void navigator.clipboard.writeText(inviteLink).then(() => toast.success('Invitation link copied.'))}
          onEditChange={(field, value) => setManagerEdit((current) => current ? { ...current, [field]: value } : current)}
          onEdit={(assignment) => {
            const manager = assignment.managerId;
            const managerId = typeof manager === 'string' ? manager : manager?._id || '';
            const hotelId = typeof assignment.hotelId === 'string' ? assignment.hotelId : assignment.hotelId?._id || '';
            const email = typeof manager === 'string' ? '' : manager?.email || '';
            const phone = typeof manager === 'string' ? '' : manager?.phone || '';
            setManagerEdit({ hotelId, managerId, name: typeof manager === 'string' ? manager : manager?.name || '', email, phone, password: '' });
          }}
          onCancelEdit={() => setManagerEdit(null)}
          onSaveEdit={(event) => void updateManagerAccount(event)}
          onRemoveManager={(hotelId, managerId) => void revokeManager(hotelId, managerId)}
          onRevokeInvite={(inviteId) => void revokeInvitation(inviteId)}
        />}
      </div>
    </main>
  );
}

function Stat({ label, value, detail, icon }: { label: string; value: string; detail: string; icon: ReactNode }) {
  return <article className='rounded-2xl border bg-white p-5 dark:bg-gray-900'><div className='flex items-center justify-between text-slate-500'><span className='text-sm'>{label}</span><span className='text-blue-600'>{icon}</span></div><p className='mt-3 text-2xl font-bold'>{value}</p><p className='mt-1 text-xs text-slate-500'>{detail}</p></article>;
}

function Empty({ message }: { message: string }) { return <p className='rounded-xl border border-dashed p-6 text-center text-sm text-slate-500'>{message}</p>; }
