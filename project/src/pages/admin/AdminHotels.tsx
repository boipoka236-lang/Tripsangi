import { useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { Plus, Edit, Trash2, X, Hotel as HotelIcon, BedDouble, Navigation, Upload } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Link } from 'react-router-dom';
import { API_BASE } from '../../config/api';
import { useAuth } from '../../contexts/AuthContext';

interface RoomCategory {
  _id: string;
  name: string;
  type: string;
  price: number;
  availableRooms: number;
  amenities?: string[];
}

interface AdminHotel {
  _id: string;
  name: string;
  location: string | { _id: string; name?: string };
  price: number;
  rating: number;
  description?: string;
  images?: string[] | string;
  image?: string;
  googleMapsLink?: string;
  coordinates?: { lat: number; lng: number };
  rooms?: RoomCategory[];
}

export default function AdminHotels() {
  const { user } = useAuth();
  const ownerView = user?.role === 'hotel_owner';
  const getAuthHeader = () => ({
    headers: {
      Authorization: `Bearer ${localStorage.getItem('token')}`,
    },
    withCredentials: true,
  });

  const [hotels, setHotels] = useState<AdminHotel[]>([]);
  const [locations, setLocations] = useState<{ _id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [hotelImageFile, setHotelImageFile] = useState<File | null>(null);
  const [hotelImagePreview, setHotelImagePreview] = useState('');

  const [form, setForm] = useState({
    name: '',
    price: '',
    image: '',
    location: '',
    description: '',
    googleMapsLink: '',
    lat: '',
    lng: '',
    address: '', city: '', state: '', country: 'India', pinCode: '',
    contactNumber: '', contactEmail: '', amenities: '', checkInTime: '', checkOutTime: '', cancellationPolicy: '', logo: '',
  });

  // Room category modal
  const [roomModalHotel, setRoomModalHotel] = useState<AdminHotel | null>(null);
  const [roomForm, setRoomForm] = useState({
    name: '',
    type: 'Deluxe',
    price: '',
    roomNumbers: '',
    amenities: 'Free Wi-Fi, Breakfast',
    maxAdults: '2',
    maxChildren: '0',
    bedType: 'Queen',
    bedCount: '1',
    extraPersonCharge: '0',
  });

  const fetchHotels = useCallback(async () => {
    try {
      setLoading(true);
      const res = await axios.get(`${API_BASE}/api/admin/hotels`, getAuthHeader());
      setHotels(Array.isArray(res.data) ? res.data : []);
    } catch {
      toast.error('Failed to load hotels');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchLocations = useCallback(async () => {
    try {
      const res = await axios.get(`${API_BASE}/api/locations`);
      setLocations(Array.isArray(res.data) ? res.data : []);
    } catch {
      toast.error('Failed to load locations');
    }
  }, []);

  useEffect(() => {
    fetchHotels();
    if (!ownerView) fetchLocations();
  }, [fetchHotels, fetchLocations, ownerView]);

  const fetchHotelById = async (hotelId: string) => {
    try {
      const res = await axios.get(`${API_BASE}/api/admin/hotels/${hotelId}`, getAuthHeader());
      const h = res.data;
      setForm({
        name: h.name || '',
        price: h.price !== undefined ? String(h.price) : '',
        image: h.image || (Array.isArray(h.images) ? h.images[0] : h.images) || '',
        location: (typeof h.location === 'object' ? h.location?._id : h.location) || '',
        description: h.description || '',
        googleMapsLink: h.googleMapsLink || '',
        lat: h.coordinates?.lat !== undefined ? String(h.coordinates.lat) : '',
        lng: h.coordinates?.lng !== undefined ? String(h.coordinates.lng) : '',
        address: h.address || '', city: h.city || '', state: h.state || '', country: h.country || 'India',
        pinCode: h.pinCode || '', contactNumber: h.contactNumber || '', contactEmail: h.contactEmail || '',
        amenities: Array.isArray(h.amenities) ? h.amenities.join(', ') : '',
        checkInTime: h.checkInTime || '', checkOutTime: h.checkOutTime || '',
        cancellationPolicy: h.cancellationPolicy || '', logo: h.logo || '',
      });
      setEditingId(hotelId);
      setOpen(true);
    } catch {
      toast.error('Failed to load hotel details');
    }
  };

  const handleImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      toast.error('Please select a JPG, PNG, or WebP image');
      return;
    }
    if (file.size > 5 * 1024 * 1024) return toast.error('Each hotel image must be 5 MB or smaller');
    if (hotelImagePreview) URL.revokeObjectURL(hotelImagePreview);
    setHotelImageFile(file);
    setHotelImagePreview(URL.createObjectURL(file));
    toast.success('Image selected for secure upload');
  };

  const detectGps = () => {
    if (!navigator.geolocation) return toast.error('Geolocation not supported');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(6);
        const lng = pos.coords.longitude.toFixed(6);
        setForm((prev) => ({
          ...prev,
          lat,
          lng,
          googleMapsLink: `https://maps.google.com/?q=${lat},${lng}`,
        }));
        toast.success('Current GPS coordinates filled!');
      },
      () => toast.error('Could not detect GPS location'),
    );
  };

  const closeModal = () => {
    setOpen(false);
    setEditingId(null);
    setHotelImageFile(null);
    if (hotelImagePreview) URL.revokeObjectURL(hotelImagePreview);
    setHotelImagePreview('');
    setForm({
      name: '',
      price: '',
      image: '',
      location: '',
      description: '',
      googleMapsLink: '',
      lat: '',
      lng: '',
      address: '', city: '', state: '', country: 'India', pinCode: '',
      contactNumber: '', contactEmail: '', amenities: '', checkInTime: '', checkOutTime: '', cancellationPolicy: '', logo: '',
    });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      name: form.name,
      location: form.location,
      price: Number(form.price),
      description: form.description,
      address: form.address, city: form.city, state: form.state, country: form.country,
      pinCode: form.pinCode, contactNumber: form.contactNumber, contactEmail: form.contactEmail,
      amenities: form.amenities.split(',').map((value) => value.trim()).filter(Boolean),
      checkInTime: form.checkInTime, checkOutTime: form.checkOutTime,
      cancellationPolicy: form.cancellationPolicy, logo: form.logo,
      ...(!editingId && !hotelImageFile ? { images: form.image ? [form.image] : [] } : {}),
      googleMapsLink: form.googleMapsLink,
      coordinates:
        form.lat && form.lng && !Number.isNaN(Number(form.lat)) && !Number.isNaN(Number(form.lng))
          ? { lat: Number(form.lat), lng: Number(form.lng) }
          : undefined,
    };

    try {
      let savedHotel: AdminHotel;
      if (editingId) {
        const response = await axios.put<AdminHotel>(`${API_BASE}/api/admin/hotels/${editingId}`, payload, getAuthHeader());
        savedHotel = response.data;
        toast.success('Hotel updated');
      } else {
        const response = await axios.post<AdminHotel>(`${API_BASE}/api/admin/hotels`, payload, getAuthHeader());
        savedHotel = response.data;
        toast.success('Hotel added');
      }
      if (hotelImageFile) {
        const upload = new FormData();
        upload.append('images', hotelImageFile);
        await axios.post(`${API_BASE}/api/admin/hotels/${savedHotel._id}/images`, upload, getAuthHeader());
      }
      closeModal();
      fetchHotels();
    } catch (error: unknown) {
      toast.error(axios.isAxiosError<{ message?: string }>(error)
        ? error.response?.data?.message || 'Save failed'
        : 'Save failed');
    }
  };

  const removeHotel = async (id: string) => {
    if (!confirm('Delete this hotel?')) return;
    try {
      await axios.delete(`${API_BASE}/api/admin/hotels/${id}`, getAuthHeader());
      toast.success('Hotel deleted');
      fetchHotels();
    } catch {
      toast.error('Delete failed');
    }
  };

  const handleAddRoomCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomModalHotel) return;
    try {
      await axios.post(
        `${API_BASE}/api/admin/hotels/${roomModalHotel._id}/rooms`,
        {
          name: roomForm.name,
          type: roomForm.type,
          price: Number(roomForm.price),
          roomNumbers: roomForm.roomNumbers.split(/[,\n]/).map((value) => value.trim()).filter(Boolean),
          maxAdults: Number(roomForm.maxAdults),
          maxChildren: Number(roomForm.maxChildren),
          bedType: roomForm.bedType,
          bedCount: Number(roomForm.bedCount),
          extraPersonCharge: Number(roomForm.extraPersonCharge),
          amenities: roomForm.amenities.split(',').map((a) => a.trim()).filter(Boolean),
        },
        getAuthHeader(),
      );
      toast.success('Room category added!');
      setRoomForm({
        name: '',
        type: 'Deluxe',
        price: '',
        roomNumbers: '',
        amenities: 'Free Wi-Fi, Breakfast',
        maxAdults: '2',
        maxChildren: '0',
        bedType: 'Queen',
        bedCount: '1',
        extraPersonCharge: '0',
      });
      setRoomModalHotel(null);
      fetchHotels();
    } catch {
      toast.error('Failed to add room category');
    }
  };

  const handleDeleteRoomCategory = async (hotelId: string, roomId: string) => {
    try {
      await axios.delete(`${API_BASE}/api/admin/hotels/${hotelId}/rooms/${roomId}`, getAuthHeader());
      toast.success('Room category removed');
      fetchHotels();
    } catch {
      toast.error('Failed to remove room');
    }
  };

  const getHotelImg = (h: AdminHotel) => {
    if (h.image) return h.image;
    if (Array.isArray(h.images) && h.images[0]) return h.images[0];
    if (typeof h.images === 'string' && h.images) return h.images;
    return 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=800&q=80';
  };

  return (
    <div className='space-y-6'>
      <div className='flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4'>
        <div>
          <h1 className='text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2'>
            <HotelIcon className='text-blue-600' /> {ownerView ? 'My Hotels' : 'Hotels'}
          </h1>
          <p className='text-sm text-gray-500 dark:text-gray-400'>
            {ownerView
              ? 'Hotels connected to your owner account. Manage rooms and hotel details from your owner dashboard.'
              : 'Manage hotels, photos, locations, and room categories.'}
          </p>
        </div>
        {ownerView ? (
          <div className='flex flex-wrap gap-2'>
            <Link to='/hotel-owner/dashboard/hotels' className='inline-flex items-center gap-2 rounded-xl border border-gray-300 dark:border-gray-600 px-4 py-2.5 font-semibold text-gray-800 dark:text-gray-100'>
              <HotelIcon size={18} /> Owner Dashboard
            </Link>
            <Link to='/hotel-owner/tourist-spots/new' className='inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 font-semibold text-white shadow hover:bg-blue-700'>
              <Plus size={18} /> Add Tourist Spot
            </Link>
          </div>
        ) : (
          <button
            onClick={() => {
              closeModal();
              setOpen(true);
            }}
            className='inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-xl font-semibold shadow'
          >
            <Plus size={18} /> Add Hotel
          </button>
        )}
      </div>

      {loading ? (
        <p className='text-gray-500'>Loading your hotels...</p>
      ) : hotels.length === 0 ? (
        <div className='bg-white dark:bg-gray-800 rounded-2xl p-10 text-center border border-gray-200 dark:border-gray-700'>
          <HotelIcon className='h-12 w-12 text-gray-400 mx-auto mb-3' />
          <p className='text-gray-700 dark:text-gray-300 font-semibold'>
            {ownerView ? 'No hotels are connected to your owner account yet.' : 'No hotels are assigned to your admin account yet.'}
          </p>
          {ownerView ? (
            <Link to='/hotel-owner/dashboard/hotels' className='inline-flex mt-4 px-5 py-2 rounded-xl bg-blue-600 text-white font-semibold'>
              Open Owner Dashboard
            </Link>
          ) : (
            <button onClick={() => setOpen(true)} className='mt-4 px-5 py-2 rounded-xl bg-blue-600 text-white font-semibold'>
              Add Your First Hotel
            </button>
          )}
        </div>
      ) : (
        <div className='grid sm:grid-cols-2 lg:grid-cols-3 gap-6'>
          {hotels.map((h) => (
            <motion.div
              key={h._id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className='bg-white dark:bg-gray-800 rounded-2xl overflow-hidden shadow-sm border border-gray-200 dark:border-gray-700 flex flex-col'
            >
              <img src={getHotelImg(h)} alt={h.name} className='h-44 w-full object-cover' />
              <div className='p-5 flex-1 flex flex-col justify-between space-y-3'>
                <div>
                  <div className='flex justify-between items-start gap-2'>
                    <h3 className='font-bold text-lg text-gray-900 dark:text-white'>{h.name}</h3>
                    <span className='text-sm font-bold text-yellow-500'>⭐ {h.rating > 0 ? h.rating.toFixed(1) : 'Not rated'}</span>
                  </div>
                  <p className='text-blue-600 dark:text-blue-400 font-bold mt-1'>
                    ₹{h.price?.toLocaleString('en-IN')}{' '}
                    <span className='text-xs font-normal text-gray-500'>/ night</span>
                  </p>

                  {/* Room Categories List */}
                  <div className='mt-3 pt-3 border-t border-gray-100 dark:border-gray-700 space-y-1.5'>
                    <div className='flex items-center justify-between text-xs'>
                      <span className='font-semibold text-gray-700 dark:text-gray-300 flex items-center gap-1'>
                        <BedDouble className='h-3.5 w-3.5 text-blue-500' />
                        Rooms ({h.rooms?.length || 0})
                      </span>
                      {!ownerView && (
                        <button
                          type='button'
                          onClick={() => setRoomModalHotel(h)}
                          className='text-blue-600 dark:text-blue-400 font-semibold hover:underline'
                        >
                          + Add Room Category
                        </button>
                      )}
                    </div>
                    {h.rooms && h.rooms.length > 0 && (
                      <div className='flex flex-wrap gap-1.5'>
                        {h.rooms.map((r) => (
                          <span
                            key={r._id}
                            className='inline-flex items-center gap-1 px-2 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-[11px] text-gray-800 dark:text-gray-200'
                          >
                            {r.type}: {r.name} (₹{r.price} • {r.availableRooms} free)
                            {!ownerView && (
                              <button
                                type='button'
                                onClick={() => handleDeleteRoomCategory(h._id, r._id)}
                                className='text-red-500 font-bold ml-1'
                                aria-label={`Remove ${r.name} room category`}
                              >
                                ×
                              </button>
                            )}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className='flex items-center justify-between pt-2 border-t border-gray-100 dark:border-gray-700'>
                  {h.googleMapsLink ? (
                    <a
                      href={h.googleMapsLink}
                      target='_blank'
                      rel='noreferrer'
                      className='text-xs text-blue-600 hover:underline'
                    >
                      Google Maps ↗
                    </a>
                  ) : (
                    <span />
                  )}
                  {!ownerView && (
                    <div className='flex gap-3'>
                      <button onClick={() => fetchHotelById(h._id)} className='text-blue-600 p-1' aria-label={`Edit ${h.name}`}>
                        <Edit size={18} />
                      </button>
                      <button onClick={() => removeHotel(h._id)} className='text-red-600 p-1' aria-label={`Delete ${h.name}`}>
                        <Trash2 size={18} />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* ADD / EDIT HOTEL MODAL */}
      <AnimatePresence>
        {open && (
          <motion.div
            className='fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4'
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.form
              onSubmit={submit}
              initial={{ scale: 0.95 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.95 }}
              className='bg-white dark:bg-gray-900 w-full max-w-lg p-6 rounded-2xl space-y-3 max-h-[90vh] overflow-y-auto shadow-xl'
            >
              <div className='flex justify-between items-center'>
                <h2 className='text-xl font-bold text-gray-900 dark:text-white'>
                  {editingId ? 'Edit Hotel' : 'Add Hotel'}
                </h2>
                <button type='button' onClick={closeModal} className='text-gray-500'>
                  <X />
                </button>
              </div>

              <input
                required
                placeholder='Hotel Name'
                className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white'
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />

              <select
                required
                className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white'
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
              >
                <option value=''>Select Location</option>
                {locations.map((l) => (
                  <option key={l._id} value={l._id}>
                    {l.name}
                  </option>
                ))}
              </select>

              <input required placeholder='Street address' value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white' />
              <div className='grid grid-cols-2 gap-2'>
                <input required placeholder='City' value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white' />
                <input placeholder='State' value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white' />
                <input required placeholder='Country' value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white' />
                <input placeholder='PIN code' value={form.pinCode} onChange={(e) => setForm({ ...form, pinCode: e.target.value })} className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white' />
              </div>

              <div className='grid grid-cols-2 gap-2'>
                <input
                  required
                  type='number'
                  placeholder='Base Price / night'
                  className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white'
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                />
              </div>

              {/* JPG / PNG Upload or URL */}
              <div className='space-y-2'>
                <label className='block text-xs font-semibold text-gray-500 dark:text-gray-400'>
                  Hotel Photo (Upload JPG, PNG, WebP or Paste URL)
                </label>
                <div className='flex gap-2 items-center'>
                  <label className='inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-gray-100 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-xs font-semibold cursor-pointer text-gray-800 dark:text-gray-200'>
                    <Upload className='h-3.5 w-3.5' />
                    Upload Image
                    <input
                      type='file'
                      accept='image/jpeg,image/png,image/webp'
                      onChange={handleImageFile}
                      className='hidden'
                    />
                  </label>
                  <input
                    placeholder='Or paste image URL'
                    className='flex-1 px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white text-sm'
                    value={form.image}
                    onChange={(e) => setForm({ ...form, image: e.target.value })}
                  />
                </div>
                {(hotelImageFile || form.image) && (
                  <img src={hotelImagePreview || form.image} alt='Hotel preview' className='h-24 w-full object-cover rounded-lg' />
                )}
              </div>

              {/* Google Map Location */}
              <div className='space-y-2'>
                <label className='block text-xs font-semibold text-gray-500 dark:text-gray-400'>
                  Google Map Location
                </label>
                <input
                  placeholder='Google Maps Link (optional)'
                  className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white text-sm'
                  value={form.googleMapsLink}
                  onChange={(e) => setForm({ ...form, googleMapsLink: e.target.value })}
                />
                <div className='flex gap-2 items-center'>
                  <input
                    placeholder='Latitude'
                    className='flex-1 px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white text-sm'
                    value={form.lat}
                    onChange={(e) => setForm({ ...form, lat: e.target.value })}
                  />
                  <input
                    placeholder='Longitude'
                    className='flex-1 px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white text-sm'
                    value={form.lng}
                    onChange={(e) => setForm({ ...form, lng: e.target.value })}
                  />
                  <button
                    type='button'
                    onClick={detectGps}
                    className='px-3 py-2 rounded-lg bg-blue-50 dark:bg-blue-900/30 text-blue-600 text-xs font-semibold flex items-center gap-1'
                  >
                    <Navigation className='h-3.5 w-3.5' /> GPS
                  </button>
                </div>
              </div>

              <textarea
                placeholder='Hotel description'
                rows={2}
                className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white text-sm'
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />

              <div className='grid grid-cols-2 gap-2'>
                <input type='tel' placeholder='Contact number' value={form.contactNumber} onChange={(e) => setForm({ ...form, contactNumber: e.target.value })} className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white' />
                <input type='email' placeholder='Contact email' value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white' />
                <input type='time' aria-label='Check-in time' value={form.checkInTime} onChange={(e) => setForm({ ...form, checkInTime: e.target.value })} className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white' />
                <input type='time' aria-label='Check-out time' value={form.checkOutTime} onChange={(e) => setForm({ ...form, checkOutTime: e.target.value })} className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white' />
              </div>
              <input placeholder='Amenities (comma separated)' value={form.amenities} onChange={(e) => setForm({ ...form, amenities: e.target.value })} className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white' />
              <textarea placeholder='Cancellation policy' rows={2} value={form.cancellationPolicy} onChange={(e) => setForm({ ...form, cancellationPolicy: e.target.value })} className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white' />

              <button className='bg-blue-600 hover:bg-blue-700 text-white font-semibold w-full py-2.5 rounded-xl'>
                {editingId ? 'Update Hotel' : 'Add Hotel'}
              </button>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ADD ROOM CATEGORY MODAL */}
      {roomModalHotel && (
        <div className='fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4'>
          <form
            onSubmit={handleAddRoomCategory}
            className='bg-white dark:bg-gray-900 w-full max-w-md p-6 rounded-2xl space-y-3 shadow-xl'
          >
            <div className='flex justify-between items-center'>
              <h2 className='text-lg font-bold text-gray-900 dark:text-white'>
                Add Room Category — {roomModalHotel.name}
              </h2>
              <button type='button' onClick={() => setRoomModalHotel(null)} className='text-gray-500'>
                <X />
              </button>
            </div>
            <input
              required
              placeholder='Room Name (e.g. Royal Suite)'
              value={roomForm.name}
              onChange={(e) => setRoomForm({ ...roomForm, name: e.target.value })}
              className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white'
            />
            <div className='grid grid-cols-3 gap-2'>
              <select
                value={roomForm.type}
                onChange={(e) => setRoomForm({ ...roomForm, type: e.target.value })}
                className='px-2 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white text-sm'
              >
                <option value='Standard'>Standard</option>
                <option value='Deluxe'>Deluxe</option>
                <option value='Suite'>Suite</option>
                <option value='Family'>Family</option>
                <option value='Executive'>Executive</option>
              </select>
              <input
                required
                type='number'
                placeholder='Price'
                value={roomForm.price}
                onChange={(e) => setRoomForm({ ...roomForm, price: e.target.value })}
                className='px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white text-sm'
              />
            </div>
            <textarea
              required
              rows={2}
              placeholder='Unique room numbers, separated by commas (e.g. 101, 102, 103)'
              value={roomForm.roomNumbers}
              onChange={(e) => setRoomForm({ ...roomForm, roomNumbers: e.target.value })}
              className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white text-sm'
            />
            <div className='grid grid-cols-2 gap-2'>
              <label className='text-xs text-gray-500'>Max adults<input type='number' min={1} value={roomForm.maxAdults} onChange={(e) => setRoomForm({ ...roomForm, maxAdults: e.target.value })} className='mt-1 w-full rounded-lg border border-gray-300 bg-white px-2 py-2 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white' /></label>
              <label className='text-xs text-gray-500'>Max children<input type='number' min={0} value={roomForm.maxChildren} onChange={(e) => setRoomForm({ ...roomForm, maxChildren: e.target.value })} className='mt-1 w-full rounded-lg border border-gray-300 bg-white px-2 py-2 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white' /></label>
              <input placeholder='Bed type' value={roomForm.bedType} onChange={(e) => setRoomForm({ ...roomForm, bedType: e.target.value })} className='w-full rounded-lg border border-gray-300 bg-white px-2 py-2 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white' />
              <label className='text-xs text-gray-500'>Beds<input type='number' min={1} value={roomForm.bedCount} onChange={(e) => setRoomForm({ ...roomForm, bedCount: e.target.value })} className='mt-1 w-full rounded-lg border border-gray-300 bg-white px-2 py-2 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white' /></label>
              <label className='text-xs text-gray-500'>Extra guest charge<input type='number' min={0} value={roomForm.extraPersonCharge} onChange={(e) => setRoomForm({ ...roomForm, extraPersonCharge: e.target.value })} className='mt-1 w-full rounded-lg border border-gray-300 bg-white px-2 py-2 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white' /></label>
            </div>
            <input
              placeholder='Amenities (comma separated)'
              value={roomForm.amenities}
              onChange={(e) => setRoomForm({ ...roomForm, amenities: e.target.value })}
              className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white text-sm'
            />
            <button
              type='submit'
              className='w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold'
            >
              Save Room Category
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
