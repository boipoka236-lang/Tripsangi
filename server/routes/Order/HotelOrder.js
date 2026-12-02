import express from 'express';
import HotelOrder from '../../models/Order/HotelOrder.js';
import Hotel from '../../models/hotel.js';
import Coupon from '../../models/Imp/coupon.js';
import { protect } from '../../middleware/auth.js';

const router = express.Router();

/* -------------------- CREATE ORDER WITH ROOM & PAYMENT -------------------- */
router.post('/', protect, async (req, res) => {
  try {
    const {
      hotelId,
      checkInDate,
      checkOutDate,
      guests = 1,
      roomId,
      roomName,
      paymentMethod = 'card',
      couponCode = '',
    } = req.body;

    const hotel = await Hotel.findById(hotelId);
    if (!hotel) {
      return res.status(404).json({ message: 'Hotel not found' });
    }

    const days = Math.round(
      (new Date(checkOutDate).getTime() - new Date(checkInDate).getTime()) / (1000 * 60 * 60 * 24),
    );

    if (days <= 0 || Number.isNaN(days)) {
      return res.status(400).json({ message: 'Invalid date range' });
    }

    // Resolve room price if a specific room variety was selected
    let selectedRoom = null;
    if (roomId && Array.isArray(hotel.rooms)) {
      selectedRoom = hotel.rooms.id(roomId);
    }
    const nightlyRate = selectedRoom ? selectedRoom.price : hotel.price;
    const baseTotal = days * nightlyRate;

    let discountAmount = 0;
    let appliedCoupon = '';
    if (couponCode && couponCode.trim()) {
      const coupon = await Coupon.findOne({ code: couponCode.trim().toUpperCase() });
      if (coupon) {
        const pct = coupon.discountPercent || coupon.discount || 10;
        discountAmount = Math.round((baseTotal * pct) / 100);
        appliedCoupon = coupon.code;
      }
    }

    const totalPrice = Math.max(0, baseTotal - discountAmount);
    const isInstantPay = ['card', 'upi', 'netbanking'].includes(paymentMethod);

    const order = await HotelOrder.create({
      user: req.user.id,
      hotel: hotelId,
      checkInDate,
      checkOutDate,
      guests,
      roomId: selectedRoom ? String(selectedRoom._id) : roomId || '',
      roomName: selectedRoom ? selectedRoom.name : roomName || 'Standard Room',
      roomPrice: nightlyRate,
      totalPrice,
      discountAmount,
      couponCode: appliedCoupon,
      paymentMethod,
      paymentStatus: isInstantPay ? 'paid' : 'pending',
      transactionId: isInstantPay ? `TXN-${Date.now()}` : '',
    });

    res.status(201).json(order);
  } catch (error) {
    console.error('❌ Order creation failed:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
});

/* -------------------- GET USER'S HOTEL ORDERS -------------------- */
router.get('/my', protect, async (req, res) => {
  try {
    const orders = await HotelOrder.find({ user: req.user.id })
      .populate('hotel', 'name location price images')
      .sort({ createdAt: -1 });

    res.json(orders);
  } catch (error) {
    console.error('❌ Failed to fetch orders:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
});

/* -------------------- REQUEST CANCELLATION -------------------- */
router.post('/:id/cancel', protect, async (req, res) => {
  try {
    const order = await HotelOrder.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });

    if (order.user.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    order.cancellationRequested = true;
    await order.save();

    res.json({ message: 'Cancellation request sent. Waiting for approval.' });
  } catch (error) {
    console.error('❌ Failed to request cancellation:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;
