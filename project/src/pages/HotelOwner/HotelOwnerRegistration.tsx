import { useEffect, useState } from 'react';
import type { FormEvent, InputHTMLAttributes } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { Link, useNavigate } from 'react-router-dom';
import { MapPin, Navigation, Plus, Trash2, UploadCloud } from 'lucide-react';
import { API_BASE } from '../../config/api';
import { useAuth } from '../../contexts/AuthContext';

type LocationOption = { _id?: string; name: string; city?: string };
type RoomDraft = { name: string; type: string; price: string; maxAdults: string; maxChildren: string; bedType: string; bedCount: string; extraPersonCharge: string; roomNumbers: string };
const defaultLocations = ['Goa Beach Area', 'Jaipur', 'Kerala Backwaters', 'Kolkata', 'Manali', 'Mumbai', 'Varanasi'].map((name) => ({ name }));
const emptyRoom = (): RoomDraft => ({ name: '', type: 'Standard', price: '', maxAdults: '2', maxChildren: '0', bedType: 'Queen', bedCount: '1', extraPersonCharge: '0', roomNumbers: '' });

export default function HotelOwnerRegistration() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [form, setForm] = useState({ name: '', businessName: '', email: '', phone: '', password: '', businessAddress: '', pan: '', gstin: '' });
  const [identityDocument, setIdentityDocument] = useState<File | null>(null);
  const [businessDocument, setBusinessDocument] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [accountCreated, setAccountCreated] = useState(false);
  const [locations, setLocations] = useState<LocationOption[]>(defaultLocations);
  const [hotel, setHotel] = useState({ name: '', location: '', locationId: '', address: '', description: '', googleMapsLink: '', lat: '', lng: '', price: '' });
  const [hotelPhotos, setHotelPhotos] = useState<File[]>([]);
  const [photoUrls, setPhotoUrls] = useState('');
  const [rooms, setRooms] = useState<RoomDraft[]>([emptyRoom()]);
  const [manager, setManager] = useState({ name: '', email: '', password: '' });
  const update = (field: keyof typeof form, value: string) => setForm((current) => ({ ...current, [field]: value }));

  useEffect(() => {
    axios.get<LocationOption[]>(`${API_BASE}/api/locations`).then(({ data }) => {
      if (Array.isArray(data) && data.length) {
        const merged = new Map<string, LocationOption>();
        [...defaultLocations, ...data].forEach((item) => merged.set(item.name.toLowerCase(), item));
        setLocations([...merged.values()]);
      }
    }).catch(() => undefined);
  }, []);

  const registerOwner = async (event: FormEvent) => {
    event.preventDefault();
    if (!identityDocument || !businessDocument) return toast.error('Upload both required verification documents.');
    setLoading(true);
    try {
      const submission = new FormData();
      Object.entries({ name: form.name, businessName: form.businessName, email: form.email, phone: form.phone, password: form.password, businessAddress: form.businessAddress, pan: form.pan, gstin: form.gstin }).forEach(([key, value]) => submission.append(key, value));
      submission.append('identityDocument', identityDocument);
      submission.append('businessDocument', businessDocument);
      await axios.post(`${API_BASE}/api/auth/register/hotel-owner`, submission);
      await login(form.email, form.password);
      setAccountCreated(true);
      toast.success('Owner account created. Add your first hotel below.');
    } catch (error) {
      toast.error(axios.isAxiosError<{ message?: string }>(error) ? error.response?.data?.message || 'Could not create hotel owner account. If the account was created, sign in to continue hotel setup.' : 'Could not create hotel owner account.');
    } finally {
      setLoading(false);
    }
  };

  const createHotel = async (event: FormEvent) => {
    event.preventDefault();
    const token = localStorage.getItem('token');
    if (!token) return toast.error('Please sign in again before adding your hotel.');
    if (!rooms.length || rooms.some((room) => !room.name.trim() || !room.price || !room.roomNumbers.trim())) return toast.error('Complete every room category with a name, nightly price, and physical room numbers.');
    const images = photoUrls.split(/[\n,]/).map((url) => url.trim()).filter(Boolean);
    if (images.some((url) => !/^https:\/\//i.test(url))) return toast.error('Photo URLs must start with https://');
    if (images.length + hotelPhotos.length > 10) return toast.error('Add no more than 10 hotel photos in total.');
    const auth = { headers: { Authorization: `Bearer ${token}` }, withCredentials: true };
    setLoading(true);
    let hotelId = '';
    try {
      const response = await axios.post<{ _id: string }>(`${API_BASE}/api/hotel-owner/hotels`, {
        ...hotel,
        location: hotel.location,
        locationId: hotel.locationId || undefined,
        coordinates: hotel.lat && hotel.lng ? { lat: Number(hotel.lat), lng: Number(hotel.lng) } : undefined,
        price: hotel.price ? Number(hotel.price) : 0,
        images,
        rooms: rooms.map((room) => ({ ...room, price: Number(room.price), maxAdults: Number(room.maxAdults), maxChildren: Number(room.maxChildren), bedCount: Number(room.bedCount), extraPersonCharge: Number(room.extraPersonCharge), roomNumbers: room.roomNumbers.split(/[\n,]/).map((value) => value.trim()).filter(Boolean) })),
      }, auth);
      hotelId = response.data._id;
      if (hotelPhotos.length) {
        const upload = new FormData();
        hotelPhotos.forEach((file) => upload.append('images', file));
        await axios.post(`${API_BASE}/api/hotel-owner/hotels/${hotelId}/images`, upload, auth);
      }
      if (manager.name.trim() || manager.email.trim() || manager.password) {
        if (!manager.name.trim() || !manager.email.trim() || manager.password.length < 8) {
          toast.error('Hotel was added. Complete the manager name, email and an 8-character password from the Managers tab.');
          return navigate('/hotel-owner/dashboard');
        }
        await axios.post(`${API_BASE}/api/hotel-owner/hotels/${hotelId}/managers`, manager, auth);
        toast.success('Manager login created. Share the login email and password privately.');
      }
      toast.success('Hotel and room categories submitted for review.');
      navigate('/hotel-owner/dashboard');
    } catch (error) {
      const message = axios.isAxiosError<{ message?: string }>(error) ? error.response?.data?.message || 'Could not complete hotel setup.' : 'Could not complete hotel setup.';
      toast.error(hotelId ? `Hotel created, but setup needs attention: ${message}` : message);
      if (hotelId) navigate('/hotel-owner/dashboard');
    } finally {
      setLoading(false);
    }
  };

  const detectGps = () => {
    if (!navigator.geolocation) return toast.error('Geolocation is not available in this browser.');
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      const lat = coords.latitude.toFixed(6); const lng = coords.longitude.toFixed(6);
      setHotel((current) => ({ ...current, lat, lng, googleMapsLink: `https://maps.google.com/?q=${lat},${lng}` }));
      toast.success('Current GPS coordinates added.');
    }, () => toast.error('Could not detect your location. Allow location access and retry.'));
  };

  return <main className='min-h-screen bg-slate-50 px-4 py-10 dark:bg-gray-950'>
    {!accountCreated ? <form onSubmit={registerOwner} className='mx-auto max-w-2xl space-y-5 rounded-3xl border bg-white p-6 shadow-sm dark:bg-gray-900 sm:p-8'>
      <div><p className='text-sm font-semibold text-blue-600'>Hotel owner setup · Stage 1 of 4</p><h1 className='mt-1 text-3xl font-bold text-slate-900 dark:text-white'>Register as a hotel owner</h1><p className='mt-2 text-sm text-slate-500'>Create your account and submit your identity and business documents. After you add your hotel, TripSangi will guide you through review and payout setup.</p></div>
      <div className='grid gap-3 sm:grid-cols-2'>
        <Field label='Full name' value={form.name} onChange={(value) => update('name', value)} required />
        <Field label='Business / company name' value={form.businessName} onChange={(value) => update('businessName', value)} required />
        <Field label='Email' type='email' value={form.email} onChange={(value) => update('email', value)} required />
        <Field label='Mobile phone' type='tel' value={form.phone} onChange={(value) => update('phone', value)} required placeholder='+919876543210' />
        <Field label='Password (8+ characters)' type='password' value={form.password} onChange={(value) => update('password', value)} required minLength={8} />
        <Field label='PAN' value={form.pan} onChange={(value) => update('pan', value.toUpperCase())} required maxLength={10} />
        <Field label='GSTIN (optional)' value={form.gstin} onChange={(value) => update('gstin', value.toUpperCase())} maxLength={15} />
      </div>
      <Field label='Business address' value={form.businessAddress} onChange={(value) => update('businessAddress', value)} required />
      <div className='grid gap-3 sm:grid-cols-2'><label className='text-sm font-medium'>Identity document<input required type='file' accept='.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png' onChange={(event) => setIdentityDocument(event.target.files?.[0] || null)} className='mt-1 block w-full text-xs' /></label><label className='text-sm font-medium'>Business proof<input required type='file' accept='.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png' onChange={(event) => setBusinessDocument(event.target.files?.[0] || null)} className='mt-1 block w-full text-xs' /></label></div>
      <div className='rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200'>Next: add your hotel, then check Verification &amp; payouts in your dashboard. Customer bookings can begin only after your documents and Razorpay Route payout setup are approved.</div>
      <button disabled={loading || !identityDocument || !businessDocument} className='w-full rounded-xl bg-blue-600 px-4 py-3 font-semibold text-white disabled:opacity-50'>{loading ? 'Creating account…' : 'Continue to hotel setup'}</button>
      <p className='text-center text-sm text-slate-500'>Already registered? <Link to='/login' className='font-semibold text-blue-600'>Sign in</Link></p>
    </form> : <form onSubmit={createHotel} className='mx-auto max-w-4xl space-y-6 rounded-3xl border bg-white p-6 shadow-sm dark:bg-gray-900 sm:p-8'>
      <div><p className='text-sm font-semibold text-blue-600'>Hotel owner setup · Stage 2 of 4</p><h1 className='mt-1 text-3xl font-bold'>Add Hotel</h1><p className='mt-2 text-sm text-slate-500'>Hotel details are sent for platform review. Then use Verification &amp; payouts in your dashboard to follow document review and payout setup.</p></div>
      <section className='grid gap-4 sm:grid-cols-2'>
        <Field label='Hotel name' value={hotel.name} onChange={(value) => setHotel({ ...hotel, name: value })} required />
        <label className='block text-sm font-medium'>Select Location<select required value={hotel.locationId || hotel.location} onChange={(event) => { const choice = locations.find((item) => (item._id || item.name) === event.target.value); setHotel({ ...hotel, location: choice?.name || event.target.value, locationId: choice?._id || '' }); }} className='mt-1 w-full rounded-lg border bg-white px-3 py-2 dark:border-gray-700 dark:bg-gray-800'><option value=''>Choose a location</option>{locations.map((item) => <option key={item._id || item.name} value={item._id || item.name}>{item.name}{item.city && item.city !== item.name ? ` · ${item.city}` : ''}</option>)}</select></label>
        <Field label='Street address' value={hotel.address} onChange={(value) => setHotel({ ...hotel, address: value })} required />
        <Field label='Starting nightly price (₹)' type='number' min='0' step='0.01' value={hotel.price} onChange={(value) => setHotel({ ...hotel, price: value })} />
        <div className='sm:col-span-2'><Field label='Hotel description' value={hotel.description} onChange={(value) => setHotel({ ...hotel, description: value })} /></div>
      </section>
      <section className='space-y-3 rounded-2xl border p-4'><h2 className='font-semibold'>Hotel Photos</h2><p className='text-xs text-slate-500'>Upload JPG, PNG or WebP (up to 10 photos, 5 MB each), or paste secure image URLs.</p><label className='flex cursor-pointer items-center gap-2 rounded-xl border border-dashed p-4 text-sm'><UploadCloud className='h-5 w-5 text-blue-600' />Upload Images<input type='file' accept='image/jpeg,image/png,image/webp' multiple className='sr-only' onChange={(event) => { const selected = Array.from(event.target.files || []); setHotelPhotos((current) => [...current, ...selected].slice(0, 10)); }} /></label>{hotelPhotos.length > 0 && <p className='text-xs text-slate-600'>{hotelPhotos.map((file) => file.name).join(' · ')}</p>}<textarea value={photoUrls} onChange={(event) => setPhotoUrls(event.target.value)} rows={2} placeholder='Paste image URL(s), one per line' className='w-full rounded-lg border bg-transparent p-3 text-sm' /></section>
      <section className='space-y-3 rounded-2xl border p-4'><div className='flex flex-wrap items-center justify-between gap-2'><div><h2 className='font-semibold'>Google Map Location</h2><p className='text-xs text-slate-500'>Use GPS or enter coordinates / a Google Maps link.</p></div><button type='button' onClick={detectGps} className='rounded-lg border px-3 py-2 text-sm'><Navigation className='mr-1 inline h-4 w-4' />GPS</button></div><div className='grid gap-3 sm:grid-cols-3'><Field label='Latitude' value={hotel.lat} onChange={(value) => setHotel({ ...hotel, lat: value })} type='number' step='any' /><Field label='Longitude' value={hotel.lng} onChange={(value) => setHotel({ ...hotel, lng: value })} type='number' step='any' /><Field label='Google Maps URL' value={hotel.googleMapsLink} onChange={(value) => setHotel({ ...hotel, googleMapsLink: value })} /></div><p className='text-xs text-slate-500'><MapPin className='mr-1 inline h-3.5 w-3.5' />Coordinates help guests find the property.</p></section>
      <section className='space-y-4'><div className='flex items-center justify-between gap-2'><div><h2 className='font-semibold'>Add Room Category</h2><p className='text-xs text-slate-500'>Create bookable inventory for each category.</p></div><button type='button' onClick={() => setRooms((current) => [...current, emptyRoom()])} className='rounded-lg border px-3 py-2 text-sm'><Plus className='mr-1 inline h-4 w-4' />Add category</button></div>{rooms.map((room, index) => <div key={index} className='space-y-3 rounded-2xl border p-4'><div className='flex items-center justify-between'><h3 className='font-medium'>Room category {index + 1}</h3>{rooms.length > 1 && <button type='button' onClick={() => setRooms((current) => current.filter((_, roomIndex) => roomIndex !== index))} aria-label='Remove category' className='text-rose-600'><Trash2 className='h-4 w-4' /></button>}</div><div className='grid gap-3 sm:grid-cols-2 lg:grid-cols-3'><Field label='Category name' value={room.name} onChange={(value) => setRooms((current) => current.map((item, i) => i === index ? { ...item, name: value } : item))} required placeholder='Deluxe King' /><label className='text-sm font-medium'>Room type<select value={room.type} onChange={(event) => setRooms((current) => current.map((item, i) => i === index ? { ...item, type: event.target.value } : item))} className='mt-1 w-full rounded-lg border bg-white px-3 py-2 dark:border-gray-700 dark:bg-gray-800'>{['Standard', 'Deluxe', 'Suite', 'Family', 'Executive'].map((type) => <option key={type}>{type}</option>)}</select></label><Field label='Price per night (₹)' type='number' min='0' step='0.01' value={room.price} onChange={(value) => setRooms((current) => current.map((item, i) => i === index ? { ...item, price: value } : item))} required /><Field label='Max adults' type='number' min='1' value={room.maxAdults} onChange={(value) => setRooms((current) => current.map((item, i) => i === index ? { ...item, maxAdults: value } : item))} required /><Field label='Max children' type='number' min='0' value={room.maxChildren} onChange={(value) => setRooms((current) => current.map((item, i) => i === index ? { ...item, maxChildren: value } : item))} required /><Field label='Beds' type='number' min='1' value={room.bedCount} onChange={(value) => setRooms((current) => current.map((item, i) => i === index ? { ...item, bedCount: value } : item))} required /><Field label='Bed type' value={room.bedType} onChange={(value) => setRooms((current) => current.map((item, i) => i === index ? { ...item, bedType: value } : item))} /><Field label='Extra guest charge (₹)' type='number' min='0' step='0.01' value={room.extraPersonCharge} onChange={(value) => setRooms((current) => current.map((item, i) => i === index ? { ...item, extraPersonCharge: value } : item))} /><label className='text-sm font-medium sm:col-span-2 lg:col-span-3'>Room numbers<input required value={room.roomNumbers} onChange={(event) => setRooms((current) => current.map((item, i) => i === index ? { ...item, roomNumbers: event.target.value } : item))} placeholder='101, 102, 103' className='mt-1 w-full rounded-lg border bg-transparent px-3 py-2' /><span className='text-xs font-normal text-slate-500'>Comma or line separated; these physical room numbers are used to track availability.</span></label></div></div>)}</section>
      <section className='space-y-3 rounded-2xl border p-4'><h2 className='font-semibold'>Create a Hotel Manager login (optional)</h2><p className='text-xs text-slate-500'>Set the manager’s email and initial password. They can sign in as soon as setup is complete. You can edit their login details later from My team.</p><div className='grid gap-3 sm:grid-cols-3'><Field label='Manager full name' value={manager.name} onChange={(value) => setManager({ ...manager, name: value })} /><Field label='Manager login email' type='email' value={manager.email} onChange={(value) => setManager({ ...manager, email: value })} /><Field label='Initial password (at least 8 characters)' type='password' minLength={8} autoComplete='new-password' value={manager.password} onChange={(value) => setManager({ ...manager, password: value })} /></div></section>
      <div className='flex flex-wrap gap-3'><button disabled={loading} className='flex-1 rounded-xl bg-blue-600 px-4 py-3 font-semibold text-white disabled:opacity-50'>{loading ? 'Saving hotel…' : 'Add Hotel and Continue'}</button><button type='button' onClick={() => navigate('/hotel-owner/dashboard')} className='rounded-xl border px-4 py-3 font-semibold'>Set up later</button></div>
    </form>}
  </main>;
}

function Field({ label, value, onChange, ...props }: { label: string; value: string; onChange: (value: string) => void } & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  return <label className='block min-w-0 flex-1 text-sm font-medium text-slate-700 dark:text-slate-200'>{label}<input {...props} value={value} onChange={(event) => onChange(event.target.value)} className='mt-1 w-full rounded-lg border bg-white px-3 py-2 text-slate-900 dark:border-gray-700 dark:bg-gray-800 dark:text-white' /></label>;
}
