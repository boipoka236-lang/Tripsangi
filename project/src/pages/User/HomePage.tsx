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
    <div className='min-h-screen bg-[#f7f8f6] dark:bg-gray-950 transition-colors'>
      <header className='bg-white dark:bg-gray-900 px-4 py-7 sm:px-6 sm:py-10 lg:py-12'>
        <div className='max-w-6xl mx-auto flex flex-col md:flex-row md:items-end md:justify-between gap-5 md:gap-8'>
          <div>
            <span className='text-[11px] sm:text-xs font-bold uppercase tracking-[.18em] text-teal-700 dark:text-teal-400'>TripSangi · Discover nearby</span>
            <h1 className='mt-2 text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-gray-900 dark:text-white'>
              Find places worth the trip.
            </h1>
            <p className='text-gray-600 dark:text-gray-300 mt-2 text-sm sm:text-base'>
              {gpsDetected
                ? `Detected GPS (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`
                : `Showing nearest destinations from (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`}
            </p>
          </div>

          <div className='grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:gap-3 md:shrink-0'>
            <button
              onClick={detectLocation}
              disabled={locating}
              className='inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-teal-700 px-3 py-2.5 text-xs sm:px-4 sm:text-sm font-semibold text-white shadow-sm hover:bg-teal-800 transition disabled:opacity-60'
            >
              {locating ? <Loader2 className='h-4 w-4 animate-spin' /> : <Navigation className='h-4 w-4' />}
              {locating ? 'Detecting...' : 'Update My Location'}
            </button>
            <Link
              to='/nearest-hotels'
              className='inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-xs sm:px-4 sm:text-sm font-semibold text-gray-700 hover:bg-gray-50 transition dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 dark:hover:bg-gray-700'
            >
              <Compass className='h-4 w-4' />
              Nearest Hotels
            </Link>
          </div>
        </div>
      </header>

      {/* Nearest Locations Grid */}
      <main className='max-w-6xl mx-auto px-4 py-7 sm:px-6 sm:py-9'>
        <div className='mb-4 flex items-end justify-between gap-3 sm:mb-5'>
          <div><h2 className='text-lg sm:text-xl font-bold text-gray-900 dark:text-white'>Nearby destinations</h2><p className='mt-1 text-xs sm:text-sm text-gray-500 dark:text-gray-400'>A few ideas to get your next trip started.</p></div>
          <Link to='/locations' className='shrink-0 rounded-lg px-2 py-2 text-xs sm:text-sm font-semibold text-teal-700 hover:bg-teal-50 dark:text-teal-400 dark:hover:bg-gray-800'>Browse all <span aria-hidden='true'>→</span></Link>
        </div>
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
          <div className='grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 xl:grid-cols-3'>
            {locations.map((loc) => (
              <Link
                key={loc._id}
                to={`/locations/${loc._id}`}
                className='group flex flex-col overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm transition duration-300 hover:-translate-y-0.5 hover:shadow-lg dark:border-gray-800 dark:bg-gray-900'
              >
                <div className='relative aspect-[4/3] overflow-hidden bg-gray-200 dark:bg-gray-800 sm:aspect-[5/4]'>
                  <img
                    src={loc.image || 'https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=800&q=80'}
                    alt={loc.name}
                    loading='lazy'
                    className='w-full h-full object-cover group-hover:scale-105 transition duration-500'
                  />
                  <span className='absolute top-3 left-3 px-3 py-1 rounded-full bg-blue-600 text-white text-xs font-bold shadow'>
                    {loc.distanceKm} km away
                  </span>
                </div>
                <div className='flex flex-1 flex-col justify-between p-3 sm:p-5'>
                  <div>
                    <h2 className='text-sm font-bold leading-snug text-gray-900 dark:text-white group-hover:text-teal-700 transition sm:text-lg'>
                      {loc.name}
                    </h2>
                    <p className='mt-1 flex items-start gap-1 text-[11px] text-gray-500 dark:text-gray-400 sm:text-sm'>
                      <MapPin className='mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-700' />
                      {loc.city}, {loc.country}
                    </p>
                    {loc.description && (
                      <p className='mt-2 hidden text-sm text-gray-600 dark:text-gray-300 line-clamp-2 sm:block'>
                        {loc.description}
                      </p>
                    )}
                  </div>
                  <div className='mt-3 flex items-center justify-between border-t border-gray-100 pt-3 text-xs font-semibold text-teal-700 dark:border-gray-700 dark:text-teal-400 sm:mt-4 sm:text-sm'>
                    <span>Explore</span>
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
