import express from 'express';
import mongoose from 'mongoose';
import HotelOrder from '../../models/Order/HotelOrder.js';
import Hotel from '../../models/hotel.js';
import Coupon from '../../models/Imp/coupon.js';
import { ensureHotelRoomIds } from '../../utils/ensureHotelRoomIds.js';
import { createRazorpayOrder, RazorpayError, verifyCapturedRazorpayPayment } from '../../services/razorpay.js';
import { protect } from '../../middleware/auth.js';
import { getMarketplaceCommissionPercent, makeRouteTransfer, recordCapturedBookingAllocation, requireHotelMarketplaceVendor, splitAmountPaise, VendorEligibilityError } from '../../services/marketplaceFinance.js';
import { isSellablePhysicalRoom } from '../../services/hotelRoomOperations.js';

const router = express.Router();

router.post('/', protect, async (req, res) => {
  let reservationId = null;
  let reservationHotelId = null;
  let reservationRoomId = null;
  let couponClaimedId = null;
  try {
    const {
      hotelId,
      checkInDate,
      checkOutDate,
      guests = 1,
      adults = guests,
      children = 0,
      roomCount = 1,
      roomId,
      paymentMethod = 'razorpay',
      couponCode = '',
    } = req.body;

    if (!mongoose.isValidObjectId(hotelId) || !mongoose.isValidObjectId(roomId)) {
      return res.status(400).json({ message: 'Select a valid hotel room' });
    }
    const adultCount = Number(adults);
    const childCount = Number(children);
    const requestedRoomCount = Number(roomCount);
    if (!Number.isInteger(adultCount) || adultCount < 1 || adultCount > 20 || !Number.isInteger(childCount) || childCount < 0 || childCount > 20) {
      return res.status(400).json({ message: 'Guest count must be between 1 and 20' });
    }
    if (!Number.isInteger(requestedRoomCount) || requestedRoomCount < 1 || requestedRoomCount > 10) {
      return res.status(400).json({ message: 'Room count must be between 1 and 10' });
    }
    if (paymentMethod !== 'razorpay') {
      return res.status(400).json({ message: 'Hotel bookings require online Razorpay payment.' });
    }

    const dateOnlyPattern = /^\d{4}-\d{2}-\d{2}$/;
    if (typeof checkInDate !== 'string' || typeof checkOutDate !== 'string' || !dateOnlyPattern.test(checkInDate) || !dateOnlyPattern.test(checkOutDate)) {
      return res.status(400).json({ message: 'Choose valid check-in and check-out dates' });
    }
    const checkIn = new Date(`${checkInDate}T00:00:00.000Z`);
    const checkOut = new Date(`${checkOutDate}T00:00:00.000Z`);
    const todayUtc = new Date().toISOString().slice(0, 10);
    if (
      !Number.isFinite(checkIn.getTime()) ||
      !Number.isFinite(checkOut.getTime()) ||
      checkIn.toISOString().slice(0, 10) !== checkInDate ||
      checkOut.toISOString().slice(0, 10) !== checkOutDate ||
      checkInDate < todayUtc ||
      checkOut <= checkIn
    ) {
      return res.status(400).json({ message: 'Choose a future check-in and a later check-out date' });
    }

    await ensureHotelRoomIds(hotelId);
    const hotel = await Hotel.findById(hotelId);
    if (!hotel) return res.status(404).json({ message: 'Hotel not found' });
    if (!Array.isArray(hotel.rooms) || hotel.rooms.length === 0) {
      return res.status(409).json({ message: 'This hotel has no room inventory configured yet' });
    }
    if (hotel.status && hotel.status !== 'approved') {
      return res.status(409).json({ message: 'This hotel is not accepting bookings' });
    }

    const selectedRoom = hotel.rooms.id(roomId);
    if (!selectedRoom) return res.status(404).json({ message: 'Room category not found' });
    if (adultCount > selectedRoom.maxAdults * requestedRoomCount || childCount > selectedRoom.maxChildren * requestedRoomCount) {
      return res.status(400).json({ message: 'Guest count exceeds this room category capacity' });
    }

    const nights = Math.ceil((checkOut.getTime() - checkIn.getTime()) / 86400000);
    const overlappingReservations = (selectedRoom.reservations ?? []).filter((reservation) =>
      (reservation.status === 'confirmed' || (reservation.status === 'pending' && (!reservation.expiresAt || reservation.expiresAt > new Date()))) &&
      reservation.checkInDate < checkOut && reservation.checkOutDate > checkIn,
    );
    const reservedUnitIds = new Set(overlappingReservations.flatMap((reservation) => reservation.unitIds ?? []));
    const legacyReservedCount = overlappingReservations.filter((reservation) => !reservation.unitIds?.length)
      .reduce((count, reservation) => count + (Number(reservation.roomCount) || 1), 0);
    const availablePhysicalRooms = selectedRoom.physicalRooms?.length
      ? selectedRoom.physicalRooms.filter((unit) => isSellablePhysicalRoom(unit) && !reservedUnitIds.has(String(unit._id))).slice(legacyReservedCount)
      : [];
    if (selectedRoom.physicalRooms?.length && availablePhysicalRooms.length < requestedRoomCount) {
      return res.status(409).json({ message: 'No clean physical rooms in this category are available for those dates.' });
    }
    const reservedUnitIdsForBooking = availablePhysicalRooms.slice(0, requestedRoomCount).map((unit) => String(unit._id));
    const extraGuestCharges =
      Math.max(0, adultCount + childCount - selectedRoom.maxAdults * requestedRoomCount) * selectedRoom.extraPersonCharge * nights;
    const subtotal = nights * selectedRoom.price * requestedRoomCount + extraGuestCharges;
    let discountAmount = 0;
    let appliedCoupon = '';
    let couponToIncrement = null;
    if (typeof couponCode === 'string' && couponCode.trim()) {
      const coupon = await Coupon.findOne({
        code: couponCode.trim().toUpperCase(),
        isActive: true,
        $and: [
          { $or: [{ expiryDate: { $exists: false } }, { expiryDate: null }, { expiryDate: { $gt: new Date() } }] },
          { $or: [{ usageLimit: { $exists: false } }, { usageLimit: null }, { $expr: { $lt: ['$usedCount', '$usageLimit'] } }] },
        ],
      });
      if (coupon) {
        const percentage = Math.max(0, Math.min(100, Number(coupon.discountPercent ?? coupon.discount ?? 0)));
        discountAmount = Math.round((subtotal * percentage) / 100);
        if (coupon.maxDiscountAmount) discountAmount = Math.min(discountAmount, coupon.maxDiscountAmount);
        appliedCoupon = coupon.code;
        couponToIncrement = coupon;
      }
    }

    const taxAmount = 0;
    const totalPrice = Math.max(0, subtotal - discountAmount + taxAmount);
    const totalAmountPaise = Math.round(totalPrice * 100);
    const commissionPercent = await getMarketplaceCommissionPercent(hotel._id);
    const allocation = splitAmountPaise(totalAmountPaise, commissionPercent);
    const commissionAmount = allocation.commissionAmountPaise / 100;
    const vendor = await requireHotelMarketplaceVendor(hotel);
    const booking = new HotelOrder({
      user: req.user.id,
      hotel: hotel._id,
      checkInDate: checkIn,
      checkOutDate: checkOut,
      guests: adultCount + childCount,
      adults: adultCount,
      children: childCount,
      roomCount: requestedRoomCount,
      roomId: String(selectedRoom._id),
      roomName: selectedRoom.name,
      roomPrice: selectedRoom.price,
      roomUnitIds: reservedUnitIdsForBooking,
      extraGuestCharges,
      taxAmount,
      commissionPercent,
      commissionAmount,
      ownerAmount: allocation.vendorAmountPaise / 100,
      vendor: vendor?._id,
      ...allocation,
      totalPrice,
      discountAmount,
      couponCode: appliedCoupon,
      paymentMethod,
      paymentStatus: 'pending',
      status: 'pending',
    });

    const roomObjectId = new mongoose.Types.ObjectId(String(selectedRoom._id));
    const paymentExpiresAt = new Date(Date.now() + 10 * 60 * 1000);
    const reservation = await Hotel.findOneAndUpdate(
      {
        _id: hotel._id,
        rooms: { $elemMatch: { _id: roomObjectId, availabilityStatus: { $in: ['available', null] } } },
        ...(reservedUnitIdsForBooking.length ? {
          rooms: { $elemMatch: {
            _id: roomObjectId,
            availabilityStatus: { $in: ['available', null] },
            reservations: { $not: { $elemMatch: {
              unitIds: { $in: reservedUnitIdsForBooking },
              checkInDate: { $lt: checkOut },
              checkOutDate: { $gt: checkIn },
              $or: [
                { status: 'confirmed' },
                { status: 'pending', $or: [{ expiresAt: { $exists: false } }, { expiresAt: null }, { expiresAt: { $gt: new Date() } }] },
              ],
            } } },
          } },
        } : {}),
        $expr: {
          $let: {
            vars: {
              category: {
                $arrayElemAt: [
                  { $filter: { input: '$rooms', as: 'room', cond: { $eq: ['$$room._id', roomObjectId] } } },
                  0,
                ],
              },
            },
            in: {
              $lte: [
                {
                  $add: [
                    {
                      $sum: {
                        $map: {
                          input: {
                            $filter: {
                              input: { $ifNull: ['$$category.reservations', []] },
                              as: 'item',
                              cond: {
                                $and: [
                                  { $lt: ['$$item.checkInDate', checkOut] },
                                  { $gt: ['$$item.checkOutDate', checkIn] },
                                  { $in: ['$$item.status', ['pending', 'confirmed']] },
                                  {
                                    $or: [
                                      { $eq: ['$$item.status', 'confirmed'] },
                                      { $eq: [{ $ifNull: ['$$item.expiresAt', null] }, null] },
                                      { $gt: ['$$item.expiresAt', new Date()] },
                                    ],
                                  },
                                ],
                              },
                            },
                          },
                          as: 'item',
                          in: { $ifNull: ['$$item.roomCount', 1] },
                        },
                      },
                    },
                    requestedRoomCount,
                  ],
                },
                {
                  $cond: [
                    { $gt: [{ $size: { $ifNull: ['$$category.physicalRooms', []] } }, 0] },
                    {
                      $size: {
                        $filter: {
                          input: '$$category.physicalRooms',
                          as: 'physicalRoom',
                          cond: {
                            $and: [
                              { $eq: ['$$physicalRoom.status', 'available'] },
                              { $in: [{ $ifNull: ['$$physicalRoom.housekeepingStatus', 'clean'] }, ['clean', 'inspected']] },
                            ],
                          },
                        },
                      },
                    },
                    { $ifNull: ['$$category.totalRooms', '$$category.availableRooms'] },
                  ],
                },
              ],
            },
          },
        },
      },
      {
        $push: {
          'rooms.$.reservations': {
            bookingId: booking._id,
            checkInDate: checkIn,
            checkOutDate: checkOut,
            roomCount: requestedRoomCount,
            unitIds: reservedUnitIdsForBooking,
            status: 'pending',
            expiresAt: paymentExpiresAt,
          },
        },
      },
      { new: true },
    );

    if (!reservation) {
      return res.status(409).json({ message: 'No rooms in this category are available for those dates' });
    }
    reservationId = booking._id;
    reservationHotelId = hotel._id;
    reservationRoomId = roomObjectId;

    if (couponToIncrement) {
      const couponUse = await Coupon.updateOne(
        {
          _id: couponToIncrement._id,
          isActive: true,
          $or: [
            { usageLimit: { $exists: false } },
            { usageLimit: null },
            { $expr: { $lt: ['$usedCount', '$usageLimit'] } },
          ],
        },
        { $inc: { usedCount: 1 } },
      );
      if (couponUse.modifiedCount !== 1) {
        await Hotel.updateOne(
          { _id: hotel._id },
          { $pull: { 'rooms.$[room].reservations': { bookingId: booking._id } } },
          { arrayFilters: [{ 'room._id': roomObjectId }] },
        );
        reservationId = null;
        return res.status(409).json({ message: 'This coupon has reached its usage limit' });
      }
      couponClaimedId = couponToIncrement._id;
    }

    const transfer = makeRouteTransfer({ vendor, amountPaise: allocation.vendorAmountPaise, bookingId: booking._id, category: 'hotel' });
    const razorpayOrder = await createRazorpayOrder({
      bookingId: booking._id,
      amountPaise: totalAmountPaise,
      notes: { bookingId: String(booking._id), hotelId: String(hotel._id), userId: String(req.user.id) },
      transfers: transfer ? [transfer] : [],
    });
    booking.razorpayOrderId = razorpayOrder.id;
    booking.paymentExpiresAt = paymentExpiresAt;

    await booking.save();

    reservationId = null;
    couponClaimedId = null;
    const response = booking.toObject();
    response.payment = {
      provider: 'razorpay',
      keyId: razorpayOrder.keyId,
      orderId: razorpayOrder.id,
      amount: razorpayOrder.amount,
      currency: razorpayOrder.currency,
      timeout: Math.max(0, Math.floor((paymentExpiresAt.getTime() - Date.now()) / 1000)),
    };
    return res.status(201).json(response);
  } catch (error) {
    if (reservationId && reservationHotelId && reservationRoomId) {
      try {
        await Hotel.updateOne(
          { _id: reservationHotelId },
          { $pull: { 'rooms.$[room].reservations': { bookingId: reservationId } } },
          { arrayFilters: [{ 'room._id': reservationRoomId }] },
        );
      } catch (cleanupError) {
        console.error('Failed to release hotel room reservation:', cleanupError.message);
      }
    }
    if (couponClaimedId) {
      try {
        await Coupon.updateOne({ _id: couponClaimedId }, { $inc: { usedCount: -1 } });
      } catch (cleanupError) {
        console.error('Failed to release coupon usage after hotel booking error:', cleanupError.message);
      }
    }
    console.error('Hotel booking request failed:', error.message);
    const status = error instanceof RazorpayError || error instanceof VendorEligibilityError ? error.statusCode : 500;
    return res.status(status).json({ message: error.message || 'Could not create booking request' });
  }
});

router.post('/:id/razorpay/verify', protect, async (req, res) => {
  try {
    const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = req.body;
    if (![orderId, paymentId, signature].every((value) => typeof value === 'string' && value.length > 0)) {
      return res.status(400).json({ message: 'Payment verification details are incomplete' });
    }
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid booking ID' });
    const booking = await HotelOrder.findOne({ _id: req.params.id, user: req.user.id });
    if (!booking) return res.status(404).json({ message: 'Booking not found' });
    if (booking.paymentStatus === 'paid' && booking.razorpayOrderId === orderId) {
      await recordCapturedBookingAllocation(booking, 'hotel', 'HotelOrder');
      return res.json({ booking, paymentStatus: 'paid' });
    }
    if (booking.paymentMethod !== 'razorpay' || booking.razorpayOrderId !== orderId) {
      return res.status(409).json({ message: 'Payment order does not match this booking' });
    }
    if (booking.paymentStatus !== 'pending' || booking.status !== 'pending') {
      return res.status(409).json({ message: 'This booking is no longer pending payment.' });
    }
    const roomId = new mongoose.Types.ObjectId(booking.roomId);
    const findActiveHold = () => ({
      _id: booking.hotel,
      rooms: {
        $elemMatch: {
          _id: roomId,
          reservations: {
            $elemMatch: {
              bookingId: booking._id,
              $or: [
                { status: 'confirmed' },
                { status: 'pending', $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }] },
              ],
            },
          },
        },
      },
    });
    if (!(await Hotel.exists(findActiveHold()))) {
      return res.status(409).json({ message: 'Your room hold expired. If you were charged, contact support with your booking ID.' });
    }
    const payment = await verifyCapturedRazorpayPayment({
      orderId,
      paymentId,
      signature,
      amountPaise: Math.round(booking.totalPrice * 100),
    });
    const reservationConfirmation = await Hotel.updateOne(
      findActiveHold(),
      {
        $set: { 'rooms.$[room].reservations.$[reservation].status': 'confirmed' },
        $unset: { 'rooms.$[room].reservations.$[reservation].expiresAt': '' },
      },
      { arrayFilters: [{ 'room._id': roomId }, { 'reservation.bookingId': booking._id }] },
    );
    if (reservationConfirmation.matchedCount !== 1) {
      return res.status(409).json({ message: 'Payment was received, but this room hold could not be found. Contact support with your booking ID.' });
    }
    booking.paymentStatus = 'paid';
    booking.transactionId = payment.id;
    booking.gatewayFeePaise = Number.isSafeInteger(payment.fee) && payment.fee > 0 ? payment.fee : 0;
    booking.gatewayTaxPaise = Number.isSafeInteger(payment.tax) && payment.tax > 0 ? payment.tax : 0;
    booking.status = 'confirmed';
    booking.paymentExpiresAt = undefined;
    await booking.save();
    await recordCapturedBookingAllocation(booking, 'hotel', 'HotelOrder');
    return res.json({ booking, paymentStatus: 'paid' });
  } catch (error) {
    console.error('Razorpay hotel payment verification failed:', error.message);
    const status = error instanceof RazorpayError ? error.statusCode : 500;
    return res.status(status).json({ message: error.message || 'Could not verify payment' });
  }
});

router.get('/my', protect, async (req, res) => {
  try {
    const orders = await HotelOrder.find({ user: req.user.id })
      .populate('hotel', 'name location price images')
      .sort({ createdAt: -1 });
    res.json(orders);
  } catch (error) {
    console.error('Failed to fetch hotel bookings:', error.message);
    res.status(500).json({ message: 'Could not fetch bookings' });
  }
});

router.post('/:id/cancel', protect, async (req, res) => {
  try {
    const order = await HotelOrder.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Booking not found' });
    if (order.user.toString() !== req.user.id) return res.status(403).json({ message: 'Not authorized' });
    if (['cancelled', 'rejected', 'checked_out', 'completed'].includes(order.status)) {
      return res.status(409).json({ message: 'This booking can no longer be cancelled' });
    }
    order.cancellationRequested = true;
    await order.save();
    res.json({ message: 'Cancellation request submitted', status: order.status });
  } catch (error) {
    console.error('Failed to request hotel booking cancellation:', error.message);
    res.status(500).json({ message: 'Could not submit cancellation request' });
  }
});

export default router;
