import { useState, useEffect } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import {
  MapPin,
  Calendar,
  Plus,
  Trash2,
  Map as MapIcon,
  Sparkles,
  Loader2,
  Hotel,
  Bus,
  Utensils,
  Ticket,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { API_BASE } from '../../config/api';

interface PlaceSuggestion {
  name: string;
  city?: string;
  country?: string;
}

interface LocationRecord {
  name: string;
  city?: string;
  country?: string;
}

interface AIPlanResult {
  destinations: string[];
  days: number;
  travelers: number;
  totalDistanceKm: number;
  budgetBreakdown: {
    hotelCost: number;
    transportCost: number;
    foodCost: number;
    activitiesCost: number;
    miscCost: number;
    actualTotalCost: number;
    targetBudget: number;
    difference: number;
    isWithinBudget: boolean;
  };
  selectedHotel?: {
    _id: string;
    name: string;
    price: number;
    location: string;
  } | null;
  itinerary: {
    day: number;
    location: string;
    highlight: string;
    estimatedDailyCost: number;
  }[];
  aiNotes: string[];
}

const FALLBACK_PLACES: PlaceSuggestion[] = [
  { name: 'Kolkata', city: 'Kolkata', country: 'India' },
  { name: 'Darjeeling', city: 'Darjeeling', country: 'India' },
  { name: 'Jaipur', city: 'Jaipur', country: 'India' },
  { name: 'Manali', city: 'Manali', country: 'India' },
  { name: 'Goa', city: 'Goa', country: 'India' },
  { name: 'Kerala Backwaters', city: 'Alappuzha', country: 'India' },
  { name: 'Varanasi', city: 'Varanasi', country: 'India' },
  { name: 'Mumbai', city: 'Mumbai', country: 'India' },
  { name: 'New Delhi', city: 'Delhi', country: 'India' },
  { name: 'Digha', city: 'Digha', country: 'India' },
  { name: 'Puri', city: 'Puri', country: 'India' },
  { name: 'Gangtok', city: 'Gangtok', country: 'India' },
];

export default function RoutePlanningPage() {
  const [destinations, setDestinations] = useState([
    { id: 1, value: '' },
    { id: 2, value: '' },
  ]);
  const [activeInputId, setActiveInputId] = useState<number | null>(null);
  const [placeSuggestions, setPlaceSuggestions] = useState<PlaceSuggestion[]>(FALLBACK_PLACES);

  const [startDate, setStartDate] = useState('');
  const [duration, setDuration] = useState('3');
  const [travelers, setTravelers] = useState('2');
  const [budget, setBudget] = useState('15000');

  const [loading, setLoading] = useState(false);
  const [aiPlan, setAiPlan] = useState<AIPlanResult | null>(null);

  useEffect(() => {
    axios
      .get<LocationRecord[]>(`${API_BASE}/api/locations`)
      .then((res) => {
        if (Array.isArray(res.data) && res.data.length > 0) {
          const merged = [
            ...res.data.map((l) => ({
              name: l.name,
              city: l.city,
              country: l.country,
            })),
            ...FALLBACK_PLACES,
          ];
          const unique = Array.from(
            new globalThis.Map<string, PlaceSuggestion>(
              merged.map((place): [string, PlaceSuggestion] => [place.name.toLowerCase(), place]),
            ).values(),
          );
          setPlaceSuggestions(unique);
        }
      })
      .catch(() => {});
  }, []);

  const addDestination = () => {
    setDestinations([...destinations, { id: Date.now(), value: '' }]);
  };

  const removeDestination = (id: number) => {
    if (destinations.length > 2) {
      setDestinations(destinations.filter((d) => d.id !== id));
    }
  };

  const handleDestinationChange = (id: number, value: string) => {
    setDestinations(destinations.map((d) => (d.id === id ? { ...d, value } : d)));
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const stops = destinations.map((d) => d.value.trim()).filter(Boolean);
    if (stops.length === 0) {
      toast.error('Please enter at least one destination');
      return;
    }

    try {
      setLoading(true);
      const res = await axios.post<AIPlanResult>(`${API_BASE}/api/ai/plan-route`, {
        destinations: stops,
        days: Number(duration) || 3,
        travelers: Number(travelers) || 1,
        targetBudget: Number(budget) || 0,
      });
      setAiPlan(res.data);
      toast.success('AI calculated your actual trip budget & route!');
    } catch (error: unknown) {
      toast.error(axios.isAxiosError<{ message?: string }>(error)
        ? error.response?.data?.message || 'Failed to generate AI plan'
        : 'Failed to generate AI plan');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className='min-h-screen bg-gray-50 dark:bg-[#071028] pb-12'>
      {/* Hero */}
      <div className='bg-blue-50 dark:bg-[#0a192f] py-12 mb-8'>
        <div className='max-w-7xl mx-auto px-4 text-center'>
          <div className='inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 text-xs font-bold uppercase mb-3'>
            <Sparkles className='h-3.5 w-3.5' />
            AI Budget & Route Engine
          </div>
          <h1 className='text-3xl font-bold text-gray-900 dark:text-white mb-3 sm:text-4xl'>
            Plan Your <span className='text-blue-600'>Dream Trip</span>
          </h1>
          <p className='text-gray-600 dark:text-gray-300'>
            Pick suggested destinations and let our AI calculate your actual hotel, transport, food, and activity budget.
          </p>
        </div>
      </div>

      <div className='max-w-7xl mx-auto px-4 grid lg:grid-cols-3 gap-8'>
        {/* Planning Form */}
        <div className='lg:col-span-1'>
          <div className='bg-white dark:bg-[#061122] p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-800 sticky top-20'>
            <h2 className='text-xl font-bold text-gray-900 dark:text-white mb-6 flex items-center gap-2'>
              <MapIcon className='h-5 w-5 text-blue-600' /> Trip Details
            </h2>

            <form onSubmit={handleGenerate} className='space-y-5'>
              <div className='space-y-3'>
                <label className='block text-sm font-medium text-gray-700 dark:text-gray-300'>
                  Destinations (with suggestions)
                </label>
                {destinations.map((dest, index) => {
                  const query = dest.value.trim().toLowerCase();
                  const filtered = placeSuggestions
                    .filter((p) =>
                      `${p.name} ${p.city || ''}`.toLowerCase().includes(query),
                    )
                    .slice(0, 6);

                  return (
                    <div key={dest.id} className='flex gap-2 relative'>
                      <div className='relative flex-grow'>
                        <MapPin className='absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400' />
                        <input
                          type='text'
                          placeholder={index === 0 ? 'Start Point (e.g. Kolkata)' : 'Destination (e.g. Darjeeling)'}
                          value={dest.value}
                          onFocus={() => setActiveInputId(dest.id)}
                          onBlur={() => setTimeout(() => setActiveInputId(null), 150)}
                          onChange={(e) => {
                            handleDestinationChange(dest.id, e.target.value);
                            setActiveInputId(dest.id);
                          }}
                          className='w-full pl-9 pr-4 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-[#030b17] text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none text-sm'
                          required
                        />
                        {activeInputId === dest.id && filtered.length > 0 && (
                          <ul className='absolute z-30 mt-1 w-full max-h-48 overflow-y-auto rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-lg divide-y divide-gray-100 dark:divide-gray-700'>
                            {filtered.map((place) => (
                              <li key={place.name}>
                                <button
                                  type='button'
                                  onMouseDown={() => {
                                    handleDestinationChange(dest.id, place.name);
                                    setActiveInputId(null);
                                  }}
                                  className='w-full text-left px-3 py-2 text-xs hover:bg-blue-50 dark:hover:bg-gray-700 flex items-center justify-between'
                                >
                                  <span className='font-semibold text-gray-900 dark:text-white'>
                                    {place.name}
                                  </span>
                                  <span className='text-gray-400'>{place.country || 'India'}</span>
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                      {destinations.length > 2 && (
                        <button
                          type='button'
                          onClick={() => removeDestination(dest.id)}
                          className='text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 p-2 rounded'
                        >
                          <Trash2 className='h-4 w-4' />
                        </button>
                      )}
                    </div>
                  );
                })}
                <button
                  type='button'
                  onClick={addDestination}
                  className='text-sm text-blue-600 font-medium flex items-center gap-1 hover:underline'
                >
                  <Plus className='h-4 w-4' /> Add Stop
                </button>
              </div>

              <div>
                <label className='block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5'>
                  Start Date
                </label>
                <div className='relative'>
                  <Calendar className='absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400' />
                  <input
                    type='date'
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className='w-full pl-9 pr-4 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-[#030b17] text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none text-sm'
                    required
                  />
                </div>
              </div>

              <div className='grid grid-cols-3 gap-2'>
                <div>
                  <label className='block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1'>
                    Days
                  </label>
                  <input
                    type='number'
                    min='1'
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                    className='w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-[#030b17] text-gray-900 dark:text-white text-sm'
                  />
                </div>
                <div>
                  <label className='block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1'>
                    Travelers
                  </label>
                  <input
                    type='number'
                    min='1'
                    value={travelers}
                    onChange={(e) => setTravelers(e.target.value)}
                    className='w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-[#030b17] text-gray-900 dark:text-white text-sm'
                  />
                </div>
                <div>
                  <label className='block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1'>
                    Target (₹)
                  </label>
                  <input
                    type='number'
                    min='500'
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    className='w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-[#030b17] text-gray-900 dark:text-white text-sm'
                  />
                </div>
              </div>

              <button
                type='submit'
                disabled={loading}
                className='w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 rounded-xl transition shadow-lg flex items-center justify-center gap-2 disabled:opacity-60'
              >
                {loading ? <Loader2 className='h-4 w-4 animate-spin' /> : <Sparkles className='h-4 w-4' />}
                {loading ? 'Calculating Actual Budget...' : 'Calculate AI Route & Budget'}
              </button>
            </form>
          </div>
        </div>

        {/* Results / AI Actual Budget & Itinerary */}
        <div className='lg:col-span-2'>
          {!aiPlan ? (
            <div className='h-full flex flex-col items-center justify-center text-center p-10 border-2 border-dashed border-gray-200 dark:border-gray-800 rounded-2xl bg-white/50 dark:bg-[#061122]/50'>
              <div className='w-16 h-16 bg-blue-100 dark:bg-blue-900/30 rounded-full flex items-center justify-center mb-4'>
                <Sparkles className='h-8 w-8 text-blue-600' />
              </div>
              <h3 className='text-xl font-semibold text-gray-900 dark:text-white mb-2'>
                Ready to calculate your actual trip budget?
              </h3>
              <p className='text-gray-500 max-w-md text-sm'>
                Select your stops from the suggestions and click Calculate to see real hotel, transport, food, and activity costs.
              </p>
            </div>
          ) : (
            <div className='space-y-6'>
              {/* Actual Budget Breakdown Card */}
              <div className='bg-white dark:bg-[#061122] p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-800 space-y-5'>
                <div className='flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4'>
                  <div>
                    <h2 className='text-2xl font-bold text-gray-900 dark:text-white'>
                      AI Actual Budget & Route
                    </h2>
                    <p className='text-gray-500 text-sm mt-1'>
                      {aiPlan.destinations.join(' → ')} • {aiPlan.days} Days • {aiPlan.travelers} Traveler(s)
                      {aiPlan.totalDistanceKm > 0 && ` • ${aiPlan.totalDistanceKm} km`}
                    </p>
                  </div>
                  <div className='text-left sm:text-right'>
                    <div className='text-xs uppercase font-semibold text-gray-500'>
                      Actual Estimated Cost
                    </div>
                    <div className='text-3xl font-extrabold text-blue-600 dark:text-blue-400'>
                      ₹{aiPlan.budgetBreakdown.actualTotalCost.toLocaleString('en-IN')}
                    </div>
                    <div
                      className={`inline-flex items-center gap-1 text-xs font-semibold mt-1 ${
                        aiPlan.budgetBreakdown.isWithinBudget ? 'text-green-600' : 'text-amber-600'
                      }`}
                    >
                      {aiPlan.budgetBreakdown.isWithinBudget ? (
                        <>
                          <CheckCircle2 className='h-3.5 w-3.5' />
                          ₹{aiPlan.budgetBreakdown.difference.toLocaleString('en-IN')} under target budget
                        </>
                      ) : (
                        <>
                          <AlertTriangle className='h-3.5 w-3.5' />
                          ₹{Math.abs(aiPlan.budgetBreakdown.difference).toLocaleString('en-IN')} over target budget
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Itemized Breakdown Grid */}
                <div className='grid grid-cols-2 sm:grid-cols-4 gap-3'>
                  <div className='p-3.5 rounded-xl bg-blue-50 dark:bg-blue-900/20 border border-blue-100 dark:border-blue-800/40'>
                    <Hotel className='h-4 w-4 text-blue-600 mb-1' />
                    <p className='text-xs text-gray-500 dark:text-gray-400'>Hotel Stays</p>
                    <p className='text-lg font-bold text-gray-900 dark:text-white'>
                      ₹{aiPlan.budgetBreakdown.hotelCost.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div className='p-3.5 rounded-xl bg-purple-50 dark:bg-purple-900/20 border border-purple-100 dark:border-purple-800/40'>
                    <Bus className='h-4 w-4 text-purple-600 mb-1' />
                    <p className='text-xs text-gray-500 dark:text-gray-400'>Transport</p>
                    <p className='text-lg font-bold text-gray-900 dark:text-white'>
                      ₹{aiPlan.budgetBreakdown.transportCost.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div className='p-3.5 rounded-xl bg-orange-50 dark:bg-orange-900/20 border border-orange-100 dark:border-orange-800/40'>
                    <Utensils className='h-4 w-4 text-orange-600 mb-1' />
                    <p className='text-xs text-gray-500 dark:text-gray-400'>Food & Dining</p>
                    <p className='text-lg font-bold text-gray-900 dark:text-white'>
                      ₹{aiPlan.budgetBreakdown.foodCost.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div className='p-3.5 rounded-xl bg-green-50 dark:bg-green-900/20 border border-green-100 dark:border-green-800/40'>
                    <Ticket className='h-4 w-4 text-green-600 mb-1' />
                    <p className='text-xs text-gray-500 dark:text-gray-400'>Sightseeing & Misc</p>
                    <p className='text-lg font-bold text-gray-900 dark:text-white'>
                      ₹
                      {(
                        aiPlan.budgetBreakdown.activitiesCost + aiPlan.budgetBreakdown.miscCost
                      ).toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>

                {/* AI Notes */}
                <div className='bg-gray-50 dark:bg-[#030b17] rounded-xl p-4 space-y-1.5'>
                  {aiPlan.aiNotes.map((note, idx) => (
                    <p key={idx} className='text-xs text-gray-600 dark:text-gray-300 flex items-start gap-2'>
                      <span className='text-blue-600 font-bold'>•</span>
                      <span>{note}</span>
                    </p>
                  ))}
                </div>
              </div>

              {/* Day-by-Day Itinerary */}
              <div className='bg-white dark:bg-[#061122] p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-800 space-y-4'>
                <h3 className='text-lg font-bold text-gray-900 dark:text-white'>Day-by-Day Plan</h3>
                <div className='space-y-3'>
                  {aiPlan.itinerary.map((item) => (
                    <div
                      key={item.day}
                      className='flex items-center justify-between p-4 rounded-xl bg-gray-50 dark:bg-[#030b17] border border-gray-100 dark:border-gray-800'
                    >
                      <div className='flex items-center gap-4'>
                        <span className='w-9 h-9 rounded-full bg-blue-600 text-white font-bold text-sm flex items-center justify-center shrink-0'>
                          {item.day}
                        </span>
                        <div>
                          <p className='font-bold text-gray-900 dark:text-white text-sm'>
                            Day {item.day}: {item.location}
                          </p>
                          <p className='text-xs text-gray-500 dark:text-gray-400'>{item.highlight}</p>
                        </div>
                      </div>
                      <span className='text-sm font-bold text-blue-600 dark:text-blue-400'>
                        ~₹{item.estimatedDailyCost.toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
