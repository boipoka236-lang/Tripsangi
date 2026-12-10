import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { ArrowLeft, ImagePlus, MapPin, X } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { API_BASE } from '../../config/api';

interface OwnerHotelOption {
  _id: string;
  name: string;
  location?: string;
  locationId?: string;
}

interface SelectedPhoto {
  file: File;
  preview: string;
}

const requestConfig = () => ({
  headers: { Authorization: `Bearer ${localStorage.getItem('token') || ''}` },
  withCredentials: true,
});

export default function OwnerTouristSpotForm() {
  const navigate = useNavigate();
  const [hotels, setHotels] = useState<OwnerHotelOption[]>([]);
  const [hotelId, setHotelId] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [bestTime, setBestTime] = useState('');
  const [entryFee, setEntryFee] = useState('');
  const [duration, setDuration] = useState('');
  const [price, setPrice] = useState('');
  const [photos, setPhotos] = useState<SelectedPhoto[]>([]);
  const photosRef = useRef<SelectedPhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    const loadHotels = async () => {
      try {
        const response = await axios.get<{ hotels?: OwnerHotelOption[] }>(`${API_BASE}/api/hotel-owner/dashboard`, requestConfig());
        if (active) setHotels(Array.isArray(response.data.hotels) ? response.data.hotels : []);
      } catch (error: unknown) {
        const message = axios.isAxiosError<{ message?: string }>(error)
          ? error.response?.data?.message || 'Could not load your hotels.'
          : 'Could not load your hotels.';
        toast.error(message);
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadHotels();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);
  useEffect(() => () => photosRef.current.forEach(({ preview }) => URL.revokeObjectURL(preview)), []);

  const handlePhotos = (event: ChangeEvent<HTMLInputElement>) => {
    const incoming = Array.from(event.target.files || []);
    event.target.value = '';
    if (photos.length + incoming.length > 5) {
      toast.error('Choose up to 5 photos.');
      return;
    }
    const valid = incoming.filter((file) => {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
        toast.error(`${file.name} must be a JPG, PNG, or WebP image under 5 MB.`);
        return false;
      }
      return true;
    });
    setPhotos((current) => [...current, ...valid.map((file) => ({ file, preview: URL.createObjectURL(file) }))]);
  };

  const removePhoto = (index: number) => {
    setPhotos((current) => {
      const removed = current[index];
      if (removed) URL.revokeObjectURL(removed.preview);
      return current.filter((_, photoIndex) => photoIndex !== index);
    });
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!hotelId) return toast.error('Select one of your hotels.');
    setSaving(true);
    const payload = new FormData();
    payload.append('hotelId', hotelId);
    payload.append('name', name.trim());
    payload.append('description', description.trim());
    payload.append('bestTime', bestTime.trim());
    payload.append('entryFee', entryFee.trim());
    payload.append('duration', duration.trim());
    payload.append('price', price.trim());
    photos.forEach(({ file }) => payload.append('images', file));

    try {
      await axios.post(`${API_BASE}/api/hotel-owner/tourist-spots`, payload, requestConfig());
      toast.success('Tourist spot added to your hotel location.');
      navigate('/admin/hotels');
    } catch (error: unknown) {
      toast.error(axios.isAxiosError<{ message?: string }>(error)
        ? error.response?.data?.message || 'Could not add this tourist spot.'
        : 'Could not add this tourist spot.');
    } finally {
      setSaving(false);
    }
  };

  const eligibleHotels = hotels.filter((hotel) => Boolean(hotel.locationId));

  return (
    <main className='min-h-screen bg-slate-50 px-4 py-8 dark:bg-gray-950 sm:px-6'>
      <div className='mx-auto max-w-3xl'>
        <Link to='/admin/hotels' className='mb-5 inline-flex items-center gap-2 text-sm font-semibold text-blue-700 hover:text-blue-800 dark:text-blue-300'>
          <ArrowLeft size={17} /> Back to My Hotels
        </Link>
        <section className='overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-slate-200 dark:bg-gray-900 dark:ring-gray-800'>
          <div className='bg-gradient-to-r from-sky-700 to-blue-700 px-6 py-7 text-white sm:px-8'>
            <div className='flex items-center gap-3'>
              <span className='rounded-2xl bg-white/15 p-3'><MapPin size={24} /></span>
              <div>
                <h1 className='text-2xl font-bold'>Add a tourist spot</h1>
                <p className='mt-1 text-sm text-blue-100'>Share a nearby place with travelers visiting your hotel location.</p>
              </div>
            </div>
          </div>

          <form onSubmit={submit} className='space-y-5 p-5 sm:p-8'>
            <div>
              <label htmlFor='spot-hotel' className='mb-1.5 block text-sm font-semibold text-gray-800 dark:text-gray-100'>Hotel and location</label>
              <select id='spot-hotel' required value={hotelId} onChange={(event) => setHotelId(event.target.value)} disabled={loading || eligibleHotels.length === 0}
                className='w-full rounded-xl border border-gray-300 bg-white px-3 py-3 text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-gray-100 dark:border-gray-700 dark:bg-gray-800 dark:text-white'>
                <option value=''>{loading ? 'Loading hotels…' : eligibleHotels.length ? 'Choose your hotel' : 'No hotel location available'}</option>
                {eligibleHotels.map((hotel) => <option key={hotel._id} value={hotel._id}>{hotel.name}{hotel.location ? ` · ${hotel.location}` : ''}</option>)}
              </select>
              {!loading && hotels.length > 0 && eligibleHotels.length === 0 && (
                <p className='mt-2 text-sm text-amber-700 dark:text-amber-300'>Assign a TripSangi location to your hotel in the owner dashboard before adding a spot.</p>
              )}
            </div>

            <div className='grid gap-5 sm:grid-cols-2'>
              <label className='block text-sm font-semibold text-gray-800 dark:text-gray-100'>Spot name
                <input required maxLength={160} value={name} onChange={(event) => setName(event.target.value)} placeholder='For example, Sunset Point'
                  className='mt-1.5 w-full rounded-xl border border-gray-300 bg-white px-3 py-3 font-normal outline-none focus:border-blue-500 dark:border-gray-700 dark:bg-gray-800 dark:text-white' />
              </label>
              <label className='block text-sm font-semibold text-gray-800 dark:text-gray-100'>Best time to visit
                <input maxLength={160} value={bestTime} onChange={(event) => setBestTime(event.target.value)} placeholder='October to March'
                  className='mt-1.5 w-full rounded-xl border border-gray-300 bg-white px-3 py-3 font-normal outline-none focus:border-blue-500 dark:border-gray-700 dark:bg-gray-800 dark:text-white' />
              </label>
            </div>

            <label className='block text-sm font-semibold text-gray-800 dark:text-gray-100'>Description
              <textarea required maxLength={5000} rows={4} value={description} onChange={(event) => setDescription(event.target.value)} placeholder='Tell travelers what makes this place worth visiting.'
                className='mt-1.5 w-full resize-y rounded-xl border border-gray-300 bg-white px-3 py-3 font-normal outline-none focus:border-blue-500 dark:border-gray-700 dark:bg-gray-800 dark:text-white' />
            </label>

            <div className='grid gap-5 sm:grid-cols-3'>
              <label className='block text-sm font-semibold text-gray-800 dark:text-gray-100'>Entry fee
                <input maxLength={160} value={entryFee} onChange={(event) => setEntryFee(event.target.value)} placeholder='Free or ₹100'
                  className='mt-1.5 w-full rounded-xl border border-gray-300 bg-white px-3 py-3 font-normal outline-none focus:border-blue-500 dark:border-gray-700 dark:bg-gray-800 dark:text-white' />
              </label>
              <label className='block text-sm font-semibold text-gray-800 dark:text-gray-100'>Time needed
                <input maxLength={160} value={duration} onChange={(event) => setDuration(event.target.value)} placeholder='About 2 hours'
                  className='mt-1.5 w-full rounded-xl border border-gray-300 bg-white px-3 py-3 font-normal outline-none focus:border-blue-500 dark:border-gray-700 dark:bg-gray-800 dark:text-white' />
              </label>
              <label className='block text-sm font-semibold text-gray-800 dark:text-gray-100'>Tour price (optional)
                <input maxLength={80} value={price} onChange={(event) => setPrice(event.target.value)} placeholder='₹500'
                  className='mt-1.5 w-full rounded-xl border border-gray-300 bg-white px-3 py-3 font-normal outline-none focus:border-blue-500 dark:border-gray-700 dark:bg-gray-800 dark:text-white' />
              </label>
            </div>

            <div>
              <div className='mb-2 flex items-center justify-between'>
                <label htmlFor='spot-photos' className='text-sm font-semibold text-gray-800 dark:text-gray-100'>Photos</label>
                <span className='text-xs text-gray-500'>Up to 5 · JPG, PNG or WebP</span>
              </div>
              <input id='spot-photos' type='file' accept='image/jpeg,image/png,image/webp' multiple onChange={handlePhotos} className='sr-only' />
              <label htmlFor='spot-photos' className='flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-gray-300 px-4 py-7 text-center hover:border-blue-400 dark:border-gray-700'>
                <ImagePlus className='mb-2 text-blue-600' size={25} />
                <span className='font-semibold text-gray-800 dark:text-gray-100'>Choose spot photos</span>
                <span className='mt-1 text-xs text-gray-500'>Photos upload securely to Cloudinary when you save.</span>
              </label>
              {photos.length > 0 && <div className='mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3'>
                {photos.map((photo, index) => <div key={`${photo.file.name}-${index}`} className='group relative overflow-hidden rounded-xl'>
                  <img src={photo.preview} alt={photo.file.name} className='h-32 w-full object-cover' />
                  <button type='button' onClick={() => removePhoto(index)} aria-label={`Remove ${photo.file.name}`} className='absolute right-2 top-2 rounded-full bg-black/70 p-1.5 text-white'><X size={15} /></button>
                </div>)}
              </div>}
            </div>

            <div className='flex flex-col-reverse gap-3 border-t border-gray-100 pt-5 dark:border-gray-800 sm:flex-row sm:justify-end'>
              <Link to='/admin/hotels' className='rounded-xl border border-gray-300 px-5 py-3 text-center font-semibold text-gray-700 dark:border-gray-700 dark:text-gray-200'>Cancel</Link>
              <button type='submit' disabled={saving || loading || eligibleHotels.length === 0} className='rounded-xl bg-blue-700 px-5 py-3 font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60'>
                {saving ? 'Saving…' : 'Save Tourist Spot'}
              </button>
            </div>
          </form>
        </section>
      </div>
    </main>
  );
}
