import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { MapPin, Navigation, Loader2, Compass, ArrowRight } from 'lucide-react';
import { API_BASE } from '../../config/api';

interface NearestLocation {
  _id: string;
  name: string;
  city: string;
  country: string;
  image?: string;
  description?: string;
  distanceKm: number;
}

export default function HomePage() {
  const [coords, setCoords] = useState<{ lat: number; lng: number }>({
    lat: 22.5726,
    lng: 88.3639,
  });
  const [locating, setLocating] = useState(false);
  const [gpsDetected, setGpsDetected] = useState(false);
  const [locations, setLocations] = useState<NearestLocation[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchNearestLocations = useCallback(async (lat: number, lng: number) => {
    try {
      setLoading(true);
      const res = await axios.get(`${API_BASE}/api/locations/nearest?lat=${lat}&lng=${lng}&limit=6`);
      setLocations(res.data?.locations || []);
    } catch (err) {
      console.error('Failed to fetch nearest locations:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  const detectLocation = useCallback(() => {
    if (!('geolocation' in navigator)) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setCoords({ lat, lng });
        setGpsDetected(true);
        setLocating(false);
      },
      () => {
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }, []);

  useEffect(() => {
    detectLocation();
  }, [detectLocation]);

  useEffect(() => {
    fetchNearestLocations(coords.lat, coords.lng);
  }, [coords.lat, coords.lng, fetchNearestLocations]);

  return (
    <div className='min-h-screen bg-gray-50 dark:bg-gray-900 transition-colors pb-16'>
      {/* Clean Minimal Header */}
      <header className='bg-gradient-to-r from-blue-600 to-indigo-600 dark:from-blue-900 dark:to-indigo-900 text-white py-12 px-4'>
        <div className='max-w-6xl mx-auto flex flex-col md:flex-row md:items-center md:justify-between gap-6'>
          <div>
            <h1 className='text-3xl md:text-4xl font-extrabold tracking-tight'>
              Locations Near Your Current Location
            </h1>
            <p className='text-blue-100 mt-2 text-sm md:text-base'>
              {gpsDetected
                ? `Detected GPS (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`
                : `Showing nearest destinations from (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`}
            </p>
          </div>

          <div className='flex flex-wrap gap-3'>
            <button
              onClick={detectLocation}
              disabled={locating}
              className='inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-blue-700 font-semibold text-sm shadow hover:bg-blue-50 transition disabled:opacity-60'
            >
              {locating ? <Loader2 className='h-4 w-4 animate-spin' /> : <Navigation className='h-4 w-4' />}
              {locating ? 'Detecting...' : 'Update My Location'}
            </button>
            <Link
              to='/nearest-hotels'
              className='inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-500/30 border border-white/30 text-white font-semibold text-sm hover:bg-blue-500/40 transition'
            >
              <Compass className='h-4 w-4' />
              Nearest Hotels
            </Link>
          </div>
        </div>
      </header>

      {/* Nearest Locations Grid */}
      <main className='max-w-6xl mx-auto px-4 mt-10'>
        {loading ? (
          <div className='flex items-center justify-center py-16'>
            <Loader2 className='h-8 w-8 animate-spin text-blue-600' />
          </div>
        ) : locations.length === 0 ? (
          <div className='bg-white dark:bg-gray-800 rounded-2xl p-10 text-center border border-gray-200 dark:border-gray-700'>
            <MapPin className='h-10 w-10 text-gray-400 mx-auto mb-2' />
            <p className='text-gray-600 dark:text-gray-300 font-medium'>
              No nearby locations found yet.
            </p>
          </div>
        ) : (
          <div className='grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6'>
            {locations.map((loc) => (
              <Link
                key={loc._id}
                to={`/locations/${loc._id}`}
                className='group bg-white dark:bg-gray-800 rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-700 shadow-sm hover:shadow-lg transition flex flex-col'
              >
                <div className='relative h-48 bg-gray-200 dark:bg-gray-700 overflow-hidden'>
                  <img
                    src={loc.image || 'https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=800&q=80'}
                    alt={loc.name}
                    className='w-full h-full object-cover group-hover:scale-105 transition duration-500'
                  />
                  <span className='absolute top-3 left-3 px-3 py-1 rounded-full bg-blue-600 text-white text-xs font-bold shadow'>
                    {loc.distanceKm} km away
                  </span>
                </div>
                <div className='p-5 flex-1 flex flex-col justify-between'>
                  <div>
                    <h2 className='text-xl font-bold text-gray-900 dark:text-white group-hover:text-blue-600 transition'>
                      {loc.name}
                    </h2>
                    <p className='text-sm text-gray-500 dark:text-gray-400 flex items-center gap-1 mt-1'>
                      <MapPin className='h-4 w-4 text-blue-500 shrink-0' />
                      {loc.city}, {loc.country}
                    </p>
                    {loc.description && (
                      <p className='text-sm text-gray-600 dark:text-gray-300 mt-2 line-clamp-2'>
                        {loc.description}
                      </p>
                    )}
                  </div>
                  <div className='mt-4 pt-3 border-t border-gray-100 dark:border-gray-700 flex items-center justify-between text-sm font-semibold text-blue-600 dark:text-blue-400'>
                    <span>Explore & Book</span>
                    <ArrowRight className='h-4 w-4 group-hover:translate-x-1 transition' />
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
