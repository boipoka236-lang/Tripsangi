import { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import toast from 'react-hot-toast';
import { Navigation, MapPin, Star, Loader2, Compass, Hotel as HotelIcon, Search } from 'lucide-react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

import { API_BASE } from '../config/api';

const defaultIcon = L.icon({
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
});

const userIcon = L.divIcon({
  className: 'custom-user-marker',
  html: `<div style="width:18px;height:18px;border-radius:9999px;background:#2563eb;border:3px solid #ffffff;box-shadow:0 0 0 4px rgba(37,99,235,0.35);"></div>`,
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

interface HotelItem {
  _id: string;
  name: string;
  location: string;
  description?: string;
  price: number;
  rating: number;
  images?: string[] | string;
  image?: string;
  coordinates?: { lat: number; lng: number };
  distanceKm: number;
}

interface CitySuggestion {
  label: string;
  sublabel?: string;
  lat: number;
  lng: number;
}

const DEFAULT_CITY_SUGGESTIONS: CitySuggestion[] = [
  { label: 'Kolkata', sublabel: 'West Bengal, India', lat: 22.5726, lng: 88.3639 },
  { label: 'Darjeeling', sublabel: 'West Bengal, India', lat: 27.041, lng: 88.2663 },
  { label: 'Jaipur', sublabel: 'Rajasthan, India', lat: 26.9124, lng: 75.7873 },
  { label: 'Manali', sublabel: 'Himachal Pradesh, India', lat: 32.2432, lng: 77.1892 },
  { label: 'Goa', sublabel: 'Goa, India', lat: 15.2993, lng: 74.124 },
  { label: 'Kerala Backwaters (Alappuzha)', sublabel: 'Kerala, India', lat: 9.4981, lng: 76.3388 },
  { label: 'Varanasi', sublabel: 'Uttar Pradesh, India', lat: 25.3176, lng: 82.9739 },
  { label: 'New Delhi', sublabel: 'Delhi, India', lat: 28.6139, lng: 77.209 },
  { label: 'Mumbai', sublabel: 'Maharashtra, India', lat: 19.076, lng: 72.8777 },
  { label: 'Bengaluru', sublabel: 'Karnataka, India', lat: 12.9716, lng: 77.5946 },
  { label: 'Chennai', sublabel: 'Tamil Nadu, India', lat: 13.0827, lng: 80.2707 },
  { label: 'Hyderabad', sublabel: 'Telangana, India', lat: 17.385, lng: 78.4867 },
  { label: 'Siliguri', sublabel: 'West Bengal, India', lat: 26.7271, lng: 88.3953 },
  { label: 'Digha', sublabel: 'West Bengal, India', lat: 21.6266, lng: 87.5074 },
  { label: 'Puri', sublabel: 'Odisha, India', lat: 19.8135, lng: 85.8312 },
  { label: 'Gangtok', sublabel: 'Sikkim, India', lat: 27.3314, lng: 88.6138 },
  { label: 'Shimla', sublabel: 'Himachal Pradesh, India', lat: 31.1048, lng: 77.1734 },
  { label: 'Udaipur', sublabel: 'Rajasthan, India', lat: 24.5854, lng: 73.7125 },
  { label: 'Rishikesh', sublabel: 'Uttarakhand, India', lat: 30.0869, lng: 78.2676 },
];

function RecenterMap({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView([lat, lng], map.getZoom());
  }, [lat, lng, map]);
  return null;
}

function getHotelImage(hotel: HotelItem): string {
  if (Array.isArray(hotel.images) && hotel.images.length > 0 && hotel.images[0]) {
    return hotel.images[0];
  }
  if (typeof hotel.images === 'string' && hotel.images.trim()) {
    return hotel.images;
  }
  if (hotel.image) return hotel.image;
  return 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=800&q=80';
}

export default function NearestHotelsSection({
  title = 'Nearest Hotels From Your Current Location',
}: {
  title?: string;
}) {
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [manualLat, setManualLat] = useState('');
  const [manualLng, setManualLng] = useState('');
  const [maxDistance, setMaxDistance] = useState<string>('');
  const [hotels, setHotels] = useState<HotelItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [searchingCity, setSearchingCity] = useState(false);
  const [locationSource, setLocationSource] = useState<'gps' | 'search' | 'manual' | 'none'>('none');
  const [activeCityLabel, setActiveCityLabel] = useState('Waiting for location');

  // Suggestable city search state
  const [cityQuery, setCityQuery] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [suggestions] = useState<CitySuggestion[]>(DEFAULT_CITY_SUGGESTIONS);
  const searchWrapperRef = useRef<HTMLDivElement | null>(null);

  const filteredSuggestions = suggestions.filter((c) =>
    `${c.label} ${c.sublabel || ''}`.toLowerCase().includes(cityQuery.trim().toLowerCase()),
  );

  // Close suggestions dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchWrapperRef.current && !searchWrapperRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const fetchNearest = useCallback(async (lat: number, lng: number, maxDist: string) => {
    try {
      setLoading(true);
      const params = new URLSearchParams({
        lat: String(lat),
        lng: String(lng),
        limit: '20',
      });
      if (maxDist) params.set('maxDistance', maxDist);

      const res = await axios.get(`${API_BASE}/api/hotels/nearest?${params.toString()}`);
      setHotels(res.data?.hotels || []);
    } catch (err) {
      console.error('Nearest hotels error:', err);
      toast.error('Failed to load nearest hotels');
    } finally {
      setLoading(false);
    }
  }, []);

  const selectCity = (city: CitySuggestion) => {
    setLocationSource('search');
    setActiveCityLabel(city.label);
    setCityQuery(city.label);
    setShowSuggestions(false);
    setCoords({ lat: city.lat, lng: city.lng });
    setManualLat(String(city.lat));
    setManualLng(String(city.lng));
  };

  const handleCitySearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const query = cityQuery.trim();
    if (!query) return;

    // 1. Check local suggestions first
    if (filteredSuggestions.length > 0) {
      selectCity(filteredSuggestions[0]);
      return;
    }

    // 2. Fallback to OpenStreetMap Nominatim geocoding for any city worldwide
    try {
      setSearchingCity(true);
      const res = await axios.get(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`,
      );
      if (Array.isArray(res.data) && res.data.length > 0) {
        const hit = res.data[0];
        const lat = Number(parseFloat(hit.lat).toFixed(5));
        const lng = Number(parseFloat(hit.lon).toFixed(5));
        setLocationSource('search');
        setActiveCityLabel(hit.display_name.split(',')[0] || query);
        setShowSuggestions(false);
        setCoords({ lat, lng });
        setManualLat(String(lat));
        setManualLng(String(lng));
        toast.success(`Showing nearest hotels to ${hit.display_name.split(',')[0]}`);
      } else {
        toast.error('City not found. Try another name or enter coordinates.');
      }
    } catch {
      toast.error('Could not look up that city. Please pick from suggestions.');
    } finally {
      setSearchingCity(false);
    }
  };

  const detectCurrentLocation = useCallback(() => {
    if (!navigator.geolocation) {
      toast.error('Geolocation is not supported by your browser');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setCoords({ lat, lng });
        setManualLat(String(lat));
        setManualLng(String(lng));
        setLocationSource('gps');
        setActiveCityLabel('My GPS Location');
        setLocating(false);
        toast.success('Current location detected!');
      },
      (err) => {
        setLocating(false);
        toast.error(err.message || 'Unable to detect GPS location. Search a city or enter coordinates.');
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }, []);

  useEffect(() => {
    detectCurrentLocation();
  }, [detectCurrentLocation]);

  useEffect(() => {
    if (coords) fetchNearest(coords.lat, coords.lng, maxDistance);
  }, [coords, maxDistance, fetchNearest]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const lat = parseFloat(manualLat);
    const lng = parseFloat(manualLng);
    if (Number.isNaN(lat) || Number.isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      toast.error('Please enter valid latitude (-90 to 90) and longitude (-180 to 180)');
      return;
    }
    setLocationSource('manual');
    setActiveCityLabel('Custom Coordinates');
    setCoords({ lat, lng });
  };

  return (
    <div className='bg-white dark:bg-gray-800 rounded-2xl shadow-lg border border-gray-200 dark:border-gray-700 p-6 space-y-6'>
      {/* Header */}
      <div className='flex flex-col md:flex-row md:items-center md:justify-between gap-4'>
        <div>
          <div className='flex items-center gap-2 text-blue-600 dark:text-blue-400 font-semibold text-sm uppercase tracking-wider'>
            <Compass className='h-4 w-4' />
            <span>Live Location Finder</span>
          </div>
          <h2 className='text-2xl font-bold text-gray-900 dark:text-white mt-1'>{title}</h2>
          <p className='text-sm text-gray-600 dark:text-gray-400'>
            Active Location: <span className='font-semibold text-gray-900 dark:text-white'>{activeCityLabel}</span> •{' '}
            {coords ? <><span className='font-mono font-medium'>{coords.lat.toFixed(4)}, {coords.lng.toFixed(4)}</span>{' '}({locationSource === 'gps' ? 'GPS' : locationSource === 'manual' ? 'Custom' : 'City Search'})</> : <span className='font-medium'>Allow location access or choose a city below</span>}
          </p>
        </div>

        <button
          type='button'
          onClick={detectCurrentLocation}
          disabled={locating}
          className='inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-sm transition disabled:opacity-60'
        >
          {locating ? <Loader2 className='h-4 w-4 animate-spin' /> : <Navigation className='h-4 w-4' />}
          <span>{locating ? 'Detecting...' : 'Use My Current Location'}</span>
        </button>
      </div>

      {/* Suggestable City Search Bar + Manual Coords + Radius */}
      <div className='grid grid-cols-1 lg:grid-cols-3 gap-4 items-end'>
        <div ref={searchWrapperRef} className='relative'>
          <label className='block text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-1'>
            Search City or Place (Suggestable)
          </label>
          <form onSubmit={handleCitySearchSubmit} className='flex gap-2'>
            <div className='relative flex-1'>
              <Search className='absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400' />
              <input
                type='text'
                placeholder='Type city (e.g. Jaipur, Goa, Darjeeling)...'
                value={cityQuery}
                onFocus={() => setShowSuggestions(true)}
                onChange={(e) => {
                  setCityQuery(e.target.value);
                  setShowSuggestions(true);
                }}
                className='w-full pl-9 pr-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none'
              />
            </div>
            <button
              type='submit'
              disabled={searchingCity}
              className='px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-60'
            >
              {searchingCity ? '...' : 'Find'}
            </button>
          </form>

          {showSuggestions && filteredSuggestions.length > 0 && (
            <ul className='absolute z-30 mt-1 w-full max-h-60 overflow-y-auto rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-xl divide-y divide-gray-100 dark:divide-gray-700'>
              {filteredSuggestions.map((city) => (
                <li key={city.label}>
                  <button
                    type='button'
                    onClick={() => selectCity(city)}
                    className='w-full text-left px-3.5 py-2.5 hover:bg-blue-50 dark:hover:bg-gray-700 flex items-center justify-between transition'
                  >
                    <div>
                      <p className='text-sm font-semibold text-gray-900 dark:text-white'>{city.label}</p>
                      {city.sublabel && (
                        <p className='text-xs text-gray-500 dark:text-gray-400'>{city.sublabel}</p>
                      )}
                    </div>
                    <MapPin className='h-4 w-4 text-blue-500 shrink-0' />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <form onSubmit={handleManualSubmit} className='flex gap-2 items-end'>
          <div className='flex-1'>
            <label className='block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1'>Lat</label>
            <input
              type='text'
              value={manualLat}
              onChange={(e) => setManualLat(e.target.value)}
              className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white'
            />
          </div>
          <div className='flex-1'>
            <label className='block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1'>Lng</label>
            <input
              type='text'
              value={manualLng}
              onChange={(e) => setManualLng(e.target.value)}
              className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white'
            />
          </div>
          <button
            type='submit'
            className='px-4 py-2 rounded-lg bg-gray-900 dark:bg-gray-600 text-white text-sm font-medium hover:bg-gray-800'
          >
            Go
          </button>
        </form>

        <div>
          <label className='block text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-1'>
            Max Distance
          </label>
          <select
            value={maxDistance}
            onChange={(e) => setMaxDistance(e.target.value)}
            className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white'
          >
            <option value=''>Any distance (nearest first)</option>
            <option value='10'>Within 10 km</option>
            <option value='50'>Within 50 km</option>
            <option value='250'>Within 250 km</option>
            <option value='1000'>Within 1,000 km</option>
            <option value='2500'>Within 2,500 km</option>
          </select>
        </div>
      </div>

      {/* Interactive Map */}
      {coords ? <div className='h-72 w-full rounded-xl overflow-hidden border border-gray-200 dark:border-gray-700 z-0 relative'>
        <MapContainer center={[coords.lat, coords.lng]} zoom={7} className='h-full w-full'>
          <RecenterMap lat={coords.lat} lng={coords.lng} />
          <TileLayer
            attribution='&copy; OpenStreetMap contributors'
            url='https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
          />
          <Marker position={[coords.lat, coords.lng]} icon={userIcon}>
            <Popup>
              <strong>{activeCityLabel}</strong>
            </Popup>
          </Marker>
          {hotels.map(
            (hotel) =>
              hotel.coordinates && (
                <Marker
                  key={hotel._id}
                  position={[hotel.coordinates.lat, hotel.coordinates.lng]}
                  icon={defaultIcon}
                >
                  <Popup>
                    <div className='text-sm'>
                      <p className='font-bold'>{hotel.name}</p>
                      <p className='text-gray-600'>{hotel.location}</p>
                      <p className='text-blue-600 font-semibold'>{hotel.distanceKm} km away</p>
                      <p className='font-medium'>₹{hotel.price} / night</p>
                    </div>
                  </Popup>
                </Marker>
              ),
          )}
        </MapContainer>
      </div> : <div className='flex min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-teal-300 bg-teal-50/60 p-6 text-center dark:border-teal-900 dark:bg-teal-950/20'>
        <Navigation className='mb-3 h-9 w-9 text-teal-700 dark:text-teal-400' />
        <h3 className='text-lg font-bold text-gray-900 dark:text-white'>{locating ? 'Finding your location…' : 'Share your location to find nearby stays'}</h3>
        <p className='mt-1 max-w-md text-sm text-gray-600 dark:text-gray-400'>We’ll use your location to search nearby hotels. You can also search for a city or enter coordinates below.</p>
        {!locating && <button type='button' onClick={detectCurrentLocation} className='mt-4 min-h-11 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800'>Use my location</button>}
      </div>}

      {/* Nearest Hotels Grid */}
      {!coords ? null : loading ? (
        <div className='flex items-center justify-center py-10'>
          <Loader2 className='h-8 w-8 animate-spin text-blue-600' />
        </div>
      ) : hotels.length === 0 ? (
        <div className='text-center py-10 bg-gray-50 dark:bg-gray-900/40 rounded-xl'>
          <HotelIcon className='h-10 w-10 text-gray-400 mx-auto mb-2' />
          <p className='text-gray-600 dark:text-gray-400 font-medium'>
            No hotels found within the selected distance. Try expanding the distance filter.
          </p>
        </div>
      ) : (
        <div className='grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5'>
          {hotels.map((hotel) => (
            <div
              key={hotel._id}
              className='rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 overflow-hidden hover:shadow-md transition flex flex-col'
            >
              <div className='relative h-40 bg-gray-200 dark:bg-gray-700'>
                <img src={getHotelImage(hotel)} alt={hotel.name} className='w-full h-full object-cover' />
                <span className='absolute top-3 left-3 px-2.5 py-1 rounded-full bg-blue-600 text-white text-xs font-bold shadow'>
                  {hotel.distanceKm} km away
                </span>
                <span className='absolute top-3 right-3 px-2 py-1 rounded-full bg-white/90 dark:bg-gray-800/90 text-gray-900 dark:text-white text-xs font-semibold flex items-center gap-1'>
                  <Star className='h-3.5 w-3.5 text-yellow-500 fill-yellow-500' />
                  {hotel.rating || '4.0'}
                </span>
              </div>
              <div className='p-4 flex-1 flex flex-col justify-between'>
                <div>
                  <h3 className='font-bold text-lg text-gray-900 dark:text-white line-clamp-1'>
                    {hotel.name}
                  </h3>
                  <p className='text-sm text-gray-600 dark:text-gray-400 flex items-center gap-1 mt-1'>
                    <MapPin className='h-4 w-4 text-blue-500 shrink-0' />
                    <span className='truncate'>{hotel.location}</span>
                  </p>
                </div>
                <div className='mt-4 pt-3 border-t border-gray-200 dark:border-gray-700 flex items-center justify-between gap-2'>
                  <span className='text-lg font-extrabold text-blue-600 dark:text-blue-400'>
                    ₹{hotel.price}
                    <span className='text-xs font-normal text-gray-500'> / night</span>
                  </span>
                  <div className='flex items-center gap-3'>
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&origin=${coords.lat},${coords.lng}&destination=${hotel.coordinates?.lat},${hotel.coordinates?.lng}`}
                      target='_blank'
                      rel='noreferrer'
                      className='text-xs font-semibold text-gray-500 dark:text-gray-400 hover:underline'
                    >
                      Directions
                    </a>
                    <Link
                      to={`/hotels/${hotel._id}`}
                      className='px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold'
                    >
                      View & Book
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
