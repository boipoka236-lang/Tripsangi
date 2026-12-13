import { useEffect, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { ImagePlus, Loader2, MapPin, Pencil, Plus, Trash2, X } from 'lucide-react';

import { API_BASE } from '../../config/api';

interface Location {
  _id: string;
  name: string;
  city: string;
  country: string;
  images: string[];
  description: string;
  googleMapsLink?: string;
  coordinates?: { lat?: number; lng?: number };
}

interface LocationFormData {
  name: string;
  city: string;
  country: string;
  images: string[];
  description: string;
  googleMapsLink: string;
  coordinates: { lat: string; lng: string };
}

interface ImagePreview {
  file: File;
  url: string;
}

const emptyForm = (): LocationFormData => ({
  name: '',
  city: '',
  country: '',
  images: [],
  description: '',
  googleMapsLink: '',
  coordinates: { lat: '', lng: '' },
});

const getAuthHeaders = () => ({
  Authorization: `Bearer ${localStorage.getItem('token') || ''}`,
});

export default function AdminLocations() {
  const [locations, setLocations] = useState<Location[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editingLocation, setEditingLocation] = useState<Location | null>(null);
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [imagePreviews, setImagePreviews] = useState<ImagePreview[]>([]);
  const [formData, setFormData] = useState<LocationFormData>(emptyForm);

  useEffect(() => {
    const previews = imageFiles.map((file) => ({ file, url: URL.createObjectURL(file) }));
    setImagePreviews(previews);
    return () => previews.forEach(({ url }) => URL.revokeObjectURL(url));
  }, [imageFiles]);

  const fetchLocations = async () => {
    setLoading(true);
    try {
      const response = await axios.get<Location[]>(`${API_BASE}/api/admin/locations`, {
        headers: getAuthHeaders(),
        withCredentials: true,
      });
      setLocations(Array.isArray(response.data) ? response.data : []);
    } catch (error: unknown) {
      toast.error(axios.isAxiosError<{ message?: string }>(error)
        ? error.response?.data?.message || 'Failed to load locations'
        : 'Failed to load locations');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchLocations();
  }, []);

  const closeModal = () => {
    setShowModal(false);
    setEditingLocation(null);
    setImageFiles([]);
    setFormData(emptyForm());
  };

  const openAddModal = () => {
    setEditingLocation(null);
    setImageFiles([]);
    setFormData(emptyForm());
    setShowModal(true);
  };

  const openEditModal = (location: Location) => {
    setEditingLocation(location);
    setImageFiles([]);
    setFormData({
      name: location.name,
      city: location.city,
      country: location.country,
      images: location.images || [],
      description: location.description,
      googleMapsLink: location.googleMapsLink || '',
      coordinates: {
        lat: location.coordinates?.lat === undefined ? '' : String(location.coordinates.lat),
        lng: location.coordinates?.lng === undefined ? '' : String(location.coordinates.lng),
      },
    });
    setShowModal(true);
  };

  const handleImageSelection = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files || []);
    event.target.value = '';
    if (selected.some((file) => file.size > 5 * 1024 * 1024)) {
      toast.error('Each image must be 5 MB or smaller.');
      return;
    }
    if (selected.some((file) => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type))) {
      toast.error('Upload JPG, PNG, or WebP images.');
      return;
    }
    const remainingSlots = 10 - formData.images.length - imageFiles.length;
    if (selected.length > remainingSlots) {
      toast.error('A location can have up to 10 images.');
      return;
    }
    setImageFiles((current) => [...current, ...selected]);
  };

  const useCurrentLocation = () => {
    if (!navigator.geolocation) {
      toast.error('GPS location is not available in this browser.');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const lat = coords.latitude.toFixed(6);
        const lng = coords.longitude.toFixed(6);
        setFormData((current) => ({
          ...current,
          coordinates: { lat, lng },
          googleMapsLink: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
        }));
        toast.success('GPS coordinates and Google Maps link added.');
      },
      (error) => {
        const message = error.code === error.PERMISSION_DENIED
          ? 'Allow location access in your browser, then try again.'
          : error.code === error.TIMEOUT
            ? 'GPS lookup timed out. Try again in an open area.'
            : 'Could not get your location. Check GPS and try again.';
        toast.error(message);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (formData.images.length + imageFiles.length > 10) {
      toast.error('A location can have up to 10 images.');
      return;
    }

    setSubmitting(true);
    const url = editingLocation
      ? `${API_BASE}/api/admin/locations/${editingLocation._id}`
      : `${API_BASE}/api/admin/locations`;
    const requestConfig = { headers: getAuthHeaders(), withCredentials: true };
    const fields = {
      name: formData.name.trim(),
      city: formData.city.trim(),
      country: formData.country.trim(),
      description: formData.description.trim(),
      googleMapsLink: formData.googleMapsLink.trim(),
      coordinates: {
        lat: formData.coordinates.lat,
        lng: formData.coordinates.lng,
      },
    };

    try {
      if (imageFiles.length > 0) {
        const upload = new FormData();
        Object.entries(fields).forEach(([key, value]) => upload.append(key, typeof value === 'string' ? value : JSON.stringify(value)));
        upload.append('retainedImages', JSON.stringify(formData.images));
        imageFiles.forEach((file) => upload.append('images', file));
        if (editingLocation) {
          await axios.put(url, upload, requestConfig);
        } else {
          await axios.post(url, upload, requestConfig);
        }
      } else {
        const payload = { ...fields, images: formData.images };
        if (editingLocation) {
          await axios.put(url, payload, requestConfig);
        } else {
          await axios.post(url, payload, requestConfig);
        }
      }

      toast.success(editingLocation ? 'Location updated' : 'Location created');
      closeModal();
      await fetchLocations();
    } catch (error: unknown) {
      toast.error(axios.isAxiosError<{ message?: string }>(error)
        ? error.response?.data?.message || 'Could not save this location'
        : 'Could not save this location');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this location?')) return;
    try {
      await axios.delete(`${API_BASE}/api/admin/locations/${id}`, {
        headers: getAuthHeaders(),
        withCredentials: true,
      });
      setLocations((current) => current.filter((location) => location._id !== id));
      toast.success('Location deleted');
    } catch (error: unknown) {
      toast.error(axios.isAxiosError<{ message?: string }>(error)
        ? error.response?.data?.message || 'Could not delete this location'
        : 'Could not delete this location');
    }
  };

  if (loading) {
    return (
      <div className='flex h-64 items-center justify-center' role='status' aria-label='Loading locations'>
        <Loader2 className='animate-spin text-blue-600' size={40} />
      </div>
    );
  }

  return (
    <div className='space-y-5'>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div>
          <h1 className='text-2xl font-bold'>Manage Locations</h1>
          <p className='mt-1 text-sm text-slate-500'>Edit destination details, photos, map link, and coordinates.</p>
        </div>
        <button
          type='button'
          onClick={openAddModal}
          className='inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700'
        >
          <Plus size={18} /> Add Location
        </button>
      </div>

      <div className='overflow-x-auto rounded-xl bg-white shadow-sm ring-1 ring-slate-200'>
        <table className='w-full min-w-[760px] text-sm'>
          <thead className='bg-slate-50 text-left text-xs uppercase text-slate-500'>
            <tr>
              <th className='p-3'>Images</th>
              <th className='p-3'>Name</th>
              <th className='p-3'>City</th>
              <th className='p-3'>Country</th>
              <th className='p-3'>Map / Links</th>
              <th className='p-3 text-right'>Actions</th>
            </tr>
          </thead>
          <tbody>
            {locations.length === 0 ? (
              <tr><td colSpan={6} className='p-8 text-center text-slate-500'>No locations found. Add the first destination to get started.</td></tr>
            ) : locations.map((location) => (
              <tr key={location._id} className='border-t border-slate-100'>
                <td className='p-3'>
                  <div className='flex gap-2'>
                    {(location.images || []).slice(0, 3).map((image, index) => (
                      <img key={`${image}-${index}`} src={image} alt={`${location.name} view ${index + 1}`} className='h-12 w-14 rounded-lg object-cover' />
                    ))}
                    {!location.images?.length && <span className='text-xs text-slate-400'>No photos</span>}
                  </div>
                </td>
                <td className='p-3 font-medium'>{location.name}</td>
                <td className='p-3'>{location.city}</td>
                <td className='p-3'>{location.country}</td>
                <td className='p-3'>
                  {location.googleMapsLink ? <a href={location.googleMapsLink} target='_blank' rel='noreferrer' className='text-blue-700 underline'>Open map</a> : <span className='text-slate-400'>No map link</span>}
                  {location.coordinates?.lat !== undefined && location.coordinates?.lng !== undefined && <div className='mt-1 text-xs text-slate-500'>{location.coordinates.lat}, {location.coordinates.lng}</div>}
                </td>
                <td className='p-3'>
                  <div className='flex justify-end gap-2'>
                    <button type='button' onClick={() => openEditModal(location)} aria-label={`Edit ${location.name}`} className='rounded-lg p-2 text-blue-700 hover:bg-blue-50'>
                      <Pencil size={18} />
                    </button>
                    <button type='button' onClick={() => void handleDelete(location._id)} aria-label={`Delete ${location.name}`} className='rounded-lg p-2 text-red-600 hover:bg-red-50'>
                      <Trash2 size={18} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className='fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-3 sm:items-center sm:p-5'>
          <form onSubmit={(event) => void handleSubmit(event)} role='dialog' aria-modal='true' aria-labelledby='location-form-title' className='my-2 max-h-[calc(100dvh-1.5rem)] w-full max-w-xl space-y-4 overflow-y-auto rounded-2xl bg-white p-4 shadow-xl sm:my-0 sm:max-h-[calc(100dvh-2.5rem)] sm:p-6'>
            <div className='flex items-start justify-between gap-3'>
              <div>
                <h2 id='location-form-title' className='text-lg font-bold'>{editingLocation ? 'Edit Location' : 'New Location'}</h2>
                <p className='mt-1 text-sm text-slate-500'>Enter the destination details and upload up to 10 photos.</p>
              </div>
              <button type='button' onClick={closeModal} aria-label='Close form' className='rounded-lg p-2 text-slate-500 hover:bg-slate-100'><X size={20} /></button>
            </div>

            {(['name', 'city', 'country'] as const).map((field) => (
              <label key={field} className='block text-sm font-medium capitalize'>
                {field}
                <input
                  value={formData[field]}
                  onChange={(event) => setFormData((current) => ({ ...current, [field]: event.target.value }))}
                  className='mt-1 min-h-11 w-full rounded-lg border px-3 py-2'
                  maxLength={field === 'name' ? 180 : 120}
                  required
                />
              </label>
            ))}

            <label className='block text-sm font-medium'>Description
              <textarea
                value={formData.description}
                onChange={(event) => setFormData((current) => ({ ...current, description: event.target.value }))}
                className='mt-1 w-full rounded-lg border px-3 py-2'
                rows={4}
                maxLength={2000}
                required
              />
            </label>

            <section className='space-y-3 rounded-xl border p-3 sm:p-4'>
              <div>
                <h3 className='text-sm font-semibold'>Location photos</h3>
                <p className='mt-1 text-xs text-slate-500'>JPG, PNG or WebP · up to 5 MB each · maximum 10 photos.</p>
              </div>
              <label className='flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-blue-300 bg-blue-50 px-3 py-3 text-sm font-semibold text-blue-700 hover:bg-blue-100'>
                <ImagePlus size={18} /> Upload photos
                <input type='file' accept='image/jpeg,image/png,image/webp' multiple className='sr-only' onChange={handleImageSelection} />
              </label>
              {(formData.images.length > 0 || imagePreviews.length > 0) && (
                <div className='grid grid-cols-2 gap-3 sm:grid-cols-3'>
                  {formData.images.map((image, index) => (
                    <figure key={`${image}-${index}`} className='relative overflow-hidden rounded-xl border'>
                      <img src={image} alt={`Saved location photo ${index + 1}`} className='h-28 w-full object-cover' />
                      <button type='button' onClick={() => setFormData((current) => ({ ...current, images: current.images.filter((_, imageIndex) => imageIndex !== index) }))} aria-label={`Remove saved photo ${index + 1}`} className='absolute right-1 top-1 rounded-full bg-white/95 p-1 text-red-600 shadow'>
                        <X size={16} />
                      </button>
                      <figcaption className='truncate px-2 py-1 text-[11px] text-slate-500'>Saved photo</figcaption>
                    </figure>
                  ))}
                  {imagePreviews.map(({ file, url }, index) => (
                    <figure key={`${file.name}-${file.lastModified}`} className='relative overflow-hidden rounded-xl border'>
                      <img src={url} alt={`New location photo ${index + 1} preview`} className='h-28 w-full object-cover' />
                      <button type='button' onClick={() => setImageFiles((current) => current.filter((_, fileIndex) => fileIndex !== index))} aria-label={`Remove ${file.name}`} className='absolute right-1 top-1 rounded-full bg-white/95 p-1 text-red-600 shadow'>
                        <X size={16} />
                      </button>
                      <figcaption className='truncate px-2 py-1 text-[11px] text-slate-500'>{file.name}</figcaption>
                    </figure>
                  ))}
                </div>
              )}
            </section>

            <label className='block text-sm font-medium'>Google Maps link
              <input
                type='url'
                value={formData.googleMapsLink}
                onChange={(event) => setFormData((current) => ({ ...current, googleMapsLink: event.target.value }))}
                className='mt-1 min-h-11 w-full rounded-lg border px-3 py-2'
                maxLength={1000}
                placeholder='https://maps.google.com/...'
              />
            </label>

            <section className='space-y-3 rounded-xl border p-3 sm:p-4'>
              <div className='flex flex-wrap items-start justify-between gap-3'>
                <div>
                  <h3 className='text-sm font-semibold'>Coordinates</h3>
                  <p className='mt-1 text-xs text-slate-500'>Use GPS while at the destination, or enter coordinates manually.</p>
                </div>
                <button
                  type='button'
                  onClick={useCurrentLocation}
                  className='inline-flex min-h-10 items-center gap-2 rounded-lg border border-blue-200 px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50'
                >
                  <MapPin size={16} /> Use current GPS
                </button>
              </div>
              <div className='grid gap-3 sm:grid-cols-2'>
                <label className='block text-sm font-medium'>Latitude
                  <input type='number' step='any' min='-90' max='90' value={formData.coordinates.lat} onChange={(event) => setFormData((current) => ({ ...current, coordinates: { ...current.coordinates, lat: event.target.value } }))} className='mt-1 min-h-11 w-full rounded-lg border px-3 py-2' />
                </label>
                <label className='block text-sm font-medium'>Longitude
                  <input type='number' step='any' min='-180' max='180' value={formData.coordinates.lng} onChange={(event) => setFormData((current) => ({ ...current, coordinates: { ...current.coordinates, lng: event.target.value } }))} className='mt-1 min-h-11 w-full rounded-lg border px-3 py-2' />
                </label>
              </div>
            </section>

            <div className='flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end'>
              <button type='button' onClick={closeModal} className='min-h-11 rounded-lg border px-4 py-2 font-medium'>Cancel</button>
              <button disabled={submitting} className='inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white disabled:opacity-60'>
                {submitting && <Loader2 size={16} className='animate-spin' />}
                {submitting ? 'Saving…' : editingLocation ? 'Update Location' : 'Create Location'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
 
