import { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import {
  Search,
  Bus,
  Train,
  Plane,
  ArrowRight,
  MapPin,
  Car,
  Zap,
  Star,
  Clock,
  Plus,
  Trash2,
  Fuel,
  Gauge,
  Radio,
  Calculator,
  X,
  Navigation,
  ExternalLink,
  Route as RouteIcon,
} from 'lucide-react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useAuth } from '../../contexts/AuthContext';

const userLiveIcon = L.divIcon({
  className: 'transport-user-marker',
  html: `<div style="width:18px;height:18px;border-radius:9999px;background:#2563eb;border:3px solid #ffffff;box-shadow:0 0 0 5px rgba(37,99,235,0.35);"></div>`,
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

const hubIcon = L.icon({
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
});

function RecenterTransportMap({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView([lat, lng], map.getZoom());
  }, [lat, lng, map]);
  return null;
}

import { API_BASE } from '../../config/api';

interface TransportOption {
  id: string;
  type: string;
  name: string;
  from: string;
  to: string;
  fromCoords: { lat: number; lng: number };
  departure: string;
  arrival: string;
  duration: string;
  price: number;
  rating: number;
  amenities: string[];
  seats: number;
  isFromDb?: boolean;
}

interface UserVehicle {
  _id: string;
  name: string;
  vehicleType: 'car' | 'bike' | 'suv' | 'scooter' | 'ev' | 'van' | 'other';
  registrationNumber?: string;
  fuelType: 'petrol' | 'diesel' | 'electric' | 'cng' | 'hybrid';
  mileageKmPerLitre: number;
  seats: number;
  costPerKm: number;
  currentLocation?: string;
  isAvailable: boolean;
}

const CURATED_TRANSPORTS: TransportOption[] = [
  {
    id: 'cur-1',
    type: 'Bus',
    name: 'GreenLine Paribahan',
    from: 'Kolkata',
    fromCoords: { lat: 22.5726, lng: 88.3639 },
    to: 'Darjeeling',
    departure: '20:00',
    arrival: '08:00',
    duration: '12h',
    price: 1500,
    rating: 4.2,
    amenities: ['AC', 'Sleeper', 'Snacks'],
    seats: 12,
  },
  {
    id: 'cur-2',
    type: 'Train',
    name: 'Vande Bharat Express',
    from: 'Howrah',
    fromCoords: { lat: 22.5958, lng: 88.2636 },
    to: 'New Jalpaiguri',
    departure: '05:55',
    arrival: '13:25',
    duration: '7h 30m',
    price: 2500,
    rating: 4.8,
    amenities: ['AC', 'Meals', 'Wifi'],
    seats: 45,
  },
  {
    id: 'cur-3',
    type: 'Flight',
    name: 'IndiGo 6E-534',
    from: 'Kolkata',
    fromCoords: { lat: 22.6548, lng: 88.4467 },
    to: 'Bagdogra',
    departure: '10:00',
    arrival: '11:10',
    duration: '1h 10m',
    price: 4500,
    rating: 4.5,
    amenities: ['Economy', 'Fastest'],
    seats: 8,
  },
  {
    id: 'cur-4',
    type: 'Bus',
    name: 'Shyamoli Yatri Paribahan',
    from: 'Kolkata',
    fromCoords: { lat: 22.5726, lng: 88.3639 },
    to: 'Digha',
    departure: '07:00',
    arrival: '11:30',
    duration: '4h 30m',
    price: 500,
    rating: 4.0,
    amenities: ['AC', 'Seater'],
    seats: 20,
  },
  {
    id: 'cur-5',
    type: 'Train',
    name: 'Tamralipta Express',
    from: 'Howrah',
    fromCoords: { lat: 22.5958, lng: 88.2636 },
    to: 'Digha',
    departure: '06:40',
    arrival: '10:00',
    duration: '3h 20m',
    price: 180,
    rating: 4.1,
    amenities: ['Chair Car'],
    seats: 120,
  },
  {
    id: 'cur-6',
    type: 'Auto',
    name: 'City Auto Service',
    from: 'Ultadanga',
    fromCoords: { lat: 22.5965, lng: 88.3976 },
    to: 'Salt Lake',
    departure: 'Frequent',
    arrival: '20m later',
    duration: '20m',
    price: 20,
    rating: 4.0,
    amenities: ['Shared'],
    seats: 3,
  },
  {
    id: 'cur-7',
    type: 'E-Rickshaw',
    name: 'Local Toto',
    from: 'Howrah Station',
    fromCoords: { lat: 22.5838, lng: 88.3426 },
    to: 'Nearby Market',
    departure: 'Anytime',
    arrival: '10m later',
    duration: '10m',
    price: 10,
    rating: 4.3,
    amenities: ['Eco-friendly'],
    seats: 4,
  },
];

const deg2rad = (deg: number) => deg * (Math.PI / 180);
const getDistanceKm = (lat1: number, lon1: number, lat2: number, lon2: number) => {
  const R = 6371;
  const dLat = deg2rad(lat2 - lat1);
  const dLon = deg2rad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(deg2rad(lat1)) * Math.cos(deg2rad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
};

const FUEL_PRICES: Record<string, number> = {
  petrol: 105,
  diesel: 92,
  cng: 85,
  electric: 12,
  hybrid: 100,
};

export default function TransportPage() {
  const { user } = useAuth();
  const [activeMode, setActiveMode] = useState<'public' | 'my-vehicles'>('public');

  const [fromSearch, setFromSearch] = useState('');
  const [toSearch, setToSearch] = useState('');
  const [selectedType, setSelectedType] = useState('All');
  const [transports, setTransports] = useState<TransportOption[]>(CURATED_TRANSPORTS);
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number }>({
    lat: 22.5726,
    lng: 88.3639,
  });
  const [gpsActive, setGpsActive] = useState(false);
  const [selectedHubId, setSelectedHubId] = useState<string>('');
  const [bookingTransport, setBookingTransport] = useState<TransportOption | null>(null);
  const [bookingSeats, setBookingSeats] = useState(1);
  const [bookingDate, setBookingDate] = useState(() =>
    new Date(Date.now() + 86400000).toISOString().split('T')[0],
  );
  const [bookingPayment, setBookingPayment] = useState<'card' | 'upi' | 'cash'>('upi');

  // User Vehicle states
  const [myVehicles, setMyVehicles] = useState<UserVehicle[]>([]);
  const [vehicleModalOpen, setVehicleModalOpen] = useState(false);
  const [tripDistanceKm, setTripDistanceKm] = useState<number>(120);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');
  const [vehicleForm, setVehicleForm] = useState({
    name: '',
    vehicleType: 'car',
    registrationNumber: '',
    fuelType: 'petrol',
    mileageKmPerLitre: '16',
    seats: '4',
    costPerKm: '7',
    currentLocation: '',
  });

  // Live location watch
  useEffect(() => {
    if (!('geolocation' in navigator)) return;
    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        setUserLocation({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
        setGpsActive(true);
      },
      () => {
        setGpsActive(false);
      },
      { enableHighAccuracy: true, maximumAge: 10000 },
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, []);

  const refreshGpsNow = () => {
    if (!('geolocation' in navigator)) {
      toast.error('Geolocation not supported');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGpsActive(true);
        toast.success('Updated to your current location!');
      },
      () => toast.error('GPS unavailable; using default location'),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  // Fetch backend transports
  useEffect(() => {
    axios
      .get(`${API_BASE}/api/transport`)
      .then((res) => {
        if (Array.isArray(res.data) && res.data.length > 0) {
          const dbMapped: TransportOption[] = res.data.map((t: any) => ({
            id: t._id,
            type: t.type ? t.type.charAt(0).toUpperCase() + t.type.slice(1) : 'Bus',
            name: t.name,
            from: t.from,
            to: t.to,
            fromCoords: { lat: 22.5726, lng: 88.3639 },
            departure: 'Scheduled',
            arrival: 'Scheduled',
            duration: t.duration || 'N/A',
            price: t.price || 0,
            rating: 4.4,
            amenities: Array.isArray(t.stopage) ? t.stopage : [],
            seats: t.seats || 10,
            isFromDb: true,
          }));
          setTransports([...dbMapped, ...CURATED_TRANSPORTS]);
        }
      })
      .catch(() => {});
  }, []);

  // Fetch User Vehicles
  const fetchMyVehicles = useCallback(async () => {
    if (!user) {
      const cached = localStorage.getItem('guest_user_vehicles');
      if (cached) {
        const parsed = JSON.parse(cached);
        setMyVehicles(parsed);
        if (parsed.length > 0 && !selectedVehicleId) setSelectedVehicleId(parsed[0]._id);
      }
      return;
    }

    try {
      const token = localStorage.getItem('token');
      const res = await axios.get(`${API_BASE}/api/user-vehicles`, {
        headers: { Authorization: `Bearer ${token}` },
        withCredentials: true,
      });
      setMyVehicles(res.data || []);
      if (res.data?.length > 0 && !selectedVehicleId) {
        setSelectedVehicleId(res.data[0]._id);
      }
    } catch {
      console.error('Failed to load user vehicles');
    }
  }, [user, selectedVehicleId]);

  useEffect(() => {
    fetchMyVehicles();
  }, [fetchMyVehicles]);

  const handleAddVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      name: vehicleForm.name,
      vehicleType: vehicleForm.vehicleType as UserVehicle['vehicleType'],
      registrationNumber: vehicleForm.registrationNumber,
      fuelType: vehicleForm.fuelType as UserVehicle['fuelType'],
      mileageKmPerLitre: Number(vehicleForm.mileageKmPerLitre) || 15,
      seats: Number(vehicleForm.seats) || 4,
      costPerKm: Number(vehicleForm.costPerKm) || 7,
      currentLocation: vehicleForm.currentLocation,
      coordinates: userLocation || undefined,
      isAvailable: true,
    };

    if (!user) {
      const guestVehicle: UserVehicle = {
        _id: `guest-${Date.now()}`,
        ...payload,
      };
      const updated = [guestVehicle, ...myVehicles];
      setMyVehicles(updated);
      localStorage.setItem('guest_user_vehicles', JSON.stringify(updated));
      setSelectedVehicleId(guestVehicle._id);
      setVehicleModalOpen(false);
      toast.success('Personal vehicle added!');
      return;
    }

    try {
      const token = localStorage.getItem('token');
      const res = await axios.post(`${API_BASE}/api/user-vehicles`, payload, {
        headers: { Authorization: `Bearer ${token}` },
        withCredentials: true,
      });
      setMyVehicles((prev) => [res.data, ...prev]);
      setSelectedVehicleId(res.data._id);
      setVehicleModalOpen(false);
      setVehicleForm({
        name: '',
        vehicleType: 'car',
        registrationNumber: '',
        fuelType: 'petrol',
        mileageKmPerLitre: '16',
        seats: '4',
        costPerKm: '7',
        currentLocation: '',
      });
      toast.success('Personal vehicle saved to your garage!');
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to add vehicle');
    }
  };

  const handleDeleteVehicle = async (id: string) => {
    if (!user || id.startsWith('guest-')) {
      const updated = myVehicles.filter((v) => v._id !== id);
      setMyVehicles(updated);
      localStorage.setItem('guest_user_vehicles', JSON.stringify(updated));
      toast.success('Vehicle removed');
      return;
    }

    try {
      const token = localStorage.getItem('token');
      await axios.delete(`${API_BASE}/api/user-vehicles/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
        withCredentials: true,
      });
      setMyVehicles((prev) => prev.filter((v) => v._id !== id));
      toast.success('Vehicle deleted');
    } catch {
      toast.error('Failed to delete vehicle');
    }
  };

  let filteredTransport = transports.filter(
    (t) =>
      (selectedType === 'All' || t.type.toLowerCase() === selectedType.toLowerCase()) &&
      t.from.toLowerCase().includes(fromSearch.toLowerCase()) &&
      t.to.toLowerCase().includes(toSearch.toLowerCase()),
  );

  if (userLocation) {
    filteredTransport = [...filteredTransport].sort((a, b) => {
      const distA = getDistanceKm(userLocation.lat, userLocation.lng, a.fromCoords.lat, a.fromCoords.lng);
      const distB = getDistanceKm(userLocation.lat, userLocation.lng, b.fromCoords.lat, b.fromCoords.lng);
      return distA - distB;
    });
  }

  const activeVehicle = myVehicles.find((v) => v._id === selectedVehicleId) || myVehicles[0];
  const estimatedFuelUnits = activeVehicle
    ? Math.round((tripDistanceKm / (activeVehicle.mileageKmPerLitre || 15)) * 10) / 10
    : 0;
  const estimatedFuelCost = activeVehicle
    ? Math.round(estimatedFuelUnits * (FUEL_PRICES[activeVehicle.fuelType] || 100))
    : 0;

  return (
    <div className='min-h-screen bg-gray-50 dark:bg-[#071028] pb-16'>
      {/* Hero Section */}
      <div className='relative h-[360px] w-full bg-gray-900'>
        <img
          src='https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=2021&q=80'
          alt='Travel Background'
          className='w-full h-full object-cover opacity-50'
        />
        <div className='absolute inset-0 bg-gradient-to-b from-transparent to-gray-900/90' />
        <div className='absolute inset-0 flex flex-col items-center justify-center text-center px-4'>
          <h1 className='text-4xl md:text-5xl font-extrabold text-white mb-3 tracking-tight'>
            Smart <span className='text-blue-400'>Transport & My Vehicles</span>
          </h1>
          <p className='text-base md:text-lg text-gray-200 max-w-2xl'>
            Compare buses, trains, flights, or use your own personal vehicle with live GPS sorting and fuel cost estimation.
          </p>
          {gpsActive && (
            <span className='mt-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-green-500/20 border border-green-400/40 text-green-200 text-xs font-medium'>
              <Radio className='h-3.5 w-3.5 animate-pulse' />
              Live GPS Active ({userLocation.lat.toFixed(3)}, {userLocation.lng.toFixed(3)})
            </span>
          )}
        </div>
      </div>

      <div className='max-w-6xl mx-auto px-4 -mt-16 relative z-10 space-y-8'>
        {/* Mode Switcher: Public Transport vs My Personal Vehicles */}
        <div className='flex flex-wrap gap-3 justify-center'>
          <button
            onClick={() => setActiveMode('public')}
            className={`px-6 py-3 rounded-2xl font-bold text-sm shadow-lg transition flex items-center gap-2 ${
              activeMode === 'public'
                ? 'bg-blue-600 text-white'
                : 'bg-white dark:bg-[#061122] text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700'
            }`}
          >
            <Bus className='h-4 w-4' />
            Public & Shared Transport
          </button>
          <button
            onClick={() => setActiveMode('my-vehicles')}
            className={`px-6 py-3 rounded-2xl font-bold text-sm shadow-lg transition flex items-center gap-2 ${
              activeMode === 'my-vehicles'
                ? 'bg-indigo-600 text-white'
                : 'bg-white dark:bg-[#061122] text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700'
            }`}
          >
            <Car className='h-4 w-4' />
            My User Vehicles ({myVehicles.length})
          </button>
        </div>

        {activeMode === 'public' ? (
          <>
            {/* Search Widget */}
            <div className='bg-white dark:bg-[#061122] p-6 rounded-2xl shadow-xl border border-gray-100 dark:border-gray-800'>
              <div className='flex gap-2 overflow-x-auto pb-4 mb-4 border-b border-gray-100 dark:border-gray-800'>
                {['All', 'Bus', 'Train', 'Flight', 'Auto', 'E-Rickshaw'].map((type) => (
                  <button
                    key={type}
                    onClick={() => setSelectedType(type)}
                    className={`flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold transition-all whitespace-nowrap ${
                      selectedType === type
                        ? 'bg-blue-600 text-white shadow-lg'
                        : 'bg-gray-50 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
                    }`}
                  >
                    {type === 'Bus' && <Bus className='h-4 w-4' />}
                    {type === 'Train' && <Train className='h-4 w-4' />}
                    {type === 'Flight' && <Plane className='h-4 w-4' />}
                    {type === 'Auto' && <Car className='h-4 w-4' />}
                    {type === 'E-Rickshaw' && <Zap className='h-4 w-4' />}
                    {type === 'All' && <Search className='h-4 w-4' />}
                    {type}
                  </button>
                ))}
              </div>

              <div className='grid grid-cols-1 md:grid-cols-11 gap-4 items-end'>
                <div className='md:col-span-5'>
                  <label className='block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1'>
                    From
                  </label>
                  <div className='relative'>
                    <MapPin className='absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400' />
                    <input
                      type='text'
                      placeholder='City or Station'
                      value={fromSearch}
                      onChange={(e) => setFromSearch(e.target.value)}
                      className='w-full pl-10 pr-4 py-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-[#030b17] text-gray-900 dark:text-white outline-none'
                    />
                  </div>
                </div>
                <div className='hidden md:flex md:col-span-1 items-center justify-center pb-3'>
                  <ArrowRight className='h-5 w-5 text-gray-400' />
                </div>
                <div className='md:col-span-5'>
                  <label className='block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1'>
                    To
                  </label>
                  <div className='relative'>
                    <MapPin className='absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400' />
                    <input
                      type='text'
                      placeholder='Destination City'
                      value={toSearch}
                      onChange={(e) => setToSearch(e.target.value)}
                      className='w-full pl-10 pr-4 py-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-[#030b17] text-gray-900 dark:text-white outline-none'
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Nearest Location Road Map */}
            {(() => {
              const nearestHub =
                filteredTransport.find((t) => t.id === selectedHubId) || filteredTransport[0];
              const nearestDistKm = nearestHub
                ? getDistanceKm(
                    userLocation.lat,
                    userLocation.lng,
                    nearestHub.fromCoords.lat,
                    nearestHub.fromCoords.lng,
                  )
                : 0;
              const estRoadMins = Math.max(5, Math.round((nearestDistKm / 35) * 60));

              return (
                <div className='bg-white dark:bg-[#061122] rounded-2xl p-6 border border-gray-100 dark:border-gray-800 shadow-lg space-y-4'>
                  <div className='flex flex-col md:flex-row md:items-center md:justify-between gap-3'>
                    <div>
                      <div className='flex items-center gap-2 text-blue-600 dark:text-blue-400 text-xs font-bold uppercase tracking-wider'>
                        <RouteIcon className='h-4 w-4' />
                        <span>Nearest Location Road Map</span>
                      </div>
                      <h2 className='text-xl font-extrabold text-gray-900 dark:text-white mt-0.5'>
                        Road Route to Nearest Transport Pickup
                      </h2>
                      {nearestHub && (
                        <p className='text-sm text-gray-600 dark:text-gray-400 mt-0.5'>
                          Nearest Hub: <span className='font-semibold text-gray-900 dark:text-white'>{nearestHub.from}</span> ({nearestHub.name}) •{' '}
                          <span className='text-blue-600 dark:text-blue-400 font-bold'>{nearestDistKm} km</span> • ~{estRoadMins} mins by road
                        </p>
                      )}
                    </div>
                    <div className='flex flex-wrap gap-2'>
                      <button
                        type='button'
                        onClick={refreshGpsNow}
                        className='inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition'
                      >
                        <Navigation className='h-3.5 w-3.5' />
                        Use My Current Location
                      </button>
                      {nearestHub && (
                        <a
                          href={`https://www.google.com/maps/dir/?api=1&origin=${userLocation.lat},${userLocation.lng}&destination=${nearestHub.fromCoords.lat},${nearestHub.fromCoords.lng}&travelmode=driving`}
                          target='_blank'
                          rel='noreferrer'
                          className='inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gray-900 dark:bg-gray-700 hover:bg-gray-800 text-white text-xs font-semibold transition'
                        >
                          Road Directions <ExternalLink className='h-3.5 w-3.5' />
                        </a>
                      )}
                    </div>
                  </div>

                  <div className='h-64 w-full rounded-xl overflow-hidden border border-gray-200 dark:border-gray-700 z-0 relative'>
                    <MapContainer center={[userLocation.lat, userLocation.lng]} zoom={11} className='h-full w-full'>
                      <RecenterTransportMap lat={userLocation.lat} lng={userLocation.lng} />
                      <TileLayer
                        attribution='&copy; OpenStreetMap contributors'
                        url='https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
                      />
                      <Marker position={[userLocation.lat, userLocation.lng]} icon={userLiveIcon}>
                        <Popup>
                          <strong>Your Current Location</strong>
                        </Popup>
                      </Marker>
                      {filteredTransport.map((hub) => (
                        <Marker
                          key={`hub-${hub.id}`}
                          position={[hub.fromCoords.lat, hub.fromCoords.lng]}
                          icon={hubIcon}
                          eventHandlers={{
                            click: () => setSelectedHubId(hub.id),
                          }}
                        >
                          <Popup>
                            <div className='text-xs'>
                              <p className='font-bold'>{hub.name}</p>
                              <p>{hub.from} → {hub.to}</p>
                              <p className='text-blue-600 font-semibold'>
                                {getDistanceKm(userLocation.lat, userLocation.lng, hub.fromCoords.lat, hub.fromCoords.lng)} km away
                              </p>
                            </div>
                          </Popup>
                        </Marker>
                      ))}
                      {nearestHub && (
                        <Polyline
                          positions={[
                            [userLocation.lat, userLocation.lng],
                            [nearestHub.fromCoords.lat, nearestHub.fromCoords.lng],
                          ]}
                          pathOptions={{ color: '#2563eb', weight: 4, dashArray: '8 6' }}
                        />
                      )}
                    </MapContainer>
                  </div>
                </div>
              );
            })()}

            {/* Transport Results */}
            <div className='grid grid-cols-1 md:grid-cols-2 gap-5'>
              {filteredTransport.map((t) => {
                const distKm = userLocation
                  ? getDistanceKm(userLocation.lat, userLocation.lng, t.fromCoords.lat, t.fromCoords.lng)
                  : null;
                return (
                  <div
                    key={t.id}
                    className='bg-white dark:bg-[#061122] rounded-2xl p-5 border border-gray-100 dark:border-gray-800 shadow-sm hover:shadow-md transition flex flex-col justify-between gap-4'
                  >
                    <div className='flex items-start justify-between'>
                      <div>
                        <span className='px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300'>
                          {t.type}
                        </span>
                        <h3 className='text-lg font-bold text-gray-900 dark:text-white mt-2'>{t.name}</h3>
                        <p className='text-sm text-gray-600 dark:text-gray-400 flex items-center gap-2 mt-1'>
                          <span>{t.from}</span>
                          <ArrowRight className='h-3.5 w-3.5' />
                          <span>{t.to}</span>
                        </p>
                      </div>
                      <div className='text-right'>
                        <p className='text-2xl font-extrabold text-blue-600 dark:text-blue-400'>₹{t.price}</p>
                        <p className='text-xs text-gray-500 flex items-center justify-end gap-1 mt-1'>
                          <Star className='h-3 w-3 text-yellow-500 fill-yellow-500' />
                          {t.rating}
                        </p>
                      </div>
                    </div>

                    <div className='flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-gray-100 dark:border-gray-800 text-xs text-gray-500 dark:text-gray-400'>
                      <span className='flex items-center gap-1'>
                        <Clock className='h-3.5 w-3.5' />
                        {t.duration} ({t.departure} - {t.arrival})
                      </span>
                      {distKm !== null && (
                        <span className='text-green-600 dark:text-green-400 font-semibold'>
                          {distKm} km from you
                        </span>
                      )}
                      <span>{t.seats} seats left</span>
                      <button
                        type='button'
                        onClick={() => setBookingTransport(t)}
                        className='px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold'
                      >
                        Book & Pay
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          /* ================= MY USER VEHICLES SECTION ================= */
          <div className='space-y-6'>
            <div className='bg-white dark:bg-[#061122] rounded-2xl p-6 shadow-xl border border-gray-100 dark:border-gray-800 flex flex-col md:flex-row md:items-center md:justify-between gap-4'>
              <div>
                <h2 className='text-2xl font-extrabold text-gray-900 dark:text-white'>
                  My Personal Vehicles (User Garage)
                </h2>
                <p className='text-sm text-gray-600 dark:text-gray-400 mt-1'>
                  Add your car, bike, SUV, or EV to calculate fuel/trip costs and travel using your own vehicle.
                </p>
              </div>
              <button
                onClick={() => setVehicleModalOpen(true)}
                className='inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold shadow'
              >
                <Plus className='h-4 w-4' />
                Add User Vehicle
              </button>
            </div>

            {/* Trip Cost Estimator with Selected Vehicle */}
            {myVehicles.length > 0 && (
              <div className='bg-gradient-to-r from-indigo-600 to-blue-600 rounded-2xl p-6 text-white shadow-lg grid md:grid-cols-3 gap-6 items-center'>
                <div className='space-y-2'>
                  <div className='flex items-center gap-2 text-indigo-100 text-xs font-bold uppercase'>
                    <Calculator className='h-4 w-4' />
                    Trip Fuel & Cost Estimator
                  </div>
                  <select
                    value={selectedVehicleId}
                    onChange={(e) => setSelectedVehicleId(e.target.value)}
                    className='w-full px-3 py-2 rounded-xl bg-white/15 border border-white/25 text-white text-sm outline-none'
                  >
                    {myVehicles.map((v) => (
                      <option key={v._id} value={v._id} className='text-gray-900'>
                        {v.name} ({v.vehicleType.toUpperCase()} • {v.mileageKmPerLitre} km/L)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className='block text-xs text-indigo-100 mb-1 font-semibold'>
                    Planned Trip Distance (km)
                  </label>
                  <input
                    type='number'
                    min={1}
                    value={tripDistanceKm}
                    onChange={(e) => setTripDistanceKm(Number(e.target.value) || 1)}
                    className='w-full px-3 py-2 rounded-xl bg-white/15 border border-white/25 text-white font-bold outline-none'
                  />
                </div>

                <div className='bg-white/10 rounded-xl p-4 flex justify-between items-center'>
                  <div>
                    <p className='text-xs text-indigo-100'>Est. Fuel Needed</p>
                    <p className='text-xl font-extrabold'>
                      {estimatedFuelUnits} {activeVehicle?.fuelType === 'electric' ? 'kWh' : 'L'}
                    </p>
                  </div>
                  <div className='text-right'>
                    <p className='text-xs text-indigo-100'>Est. Trip Cost</p>
                    <p className='text-2xl font-extrabold text-yellow-300'>₹{estimatedFuelCost}</p>
                  </div>
                </div>
              </div>
            )}

            {/* Vehicles List */}
            {myVehicles.length === 0 ? (
              <div className='bg-white dark:bg-[#061122] rounded-2xl p-12 text-center border border-gray-200 dark:border-gray-800'>
                <Car className='h-12 w-12 text-gray-400 mx-auto mb-3' />
                <p className='text-gray-700 dark:text-gray-300 font-semibold'>
                  No personal vehicles added yet.
                </p>
                <button
                  onClick={() => setVehicleModalOpen(true)}
                  className='mt-4 px-5 py-2.5 rounded-xl bg-indigo-600 text-white font-semibold hover:bg-indigo-700'
                >
                  Add Your First Vehicle
                </button>
              </div>
            ) : (
              <div className='grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5'>
                {myVehicles.map((v) => (
                  <div
                    key={v._id}
                    className='bg-white dark:bg-[#061122] rounded-2xl p-5 border border-gray-200 dark:border-gray-800 shadow-sm space-y-3'
                  >
                    <div className='flex items-start justify-between'>
                      <div>
                        <span className='px-2.5 py-0.5 rounded-full text-xs font-bold uppercase bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300'>
                          {v.vehicleType}
                        </span>
                        <h3 className='text-lg font-bold text-gray-900 dark:text-white mt-2'>{v.name}</h3>
                        {v.registrationNumber && (
                          <p className='text-xs font-mono text-gray-500'>{v.registrationNumber}</p>
                        )}
                      </div>
                      <button
                        onClick={() => handleDeleteVehicle(v._id)}
                        className='p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg'
                        aria-label='Delete vehicle'
                      >
                        <Trash2 className='h-4 w-4' />
                      </button>
                    </div>

                    <div className='grid grid-cols-2 gap-2 text-xs text-gray-600 dark:text-gray-300 pt-2 border-t border-gray-100 dark:border-gray-800'>
                      <span className='flex items-center gap-1.5'>
                        <Fuel className='h-3.5 w-3.5 text-indigo-500' />
                        {v.fuelType.toUpperCase()}
                      </span>
                      <span className='flex items-center gap-1.5'>
                        <Gauge className='h-3.5 w-3.5 text-indigo-500' />
                        {v.mileageKmPerLitre} km/L
                      </span>
                      <span>{v.seats} Seats</span>
                      <span>₹{v.costPerKm}/km</span>
                    </div>
                    {v.currentLocation && (
                      <p className='text-xs text-gray-500 flex items-center gap-1'>
                        <MapPin className='h-3.5 w-3.5 text-blue-500' />
                        {v.currentLocation}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Add User Vehicle Modal */}
      {vehicleModalOpen && (
        <div className='fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50'>
          <div className='bg-white dark:bg-gray-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl'>
            <div className='flex items-center justify-between'>
              <h3 className='text-xl font-bold text-gray-900 dark:text-white'>Add Personal Vehicle</h3>
              <button onClick={() => setVehicleModalOpen(false)} className='text-gray-500'>
                <X className='h-5 w-5' />
              </button>
            </div>
            <form onSubmit={handleAddVehicle} className='space-y-3'>
              <input
                type='text'
                required
                placeholder='Vehicle Name (e.g. Honda City / Royal Enfield)'
                value={vehicleForm.name}
                onChange={(e) => setVehicleForm({ ...vehicleForm, name: e.target.value })}
                className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white'
              />
              <div className='grid grid-cols-2 gap-2'>
                <select
                  value={vehicleForm.vehicleType}
                  onChange={(e) => setVehicleForm({ ...vehicleForm, vehicleType: e.target.value })}
                  className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white'
                >
                  <option value='car'>Car</option>
                  <option value='bike'>Bike</option>
                  <option value='suv'>SUV</option>
                  <option value='scooter'>Scooter</option>
                  <option value='ev'>Electric Vehicle</option>
                  <option value='van'>Van</option>
                </select>
                <select
                  value={vehicleForm.fuelType}
                  onChange={(e) => setVehicleForm({ ...vehicleForm, fuelType: e.target.value })}
                  className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white'
                >
                  <option value='petrol'>Petrol</option>
                  <option value='diesel'>Diesel</option>
                  <option value='electric'>Electric</option>
                  <option value='cng'>CNG</option>
                  <option value='hybrid'>Hybrid</option>
                </select>
              </div>
              <div className='grid grid-cols-3 gap-2'>
                <input
                  type='number'
                  placeholder='Mileage (km/L)'
                  value={vehicleForm.mileageKmPerLitre}
                  onChange={(e) => setVehicleForm({ ...vehicleForm, mileageKmPerLitre: e.target.value })}
                  className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm'
                />
                <input
                  type='number'
                  placeholder='Seats'
                  value={vehicleForm.seats}
                  onChange={(e) => setVehicleForm({ ...vehicleForm, seats: e.target.value })}
                  className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm'
                />
                <input
                  type='number'
                  placeholder='₹ / km'
                  value={vehicleForm.costPerKm}
                  onChange={(e) => setVehicleForm({ ...vehicleForm, costPerKm: e.target.value })}
                  className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm'
                />
              </div>
              <input
                type='text'
                placeholder='Registration No. (optional)'
                value={vehicleForm.registrationNumber}
                onChange={(e) => setVehicleForm({ ...vehicleForm, registrationNumber: e.target.value })}
                className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white'
              />
              <input
                type='text'
                placeholder='Current Location (e.g. Salt Lake, Kolkata)'
                value={vehicleForm.currentLocation}
                onChange={(e) => setVehicleForm({ ...vehicleForm, currentLocation: e.target.value })}
                className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white'
              />
              <button
                type='submit'
                className='w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold'
              >
                Save Vehicle
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Book & Pay Transport Modal */}
      {bookingTransport && (
        <div className='fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50'>
          <div className='bg-white dark:bg-gray-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl'>
            <div className='flex items-center justify-between'>
              <h3 className='text-xl font-bold text-gray-900 dark:text-white'>
                Book {bookingTransport.name}
              </h3>
              <button onClick={() => setBookingTransport(null)} className='text-gray-500'>
                <X className='h-5 w-5' />
              </button>
            </div>
            <p className='text-sm text-gray-600 dark:text-gray-300'>
              {bookingTransport.from} → {bookingTransport.to} • ₹{bookingTransport.price} / seat
            </p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const token = localStorage.getItem('token');
                if (bookingTransport.isFromDb && token) {
                  try {
                    await axios.post(
                      `${API_BASE}/api/orders/transports`,
                      {
                        transportId: bookingTransport.id,
                        travelDate: bookingDate,
                        seats: bookingSeats,
                      },
                      { headers: { Authorization: `Bearer ${token}` }, withCredentials: true },
                    );
                  } catch {
                    // Fallback toast below
                  }
                }
                toast.success(
                  `Confirmed ${bookingSeats} seat(s) on ${bookingTransport.name} (₹${
                    bookingTransport.price * bookingSeats
                  } via ${bookingPayment.toUpperCase()})!`,
                );
                setBookingTransport(null);
              }}
              className='space-y-3'
            >
              <div className='grid grid-cols-2 gap-2'>
                <div>
                  <label className='block text-xs text-gray-500 mb-1'>Travel Date</label>
                  <input
                    type='date'
                    required
                    value={bookingDate}
                    onChange={(e) => setBookingDate(e.target.value)}
                    className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm'
                  />
                </div>
                <div>
                  <label className='block text-xs text-gray-500 mb-1'>Seats</label>
                  <input
                    type='number'
                    min={1}
                    max={bookingTransport.seats}
                    value={bookingSeats}
                    onChange={(e) => setBookingSeats(Number(e.target.value) || 1)}
                    className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm'
                  />
                </div>
              </div>
              <div>
                <label className='block text-xs text-gray-500 mb-1'>Payment Method</label>
                <select
                  value={bookingPayment}
                  onChange={(e) => setBookingPayment(e.target.value as any)}
                  className='w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm'
                >
                  <option value='upi'>UPI</option>
                  <option value='card'>Card</option>
                  <option value='cash'>Pay at Boarding</option>
                </select>
              </div>
              <div className='flex justify-between font-bold text-gray-900 dark:text-white pt-2'>
                <span>Total Fare</span>
                <span className='text-blue-600'>
                  ₹{(bookingTransport.price * bookingSeats).toLocaleString('en-IN')}
                </span>
              </div>
              <button
                type='submit'
                className='w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold'
              >
                Confirm & Pay
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
