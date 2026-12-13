import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import toast from 'react-hot-toast';
import { ImagePlus, Loader2, MapPin, Pencil, Plus, Search, Trash2, X } from 'lucide-react';

import { API_BASE } from '../../config/api';
import { useAuth } from '../../contexts/AuthContext';

interface Location {
  _id: string;
  name: string;
  city?: string;
  country?: string;
}

type SpotLocation = string | Pick<Location, '_id' | 'name'> | null;

interface TouristSpot {
  _id: string;
  name: string;
  description: string;
  images: string[];
  bestTime?: string;
  entryFee?: string;
  duration?: string;
  location: SpotLocation;
  coordinates?: { lat?: number; lng?: number };
}

interface TouristSpotForm {
  name: string;
  description: string;
  images: string[];
  bestTime: string;
  entryFee: string;
  duration: string;
  locationId: string;
  coordinates: { lat: string; lng: string };
}

const emptyForm = (): TouristSpotForm => ({
  name: '',
  description: '',
  images: [],
  bestTime: '',
  entryFee: '',
  duration: '',
  locationId: '',
  coordinates: { lat: '', lng: '' },
});

const authConfig = () => ({
  headers: { Authorization: `Bearer ${localStorage.getItem('token') || ''}` },
  withCredentials: true,
});

const getLocationId = (location: SpotLocation) =>
  typeof location === 'string' ? location : location?._id || '';

const getErrorMessage = (error: unknown, fallback: string) =>
  axios.isAxiosError<{ message?: string }>(error) ? error.response?.data?.message || fallback : fallback;

export default function AdminTouristSpots() {
  const { user } = useAuth();
  const isAdminUser = Boolean(user && ['admin', 'superadmin'].includes(user.role));
  const [spots, setSpots] = useState<TouristSpot[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [locationFilter, setLocationFilter] = useState('all');
  const [showModal, setShowModal] = useState(false);
  const [editingSpot, setEditingSpot] = useState<TouristSpot | null>(null);
  const [form, setForm] = useState<TouristSpotForm>(emptyForm);
  const [submitting, setSubmitting] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [spotsResponse, locationsResponse] = await Promise.all([
        axios.get<TouristSpot[]>(`${API_BASE}/api/admin/tourist-spots`, authConfig()),
        axios.get<Location[]>(`${API_BASE}/api/admin/locations`, authConfig()),
      ]);
      setSpots(Array.isArray(spotsResponse.data) ? spotsResponse.data : []);
      setLocations(Array.isArray(locationsResponse.data) ? locationsResponse.data : []);
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, 'Could not load tourist spots and locations.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const closeModal = () => {
    setShowModal(false);
    setEditingSpot(null);
    setForm(emptyForm());
  };

  const openAddModal = () => {
    setEditingSpot(null);
    setForm(emptyForm());
    setShowModal(true);
  };

  const openEditModal = (spot: TouristSpot) => {
    setEditingSpot(spot);
    setForm({
      name: spot.name || '',
      description: spot.description || '',
      images: Array.isArray(spot.images) ? spot.images : [],
      bestTime: spot.bestTime || '',
      entryFee: spot.entryFee || '',
      duration: spot.duration || '',
      locationId: getLocationId(spot.location),
      coordinates: {
        lat: spot.coordinates?.lat === undefined ? '' : String(spot.coordinates.lat),
        lng: spot.coordinates?.lng === undefined ? '' : String(spot.coordinates.lng),
      },
    });
    setShowModal(true);
  };

  const updateImage = (index: number, value: string) => {
    setForm((current) => ({
      ...current,
      images: current.images.map((image, imageIndex) => imageIndex === index ? value : image),
    }));
  };

  const useCurrentGps = () => {
    if (!navigator.geolocation) {
      toast.error('GPS is not available in this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => setForm((current) => ({
        ...current,
        coordinates: { lat: coords.latitude.toFixed(6), lng: coords.longitude.toFixed(6) },
      })),
      (error) => toast.error(error.code === error.PERMISSION_DENIED
        ? 'Allow location access in your browser, then try again.'
        : 'Could not get your GPS location. Try again or enter coordinates manually.'),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isAdminUser) return toast.error('Access denied.');
    if (!form.locationId) return toast.error('Choose the location that this spot belongs to.');

    const latBlank = form.coordinates.lat.trim() === '';
    const lngBlank = form.coordinates.lng.trim() === '';
    if (latBlank !== lngBlank) return toast.error('Enter both coordinates or leave both blank.');

    let coordinates: { lat: number; lng: number } | undefined;
    if (!latBlank && !lngBlank) {
      const lat = Number(form.coordinates.lat);
      const lng = Number(form.coordinates.lng);
      if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
        return toast.error('Check the latitude and longitude values.');
      }
      coordinates = { lat, lng };
    }

    setSubmitting(true);
    const payload = {
      name: form.name.trim(),
      description: form.description.trim(),
      location: form.locationId,
      bestTime: form.bestTime.trim(),
      entryFee: form.entryFee.trim(),
      duration: form.duration.trim(),
      images: form.images.map((image) => image.trim()).filter(Boolean),
      coordinates,
    };

    try {
      await axios({
        method: editingSpot ? 'put' : 'post',
        url: editingSpot
          ? `${API_BASE}/api/admin/tourist-spots/${editingSpot._id}`
          : `${API_BASE}/api/admin/tourist-spots`,
        data: payload,
        ...authConfig(),
      });
      toast.success(editingSpot ? 'Tourist spot updated.' : 'Tourist spot added.');
      closeModal();
      await fetchData();
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, 'Could not save this tourist spot.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (spot: TouristSpot) => {
    if (!window.confirm(`Delete ${spot.name}?`)) return;
    try {
      await axios.delete(`${API_BASE}/api/admin/tourist-spots/${spot._id}`, authConfig());
      setSpots((current) => current.filter((item) => item._id !== spot._id));
      toast.success('Tourist spot deleted.');
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, 'Could not delete this tourist spot.'));
    }
  };

  const filteredSpots = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return spots.filter((spot) => {
      const locationId = getLocationId(spot.location);
      const location = locations.find((item) => item._id === locationId);
      const matchesLocation = locationFilter === 'all' || locationId === locationFilter;
      const matchesSearch = !query || [spot.name, spot.description, location?.name, location?.city, location?.country]
        .some((value) => value?.toLowerCase().includes(query));
      return matchesLocation && matchesSearch;
    });
  }, [locations, locationFilter, searchQuery, spots]);

  const groupedSpots = useMemo(() => {
    const groups = locations
      .map((location) => ({
        location,
        spots: filteredSpots.filter((spot) => getLocationId(spot.location) === location._id),
      }))
      .filter((group) => group.spots.length > 0);
    const unassigned = filteredSpots.filter((spot) => !locations.some((location) => location._id === getLocationId(spot.location)));
    if (unassigned.length) groups.push({ location: { _id: 'unassigned', name: 'Location not found' }, spots: unassigned });
    return groups;
  }, [filteredSpots, locations]);

  const locationName = (location: Location) => [location.city, location.country].filter(Boolean).join(', ');

  return (
    <div className='space-y-5'>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div>
          <h1 className='text-2xl font-bold'>Manage Tourist Spots</h1>
          <p className='mt-1 text-sm text-slate-500'>Keep every attraction organized under its destination.</p>
        </div>
        {isAdminUser && (
          <button type='button' onClick={openAddModal} disabled={!locations.length} className='inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50'>
            <Plus size={18} /> Add Tourist Spot
          </button>
        )}
      </div>

      {!loading && locations.length === 0 && (
        <div className='rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900'>
          Add a destination first, then place tourist spots under it. <Link to='/admin/locations' className='font-semibold underline'>Manage locations</Link>
        </div>
      )}

      <div className='flex flex-col gap-3 rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-200 sm:flex-row'>
        <label className='relative flex-1'>
          <span className='sr-only'>Search tourist spots</span>
          <Search className='absolute left-3 top-1/2 -translate-y-1/2 text-slate-400' size={18} />
          <input value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder='Search spots or destinations' className='min-h-11 w-full rounded-lg border border-slate-200 py-2 pl-10 pr-3' />
        </label>
        <label className='sm:w-64'>
          <span className='sr-only'>Filter by location</span>
          <select value={locationFilter} onChange={(event) => setLocationFilter(event.target.value)} className='min-h-11 w-full rounded-lg border border-slate-200 px-3'>
            <option value='all'>All locations</option>
            {locations.map((location) => <option key={location._id} value={location._id}>{location.name}{locationName(location) ? ` · ${locationName(location)}` : ''}</option>)}
          </select>
        </label>
      </div>

      {loading ? (
        <div className='flex h-64 items-center justify-center' role='status' aria-label='Loading tourist spots'>
          <Loader2 className='animate-spin text-blue-600' size={40} />
        </div>
      ) : groupedSpots.length === 0 ? (
        <div className='rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center'>
          <MapPin className='mx-auto text-slate-400' size={32} />
          <p className='mt-3 font-semibold text-slate-800'>{spots.length ? 'No spots match this search.' : 'No tourist spots yet.'}</p>
          <p className='mt-1 text-sm text-slate-500'>Add attractions and assign each one to a location.</p>
        </div>
      ) : (
        <div className='space-y-7'>
          {groupedSpots.map(({ location, spots: locationSpots }) => (
            <section key={location._id} className='space-y-3'>
              <div className='flex items-end justify-between border-b border-slate-200 pb-2'>
                <div>
                  <h2 className='text-lg font-semibold text-slate-900'>{location.name}</h2>
                  {locationName(location) && <p className='text-sm text-slate-500'>{locationName(location)}</p>}
                </div>
                <span className='rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700'>{locationSpots.length} {locationSpots.length === 1 ? 'spot' : 'spots'}</span>
              </div>
              <div className='grid gap-4 sm:grid-cols-2 xl:grid-cols-3'>
                {locationSpots.map((spot) => (
                  <article key={spot._id} className='overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-200'>
                    {spot.images?.[0] ? <img src={spot.images[0]} alt={spot.name} className='h-44 w-full object-cover' /> : <div className='flex h-44 items-center justify-center bg-slate-100 text-slate-400'><ImagePlus size={32} /></div>}
                    <div className='space-y-3 p-4'>
                      <div>
                        <h3 className='font-semibold text-slate-900'>{spot.name}</h3>
                        <p className='mt-1 line-clamp-2 text-sm text-slate-600'>{spot.description}</p>
                      </div>
                      <div className='flex flex-wrap gap-2 text-xs text-slate-600'>
                        {spot.bestTime && <span className='rounded-full bg-slate-100 px-2.5 py-1'>Best: {spot.bestTime}</span>}
                        {spot.entryFee && <span className='rounded-full bg-slate-100 px-2.5 py-1'>Entry: {spot.entryFee}</span>}
                        {spot.duration && <span className='rounded-full bg-slate-100 px-2.5 py-1'>{spot.duration}</span>}
                      </div>
                      {spot.coordinates?.lat !== undefined && spot.coordinates?.lng !== undefined && (
                        <a href={`https://www.google.com/maps/search/?api=1&query=${spot.coordinates.lat},${spot.coordinates.lng}`} target='_blank' rel='noreferrer' className='inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline'>
                          <MapPin size={14} /> Open coordinates in Maps
                        </a>
                      )}
                      {isAdminUser && <div className='flex justify-end gap-2 border-t border-slate-100 pt-2'>
                        <button type='button' onClick={() => openEditModal(spot)} aria-label={`Edit ${spot.name}`} className='rounded-lg p-2 text-blue-700 hover:bg-blue-50'><Pencil size={17} /></button>
                        <button type='button' onClick={() => void handleDelete(spot)} aria-label={`Delete ${spot.name}`} className='rounded-lg p-2 text-red-600 hover:bg-red-50'><Trash2 size={17} /></button>
                      </div>}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {showModal && (
        <div className='fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-3 sm:items-center sm:p-5'>
          <form onSubmit={(event) => void handleSubmit(event)} role='dialog' aria-modal='true' aria-labelledby='spot-form-title' className='my-2 max-h-[calc(100dvh-1.5rem)] w-full max-w-2xl space-y-4 overflow-y-auto rounded-2xl bg-white p-4 shadow-xl sm:my-0 sm:max-h-[calc(100dvh-2.5rem)] sm:p-6'>
            <div className='flex items-start justify-between gap-3'>
              <div>
                <h2 id='spot-form-title' className='text-lg font-bold'>{editingSpot ? 'Edit Tourist Spot' : 'Add Tourist Spot'}</h2>
                <p className='mt-1 text-sm text-slate-500'>Choose one destination to keep this attraction organized in the right group.</p>
              </div>
              <button type='button' onClick={closeModal} aria-label='Close form' className='rounded-lg p-2 text-slate-500 hover:bg-slate-100'><X size={20} /></button>
            </div>

            <label className='block text-sm font-medium'>Location
              <select required value={form.locationId} onChange={(event) => setForm((current) => ({ ...current, locationId: event.target.value }))} className='mt-1 min-h-11 w-full rounded-lg border px-3 py-2'>
                <option value=''>Select a destination</option>
                {locations.map((location) => <option key={location._id} value={location._id}>{location.name}{locationName(location) ? ` · ${locationName(location)}` : ''}</option>)}
              </select>
            </label>

            <label className='block text-sm font-medium'>Spot name
              <input required maxLength={180} value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} className='mt-1 min-h-11 w-full rounded-lg border px-3 py-2' />
            </label>

            <label className='block text-sm font-medium'>Description
              <textarea required maxLength={2000} rows={4} value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} className='mt-1 w-full rounded-lg border px-3 py-2' />
            </label>

            <div className='grid gap-3 sm:grid-cols-3'>
              {([['bestTime', 'Best time to visit'], ['entryFee', 'Entry fee'], ['duration', 'Visit duration']] as const).map(([key, label]) => (
                <label key={key} className='block text-sm font-medium'>{label}
                  <input value={form[key]} onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))} className='mt-1 min-h-11 w-full rounded-lg border px-3 py-2' />
                </label>
              ))}
            </div>

            <section className='space-y-3 rounded-xl border p-3 sm:p-4'>
              <div>
                <h3 className='text-sm font-semibold'>Spot photos</h3>
                <p className='mt-1 text-xs text-slate-500'>Add image URLs for this attraction.</p>
              </div>
              {form.images.map((image, index) => (
                <div key={`image-${index}`} className='flex gap-2'>
                  <input type='url' value={image} onChange={(event) => updateImage(index, event.target.value)} placeholder='https://…' className='min-h-11 min-w-0 flex-1 rounded-lg border px-3 py-2' />
                  <button type='button' onClick={() => setForm((current) => ({ ...current, images: current.images.filter((_, imageIndex) => imageIndex !== index) }))} aria-label={`Remove image ${index + 1}`} className='rounded-lg p-2 text-red-600 hover:bg-red-50'><X size={18} /></button>
                </div>
              ))}
              <button type='button' onClick={() => setForm((current) => ({ ...current, images: [...current.images, ''] }))} className='inline-flex min-h-10 items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50'><Plus size={16} /> Add image URL</button>
            </section>

            <section className='space-y-3 rounded-xl border p-3 sm:p-4'>
              <div className='flex flex-wrap items-start justify-between gap-3'>
                <div>
                  <h3 className='text-sm font-semibold'>Coordinates</h3>
                  <p className='mt-1 text-xs text-slate-500'>Use GPS at the spot or enter coordinates manually.</p>
                </div>
                <button type='button' onClick={useCurrentGps} className='inline-flex min-h-10 items-center gap-2 rounded-lg border border-blue-200 px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50'><MapPin size={16} /> Use current GPS</button>
              </div>
              <div className='grid gap-3 sm:grid-cols-2'>
                <label className='block text-sm font-medium'>Latitude
                  <input type='number' step='any' min='-90' max='90' value={form.coordinates.lat} onChange={(event: ChangeEvent<HTMLInputElement>) => setForm((current) => ({ ...current, coordinates: { ...current.coordinates, lat: event.target.value } }))} className='mt-1 min-h-11 w-full rounded-lg border px-3 py-2' />
                </label>
                <label className='block text-sm font-medium'>Longitude
                  <input type='number' step='any' min='-180' max='180' value={form.coordinates.lng} onChange={(event: ChangeEvent<HTMLInputElement>) => setForm((current) => ({ ...current, coordinates: { ...current.coordinates, lng: event.target.value } }))} className='mt-1 min-h-11 w-full rounded-lg border px-3 py-2' />
                </label>
              </div>
            </section>

            <div className='flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end'>
              <button type='button' onClick={closeModal} className='min-h-11 rounded-lg border px-4 py-2 font-medium'>Cancel</button>
              <button disabled={submitting} className='inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white disabled:opacity-60'>
                {submitting && <Loader2 size={16} className='animate-spin' />}
                {submitting ? 'Saving…' : editingSpot ? 'Update Tourist Spot' : 'Create Tourist Spot'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
