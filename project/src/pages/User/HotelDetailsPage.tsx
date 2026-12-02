import { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  MapPin,
  Star,
  BedDouble,
  CheckCircle2,
  CreditCard,
  Smartphone,
  Building2,
  Wallet,
  Heart,
  MessageSquare,
  Send,
  Loader2,
  Users,
  Ticket,
} from 'lucide-react';
import { API_BASE } from '../../config/api';
import { useAuth } from '../../contexts/AuthContext';

interface RoomVariety {
  _id: string;
  name: string;
  type: string;
  price: number;
  availableRooms: number;
  amenities?: string[];
}

interface HotelDetail {
  _id: string;
  name: string;
  location: string;
  description: string;
  price: number;
  rating: number;
  images?: string[] | string;
  image?: string;
  bestTime?: string;
  availableRooms?: number;
  coordinates?: { lat: number; lng: number };
  rooms?: RoomVariety[];
  likes?: string[];
  comments?: { _id: string; user?: { name?: string }; text: string; createdAt: string }[];
}

function getImagesList(h: HotelDetail | null): string[] {
  if (!h) return [];
  if (Array.isArray(h.images) && h.images.length > 0) return h.images.filter(Boolean);
  if (typeof h.images === 'string' && h.images.trim()) return [h.images];
  if (h.image) return [h.image];
  return [
    'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1200&q=80',
  ];
}

export default function HotelDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [hotel, setHotel] = useState<HotelDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedImage, setSelectedImage] = useState(0);

  // Room variety selection
  const [selectedRoomId, setSelectedRoomId] = useState<string>('');

  // Order & Payment state
  const [checkInDate, setCheckInDate] = useState(() =>
    new Date(Date.now() + 86400000).toISOString().split('T')[0],
  );
  const [checkOutDate, setCheckOutDate] = useState(() =>
    new Date(Date.now() + 3 * 86400000).toISOString().split('T')[0],
  );
  const [guests, setGuests] = useState(2);
  const [couponCode, setCouponCode] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'card' | 'upi' | 'netbanking' | 'pay_at_hotel'>(
    'card',
  );
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<any>(null);

  // Comments
  const [commentText, setCommentText] = useState('');

  const fetchHotel = useCallback(async () => {
    if (!id) return;
    try {
      setLoading(true);
      const res = await axios.get<HotelDetail>(`${API_BASE}/api/hotels/${id}`);
      setHotel(res.data);
    } catch {
      toast.error('Failed to load hotel details');
      navigate('/hotels');
    } finally {
      setLoading(false);
    }
  }, [id, navigate]);

  useEffect(() => {
    fetchHotel();
  }, [fetchHotel]);

  if (loading) {
    return (
      <div className='min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900'>
        <Loader2 className='h-10 w-10 animate-spin text-blue-600' />
      </div>
    );
  }

  if (!hotel) return null;

  const images = getImagesList(hotel);
  const basePrice = hotel.price || 2500;
  const roomVarieties: RoomVariety[] =
    Array.isArray(hotel.rooms) && hotel.rooms.length > 0
      ? hotel.rooms
      : [
          {
            _id: 'std-default',
            name: 'Standard Cozy Room',
            type: 'Standard',
            price: basePrice,
            availableRooms: hotel.availableRooms ?? 8,
            amenities: ['Free Wi-Fi', 'Queen Bed', 'Breakfast Included'],
          },
          {
            _id: 'dlx-default',
            name: 'Deluxe View Room',
            type: 'Deluxe',
            price: Math.round(basePrice * 1.35),
            availableRooms: 5,
            amenities: ['Free Wi-Fi', 'King Bed', 'Balcony View', 'Breakfast & Tea'],
          },
          {
            _id: 'suite-default',
            name: 'Executive Luxury Suite',
            type: 'Suite',
            price: Math.round(basePrice * 1.85),
            availableRooms: 2,
            amenities: ['Living Area', 'King Bed', 'Airport Pickup', 'All Meals'],
          },
        ];

  const activeRoom =
    roomVarieties.find((r) => r._id === selectedRoomId) || roomVarieties[0];

  const nights = Math.max(
    1,
    Math.round(
      (new Date(checkOutDate).getTime() - new Date(checkInDate).getTime()) / (1000 * 60 * 60 * 24),
    ) || 1,
  );
  const estimatedSubtotal = nights * activeRoom.price;

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem('token');
    if (!token || !user) {
      toast.error('Please login to complete your booking');
      navigate('/login');
      return;
    }

    try {
      setSubmittingOrder(true);
      const isRealRoomId = hotel.rooms?.some((r) => r._id === activeRoom._id);
      const res = await axios.post(
        `${API_BASE}/api/orders/hotels`,
        {
          hotelId: hotel._id,
          checkInDate,
          checkOutDate,
          guests,
          roomId: isRealRoomId ? activeRoom._id : undefined,
          roomName: activeRoom.name,
          paymentMethod,
          couponCode,
        },
        {
          headers: { Authorization: `Bearer ${token}` },
          withCredentials: true,
        },
      );
      setConfirmedOrder(res.data);
      toast.success('Hotel booked & payment processed!');
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Booking failed');
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleLike = async () => {
    const token = localStorage.getItem('token');
    if (!token) return toast.error('Login to like this hotel');
    try {
      await axios.put(
        `${API_BASE}/api/hotels/${hotel._id}/like`,
        {},
        { headers: { Authorization: `Bearer ${token}` }, withCredentials: true },
      );
      fetchHotel();
    } catch {
      toast.error('Failed to like');
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem('token');
    if (!token) return toast.error('Login to add a review');
    if (!commentText.trim()) return;
    try {
      await axios.post(
        `${API_BASE}/api/hotels/${hotel._id}/comment`,
        { text: commentText.trim() },
        { headers: { Authorization: `Bearer ${token}` }, withCredentials: true },
      );
      setCommentText('');
      fetchHotel();
      toast.success('Review added');
    } catch {
      toast.error('Failed to post review');
    }
  };

  return (
    <div className='min-h-screen bg-gray-50 dark:bg-gray-950 pb-16'>
      {/* Top Bar */}
      <div className='max-w-7xl mx-auto px-4 pt-6'>
        <button
          onClick={() => navigate(-1)}
          className='inline-flex items-center gap-2 text-sm font-semibold text-gray-600 dark:text-gray-300 hover:text-blue-600 mb-4'
        >
          <ArrowLeft className='h-4 w-4' /> Back
        </button>

        {/* Hero Image Gallery */}
        <div className='grid lg:grid-cols-3 gap-4'>
          <div className='lg:col-span-2 relative h-80 md:h-[420px] rounded-3xl overflow-hidden shadow-md bg-gray-200 dark:bg-gray-800'>
            <img
              src={images[selectedImage] || images[0]}
              alt={hotel.name}
              className='w-full h-full object-cover'
            />
            <button
              onClick={handleLike}
              className='absolute top-4 right-4 px-3 py-2 rounded-full bg-white/90 dark:bg-gray-900/90 text-gray-800 dark:text-white text-xs font-bold flex items-center gap-1.5 shadow'
            >
              <Heart className='h-4 w-4 text-red-500 fill-red-500' />
              {hotel.likes?.length || 0}
            </button>
          </div>

          <div className='bg-white dark:bg-gray-900 rounded-3xl p-6 border border-gray-200 dark:border-gray-800 flex flex-col justify-between'>
            <div className='space-y-3'>
              <div className='flex items-center justify-between'>
                <span className='px-3 py-1 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 text-xs font-bold'>
                  Hotel Details
                </span>
                <span className='flex items-center gap-1 text-sm font-bold text-yellow-500'>
                  <Star className='h-4 w-4 fill-yellow-500' />
                  {hotel.rating || '4.5'}
                </span>
              </div>
              <h1 className='text-2xl md:text-3xl font-extrabold text-gray-900 dark:text-white'>
                {hotel.name}
              </h1>
              <p className='text-sm text-gray-600 dark:text-gray-400 flex items-center gap-1.5'>
                <MapPin className='h-4 w-4 text-blue-500 shrink-0' />
                {hotel.location}
              </p>
              <p className='text-sm text-gray-600 dark:text-gray-300 leading-relaxed'>
                {hotel.description || 'Comfortable stay with modern amenities and great hospitality.'}
              </p>
              {hotel.bestTime && (
                <p className='text-xs text-gray-500 dark:text-gray-400'>
                  Best Time to Visit: <span className='font-semibold'>{hotel.bestTime}</span>
                </p>
              )}
            </div>

            {images.length > 1 && (
              <div className='flex gap-2 mt-4 overflow-x-auto'>
                {images.map((img, i) => (
                  <button
                    key={i}
                    onClick={() => setSelectedImage(i)}
                    className={`h-14 w-14 rounded-xl overflow-hidden border-2 shrink-0 ${
                      selectedImage === i ? 'border-blue-600' : 'border-transparent'
                    }`}
                  >
                    <img src={img} alt='' className='w-full h-full object-cover' />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Main Content: Room Varieties + Order & Payment */}
        <div className='grid lg:grid-cols-3 gap-8 mt-8'>
          {/* Left: Room Varieties & Reviews */}
          <div className='lg:col-span-2 space-y-8'>
            <section className='bg-white dark:bg-gray-900 rounded-3xl p-6 border border-gray-200 dark:border-gray-800 space-y-4'>
              <div className='flex items-center justify-between'>
                <h2 className='text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2'>
                  <BedDouble className='h-5 w-5 text-blue-600' />
                  Select Room Variety ({roomVarieties.length} Options)
                </h2>
              </div>

              <div className='space-y-4'>
                {roomVarieties.map((room) => {
                  const isSelected = activeRoom._id === room._id;
                  return (
                    <div
                      key={room._id}
                      onClick={() => setSelectedRoomId(room._id)}
                      className={`cursor-pointer p-5 rounded-2xl border-2 transition flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 ${
                        isSelected
                          ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-900/20'
                          : 'border-gray-200 dark:border-gray-700 hover:border-blue-300'
                      }`}
                    >
                      <div className='space-y-2'>
                        <div className='flex items-center gap-2'>
                          <span className='px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300'>
                            {room.type}
                          </span>
                          <span className='text-xs text-green-600 font-semibold'>
                            {room.availableRooms} rooms available
                          </span>
                        </div>
                        <h3 className='text-lg font-bold text-gray-900 dark:text-white'>
                          {room.name}
                        </h3>
                        {room.amenities && room.amenities.length > 0 && (
                          <div className='flex flex-wrap gap-1.5'>
                            {room.amenities.map((a, idx) => (
                              <span
                                key={idx}
                                className='text-xs px-2 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300'
                              >
                                {a}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className='text-left sm:text-right shrink-0'>
                        <p className='text-2xl font-extrabold text-blue-600 dark:text-blue-400'>
                          ₹{room.price.toLocaleString('en-IN')}
                        </p>
                        <p className='text-xs text-gray-500'>per night</p>
                        <span
                          className={`inline-block mt-2 px-3 py-1 rounded-lg text-xs font-bold ${
                            isSelected
                              ? 'bg-blue-600 text-white'
                              : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300'
                          }`}
                        >
                          {isSelected ? 'Selected' : 'Select Room'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Reviews / Comments */}
            <section className='bg-white dark:bg-gray-900 rounded-3xl p-6 border border-gray-200 dark:border-gray-800 space-y-4'>
              <h2 className='text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2'>
                <MessageSquare className='h-5 w-5 text-blue-600' />
                Guest Reviews ({hotel.comments?.length || 0})
              </h2>

              <form onSubmit={handleAddComment} className='flex gap-2'>
                <input
                  type='text'
                  placeholder='Share your experience...'
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  className='flex-1 px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-sm text-gray-900 dark:text-white'
                />
                <button
                  type='submit'
                  className='px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold flex items-center gap-1'
                >
                  <Send className='h-4 w-4' /> Post
                </button>
              </form>

              <div className='space-y-3'>
                {hotel.comments?.map((c) => (
                  <div
                    key={c._id}
                    className='p-3 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-100 dark:border-gray-700'
                  >
                    <p className='text-xs font-bold text-gray-900 dark:text-white'>
                      {c.user?.name || 'Traveler'}
                    </p>
                    <p className='text-sm text-gray-600 dark:text-gray-300 mt-0.5'>{c.text}</p>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Right: Order & Payment Checkout Card */}
          <div>
            <div className='bg-white dark:bg-gray-900 rounded-3xl p-6 border border-gray-200 dark:border-gray-800 shadow-lg sticky top-20 space-y-5'>
              {confirmedOrder ? (
                <div className='space-y-4 text-center py-4'>
                  <CheckCircle2 className='h-14 w-14 text-green-500 mx-auto' />
                  <h3 className='text-2xl font-extrabold text-gray-900 dark:text-white'>
                    Booking Confirmed!
                  </h3>
                  <p className='text-sm text-gray-600 dark:text-gray-400'>
                    {hotel.name} • {confirmedOrder.roomName}
                  </p>
                  <div className='bg-gray-50 dark:bg-gray-800 rounded-2xl p-4 text-left text-xs space-y-1.5'>
                    <p>
                      <span className='text-gray-500'>Order ID:</span>{' '}
                      <span className='font-mono font-bold'>{confirmedOrder._id}</span>
                    </p>
                    <p>
                      <span className='text-gray-500'>Payment Method:</span>{' '}
                      <span className='uppercase font-semibold'>{confirmedOrder.paymentMethod}</span>
                    </p>
                    <p>
                      <span className='text-gray-500'>Payment Status:</span>{' '}
                      <span className='uppercase font-bold text-green-600'>
                        {confirmedOrder.paymentStatus}
                      </span>
                    </p>
                    {confirmedOrder.transactionId && (
                      <p>
                        <span className='text-gray-500'>Transaction ID:</span>{' '}
                        <span className='font-mono'>{confirmedOrder.transactionId}</span>
                      </p>
                    )}
                    <p className='text-base font-extrabold text-blue-600 pt-2'>
                      Total Paid: ₹{confirmedOrder.totalPrice?.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <button
                    onClick={() => setConfirmedOrder(null)}
                    className='w-full py-2.5 rounded-xl bg-blue-600 text-white font-semibold text-sm'
                  >
                    Book Another Room
                  </button>
                </div>
              ) : (
                <form onSubmit={handlePlaceOrder} className='space-y-4'>
                  <div>
                    <h2 className='text-xl font-bold text-gray-900 dark:text-white'>
                      Order & Payment
                    </h2>
                    <p className='text-xs text-gray-500 mt-0.5'>
                      Selected: <span className='font-semibold text-blue-600'>{activeRoom.name}</span>
                    </p>
                  </div>

                  <div className='grid grid-cols-2 gap-3'>
                    <div>
                      <label className='block text-xs text-gray-500 mb-1'>Check-in</label>
                      <input
                        type='date'
                        required
                        value={checkInDate}
                        onChange={(e) => setCheckInDate(e.target.value)}
                        className='w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-xs text-gray-900 dark:text-white'
                      />
                    </div>
                    <div>
                      <label className='block text-xs text-gray-500 mb-1'>Check-out</label>
                      <input
                        type='date'
                        required
                        value={checkOutDate}
                        onChange={(e) => setCheckOutDate(e.target.value)}
                        className='w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-xs text-gray-900 dark:text-white'
                      />
                    </div>
                  </div>

                  <div>
                    <label className='block text-xs text-gray-500 mb-1'>Guests</label>
                    <div className='relative'>
                      <Users className='absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400' />
                      <input
                        type='number'
                        min={1}
                        max={10}
                        value={guests}
                        onChange={(e) => setGuests(Number(e.target.value) || 1)}
                        className='w-full pl-9 pr-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-sm text-gray-900 dark:text-white'
                      />
                    </div>
                  </div>

                  <div>
                    <label className='block text-xs text-gray-500 mb-1'>Coupon Code (optional)</label>
                    <div className='relative'>
                      <Ticket className='absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400' />
                      <input
                        type='text'
                        placeholder='e.g. TRIP20'
                        value={couponCode}
                        onChange={(e) => setCouponCode(e.target.value)}
                        className='w-full pl-9 pr-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-sm text-gray-900 dark:text-white uppercase'
                      />
                    </div>
                  </div>

                  <div>
                    <label className='block text-xs text-gray-500 mb-1.5'>Payment Method</label>
                    <div className='grid grid-cols-2 gap-2'>
                      {[
                        { id: 'card', label: 'Card', icon: CreditCard },
                        { id: 'upi', label: 'UPI', icon: Smartphone },
                        { id: 'netbanking', label: 'Net Banking', icon: Building2 },
                        { id: 'pay_at_hotel', label: 'Pay at Hotel', icon: Wallet },
                      ].map((pm) => (
                        <button
                          type='button'
                          key={pm.id}
                          onClick={() => setPaymentMethod(pm.id as any)}
                          className={`p-2.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition ${
                            paymentMethod === pm.id
                              ? 'border-blue-600 bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300'
                              : 'border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300'
                          }`}
                        >
                          <pm.icon className='h-3.5 w-3.5' />
                          {pm.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className='pt-3 border-t border-gray-200 dark:border-gray-800 space-y-1 text-sm'>
                    <div className='flex justify-between text-gray-600 dark:text-gray-400'>
                      <span>
                        ₹{activeRoom.price.toLocaleString('en-IN')} × {nights} night(s)
                      </span>
                      <span>₹{estimatedSubtotal.toLocaleString('en-IN')}</span>
                    </div>
                    <div className='flex justify-between text-lg font-extrabold text-gray-900 dark:text-white pt-1'>
                      <span>Total</span>
                      <span className='text-blue-600 dark:text-blue-400'>
                        ₹{estimatedSubtotal.toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>

                  <button
                    type='submit'
                    disabled={submittingOrder}
                    className='w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-lg transition disabled:opacity-60'
                  >
                    {submittingOrder
                      ? 'Processing...'
                      : paymentMethod === 'pay_at_hotel'
                        ? 'Confirm Booking (Pay at Hotel)'
                        : `Pay ₹${estimatedSubtotal.toLocaleString('en-IN')} & Book`}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
