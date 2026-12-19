import { useEffect, useState } from 'react';
import axios from 'axios';
import { MapPin, Search, ExternalLink, Loader2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';

import { API_BASE } from '../../config/api';

/* -------------------- Types -------------------- */

interface Location {
  _id: string;
  name: string;
  city: string;
  country: string;
  image?: string;
  images?: string[];
  googleMapsLink?: string;
}

/* -------------------- Component -------------------- */

export default function LocationsPage() {
  const navigate = useNavigate();
  const [locations, setLocations] = useState<Location[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState<boolean>(false);
  const [currentImageIndex, setCurrentImageIndex] = useState<{ [key: string]: number }>({});
  const [autoSlideId, setAutoSlideId] = useState<string | null>(null);

  /* -------------------- Fetch Locations -------------------- */
  useEffect(() => {
    const controller = new AbortController();

    const fetchLocations = async () => {
      try {
        setLoading(true);

        const response = await axios.get(`${API_BASE}/api/locations`, {
          params: search ? { search } : {},
          signal: controller.signal,
        });

        // 🔒 Runtime safety check
        if (Array.isArray(response.data)) {
          setLocations(response.data);
        } else {
          console.error('Invalid API response:', response.data);
          setLocations([]);
        }
      } catch (error) {
        toast.error('Failed to load locations');
        console.error('Error fetching locations:', error);
        setLocations([]); // 🔒 Always an array
      } finally {
        setLoading(false);
      }
    };

    const debounce = setTimeout(fetchLocations, 400);

    return () => {
      clearTimeout(debounce);
      controller.abort();
    };
  }, [search]);

  /* -------------------- Image Navigation -------------------- */
  const getImages = (loc: Location) => {
    const images =
      loc.images && loc.images.length > 0
        ? loc.images
        : [loc.image || 'https://via.placeholder.com/400x300'];
    return images;
  };

  const handleMouseEnter = (locId: string, totalImages: number) => {
    if (totalImages <= 1) return;
    setAutoSlideId(locId);
  };

  const handleMouseLeave = () => {
    setAutoSlideId(null);
  };

  // Auto-slide effect
  useEffect(() => {
    if (!autoSlideId) return;

    const interval = setInterval(() => {
      const locationToSlide = locations.find((loc) => loc._id === autoSlideId);
      if (!locationToSlide) return;

      const images = getImages(locationToSlide);
      setCurrentImageIndex((prev) => ({
        ...prev,
        [autoSlideId]: ((prev[autoSlideId] || 0) + 1) % images.length,
      }));
    }, 2000); // Change image every 2 seconds

    return () => clearInterval(interval);
  }, [autoSlideId, locations]);

  /* -------------------- UI -------------------- */
  return (
    <main className='min-h-screen bg-[#f7f8f6] dark:bg-gray-950 px-4 py-7 sm:px-6 sm:py-10'>
      <div className='max-w-7xl mx-auto'>
        {/* Header */}
        <div className='mb-10'>
          <span className='text-xs font-bold uppercase tracking-[.18em] text-teal-700 dark:text-teal-400'>Find your next escape</span>
          <h1 className='mt-2 text-3xl sm:text-4xl font-extrabold tracking-tight mb-2 dark:text-white'>Explore destinations</h1>
          <p className='text-sm sm:text-base text-gray-600 dark:text-gray-400'>A little inspiration for wherever you want to go.</p>
        </div>

        {/* Search */}
        <div className='relative mb-6 max-w-xl'>
          <Search className='absolute left-4 top-1/2 -translate-y-1/2 text-gray-400' aria-hidden='true' />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder='Search destinations...'
            aria-label='Search destinations by city, country, or place name'
            className='w-full min-h-12 pl-12 pr-4 py-3 rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-900 dark:text-white focus:ring-2 focus:ring-teal-600 outline-none'
          />
        </div>

        {/* Loading */}
        {loading && (
          <div className='flex justify-center py-20'>
            <Loader2 className='h-10 w-10 animate-spin text-blue-600' />
          </div>
        )}

        {/* Empty State */}
        {!loading && locations.length === 0 && (
          <p className='text-gray-500 text-center py-20'>No locations found</p>
        )}

        {/* Locations Grid */}
        <div className='grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-5'>
          {locations.map((loc) => {
            const images = getImages(loc);
            const currentIndex = currentImageIndex[loc._id] || 0;
            const hasMultipleImages = images.length > 1;

            return (
              <article
                key={loc._id}
                role='link'
                tabIndex={0}
                aria-label={`Explore ${loc.name}`}
                onClick={() => navigate(`/locations/${loc._id}`)}
                onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); navigate(`/locations/${loc._id}`); } }}
                onMouseEnter={() => handleMouseEnter(loc._id, images.length)}
                onMouseLeave={handleMouseLeave}
                className='group bg-white dark:bg-gray-900 rounded-2xl sm:rounded-3xl overflow-hidden border border-gray-100 dark:border-gray-800 shadow-sm hover:shadow-lg transition duration-300 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 cursor-pointer'
              >
                {/* Image Carousel */}
                <div className='relative aspect-[4/3] sm:aspect-[5/4] overflow-hidden bg-gray-200 dark:bg-gray-800'>
                  <img
                    src={images[currentIndex]}
                    alt={loc.name}
                    loading='lazy'
                    className='w-full h-full object-cover transition-transform duration-500 group-hover:scale-105'
                  />
                  <div className='absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent pointer-events-none' />

                  {/* Navigation Buttons */}
                  {hasMultipleImages && (
                    <div className='absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-1'>
                      {images.map((_, idx) => (
                        <div
                          key={idx}
                          className={`h-2 rounded-full transition ${
                            idx === currentIndex ? 'bg-white w-6' : 'bg-white/50 w-2'
                          }`}
                        />
                      ))}
                    </div>
                  )}
                </div>

                <div className='p-3 sm:p-5'>
                  <h3 className='text-sm sm:text-lg font-bold leading-snug dark:text-white'>{loc.name}</h3>

                  <div className='flex items-start gap-1.5 text-xs sm:text-sm text-gray-600 dark:text-gray-400 mt-1'>
                    <MapPin className='h-3.5 w-3.5 mt-0.5 shrink-0 text-teal-700' />
                    {loc.city}, {loc.country}
                  </div>

                  {loc.googleMapsLink && (
                    <a href={loc.googleMapsLink} target='_blank' rel='noreferrer' onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()} className='hidden sm:inline-flex items-center gap-1 mt-3 text-sm text-teal-700 dark:text-teal-400'>View on Map <ExternalLink className='h-4 w-4' /></a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </main>
  );
}
