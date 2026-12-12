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
  Heart,
  MessageSquare,
  Send,
  Loader2,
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
  maxAdults?: number;
  maxChildren?: number;
  extraPersonCharge?: number;
}

interface HotelDetail {
  _id: string;
  name: string;
  location: string;
  description: string;
  price: number;
  rating: number;
  images?: string[] | string;
  coverImage?: string;
  image?: string;
  bestTime?: string;
  availableRooms?: number;
  coordinates?: { lat: number; lng: number };
  rooms?: RoomVariety[];
  likes?: string[];
  comments?: { _id: string; user?: { name?: string }; text: string; createdAt: string }[];
}

interface HotelReview {
  _id: string;
  rating: number;
  text: string;
  createdAt: string;
  user?: { name?: string };
}

interface EligibleBooking {
  _id: string;
  status: string;
  roomName: string;
}

interface BookingConfirmation {
  _id: string;
  roomName: string;
  paymentMethod: 'razorpay';
  paymentStatus: 'pending' | 'paid' | 'failed' | 'refunded';
  status: string;
  totalPrice: number;
  transactionId?: string;
}

interface RazorpayPaymentOrder {
  provider: 'razorpay';
  keyId: string;
  orderId: string;
  amount: number;
  currency: 'INR';
  timeout: number;
}

interface RazorpayCheckoutResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

declare global {
  interface Window {
    Razorpay?: new (options: {
      key: string;
      amount: number;
      currency: string;
      name: string;
      description: string;
      order_id: string;
      timeout: number;
      prefill: { name?: string; email?: string };
      theme: { color: string };
      handler: (response: RazorpayCheckoutResponse) => void;
      modal: { ondismiss: () => void };
    }) => {
      open: () => void;
      on: (event: 'payment.failed', callback: (response: { error?: { description?: string } }) => void) => void;
    };
  }
}

let razorpayCheckoutLoad: Promise<boolean> | undefined;

function loadRazorpayCheckout(): Promise<boolean> {
  if (window.Razorpay) return Promise.resolve(true);
  razorpayCheckoutLoad ??= new Promise<boolean>((resolve) => {
    const script = document.createElement('script');
    const finish = (loaded: boolean) => {
      window.clearTimeout(timer);
      script.onload = null;
      script.onerror = null;
      if (!loaded) script.remove();
      resolve(loaded);
    };
    const timer = window.setTimeout(() => finish(false), 15_000);
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => finish(Boolean(window.Razorpay));
    script.onerror = () => finish(false);
    document.body.appendChild(script);
  }).finally(() => { razorpayCheckoutLoad = undefined; });
  return razorpayCheckoutLoad;
}

const formatDateInput = (date: Date) =>
  new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);

function getImagesList(h: HotelDetail | null): string[] {
  if (!h) return [];
  if (Array.isArray(h.images) && h.images.length > 0) return h.images.filter(Boolean);
  if (typeof h.images === 'string' && h.images.trim()) return [h.images];
  if (h.image) return [h.image];
  if (h.coverImage) return [h.coverImage];
  return [];
}

export default function HotelDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [hotel, setHotel] = useState<HotelDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [hotelLoadError, setHotelLoadError] = useState('');
  const [availability, setAvailability] = useState<Record<string, number> | null>(null);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [availabilityError, setAvailabilityError] = useState('');
  const [selectedImage, setSelectedImage] = useState(0);

  // Room variety selection
  const [selectedRoomId, setSelectedRoomId] = useState<string>('');

  // Order & Payment state
  const [checkInDate, setCheckInDate] = useState(() =>
    formatDateInput(new Date(Date.now() + 86400000)),
  );
  const [checkOutDate, setCheckOutDate] = useState(() =>
    formatDateInput(new Date(Date.now() + 3 * 86400000)),
  );
  const [guests, setGuests] = useState(2);
  const [children, setChildren] = useState(0);
  const [roomCount, setRoomCount] = useState(1);
  const [couponCode, setCouponCode] = useState('');
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<BookingConfirmation | null>(null);
  const [reviews, setReviews] = useState<HotelReview[]>([]);
  const [eligibleBookings, setEligibleBookings] = useState<EligibleBooking[]>([]);
  const [selectedReviewBooking, setSelectedReviewBooking] = useState('');

  // Comments & Rating
  const [commentText, setCommentText] = useState('');
  const [userRating, setUserRating] = useState<number>(5);

  const fetchHotel = useCallback(async () => {
    if (!id) {
      setHotelLoadError('This hotel link is missing its hotel ID.');
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setHotelLoadError('');
      const res = await axios.get<HotelDetail>(`${API_BASE}/api/hotels/${id}`);
      setHotel(res.data);
      try {
        const reviewsRes = await axios.get<HotelReview[]>(`${API_BASE}/api/hotels/${id}/reviews`);
        setReviews(Array.isArray(reviewsRes.data) ? reviewsRes.data : []);
      } catch (reviewError) {
        console.error('Hotel reviews could not be loaded', reviewError);
        setReviews([]);
      }
      const token = localStorage.getItem('token');
      if (token) {
        try {
          const bookingsRes = await axios.get<(EligibleBooking & { hotel?: { _id?: string } | string })[]>(`${API_BASE}/api/orders/hotels/my`, {
            headers: { Authorization: `Bearer ${token}` },
            withCredentials: true,
          });
          const completed = Array.isArray(bookingsRes.data)
            ? bookingsRes.data.filter(
                (booking) =>
                  ['checked_out', 'completed'].includes(booking.status) &&
                  (typeof booking.hotel === 'string' ? booking.hotel : booking.hotel?._id) === res.data._id,
              )
            : [];
          setEligibleBookings(completed);
          setSelectedReviewBooking(completed[0]?._id ?? '');
        } catch (bookingError) {
          console.error('Eligible stays could not be loaded', bookingError);
          setEligibleBookings([]);
        }
      }
    } catch (error) {
      const apiMessage = axios.isAxiosError<{ message?: string }>(error)
        ? error.response?.data?.message
        : undefined;
      const message = apiMessage || (axios.isAxiosError(error) && !error.response
        ? 'The hotel service could not be reached. Check that the backend is running, then retry.'
        : 'Hotel details could not be loaded. Please retry.');
      console.error('Hotel details request failed', error);
      setHotelLoadError(message);
      setHotel(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchHotel();
  }, [fetchHotel]);

  useEffect(() => {
    if (!id || !checkInDate || !checkOutDate || new Date(checkOutDate) <= new Date(checkInDate)) {
      setAvailability(null);
      setAvailabilityLoading(false);
      setAvailabilityError('');
      return;
    }
    const controller = new AbortController();
    const fetchAvailability = async () => {
      setAvailabilityLoading(true);
      setAvailabilityError('');
      try {
        const response = await axios.get<{ rooms?: { _id: string; availableRooms: number }[] }>(
          `${API_BASE}/api/hotels/${id}/availability`,
          { params: { checkInDate, checkOutDate }, signal: controller.signal },
        );
        const roomAvailability: Record<string, number> = {};
        for (const room of Array.isArray(response.data.rooms) ? response.data.rooms : []) {
          roomAvailability[room._id] = Number.isFinite(room.availableRooms) ? room.availableRooms : 0;
        }
        setAvailability(roomAvailability);
      } catch {
        if (!controller.signal.aborted) {
          setAvailability({});
          setAvailabilityError('Room availability could not be checked. Please try changing your dates.');
        }
      } finally {
        if (!controller.signal.aborted) setAvailabilityLoading(false);
      }
    };
    void fetchAvailability();
    return () => controller.abort();
  }, [id, checkInDate, checkOutDate]);

  if (loading) {
    return (
      <div className='min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900'>
        <Loader2 className='h-10 w-10 animate-spin text-blue-600' />
      </div>
    );
  }

  if (!hotel) {
    return (
      <main className='min-h-screen bg-gray-50 px-4 py-16 dark:bg-gray-950'>
        <section className='mx-auto max-w-xl rounded-2xl border border-gray-200 bg-white p-6 text-center shadow-sm dark:border-gray-800 dark:bg-gray-900'>
          <h1 className='text-xl font-bold text-gray-900 dark:text-white'>Hotel details unavailable</h1>
          <p role='alert' className='mt-3 text-sm text-gray-600 dark:text-gray-300'>
            {hotelLoadError || 'Hotel details could not be loaded. Please retry.'}
          </p>
          <div className='mt-5 flex justify-center gap-3'>
            <button onClick={() => void fetchHotel()} className='rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white'>Retry</button>
            <button onClick={() => navigate('/hotels')} className='rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 dark:border-gray-700 dark:text-gray-200'>Browse hotels</button>
          </div>
        </section>
      </main>
    );
  }

  const images = getImagesList(hotel);
  const roomVarieties: RoomVariety[] = Array.isArray(hotel.rooms)
    ? hotel.rooms.map((room) => ({ ...room, availableRooms: availability?.[room._id] ?? 0 }))
    : [];

  const activeRoom =
    roomVarieties.find((r) => r._id === selectedRoomId) || roomVarieties[0] || null;

  const nights = Math.max(
    1,
    Math.round(
      (new Date(checkOutDate).getTime() - new Date(checkInDate).getTime()) / (1000 * 60 * 60 * 24),
    ) || 1,
  );
  const extraGuestEstimate = activeRoom
    ? Math.max(0, guests + children - (activeRoom.maxAdults ?? 2) * roomCount) *
      (activeRoom.extraPersonCharge ?? 0) * nights
    : 0;
  const estimatedSubtotal = activeRoom ? nights * activeRoom.price * roomCount + extraGuestEstimate : 0;

  const openRazorpayCheckout = (booking: BookingConfirmation & { payment?: RazorpayPaymentOrder }) => {
    const payment = booking.payment;
    if (!payment || payment.provider !== 'razorpay') {
      toast.error('Razorpay order details were not returned. No payment was taken.');
      return;
    }
    if (!window.Razorpay) {
      toast.error('Razorpay Checkout could not be loaded. Please try again.');
      return;
    }
    if (payment.timeout <= 0) {
      toast.error('The room hold expired. Please start checkout again.');
      return;
    }
    const checkout = new window.Razorpay({
      key: payment.keyId,
      amount: payment.amount,
      currency: payment.currency,
      name: 'TripSangi',
      description: `${hotel.name} · ${booking.roomName}`,
      order_id: payment.orderId,
      timeout: payment.timeout,
      prefill: { name: user?.name, email: user?.email },
      theme: { color: '#2563eb' },
      handler: async (response) => {
        try {
          const verified = await axios.post<{ booking: BookingConfirmation; paymentStatus: string }>(
            `${API_BASE}/api/orders/hotels/${booking._id}/razorpay/verify`,
            response,
            { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }, withCredentials: true },
          );
          if (verified.data.paymentStatus !== 'paid' || verified.data.booking.status !== 'confirmed') {
            throw new Error('Payment is not yet confirmed');
          }
          setConfirmedOrder(verified.data.booking);
          toast.success('Payment verified and hotel booking confirmed');
        } catch (error) {
          console.error('Razorpay verification failed', error);
          toast.error(`Payment could not be verified. Contact support with booking ID ${booking._id} before retrying.`);
        }
      },
      modal: { ondismiss: () => toast('Payment window closed. Your room is held briefly while you decide.') },
    });
    checkout.on('payment.failed', (response) => {
      toast.error(response.error?.description || 'Razorpay payment failed. Your booking is not confirmed.');
    });
    checkout.open();
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingOrder) return;
    const token = localStorage.getItem('token');
    if (!token || !user) {
      toast.error('Please login to complete your booking');
      navigate('/login');
      return;
    }

    if (!activeRoom) {
      toast.error('This hotel has no bookable room categories yet');
      return;
    }
    try {
      setSubmittingOrder(true);
      if (!(await loadRazorpayCheckout())) {
        toast.error('Razorpay Checkout could not be loaded. Please try again.');
        return;
      }
      const res = await axios.post<BookingConfirmation & { payment?: RazorpayPaymentOrder }>(
        `${API_BASE}/api/orders/hotels`,
        {
          hotelId: hotel._id,
          checkInDate,
          checkOutDate,
          guests,
          adults: guests,
          children,
          roomCount,
          roomId: activeRoom._id,
          paymentMethod: 'razorpay',
          couponCode,
        },
        {
          headers: { Authorization: `Bearer ${token}` },
          withCredentials: true,
        },
      );
      openRazorpayCheckout(res.data);
    } catch (error: unknown) {
      toast.error(axios.isAxiosError<{ message?: string }>(error)
        ? error.response?.data?.message || 'Booking failed'
        : 'Booking failed');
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
    if (!selectedReviewBooking) return toast.error('A completed stay is required before reviewing');
    if (!commentText.trim() && userRating < 1) return;
    try {
      const response = await axios.post<HotelReview>(
        `${API_BASE}/api/hotels/${hotel._id}/reviews`,
        { bookingId: selectedReviewBooking, rating: userRating, text: commentText.trim() },
        { headers: { Authorization: `Bearer ${token}` }, withCredentials: true },
      );
      setReviews((previous) => [response.data, ...previous]);
      setEligibleBookings((previous) => previous.filter((booking) => booking._id !== selectedReviewBooking));
      setSelectedReviewBooking('');
      setCommentText('');
      fetchHotel();
      toast.success('Verified review submitted');
    } catch (error: unknown) {
      toast.error(axios.isAxiosError<{ message?: string }>(error)
        ? error.response?.data?.message || 'Failed to submit verified review'
        : 'Failed to submit verified review');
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
                  {hotel.rating > 0 ? hotel.rating.toFixed(1) : 'Not rated'}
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
                {availabilityLoading && <p role='status' className='text-sm text-gray-500'>Checking room availability for these dates…</p>}
                {availabilityError && <p role='alert' className='text-sm text-red-600'>{availabilityError}</p>}
                {roomVarieties.length === 0 ? (
                  <p className='rounded-xl bg-gray-50 p-4 text-sm text-gray-500 dark:bg-gray-800'>No room categories are available for this hotel yet.</p>
                ) : roomVarieties.map((room) => {
                  const isSelected = activeRoom?._id === room._id;
                  return (
                    <div
                      key={room._id}
                      onClick={() => { setSelectedRoomId(room._id); setRoomCount(1); }}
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
                          <span className={`text-xs font-semibold ${room.availableRooms > 0 ? 'text-green-600' : 'text-red-600'}`}>
                            {room.availableRooms > 0 ? `${room.availableRooms} rooms available` : 'No rooms available for these dates'}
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

            {/* Reviews & Star Rating */}
            <section className='bg-white dark:bg-gray-900 rounded-3xl p-6 border border-gray-200 dark:border-gray-800 space-y-5'>
              <div className='flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-gray-100 dark:border-gray-800'>
                <h2 className='text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2'>
                  <MessageSquare className='h-5 w-5 text-blue-600' />
                  Guest Ratings & Reviews ({reviews.length})
                </h2>

                <div className='flex items-center gap-2'>
                  <span className='text-xs font-semibold text-gray-500'>Your rating:</span>
                  <div className='flex items-center gap-1'>
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type='button'
                        onClick={() => setUserRating(star)}
                        className='p-0.5 hover:scale-110 transition disabled:opacity-50'
                        title={`Rate ${star} stars`}
                      >
                        <Star
                          className={`h-5 w-5 ${
                            star <= userRating
                              ? 'text-yellow-500 fill-yellow-500'
                              : 'text-gray-300 dark:text-gray-600'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {eligibleBookings.length > 0 ? (
              <form onSubmit={handleAddComment} className='space-y-2'>
                <label className='block text-xs font-medium text-gray-500' htmlFor='review-booking'>Completed stay</label>
                <select id='review-booking' value={selectedReviewBooking} onChange={(event) => setSelectedReviewBooking(event.target.value)} className='w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-800'>
                  {eligibleBookings.map((booking) => <option key={booking._id} value={booking._id}>{booking.roomName} · {booking._id.slice(-6)}</option>)}
                </select>
                <input
                  type='text'
                  placeholder='Write a review (optional)...'
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  className='flex-1 px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-sm text-gray-900 dark:text-white'
                />
                <button type='submit' className='px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold flex items-center gap-1'>
                  <Send className='h-4 w-4' /> Post
                </button>
              </form>
              ) : <p className='text-xs text-gray-500'>Only guests with a completed stay can submit a verified review.</p>}

              <div className='space-y-3'>
                {reviews.map((c) => (
                  <div
                    key={c._id}
                    className='p-3 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-100 dark:border-gray-700'
                  >
                    <p className='text-xs font-bold text-gray-900 dark:text-white'>
                      {c.user?.name || 'Traveler'} · {c.rating}/5 · {new Date(c.createdAt).toLocaleDateString()}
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
                    Booking Confirmed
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
                      <span className='uppercase font-semibold'>Razorpay</span>
                    </p>
                    <p>
                      <span className='text-gray-500'>Booking Status:</span>{' '}
                      <span className='uppercase font-bold text-amber-600'>
                        {confirmedOrder.status}
                      </span>
                    </p>
                    <p className='text-base font-extrabold text-blue-600 pt-2'>
                      Amount paid: ₹{confirmedOrder.totalPrice.toLocaleString('en-IN')}
                    </p>
                    {confirmedOrder.transactionId && <p className='font-mono text-gray-500'>Payment ID: {confirmedOrder.transactionId}</p>}
                  </div>
                  <button
                    onClick={() => setConfirmedOrder(null)}
                    className='w-full py-2.5 rounded-xl bg-blue-600 text-white font-semibold text-sm'
                  >
                    Book Another Room
                  </button>
                </div>
              ) : activeRoom ? (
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
                        min={formatDateInput(new Date())}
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
                        min={checkInDate}
                        value={checkOutDate}
                        onChange={(e) => setCheckOutDate(e.target.value)}
                        className='w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-xs text-gray-900 dark:text-white'
                      />
                    </div>
                  </div>

                  <div>
                    <label className='block text-xs text-gray-500 mb-1'>Adults and children</label>
                    <div className='grid grid-cols-3 gap-2'>
                      <input
                        type='number'
                        aria-label='Rooms'
                        min={1}
                        max={Math.max(1, activeRoom.availableRooms)}
                        value={roomCount}
                        onChange={(e) => setRoomCount(Math.max(1, Math.min(Number(e.target.value) || 1, Math.max(1, activeRoom.availableRooms))))}
                        className='w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white'
                      />
                      <input
                        type='number'
                        aria-label='Adults'
                        min={1}
                        max={(activeRoom.maxAdults ?? 20) * roomCount}
                        value={guests}
                        onChange={(e) => setGuests(Number(e.target.value) || 1)}
                        className='w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white'
                      />
                      <input
                        type='number'
                        aria-label='Children'
                        min={0}
                        max={(activeRoom.maxChildren ?? 0) * roomCount}
                        value={children}
                        onChange={(e) => setChildren(Number(e.target.value) || 0)}
                        className='w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white'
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

                  <p className='text-xs text-gray-500'>Secure online payment powered by Razorpay.</p>

                  <div className='pt-3 border-t border-gray-200 dark:border-gray-800 space-y-1 text-sm'>
                    <div className='flex justify-between text-gray-600 dark:text-gray-400'>
                      <span>
                        ₹{activeRoom.price.toLocaleString('en-IN')} × {roomCount} room(s) × {nights} night(s)
                      </span>
                      <span>₹{estimatedSubtotal.toLocaleString('en-IN')}</span>
                    </div>
                  {extraGuestEstimate > 0 && (
                    <div className='flex justify-between text-xs text-gray-500'>
                      <span>Extra guest charges</span>
                      <span>₹{extraGuestEstimate.toLocaleString('en-IN')}</span>
                    </div>
                  )}
                    <div className='flex justify-between text-lg font-extrabold text-gray-900 dark:text-white pt-1'>
                      <span>Total</span>
                      <span className='text-blue-600 dark:text-blue-400'>
                        ₹{estimatedSubtotal.toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>

                  <button
                    type='submit'
                    disabled={submittingOrder || availabilityLoading || Boolean(availabilityError) || activeRoom.availableRooms < roomCount}
                    className='w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-lg transition disabled:opacity-60'
                  >
                    {submittingOrder
                      ? 'Processing...'
                      : activeRoom.availableRooms < roomCount
                        ? 'No Rooms Available'
                        : `Continue to Razorpay · ₹${estimatedSubtotal.toLocaleString('en-IN')}`}
                  </button>
                </form>
              ) : (
                <p className='text-sm text-gray-500'>Booking is unavailable until this hotel adds a room category.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
