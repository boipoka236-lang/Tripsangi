import { Fragment, useCallback, useEffect, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';
import toast from 'react-hot-toast';
import { BarChart3, Building2, CalendarDays, CircleDollarSign, Hotel, Home, Loader2, MapPin, Navigation, Plus, RefreshCw, Settings, Trash2, UploadCloud, Users, Wallet, Pencil, X } from 'lucide-react';
import { API_BASE } from '../../config/api';
import { useAuth } from '../../contexts/AuthContext';
import PartnerDashboardNav from '../../components/PartnerDashboardNav';
import OwnerVerificationPage from '../../components/OwnerVerificationPage';
import HotelOwnerManagersSection from './HotelOwnerManagersSection';
import AddPhysicalRoomForm from './AddPhysicalRoomForm';
import type { AddPhysicalRoomInput } from './AddPhysicalRoomForm';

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
  imageAssets?: Array<{ url: string; objectKey?: string; isPrimary?: boolean }>;
  coverImage?: string;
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
  physicalRooms?: Array<{ _id?: string; roomNumber?: string; status?: string; housekeepingStatus?: string; awaitingHousekeeping?: boolean; image?: string }>;
  totalRooms?: number;
  availableRooms?: number;
  availabilityStatus?: 'available' | 'maintenance' | 'blocked' | null;
  maxAdults?: number;
  maxChildren?: number;
  bedType?: string;
  bedCount?: number;
  extraPersonCharge?: number;
  facilities?: string[];
  images?: string[];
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
type RoomDraft = { name: string; type: string; price: string; maxAdults: string; maxChildren: string; bedType: string; bedCount: string; extraPersonCharge: string; roomNumbers: string; facilities: string; images: string };

const defaultLocations: LocationOption[] = ['Goa Beach Area', 'Jaipur', 'Kerala Backwaters', 'Kolkata', 'Manali', 'Mumbai', 'Varanasi'].map((name) => ({ name }));
const emptyHotelForm = () => ({ name: '', location: '', locationId: '', address: '', description: '', checkInTime: '', checkOutTime: '', allowEarlyCheckIn: false, allowLateCheckOut: false, googleMapsLink: '', lat: '', lng: '', price: '', amenities: '' });
const emptyRoom = (): RoomDraft => ({ name: '', type: 'Standard', price: '', maxAdults: '2', maxChildren: '0', bedType: 'Queen', bedCount: '1', extraPersonCharge: '0', roomNumbers: '', facilities: '', images: '' });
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

const optimizeHotelPhoto = async (file: File): Promise<File> => {
  if (file.size < 700 * 1024 || typeof createImageBitmap !== 'function') return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const optimized = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.82));
    if (!optimized || optimized.size >= file.size) return file;
    return new File([optimized], `${file.name.replace(/\.[^.]+$/, '')}.webp`, { type: 'image/webp', lastModified: file.lastModified });
  } catch {
    return file;
  }
};

export default function HotelOwnerDashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { section, step } = useParams<{ section: string; step?: string }>();
  const [data, setData] = useState<OwnerData>({ hotels: [], stats: emptyStats });
  const [bookings, setBookings] = useState<OwnerBooking[]>([]);
  const [invitations, setInvitations] = useState<ManagerInvite[]>([]);
  const [assignments, setAssignments] = useState<ManagerAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [addingRoomCategories, setAddingRoomCategories] = useState(false);
  const [creatingHotel, setCreatingHotel] = useState(false);
  const [editingHotelId, setEditingHotelId] = useState<string | null>(null);
  const [savingHotel, setSavingHotel] = useState(false);
  const [uploadingHotelPhotos, setUploadingHotelPhotos] = useState(false);
  const [deletingHotelId, setDeletingHotelId] = useState<string | null>(null);
  const [profile, setProfile] = useState<OwnerProfile | null>(null);
  const [profileForm, setProfileForm] = useState({ businessName: '', legalName: '', businessAddress: '', gstin: '' });
  const [financeEntries, setFinanceEntries] = useState<FinanceEntry[]>([]);
  const [financeTotals, setFinanceTotals] = useState<Record<string, number>>({});
  const [hotelForm, setHotelForm] = useState(emptyHotelForm);
  const [locations, setLocations] = useState<LocationOption[]>(defaultLocations);
  const [addingCustomLocation, setAddingCustomLocation] = useState(false);
  const [hotelPhotos, setHotelPhotos] = useState<File[]>([]);
  const [hotelPhotoPreviews, setHotelPhotoPreviews] = useState<string[]>([]);
  const [photoUrls, setPhotoUrls] = useState('');
  const [roomCategories, setRoomCategories] = useState<RoomDraft[]>([emptyRoom()]);
  const [editingRoom, setEditingRoom] = useState<{ hotelId: string; roomId: string } | null>(null);
  const [roomDraft, setRoomDraft] = useState<RoomDraft>(emptyRoom());
  const [addingPhysicalRoomHotelId, setAddingPhysicalRoomHotelId] = useState<string | null>(null);
  const [savingPhysicalRoom, setSavingPhysicalRoom] = useState(false);
  const [uploadingPhysicalRoomId, setUploadingPhysicalRoomId] = useState<string | null>(null);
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
      const dashboard = await axios.get<OwnerData>(`${API_BASE}/api/hotel-owner/dashboard`, config);
      setData({ hotels: Array.isArray(dashboard.data.hotels) ? dashboard.data.hotels : [], stats: { ...emptyStats, ...dashboard.data.stats } });
      const [ownerBookings, invites, managerAssignments, profileResponse, financeResponse] = await Promise.allSettled([
        axios.get<OwnerBooking[]>(`${API_BASE}/api/hotel-owner/bookings`, config),
        axios.get<ManagerInvite[]>(`${API_BASE}/api/hotel-owner/invitations`, config),
        axios.get<ManagerAssignment[]>(`${API_BASE}/api/hotel-owner/assignments`, config),
        axios.get<OwnerProfile>(`${API_BASE}/api/hotel-owner/profile`, config),
        axios.get<{ totals: Record<string, number>; entries: FinanceEntry[] }>(`${API_BASE}/api/marketplace-finance/vendor`, config),
      ]);
      if (ownerBookings.status === 'fulfilled') setBookings(Array.isArray(ownerBookings.value.data) ? ownerBookings.value.data : []);
      if (invites.status === 'fulfilled') setInvitations(Array.isArray(invites.value.data) ? invites.value.data : []);
      if (managerAssignments.status === 'fulfilled') setAssignments(Array.isArray(managerAssignments.value.data) ? managerAssignments.value.data : []);
      if (profileResponse.status === 'fulfilled') {
        setProfile(profileResponse.value.data);
        setProfileForm({ businessName: profileResponse.value.data.vendorBusinessName || '', legalName: profileResponse.value.data.vendorLegalName || '', businessAddress: profileResponse.value.data.vendorBusinessAddress || '', gstin: profileResponse.value.data.vendorGstin || '' });
      }
      if (financeResponse.status === 'fulfilled') {
        setFinanceTotals(financeResponse.value.data?.totals || {});
        setFinanceEntries(Array.isArray(financeResponse.value.data?.entries) ? financeResponse.value.data.entries : []);
      }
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

  const hotelFormBusy = savingHotel || uploadingHotelPhotos;

  const clearSelectedHotelPhotos = () => {
    hotelPhotoPreviews.forEach((url) => URL.revokeObjectURL(url));
    setHotelPhotos([]);
    setHotelPhotoPreviews([]);
  };

  const updateHotelPhotos = (hotelId: string, photos: Pick<OwnerHotel, 'images' | 'imageAssets' | 'coverImage'>) => {
    setData((current) => ({
      ...current,
      hotels: current.hotels.map((hotel) => hotel._id === hotelId ? { ...hotel, ...photos } : hotel),
    }));
  };

  const uploadHotelPhotos = async (hotelId: string) => {
    const upload = new FormData();
    const photos = await Promise.all(hotelPhotos.map(optimizeHotelPhoto));
    photos.forEach((photo) => upload.append('images', photo));
    const { data: uploaded } = await axios.post<Pick<OwnerHotel, 'images' | 'imageAssets' | 'coverImage'>>(
      `${API_BASE}/api/hotel-owner/hotels/${hotelId}/images`, upload,
      { headers: { Authorization: `Bearer ${token}` }, withCredentials: true },
    );
    updateHotelPhotos(hotelId, uploaded);
    clearSelectedHotelPhotos();
  };

  const uploadSelectedHotelPhotos = async (hotelId: string) => {
    if (hotelFormBusy || !hotelPhotos.length) return;
    setUploadingHotelPhotos(true);
    try {
      await uploadHotelPhotos(hotelId);
      toast.success('Hotel photos uploaded.');
    } catch (error) {
      const message = axios.isAxiosError<{ message?: string }>(error) ? error.response?.data?.message : undefined;
      toast.error(message || 'Could not upload hotel photos. Please try again.');
    } finally {
      setUploadingHotelPhotos(false);
    }
  };

  const saveHotel = async (event: FormEvent) => {
    event.preventDefault();
    if (hotelFormBusy) return;
    let savedHotelId: string | null = null;
    if (!hotelForm.name.trim() || !hotelForm.location.trim() || !hotelForm.address.trim()) {
      return toast.error('Enter the hotel name, location and street address before saving.');
    }
    const existingImages = data.hotels.find((hotel) => hotel._id === editingHotelId)?.images ?? [];
    const images = [...new Set(photoUrls.split(/[\n,]/).map((url) => url.trim()).filter(Boolean))]
      .filter((url) => !existingImages.includes(url));
    if ((!editingHotelId || addingRoomCategories) && (!roomCategories.length || roomCategories.some((room) => !room.name.trim() || !room.price || !room.roomNumbers.trim()))) {
      return toast.error('Complete each room with a category name, nightly price, and room numbers.');
    }
    if (images.some((url) => !/^https:\/\//i.test(url)) || existingImages.length + images.length + hotelPhotos.length > 10) {
      return toast.error('Use secure photo URLs and add no more than 10 hotel photos.');
    }
    setSavingHotel(true);
    try {
      const auth = { headers: { Authorization: `Bearer ${token}` }, withCredentials: true };
      const serializeRoom = (room: RoomDraft) => ({
        ...room,
        price: Number(room.price), maxAdults: Number(room.maxAdults), maxChildren: Number(room.maxChildren),
        bedCount: Number(room.bedCount), extraPersonCharge: Number(room.extraPersonCharge || 0),
        roomNumbers: room.roomNumbers.split(/[\n,]/).map((value) => value.trim()).filter(Boolean),
        facilities: room.facilities.split(',').map((item) => item.trim()).filter(Boolean),
      });
      const hotelDetails = {
        name: hotelForm.name.trim(),
        location: hotelForm.location.trim(),
        locationId: hotelForm.locationId,
        address: hotelForm.address.trim(),
        description: hotelForm.description.trim(),
        price: hotelForm.price ? Number(hotelForm.price) : 0,
        checkInTime: hotelForm.checkInTime,
        checkOutTime: hotelForm.checkOutTime,
        allowEarlyCheckIn: hotelForm.allowEarlyCheckIn,
        allowLateCheckOut: hotelForm.allowLateCheckOut,
        googleMapsLink: hotelForm.googleMapsLink.trim(),
        coordinates: hotelForm.lat && hotelForm.lng ? { lat: Number(hotelForm.lat), lng: Number(hotelForm.lng) } : undefined,
        amenities: hotelForm.amenities.split(',').map((item) => item.trim()).filter(Boolean),
      };
      const payload = editingHotelId ? {
        ...hotelDetails,
        ...(images.length ? { images } : {}),
      } : {
        ...hotelDetails,
        images,
        rooms: roomCategories.map(serializeRoom),
      };
      const { data: savedHotel } = await axios.request<OwnerHotel>({
        method: editingHotelId ? 'PUT' : 'POST',
        url: editingHotelId ? `${API_BASE}/api/hotel-owner/hotels/${editingHotelId}` : `${API_BASE}/api/hotel-owner/hotels`,
        data: payload,
        ...auth,
      });
      savedHotelId = savedHotel._id;
      setData((current) => ({
        ...current,
        hotels: editingHotelId
          ? current.hotels.map((hotel) => hotel._id === savedHotel._id ? savedHotel : hotel)
          : [savedHotel, ...current.hotels],
        stats: { ...current.stats, totalHotels: editingHotelId ? current.stats.totalHotels : current.stats.totalHotels + 1 },
      }));
      setPhotoUrls('');
      if (editingHotelId && addingRoomCategories) {
        const { data: { rooms } } = await axios.post<{ rooms?: OwnerRoom[] }>(`${API_BASE}/api/hotel-owner/hotels/${editingHotelId}/rooms`,
          { rooms: roomCategories.map(serializeRoom) }, auth);
        if (Array.isArray(rooms)) {
          setData((current) => ({
            ...current,
            hotels: current.hotels.map((hotel) => hotel._id === savedHotel._id ? { ...hotel, rooms } : hotel),
          }));
        }
        setAddingRoomCategories(false);
        setRoomCategories([emptyRoom()]);
      }
      if (hotelPhotos.length) await uploadHotelPhotos(savedHotel._id);

      setHotelForm(emptyHotelForm());
      setAddingCustomLocation(false);
      setRoomCategories([emptyRoom()]);
      setAddingRoomCategories(false);
      setCreatingHotel(false);
      setEditingHotelId(null);
      toast.success(editingHotelId ? 'Hotel updated.' : 'Hotel submitted for review.');
    } catch (error) {
      const message = axios.isAxiosError<{ message?: string }>(error) ? error.response?.data?.message : undefined;
      if (savedHotelId) {
        toast.error(`Hotel details were saved. ${message || 'Please retry the remaining changes.'}`);
        setEditingHotelId(savedHotelId);
      } else {
        toast.error(message || 'Could not save hotel.');
      }
    } finally {
      setSavingHotel(false);
    }
  };

  const manageHotelPhoto = async (hotelId: string, options: { removeUrls?: string[]; primaryUrl?: string }) => {
    try {
      const response = await axios.patch<{ images: string[]; imageAssets: OwnerHotel['imageAssets']; coverImage: string }>(
        `${API_BASE}/api/hotel-owner/hotels/${hotelId}/images`, options,
        { headers: { Authorization: `Bearer ${token}` }, withCredentials: true },
      );
      updateHotelPhotos(hotelId, response.data);
      toast.success(options.removeUrls?.length ? 'Hotel photo removed.' : 'Cover photo updated.');
    } catch (error) {
      toast.error(axios.isAxiosError<{ message?: string }>(error) ? error.response?.data?.message || 'Could not update hotel photos.' : 'Could not update hotel photos.');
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
        images: roomDraft.images.split(/[\n,]/).map((item) => item.trim()).filter(Boolean),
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

  const deleteHotel = async (hotelId: string) => {
    if (!window.confirm('Delete this hotel? Hotels with booking history cannot be deleted.')) return;
    setDeletingHotelId(hotelId);
    try {
      await axios.delete(`${API_BASE}/api/hotel-owner/hotels/${hotelId}`, {
        headers: { Authorization: `Bearer ${token}` },
        withCredentials: true,
      });
      if (editingHotelId === hotelId) {
        setCreatingHotel(false);
        setEditingHotelId(null);
        setHotelForm(emptyHotelForm());
        setAddingCustomLocation(false);
      }
      toast.success('Hotel deleted.');
      await load();
    } catch (error) {
      toast.error(axios.isAxiosError<{ message?: string }>(error) ? error.response?.data?.message || 'Could not delete this hotel.' : 'Could not delete this hotel.');
    } finally {
      setDeletingHotelId(null);
    }
  };

  const addPhysicalRoom = async (hotel: OwnerHotel, input: AddPhysicalRoomInput) => {
    if (savingPhysicalRoom) return;
    setSavingPhysicalRoom(true);
    const auth = { headers: { Authorization: `Bearer ${token}` }, withCredentials: true };
    try {
      const created = await axios.post<{ physicalRoom: { _id: string } }>(
        `${API_BASE}/api/hotel-owner/hotels/${hotel._id}/rooms/${input.categoryId}/physical-rooms`,
        { roomNumber: input.roomNumber },
        auth,
      );
      let imageSaveFailed = false;
      if (input.image) {
        const upload = new FormData();
        upload.append('image', input.image);
        try {
          await axios.post(
            `${API_BASE}/api/hotel-owner/hotels/${hotel._id}/rooms/${input.categoryId}/physical-rooms/${created.data.physicalRoom._id}/image`,
            upload,
            auth,
          );
        } catch {
          imageSaveFailed = true;
        }
      }
      setAddingPhysicalRoomHotelId(null);
      if (imageSaveFailed) toast.error('Room added, but its photo could not be uploaded. Retry from the room list below.');
      else toast.success('Room added.');
      await load();
    } catch (error) {
      toast.error(axios.isAxiosError<{ message?: string }>(error) ? error.response?.data?.message || 'Could not add this room.' : 'Could not add this room.');
    } finally {
      setSavingPhysicalRoom(false);
    }
  };

  const uploadPhysicalRoomImage = async (hotelId: string, categoryId: string, physicalRoomId: string, image: File) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(image.type) || image.size > 5 * 1024 * 1024) {
      return toast.error('Choose a JPG, PNG or WebP image smaller than 5 MB.');
    }
    setUploadingPhysicalRoomId(physicalRoomId);
    const upload = new FormData();
    upload.append('image', image);
    try {
      await axios.post(
        `${API_BASE}/api/hotel-owner/hotels/${hotelId}/rooms/${categoryId}/physical-rooms/${physicalRoomId}/image`,
        upload,
        { headers: { Authorization: `Bearer ${token}` }, withCredentials: true },
      );
      toast.success('Room photo saved.');
      await load();
    } catch (error) {
      toast.error(axios.isAxiosError<{ message?: string }>(error) ? error.response?.data?.message || 'Could not save this room photo.' : 'Could not save this room photo.');
    } finally {
      setUploadingPhysicalRoomId(null);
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
  const existingPhotoCount = editingHotelId ? data.hotels.find((hotel) => hotel._id === editingHotelId)?.images?.length || 0 : 0;
  const pastedPhotoCount = photoUrls.split(/[\n,]/).map((url) => url.trim()).filter(Boolean).length;

  if (loading && data.hotels.length === 0) return <div className='flex min-h-screen items-center justify-center'><Loader2 className='h-8 w-8 animate-spin text-blue-600' /></div>;

  return (
    <main className='safe-bottom-content min-h-screen bg-slate-50 pb-24 text-slate-900 dark:bg-gray-950 dark:text-white md:pl-64 md:pb-8'>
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
          <div className='min-w-0'><p className='text-sm text-blue-600'>Hotel owner</p><h1 className='break-words text-2xl font-bold sm:text-3xl'>Welcome, {user?.name}</h1><p className='mt-1 text-sm text-slate-500'>See how your hotel is doing and take care of today’s tasks.</p></div>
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
          <div className='flex flex-wrap items-center justify-between gap-2'>
            <h2 className='text-xl font-bold'>My Hotels</h2>
            <div className='flex flex-wrap gap-2'>
              <Link to='/admin/hotels' className='rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 dark:border-gray-700 dark:text-gray-200'>View hotel list</Link>
              <Link to='/hotel-owner/tourist-spots/new' className='rounded-xl border border-blue-200 px-4 py-2 text-sm font-semibold text-blue-700 dark:border-blue-900 dark:text-blue-300'>Add tourist spot</Link>
              <button type='button' disabled={hotelFormBusy} onClick={() => { setEditingHotelId(null); setAddingCustomLocation(false); setAddingRoomCategories(false); setEditingRoom(null); setAddingPhysicalRoomHotelId(null); setHotelForm(emptyHotelForm()); clearSelectedHotelPhotos(); setPhotoUrls(''); setRoomCategories([emptyRoom()]); setCreatingHotel(true); }} className='rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50'><Plus className='mr-1 inline h-4 w-4' />Add hotel</button>
            </div>
          </div>
          {creatingHotel && <form onSubmit={saveHotel} className='space-y-5 rounded-2xl border bg-white p-4 dark:bg-gray-900 md:p-6'>
            <section className='space-y-3'><h3 className='font-semibold'>Hotel details</h3><div className='grid gap-3 md:grid-cols-2'>
              <label className='text-sm font-medium'>Hotel name<input required maxLength={180} placeholder='Hotel name' value={hotelForm.name} onChange={(e) => setHotelForm({ ...hotelForm, name: e.target.value })} className='mt-1 w-full rounded-lg border bg-transparent p-2' /></label>
              <div>
                <label className='block text-sm font-medium'>Select Location
                  <select required value={addingCustomLocation ? '__custom__' : hotelForm.locationId || hotelForm.location} onChange={(event) => {
                    if (event.target.value === '__custom__') {
                      setAddingCustomLocation(true);
                      setHotelForm((current) => ({ ...current, locationId: '' }));
                      return;
                    }
                    const choice = locations.find((item) => (item._id || item.name) === event.target.value);
                    setAddingCustomLocation(false);
                    setHotelForm((current) => ({ ...current, location: choice?.name || event.target.value, locationId: choice?._id || '' }));
                  }} className='mt-1 w-full rounded-lg border bg-white p-2 dark:border-gray-700 dark:bg-gray-800'>
                    <option value=''>Choose a location</option>
                    {locations.map((item) => <option key={item._id || item.name} value={item._id || item.name}>{item.name}{item.city && item.city !== item.name ? ` · ${item.city}` : ''}</option>)}
                    <option value='__custom__'>＋ Add a location</option>
                  </select>
                </label>
                {addingCustomLocation && <label className='mt-2 block text-sm font-medium'>New location<input required maxLength={180} value={hotelForm.location} onChange={(event) => setHotelForm((current) => ({ ...current, location: event.target.value, locationId: '' }))} placeholder='Enter the destination or area' className='mt-1 w-full rounded-lg border bg-transparent p-2' /><span className='mt-1 block text-xs font-normal text-slate-500'>This will be saved as the hotel’s location name.</span></label>}
              </div>
              <label className='text-sm font-medium md:col-span-2'>Street address<input required maxLength={500} placeholder='Street address' value={hotelForm.address} onChange={(e) => setHotelForm({ ...hotelForm, address: e.target.value })} className='mt-1 w-full rounded-lg border bg-transparent p-2' /></label>
              <label className='text-sm font-medium md:col-span-2'>Description<textarea maxLength={2000} rows={3} placeholder='Tell guests about your hotel' value={hotelForm.description} onChange={(e) => setHotelForm({ ...hotelForm, description: e.target.value })} className='mt-1 w-full rounded-lg border bg-transparent p-2' /></label>
              <label className='text-sm font-medium'>Starting price per night (₹)<input type='number' min='0' step='0.01' value={hotelForm.price} onChange={(e) => setHotelForm({ ...hotelForm, price: e.target.value })} className='mt-1 w-full rounded-lg border bg-transparent p-2' /></label>
              <label className='text-sm font-medium'>Hotel facilities<input placeholder='Wi-Fi, parking, restaurant' value={hotelForm.amenities} onChange={(e) => setHotelForm({ ...hotelForm, amenities: e.target.value })} className='mt-1 w-full rounded-lg border bg-transparent p-2' /><span className='text-xs text-slate-500'>Separate facilities with commas.</span></label>
              <label className='text-sm font-medium'>Check-in time<input type='time' value={hotelForm.checkInTime} onChange={(e) => setHotelForm({ ...hotelForm, checkInTime: e.target.value })} className='mt-1 w-full rounded-lg border bg-transparent p-2' /></label>
              <label className='text-sm font-medium'>Check-out time<input type='time' value={hotelForm.checkOutTime} onChange={(e) => setHotelForm({ ...hotelForm, checkOutTime: e.target.value })} className='mt-1 w-full rounded-lg border bg-transparent p-2' /></label>
            </div><div className='flex flex-wrap gap-5 text-sm'><label className='flex items-center gap-2'><input type='checkbox' checked={hotelForm.allowEarlyCheckIn} onChange={(e) => setHotelForm({ ...hotelForm, allowEarlyCheckIn: e.target.checked })} />Allow early check-in requests</label><label className='flex items-center gap-2'><input type='checkbox' checked={hotelForm.allowLateCheckOut} onChange={(e) => setHotelForm({ ...hotelForm, allowLateCheckOut: e.target.checked })} />Allow late checkout requests</label></div></section>

              <section className='space-y-3 rounded-xl border p-4'>
                <h3 className='font-semibold'>Hotel Photos <span className='text-xs font-normal text-slate-500'>(optional)</span></h3>
                <p className='text-xs text-slate-500'>Add up to 10 JPG, JPEG, PNG or WebP photos, up to 5 MB each. You can save without photos.</p>
                <label className='flex cursor-pointer items-center gap-2 rounded-xl border border-dashed p-4 text-sm'>
                  <UploadCloud className='h-5 w-5 text-blue-600' />Choose hotel photos
                  <input type='file' accept='image/jpeg,image/png,image/webp' multiple disabled={hotelFormBusy} className='sr-only' onChange={(event) => {
                    const selected = Array.from(event.target.files || []);
                    event.target.value = '';
                    const valid = selected.filter((file) => {
                      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
                        toast.error(`${file.name}: choose JPG, PNG, or WebP.`);
                        return false;
                      }
                      if (file.size > 5 * 1024 * 1024) {
                        toast.error(`${file.name}: image must be 5 MB or smaller.`);
                        return false;
                      }
                      return true;
                    });
                    const roomForPhotos = Math.max(0, 10 - existingPhotoCount - hotelPhotos.length - pastedPhotoCount);
                    if (valid.length > roomForPhotos) toast.error(`A hotel can have up to 10 photos. You can add ${roomForPhotos} more.`);
                    const accepted = valid.slice(0, roomForPhotos);
                    setHotelPhotos((current) => [...current, ...accepted]);
                    setHotelPhotoPreviews((current) => [...current, ...accepted.map((file) => URL.createObjectURL(file))]);
                  }} />
                </label>
                {editingHotelId && (data.hotels.find((hotel) => hotel._id === editingHotelId)?.images || []).map((url) => <div key={url} className='inline-flex flex-col gap-1 rounded-lg border p-2'><img src={url} alt='Hotel photo' className='h-24 w-32 rounded object-cover' /><div className='flex gap-2 text-xs'><button type='button' disabled={hotelFormBusy} onClick={() => void manageHotelPhoto(editingHotelId, { primaryUrl: url })} className='text-blue-700'>Set cover</button><button type='button' disabled={hotelFormBusy} onClick={() => void manageHotelPhoto(editingHotelId, { removeUrls: [url] })} className='text-rose-600'>Remove</button></div></div>)}
                {hotelPhotos.length > 0 && <div className='grid grid-cols-2 gap-3 sm:grid-cols-3'>{hotelPhotos.map((file, index) => <div key={`${file.name}-${index}`} className='relative rounded-lg border p-2'><img src={hotelPhotoPreviews[index]} alt={file.name} className='h-24 w-full rounded object-cover' /><span className='block truncate text-xs'>{file.name}</span><button type='button' disabled={hotelFormBusy} onClick={() => { URL.revokeObjectURL(hotelPhotoPreviews[index]); setHotelPhotoPreviews((current) => current.filter((_, i) => i !== index)); setHotelPhotos((current) => current.filter((_, i) => i !== index)); }} className='absolute right-1 top-1 rounded-full bg-white px-2 text-rose-600' aria-label={`Remove ${file.name}`}>×</button></div>)}</div>}
                {editingHotelId && hotelPhotos.length > 0 && (
                  <button type='button' disabled={hotelFormBusy} onClick={() => void uploadSelectedHotelPhotos(editingHotelId)} className='rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50'>
                    {uploadingHotelPhotos ? 'Uploading…' : 'Upload selected photos'}
                  </button>
                )}
                <textarea value={photoUrls} disabled={hotelFormBusy} onChange={(event) => setPhotoUrls(event.target.value)} rows={2} placeholder='Or paste secure image URL(s), one per line' className='w-full rounded-lg border bg-transparent p-3 text-sm' />
              </section>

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
            <div className='flex flex-col-reverse gap-2 sm:flex-row'>
              <button type='button' disabled={hotelFormBusy} onClick={() => { setCreatingHotel(false); setEditingHotelId(null); setAddingRoomCategories(false); setAddingCustomLocation(false); clearSelectedHotelPhotos(); }} className='w-full rounded-lg border p-3 font-semibold disabled:opacity-50 sm:flex-1'>Cancel</button>
              <button type='submit' disabled={hotelFormBusy} className='w-full rounded-lg bg-blue-600 p-3 font-semibold text-white disabled:cursor-wait disabled:opacity-60 sm:flex-1'>{savingHotel ? 'Saving…' : editingHotelId ? (addingRoomCategories ? 'Save hotel and add room category' : 'Save hotel settings') : 'Submit hotel for verification'}</button>
            </div>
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
                <div className='mt-3 flex flex-wrap gap-2'>
                <button type='button' disabled={hotelFormBusy} onClick={() => {
                  const hotelLocation = typeof hotel.location === 'string' ? hotel.location.trim().toLowerCase() : '';
                  const linkedLocation = locations.find((item) => (hotel.locationId && item._id === hotel.locationId) || (typeof item.name === 'string' && item.name.trim().toLowerCase() === hotelLocation));
                  setEditingHotelId(hotel._id);
                  setAddingCustomLocation(!linkedLocation);
                  setAddingRoomCategories(false);
                  setEditingRoom(null);
                  setAddingPhysicalRoomHotelId(null);
                  setRoomCategories([emptyRoom()]);
                  clearSelectedHotelPhotos();
                  setPhotoUrls('');
                  setHotelForm({ ...emptyHotelForm(), name: hotel.name || '', location: linkedLocation?.name || hotel.location || '', locationId: linkedLocation?._id || '', address: hotel.address || '', description: hotel.description || '', checkInTime: hotel.checkInTime || '', checkOutTime: hotel.checkOutTime || '', allowEarlyCheckIn: hotel.allowEarlyCheckIn || false, allowLateCheckOut: hotel.allowLateCheckOut || false, googleMapsLink: hotel.googleMapsLink || '', lat: hotel.coordinates?.lat === undefined ? '' : String(hotel.coordinates.lat), lng: hotel.coordinates?.lng === undefined ? '' : String(hotel.coordinates.lng), price: hotel.price === undefined ? '' : String(hotel.price), amenities: (hotel.amenities || []).join(', ') });
                  setCreatingHotel(true);
                }} className='rounded-lg border px-3 py-2 text-sm font-medium disabled:opacity-50'><Pencil className='mr-1 inline h-4 w-4' />Edit hotel</button>
                <button type='button' onClick={() => void deleteHotel(hotel._id)} disabled={hotelFormBusy || deletingHotelId === hotel._id} className='rounded-lg border border-rose-200 px-3 py-2 text-sm font-medium text-rose-700 disabled:opacity-50 dark:border-rose-900 dark:text-rose-300'><Trash2 className='mr-1 inline h-4 w-4' />{deletingHotelId === hotel._id ? 'Deleting…' : 'Delete hotel'}</button>
                </div>
                <div className='mt-4 space-y-3 border-t pt-3'>
                  <div className='flex flex-wrap items-center justify-between gap-2'><h4 className='font-semibold'>Rooms & categories</h4><button type='button' onClick={() => setAddingPhysicalRoomHotelId(hotel._id)} disabled={!rooms.some((room) => room._id)} className='rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50'><Plus className='mr-1 inline h-4 w-4' />Add room</button></div>
                  {addingPhysicalRoomHotelId === hotel._id && <AddPhysicalRoomForm
                    categories={rooms.filter((room): room is OwnerRoom & { _id: string } => Boolean(room._id))}
                    saving={savingPhysicalRoom}
                    onSave={(input) => addPhysicalRoom(hotel, input)}
                    onCancel={() => setAddingPhysicalRoomHotelId(null)}
                  />}
                  {rooms.length > 0 && <div className='overflow-x-auto rounded-xl border'>
                    <table className='w-full min-w-[620px] text-left text-sm'>
                      <thead className='bg-slate-50 text-xs uppercase text-slate-500 dark:bg-gray-800'><tr><th className='p-3'>Room category</th><th className='p-3'>Total rooms</th><th className='p-3'>Available rooms</th><th className='p-3'>Price / night</th><th className='p-3'>Actions</th></tr></thead>
                      <tbody className='divide-y dark:divide-gray-800'>{rooms.map((room) => {
                    const roomCount = room.physicalRooms?.length || room.roomNumbers?.length || room.totalRooms || 0;
                    const categoryIsBookable = room.availabilityStatus === undefined || room.availabilityStatus === null || room.availabilityStatus === 'available';
                    const availableRoomCount = !categoryIsBookable
                      ? 0
                      : room.physicalRooms?.length
                        ? room.physicalRooms.filter((unit) => unit.status === 'available' && !unit.awaitingHousekeeping && ['clean', 'inspected', undefined].includes(unit.housekeepingStatus)).length
                        : Math.max(0, Math.min(roomCount, room.availableRooms ?? roomCount));
                    const isEditing = editingRoom?.hotelId === hotel._id && editingRoom.roomId === room._id;
                    return <Fragment key={room._id || room.name}>
                      <tr>
                        <td className='p-3'><p className='font-medium'>{room.name || room.type || 'Room category'}</p><p className='text-xs text-slate-500'>{room.type || 'Room'}{room.roomNumbers?.length ? ` · ${room.roomNumbers.join(', ')}` : ''}</p>{room.physicalRooms?.some((unit) => unit.image) && <div className='mt-2 flex gap-1'>{room.physicalRooms.filter((unit) => unit.image).slice(0, 4).map((unit) => <img key={unit._id || unit.roomNumber} src={unit.image} alt={`Room ${unit.roomNumber || ''}`} className='h-10 w-14 rounded object-cover' />)}</div>}</td>
                        <td className='p-3'>{roomCount}</td>
                        <td className='p-3'><span className={`font-semibold ${availableRoomCount > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600'}`}>{availableRoomCount}</span></td>
                        <td className='p-3'>₹{Number(room.price || 0).toLocaleString('en-IN')}</td>
                        <td className='p-3'>{room._id && <div className='flex gap-2'><button type='button' onClick={() => { setEditingRoom({ hotelId: hotel._id, roomId: room._id! }); setRoomDraft({ name: room.name || '', type: room.type || 'Standard', price: String(room.price ?? ''), maxAdults: String(room.maxAdults ?? 2), maxChildren: String(room.maxChildren ?? 0), bedType: room.bedType || '', bedCount: String(room.bedCount ?? 1), extraPersonCharge: String(room.extraPersonCharge ?? 0), roomNumbers: (room.roomNumbers || room.physicalRooms?.map((unit) => unit.roomNumber).filter((value): value is string => Boolean(value)) || []).join(', '), facilities: (room.facilities || []).join(', '), images: (room.images || []).join(', ') }); }} className='rounded-lg border px-2 py-1 text-xs'><Pencil className='mr-1 inline h-3.5 w-3.5' />Edit</button><button type='button' onClick={() => void deleteRoomCategory(hotel._id, room._id!)} className='rounded-lg border px-2 py-1 text-xs text-rose-600'><Trash2 className='mr-1 inline h-3.5 w-3.5' />Delete</button></div>}</td>
                      </tr>
                      {isEditing && <tr><td colSpan={5} className='p-3'><form onSubmit={submitRoomUpdate} className='grid gap-2 sm:grid-cols-2'>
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
                      </form></td></tr>}
                      {(room.physicalRooms?.length || 0) > 0 && <tr><td colSpan={5} className='bg-slate-50/70 p-3 dark:bg-gray-900/60'><details>
                        <summary className='cursor-pointer text-sm font-medium text-blue-700 dark:text-blue-300'>View {room.physicalRooms?.length} physical rooms</summary>
                        <div className='mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3'>{room.physicalRooms?.map((unit, unitIndex) => <article key={unit._id || `${unit.roomNumber}-${unitIndex}`} className='flex items-center gap-3 rounded-xl border bg-white p-3 dark:bg-gray-950'>
                          {unit.image ? <img src={unit.image} alt={`Room ${unit.roomNumber || ''}`} className='h-16 w-20 shrink-0 rounded-lg object-cover' /> : <div className='flex h-16 w-20 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs text-slate-500 dark:bg-gray-800'>No photo</div>}
                          <div className='min-w-0 flex-1'><p className='font-semibold'>Room {unit.roomNumber || '—'}</p><p className='text-xs capitalize text-slate-500'>{unit.status || 'available'}{unit.awaitingHousekeeping ? ' · cleaning needed' : ''}</p>
                            {unit._id && <label className={`mt-1 inline-block cursor-pointer text-xs font-medium text-blue-700 dark:text-blue-300 ${uploadingPhysicalRoomId === unit._id ? 'pointer-events-none opacity-50' : ''}`}>
                              {uploadingPhysicalRoomId === unit._id ? 'Uploading…' : unit.image ? 'Change photo' : 'Add photo'}
                              <input type='file' accept='image/jpeg,image/png,image/webp' disabled={uploadingPhysicalRoomId === unit._id} className='sr-only' onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadPhysicalRoomImage(hotel._id, room._id || '', unit._id!, file); event.target.value = ''; }} />
                            </label>}
                          </div>
                        </article>)}</div>
                      </details></td></tr>}
                    </Fragment>;
                  })}</tbody>
                    </table>
                  </div>}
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
          <div className='overflow-x-auto rounded-2xl border bg-white dark:bg-gray-900'><table className='w-full min-w-[760px] text-left text-sm'><thead className='bg-slate-100 text-xs uppercase dark:bg-gray-800'><tr>{['Date', 'Booking', 'Type', 'Amount', 'Transfer', 'Settlement'].map((heading) => <th key={heading} className='p-3'>{heading}</th>)}</tr></thead><tbody className='divide-y dark:divide-gray-800'>{financeEntries.map((entry) => <tr key={entry._id}><td className='p-3'>{new Date(entry.createdAt).toLocaleString()}</td><td className='p-3 font-mono text-xs'>{entry.bookingId}</td><td className='p-3 capitalize'>{entry.entryType.replace(/_/g, ' ')}</td><td className='p-3'>{money(entry.amountPaise)}</td><td className='p-3 capitalize'>{entry.transferStatus || '—'}</td><td className='p-3 capitalize'>{entry.settlementStatus || '—'}</td></tr>)}</tbody></table>{financeEntries.length === 0 && <Empty message='No hotel payment ledger entries yet.' />}</div>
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
          {profile && <div className='grid gap-2 text-sm sm:grid-cols-2'><p>Name: {profile.name}</p><p>Email: {profile.email}</p><p>Business: {profile.vendorBusinessName}</p><p>Phone: {profile.phone}</p><p>Application: <span className='capitalize'>{profile.vendorApplicationStatus}</span></p><p>KYC: <span className='capitalize'>{profile.vendorKycStatus}</span></p><p>Bank verification: <span className='capitalize'>{profile.vendorBankVerificationStatus}</span></p><p>Razorpay Linked Account: <span className='capitalize'>{profile.razorpayLinkedAccountStatus.replace(/_/g, ' ')}</span></p><p>Settlement: <span className='capitalize'>{profile.vendorSettlementStatus}</span></p></div>}
          <form onSubmit={saveProfile} className='grid gap-3 sm:grid-cols-2'><input required placeholder='Business name' value={profileForm.businessName} onChange={(e) => setProfileForm({ ...profileForm, businessName: e.target.value })} className='rounded-lg border bg-transparent p-2 text-sm' /><input placeholder='Legal name' value={profileForm.legalName} onChange={(e) => setProfileForm({ ...profileForm, legalName: e.target.value })} className='rounded-lg border bg-transparent p-2 text-sm' /><input required placeholder='Business address' value={profileForm.businessAddress} onChange={(e) => setProfileForm({ ...profileForm, businessAddress: e.target.value })} className='rounded-lg border bg-transparent p-2 text-sm' /><input placeholder='GSTIN (if applicable)' maxLength={15} value={profileForm.gstin} onChange={(e) => setProfileForm({ ...profileForm, gstin: e.target.value.toUpperCase() })} className='rounded-lg border bg-transparent p-2 text-sm' /><button className='rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white sm:col-span-2'>Save business profile</button></form>
          <p className='rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200'>Payout readiness is controlled by verified compliance and Razorpay account status. This portal does not collect or display bank account numbers or identity documents.</p>
        </section>}

        {tab === 'verification' && <OwnerVerificationPage ownerKind='hotel' page={step || 'summary'} />}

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
