import { useState, useEffect } from 'react';
import type { FormEvent } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Search, MapPin, Star, Loader2, Compass } from 'lucide-react';
import axios from 'axios';
import toast from 'react-hot-toast';

import { API_BASE } from '../../config/api';

interface HotelSummary {
  _id: string;
  name: string;
  image?: string;
  rating?: number | string;
  location?: string;
  description?: string;
  price?: number;
}

export default function HotelsPage() {
  const { id: locationId } = useParams();
  const [hotels, setHotels] = useState<HotelSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [priceRange, setPriceRange] = useState(10000);

  // Function to fetch hotels (can fetch all, by location ID, or by location name)
  const fetchHotels = async (location = '', useLocationId = false) => {
    try {
      setLoading(true);
      const token = localStorage.getItem('token');

      let url = `${API_BASE}/api/hotels`;

      if (useLocationId && location) {
        // Fetch hotels by location ID
        url = `${API_BASE}/api/hotels/location/${location}`;
      } else if (location) {
        // Fetch hotels by location name
        url = `${API_BASE}/api/hotels/location/${encodeURIComponent(location)}`;
      }

      const response = await axios.get<HotelSummary[] | { hotels?: HotelSummary[] }>(url, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        withCredentials: true,
      });

      // Ensure response.data is an array
      const hotelData = Array.isArray(response.data) ? response.data : response.data.hotels || [];

      setHotels(hotelData);
      if (location && hotelData.length > 0) {
        toast.success(`Found ${hotelData.length} hotels`);
      } else if (location && hotelData.length === 0) {
        toast('No hotels found for this location');
      }
    } catch (error) {
      console.error('Error fetching hotels:', error);
      setHotels([]); // Reset to empty array on error
      toast.error(axios.isAxiosError<{ message?: string }>(error)
        ? error.response?.data?.message || 'Failed to fetch hotels'
        : 'Failed to fetch hotels');
    } finally {
      setLoading(false);
    }
  };

  // Fetch hotels based on location ID if available
  useEffect(() => {
    if (locationId) {
      fetchHotels(locationId, true);
    } else {
      fetchHotels();
    }
  }, [locationId]);

  // Trigger search when button is clicked or "Enter" is pressed
  const handleSearchSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!searchTerm.trim()) {
      fetchHotels();
      return;
    }
    fetchHotels(searchTerm);
  };

  // Price filtering remains client-side for immediate UI feedback
  const displayedHotels = Array.isArray(hotels)
    ? hotels.filter((hotel) => typeof hotel.price === 'number' && hotel.price <= priceRange)
    : [];

  return (
    <div className='min-h-screen bg-[#f6f7f5] dark:bg-gray-950 pb-12'>
      {/* Hero Section */}
      <div className='relative mb-8 overflow-hidden bg-[#123c3a] py-10 dark:bg-[#102b2a] sm:py-16'>
        <div className='absolute inset-0 overflow-hidden opacity-30'>
          <img
            src='https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1920&q=80'
            alt='A welcoming hotel in a scenic destination'
            className='w-full h-full object-cover'
          />
        </div>
        <div className='absolute inset-0 bg-gradient-to-r from-[#102c2b]/95 via-[#123c3a]/75 to-[#123c3a]/35' />
        <div className='relative max-w-7xl mx-auto px-4 text-left'>
          <span className='text-xs font-bold uppercase tracking-[.2em] text-emerald-200'>Stay somewhere memorable</span>
          <h1 className='mt-2 mb-3 text-3xl font-extrabold tracking-tight text-white sm:text-4xl md:text-5xl'>
            Find your perfect <span className='text-emerald-200'>stay.</span>
          </h1>
          <p className='mb-6 max-w-xl text-sm text-white/80 sm:text-base'>Discover welcoming places to rest, recharge, and make the most of your trip.</p>

          {/* Search Bar with Submit Handler */}
          <form
            onSubmit={handleSearchSubmit}
            className='flex max-w-3xl items-center rounded-2xl border border-white/70 bg-white p-1.5 shadow-xl dark:border-gray-700 dark:bg-gray-900 sm:rounded-full'
          >
            <div className='pl-4 text-gray-400 dark:text-gray-500'>
              <Search className='h-5 w-5' aria-hidden='true' />
            </div>
            <input
              type='text'
              placeholder='Where do you want to go? (e.g. Darjeeling)'
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              aria-label='Search hotels by destination'
              className='min-h-11 min-w-0 w-full rounded-full bg-transparent px-3 py-3 text-sm text-gray-900 placeholder-gray-500 focus:outline-none dark:text-white dark:placeholder-gray-400 sm:px-4 sm:text-base'
            />
            <button
              type='submit'
              className='mr-1 min-h-11 rounded-xl bg-[#14766f] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#105f59] sm:rounded-full sm:px-6'
            >
              Search
            </button>
          </form>

          <div className='mt-6'>
            <Link
              to='/nearest-hotels'
            className='inline-flex min-h-11 items-center gap-2 rounded-full border border-white/30 bg-white/10 px-5 py-2.5 text-sm font-semibold text-white backdrop-blur hover:bg-white/20 transition'
            >
              <Compass className='h-5 w-5' />
              Find Nearest Hotels From Current Location
            </Link>
          </div>
        </div>
      </div>

      <div className='max-w-7xl mx-auto px-4'>
        {/* Filters and Header */}
        <div className='mb-5 flex flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-center'>
          <div className='flex w-full flex-wrap items-center gap-3 rounded-2xl border border-gray-200 bg-white px-4 py-3 shadow-sm dark:border-gray-800 dark:bg-gray-900 sm:w-auto sm:gap-4'>
            <span className='text-sm text-gray-600 dark:text-gray-400 font-medium'>
              Max Price:{' '}
              <span className='text-teal-700 dark:text-teal-400 font-bold'>
                ₹{priceRange.toLocaleString('en-IN')}
              </span>
            </span>
            <input
              type='range'
              min='1000'
              max='50000'
              step='1000'
              value={priceRange}
              onChange={(e) => setPriceRange(Number(e.target.value))}
              aria-label='Maximum hotel price'
              className='w-full accent-teal-700 sm:w-48'
            />
          </div>
          <div className='text-sm text-gray-600 dark:text-gray-400'>
            {loading
              ? 'Loading hotels...'
              : `Found ${displayedHotels.length} hotel${displayedHotels.length !== 1 ? 's' : ''}`}
          </div>
        </div>

        {/* Hotel Grid */}
        {loading ? (
          <div className='flex justify-center py-20'>
            <Loader2 className='animate-spin h-12 w-12 text-blue-600 dark:text-blue-400' />
          </div>
        ) : displayedHotels.length === 0 ? (
          <div className='rounded-3xl border border-gray-200 bg-white px-5 py-16 text-center dark:border-gray-800 dark:bg-gray-900'>
            <p className='text-gray-600 dark:text-gray-400 text-lg mb-4'>No hotels found</p>
            <button
              onClick={() => {
                setSearchTerm('');
                fetchHotels();
              }}
              className='px-6 py-2 bg-blue-600 dark:bg-blue-700 text-white rounded-lg hover:bg-blue-700 dark:hover:bg-blue-800 transition-colors'
            >
              View All Hotels
            </button>
          </div>
        ) : (
          <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-3 sm:gap-6'>
            {displayedHotels.map((hotel) => (
              <div
                key={hotel._id}
                className='group flex h-full flex-col overflow-hidden rounded-3xl border border-gray-100 bg-white shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl dark:border-gray-800 dark:bg-gray-900'
              >
                <div className='relative aspect-[4/3] overflow-hidden bg-gray-200 dark:bg-gray-800 sm:aspect-[5/4]'>
                  <img
                    src={hotel.image || 'https://via.placeholder.com/400x300?text=No+Image'}
                    alt={hotel.name}
                    loading='lazy'
                    className='h-full w-full object-cover transition-transform duration-500 group-hover:scale-105'
                  />
                  <div className='absolute right-3 top-3 flex items-center gap-1 rounded-full bg-white/95 px-3 py-1.5 text-xs font-bold shadow-lg backdrop-blur dark:bg-gray-950/90 sm:right-4 sm:top-4 sm:text-sm'>
                    <Star className='h-4 w-4 text-yellow-500 fill-current' />
                    <span className='text-gray-900 dark:text-white'>{hotel.rating || 'New'}</span>
                  </div>
                </div>

                <div className='flex flex-grow flex-col p-4 sm:p-5'>
                  <h3 className='mb-1 text-lg font-bold leading-snug text-gray-900 dark:text-white sm:text-xl'>
                    {hotel.name}
                  </h3>
                  <div className='mb-3 flex items-center gap-1.5 text-xs text-gray-600 dark:text-gray-400 sm:text-sm'>
                    <MapPin className='h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400' /> {hotel.location || 'Location not specified'}
                  </div>

                  <p className='mb-4 text-sm leading-relaxed text-gray-600 dark:text-gray-400 line-clamp-2'>
                    {hotel.description || 'No description available'}
                  </p>

                  <div className='mt-auto flex flex-wrap items-end justify-between gap-3 border-t border-gray-100 pt-4 dark:border-gray-800'>
                    <div>
                        <p className='mb-1 text-xs text-gray-500 dark:text-gray-400'>
                        Price per night
                      </p>
                      <span className='text-xl font-bold text-teal-700 dark:text-teal-400 sm:text-2xl'>
                        ₹{hotel.price?.toLocaleString('en-IN') || '0'}
                      </span>
                    </div>
                    <Link
                      to={`/hotels/${hotel._id}`}
                      className='inline-flex min-h-11 items-center rounded-xl bg-[#14766f] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#105f59]'
                    >
                      View Details
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
