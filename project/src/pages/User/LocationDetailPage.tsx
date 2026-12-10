import { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
  MapPin,
  Star,
  Camera,
  Hotel as HotelIcon,
  ArrowLeft,
  Loader2,
  Navigation,
  Info,
  Compass,
  Radio,
  ExternalLink,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

import { API_BASE } from '../../config/api';

const userLiveIcon = L.divIcon({
  className: 'live-user-marker',
  html: `<div style="width:18px;height:18px;border-radius:9999px;background:#2563eb;border:3px solid #ffffff;box-shadow:0 0 0 6px rgba(37,99,235,0.3);"></div>`,
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

const placeIcon = L.icon({
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
});

/* -------------------- Types -------------------- */
interface TouristSpot {
  _id: string;
  name: string;
  image?: string;
  images?: string[];
  location?: string;
  description?: string;
  coordinates?: { lat: number; lng: number };
  distanceKm?: number;
}
interface Hotel {
  _id: string;
  name: string;
  price: number;
  rating: number;
  image?: string;
  images?: string[];
  location?: string;
  coordinates?: { lat: number; lng: number };
  distanceKm?: number;
}
interface Transport {
  _id: string;
  name: string;
  type: string;
  price: number;
}

interface LocationDetails {
  _id: string;
  name: string;
  city: string;
  country: string;
  image?: string;
  images?: string[];
  description?: string;
  googleMapsLink?: string;
  touristSpots: TouristSpot[];
  hotels: Hotel[];
  transports: Transport[];
}

function RecenterMap({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView([lat, lng], map.getZoom());
  }, [lat, lng, map]);
  return null;
}

export default function LocationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [location, setLocation] = useState<LocationDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);

  // Live continuous user location state
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number }>({
    lat: 22.5726,
    lng: 88.3639,
  });
  const [liveTracking, setLiveTracking] = useState(true);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [gpsStatus, setGpsStatus] = useState<'tracking' | 'fallback' | 'paused'>('tracking');

  // Nearest places & hotels from user's live current location
  const [nearestSpots, setNearestSpots] = useState<TouristSpot[]>([]);
  const [nearestHotels, setNearestHotels] = useState<Hotel[]>([]);
  const [loadingNearest, setLoadingNearest] = useState(false);

  const watchIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();

    const fetchLocation = async () => {
      try {
        setLoading(true);
        const { data } = await axios.get<LocationDetails>(`${API_BASE}/api/locations/${id}`, {
          signal: controller.signal,
        });

        const { data: locationHotels } = await axios.get<Hotel[]>(`${API_BASE}/api/locations/${id}/hotels`, {
          signal: controller.signal,
        });

        setLocation({
          ...data,
          touristSpots: data.touristSpots ?? [],
          hotels: Array.isArray(locationHotels) ? locationHotels : [],
          transports: data.transports ?? [],
        });
      } catch (error) {
        if (axios.isCancel(error)) return;
        toast.error('Failed to load location details');
        navigate('/locations');
      } finally {
        setLoading(false);
      }
    };

    fetchLocation();
    return () => controller.abort();
  }, [id, navigate]);

  const fetchNearestPlaces = useCallback(async (lat: number, lng: number) => {
    try {
      setLoadingNearest(true);
      const [spotsRes, hotelsRes] = await Promise.all([
        axios.get(`${API_BASE}/api/tourist-spots/nearest?lat=${lat}&lng=${lng}&limit=6`),
        axios.get(`${API_BASE}/api/hotels/nearest?lat=${lat}&lng=${lng}&limit=6`),
      ]);
      setNearestSpots(spotsRes.data?.spots || []);
      setNearestHotels(hotelsRes.data?.hotels || []);
    } catch (err) {
      console.error('Error fetching nearest places:', err);
    } finally {
      setLoadingNearest(false);
    }
  }, []);

  useEffect(() => {
    setCurrentImageIndex(0);
    const images = location?.images ?? [];
    if (images.length < 2) return;

    const imageTimer = window.setInterval(() => {
      setCurrentImageIndex((current) => (current + 1) % images.length);
    }, 5000);

    return () => window.clearInterval(imageTimer);
  }, [id, location]);

  // Continuous GPS watchPosition so user's location updates all the time
  useEffect(() => {
    if (!liveTracking) {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setGpsStatus('paused');
      return;
    }

    if (!('geolocation' in navigator)) {
      setGpsStatus('fallback');
      return;
    }

    setGpsStatus('tracking');
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setUserCoords({ lat, lng });
        setGpsAccuracy(Math.round(pos.coords.accuracy));
        setLastUpdated(new Date().toLocaleTimeString());
        setGpsStatus('tracking');
      },
      () => {
        setGpsStatus('fallback');
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 },
    );

    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [liveTracking]);

  // Refresh nearest places whenever userCoords updates
  useEffect(() => {
    fetchNearestPlaces(userCoords.lat, userCoords.lng);
  }, [userCoords.lat, userCoords.lng, fetchNearestPlaces]);

  const heroImages = location?.images?.length ? location.images : [location?.image || ''];

  if (loading) {
    return (
      <div className='min-h-screen flex flex-col items-center justify-center bg-gray-50 dark:bg-gray-900'>
        <Loader2 className='h-10 w-10 animate-spin text-blue-600 mb-4' />
        <p className='text-gray-500 animate-pulse'>Mapping your next adventure...</p>
      </div>
    );
  }

  if (!location) return null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className='min-h-screen bg-gray-50 dark:bg-gray-950 pb-20'
    >
      {/* Hero Section */}
      <div className='relative h-[340px] md:h-[460px] w-full overflow-hidden'>
        <AnimatePresence mode='wait'>
          <motion.img
            key={currentImageIndex}
            initial={{ opacity: 0, scale: 1.1 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.8 }}
            src={heroImages[currentImageIndex]}
            alt={location.name}
            className='absolute inset-0 w-full h-full object-cover'
          />
        </AnimatePresence>

        <div className='absolute inset-0 bg-gradient-to-t from-gray-950 via-black/25 to-transparent' />

        {/* Floating Back Button */}
        <button
          onClick={() => navigate(-1)}
          className='absolute top-8 left-8 z-30 bg-white/10 hover:bg-white/20 backdrop-blur-md text-white p-3 rounded-2xl transition-all border border-white/20'
        >
          <ArrowLeft size={24} />
        </button>

        <div className='absolute bottom-14 left-0 w-full px-8 flex flex-col md:flex-row justify-between md:items-end gap-4'>
          <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            className='text-white'
          >
            <span className='bg-blue-600 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-widest mb-3 inline-block'>
              Smart Destination Guide
            </span>
            <h1 className='text-4xl md:text-6xl font-black tracking-tight mb-2'>{location.name}</h1>
            <div className='flex items-center gap-2 text-blue-200 text-lg'>
              <MapPin size={20} className='text-blue-400' />
              {location.city}, {location.country}
            </div>
          </motion.div>

          {location.googleMapsLink && (
            <a
              href={location.googleMapsLink}
              target='_blank'
              rel='noreferrer'
              className='bg-white text-gray-900 px-6 py-3 rounded-2xl font-bold flex items-center gap-2 hover:bg-blue-50 transition-colors shadow-xl w-fit'
            >
              <Navigation size={18} /> Open in Maps
            </a>
          )}
        </div>
      </div>

      <div className='max-w-7xl mx-auto px-4 md:px-6 -mt-8 relative z-10 space-y-8'>
        {/* Live Location Tracker & Nearest Places Smart Panel */}
        <div className='bg-white dark:bg-gray-900 p-6 rounded-[28px] shadow-lg border border-blue-100 dark:border-gray-800 space-y-5'>
          <div className='flex flex-col md:flex-row md:items-center md:justify-between gap-4'>
            <div>
              <div className='flex items-center gap-2 text-sm font-semibold text-blue-600 dark:text-blue-400'>
                <Radio className={`h-4 w-4 ${gpsStatus === 'tracking' ? 'animate-pulse text-green-500' : ''}`} />
                <span>
                  {gpsStatus === 'tracking'
                    ? 'Live GPS Location Updating Automatically'
                    : gpsStatus === 'paused'
                      ? 'Live Tracking Paused'
                      : 'Using Default / Fallback Location'}
                </span>
              </div>
              <h2 className='text-2xl font-extrabold text-gray-900 dark:text-white mt-1'>
                Nearest Places From Your Current Location
              </h2>
              <p className='text-xs text-gray-500 dark:text-gray-400 mt-1'>
                Current Position:{' '}
                <span className='font-mono font-semibold text-gray-800 dark:text-gray-200'>
                  {userCoords.lat.toFixed(5)}, {userCoords.lng.toFixed(5)}
                </span>
                {gpsAccuracy !== null && ` • Accuracy: ±${gpsAccuracy}m`}
                {lastUpdated && ` • Updated: ${lastUpdated}`}
              </p>
            </div>

            <div className='flex flex-wrap gap-2'>
              <button
                onClick={() => setLiveTracking((v) => !v)}
                className={`px-4 py-2 rounded-xl text-sm font-semibold transition flex items-center gap-2 ${
                  liveTracking
                    ? 'bg-green-600 text-white hover:bg-green-700'
                    : 'bg-gray-200 dark:bg-gray-800 text-gray-800 dark:text-gray-200'
                }`}
              >
                <Radio className='h-4 w-4' />
                {liveTracking ? 'Live Tracking: ON' : 'Live Tracking: OFF'}
              </button>
              <button
                onClick={() => fetchNearestPlaces(userCoords.lat, userCoords.lng)}
                className='px-4 py-2 rounded-xl text-sm font-semibold bg-blue-600 text-white hover:bg-blue-700 transition flex items-center gap-2'
              >
                <Compass className='h-4 w-4' />
                Refresh Nearest
              </button>
            </div>
          </div>

          {/* Live Map + Nearest Places Grid */}
          <div className='grid lg:grid-cols-2 gap-6'>
            <div className='h-72 rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-700 z-0 relative'>
              <MapContainer center={[userCoords.lat, userCoords.lng]} zoom={8} className='h-full w-full'>
                <RecenterMap lat={userCoords.lat} lng={userCoords.lng} />
                <TileLayer
                  attribution='&copy; OpenStreetMap contributors'
                  url='https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
                />
                <Marker position={[userCoords.lat, userCoords.lng]} icon={userLiveIcon}>
                  <Popup>
                    <strong>Your Live Location</strong>
                  </Popup>
                </Marker>
                {nearestSpots.map(
                  (spot) =>
                    spot.coordinates && (
                      <Marker
                        key={`spot-${spot._id}`}
                        position={[spot.coordinates.lat, spot.coordinates.lng]}
                        icon={placeIcon}
                      >
                        <Popup>
                          <strong>{spot.name}</strong>
                          <br />
                          Tourist Spot • {spot.distanceKm} km away
                        </Popup>
                      </Marker>
                    ),
                )}
                {nearestHotels.map(
                  (hotel) =>
                    hotel.coordinates && (
                      <Marker
                        key={`hotel-${hotel._id}`}
                        position={[hotel.coordinates.lat, hotel.coordinates.lng]}
                        icon={placeIcon}
                      >
                        <Popup>
                          <strong>{hotel.name}</strong>
                          <br />
                          Hotel • {hotel.distanceKm} km away • ₹{hotel.price}
                        </Popup>
                      </Marker>
                    ),
                )}
              </MapContainer>
            </div>

            <div className='space-y-4'>
              <h3 className='font-bold text-gray-900 dark:text-white flex items-center gap-2'>
                <Compass className='h-4 w-4 text-blue-600' />
                Closest Tourist Places & Stays
              </h3>
              {loadingNearest ? (
                <div className='flex items-center gap-2 text-gray-500 py-6'>
                  <Loader2 className='h-5 w-5 animate-spin text-blue-600' />
                  <span>Calculating nearest places...</span>
                </div>
              ) : (
                <div className='space-y-2.5 max-h-60 overflow-y-auto pr-1'>
                  {nearestSpots.map((spot) => (
                    <div
                      key={spot._id}
                      className='flex items-center justify-between p-3 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700'
                    >
                      <div>
                        <p className='font-semibold text-gray-900 dark:text-white text-sm'>{spot.name}</p>
                        <p className='text-xs text-gray-500 dark:text-gray-400'>
                          Tourist Place • {spot.distanceKm} km away
                        </p>
                      </div>
                      <a
                        href={`https://www.google.com/maps/dir/?api=1&origin=${userCoords.lat},${userCoords.lng}&destination=${spot.coordinates?.lat},${spot.coordinates?.lng}`}
                        target='_blank'
                        rel='noreferrer'
                        className='text-xs font-semibold text-blue-600 dark:text-blue-400 flex items-center gap-1 hover:underline'
                      >
                        Directions <ExternalLink className='h-3 w-3' />
                      </a>
                    </div>
                  ))}
                  {nearestHotels.map((hotel) => (
                    <div
                      key={hotel._id}
                      className='flex items-center justify-between p-3 rounded-xl bg-blue-50/60 dark:bg-blue-900/20 border border-blue-100 dark:border-blue-800/40'
                    >
                      <div>
                        <p className='font-semibold text-gray-900 dark:text-white text-sm'>{hotel.name}</p>
                        <p className='text-xs text-gray-500 dark:text-gray-400'>
                          Hotel • {hotel.distanceKm} km away • ₹{hotel.price}/night
                        </p>
                      </div>
                      <a
                        href={`https://www.google.com/maps/dir/?api=1&origin=${userCoords.lat},${userCoords.lng}&destination=${hotel.coordinates?.lat},${hotel.coordinates?.lng}`}
                        target='_blank'
                        rel='noreferrer'
                        className='text-xs font-semibold text-blue-600 dark:text-blue-400 flex items-center gap-1 hover:underline'
                      >
                        Directions <ExternalLink className='h-3 w-3' />
                      </a>
                    </div>
                  ))}
                  {nearestSpots.length === 0 && nearestHotels.length === 0 && (
                    <p className='text-sm text-gray-500'>No nearby places with coordinates found yet.</p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className='grid lg:grid-cols-3 gap-8'>
          {/* Main Content */}
          <div className='lg:col-span-2 space-y-8'>
            {/* About Card */}
            <div className='bg-white dark:bg-gray-900 p-8 rounded-[32px] shadow-sm border border-gray-100 dark:border-gray-800'>
              <h2 className='text-2xl font-bold mb-4 flex items-center gap-2 dark:text-white'>
                <Info className='text-blue-500' /> Overview
              </h2>
              <p className='text-gray-600 dark:text-gray-400 leading-relaxed text-lg'>
                {location.description ||
                  'Explore the breathtaking beauty and unique culture of this incredible destination.'}
              </p>
            </div>

            {/* Tourist Attractions */}
            <section>
              <div className='flex justify-between items-center mb-6'>
                <h2 className='text-2xl font-bold flex items-center gap-3 dark:text-white'>
                  <Camera className='text-blue-500' /> Must-Visit Spots
                </h2>
                <span className='text-sm text-gray-500 bg-gray-100 dark:bg-gray-800 px-3 py-1 rounded-full'>
                  {location.touristSpots.length} Places
                </span>
              </div>

              <div className='grid sm:grid-cols-2 gap-6'>
                {location.touristSpots.map((spot, idx) => (
                  <motion.div
                    whileHover={{ y: -5 }}
                    key={spot._id}
                    className='group relative h-64 rounded-[24px] overflow-hidden shadow-md'
                  >
                    <img
                      src={spot.image || spot.images?.[0] || 'https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=800&q=80'}
                      alt={spot.name}
                      className='w-full h-full object-cover transition duration-500 group-hover:scale-110'
                    />
                    <div className='absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent' />
                    <div className='absolute bottom-5 left-5'>
                      <p className='text-blue-400 text-xs font-bold uppercase mb-1'>
                        Spot {idx + 1}
                      </p>
                      <h3 className='text-white text-xl font-bold'>{spot.name}</h3>
                    </div>
                  </motion.div>
                ))}
              </div>
            </section>
          </div>

          {/* Sidebar */}
          <div className='space-y-6'>
            {/* Clean Stays & Book a Hotel Card -> links to dedicated HotelDetailsPage */}
            {(() => {
              const staysList = location.hotels;
              return (
                <div className='bg-white dark:bg-gray-900 p-6 rounded-[32px] shadow-sm border border-gray-100 dark:border-gray-800 space-y-5'>
                  <div className='flex items-center justify-between'>
                    <h2 className='text-xl font-bold flex items-center gap-2 dark:text-white'>
                      <HotelIcon size={20} className='text-blue-500' /> Stays & Book a Hotel
                    </h2>
                    <button
                      onClick={() => navigate(`/hotel/${id}`)}
                      className='text-blue-600 text-sm font-semibold hover:underline'
                    >
                      View All
                    </button>
                  </div>

                  {staysList.length === 0 ? (
                    <p className='text-sm text-gray-500 dark:text-gray-400'>
                      No stays listed for this location yet.
                    </p>
                  ) : (
                    <div className='space-y-3'>
                      {staysList.slice(0, 3).map((hotel) => (
                        <div
                          key={hotel._id}
                          onClick={() => navigate(`/hotels/${hotel._id}`)}
                          className='cursor-pointer group flex gap-4 p-2.5 rounded-2xl hover:bg-gray-50 dark:hover:bg-gray-800 transition'
                        >
                          <img
                            src={
                              hotel.image ||
                              hotel.images?.[0] ||
                              'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=400&q=80'
                            }
                            alt={hotel.name}
                            className='h-20 w-20 rounded-xl object-cover shadow-sm shrink-0'
                          />
                          <div className='flex-1 min-w-0'>
                            <h4 className='font-bold dark:text-white group-hover:text-blue-600 transition truncate'>
                              {hotel.name}
                            </h4>
                            <div className='flex items-center text-yellow-500 text-sm gap-1 my-1'>
                              <Star className='h-3 w-3 fill-current' />
                              <span className='font-medium'>{hotel.rating || '4.2'}</span>
                            </div>
                            <p className='text-blue-600 dark:text-blue-400 font-bold'>
                              ₹{hotel.price?.toLocaleString('en-IN')}{' '}
                              <span className='text-[10px] text-gray-400 font-normal'>/ night</span>
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {staysList.length > 0 && (
                    <button
                      onClick={() => navigate(`/hotels/${staysList[0]._id}`)}
                      className='w-full py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-sm transition'
                    >
                      Book a Hotel
                    </button>
                  )}
                </div>
              );
            })()}

            {/* Transports Card */}
            <div className='bg-blue-600 p-6 rounded-[32px] text-white shadow-lg shadow-blue-200 dark:shadow-none'>
              <h2 className='text-xl font-bold mb-4 flex items-center gap-2'>
                <Navigation size={20} /> Getting Around
              </h2>

              <div className='space-y-3'>
                {location.transports.map((t) => (
                  <div
                    key={t._id}
                    className='flex justify-between items-center bg-white/10 backdrop-blur-sm p-4 rounded-2xl border border-white/10'
                  >
                    <div>
                      <p className='font-bold'>{t.name}</p>
                      <p className='text-[10px] uppercase opacity-70 tracking-widest'>{t.type}</p>
                    </div>
                    <div className='text-right'>
                      <p className='font-bold'>₹{t.price}</p>
                      <p className='text-[10px] opacity-70'>Avg. Fare</p>
                    </div>
                  </div>
                ))}
              </div>
              <button
                onClick={() => navigate('/transport')}
                className='w-full mt-5 py-3 bg-white text-blue-600 rounded-xl font-bold text-sm hover:bg-blue-50 transition'
              >
                Explore Transport & Road Map
              </button>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
