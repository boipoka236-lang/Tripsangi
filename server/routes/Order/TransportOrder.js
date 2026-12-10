import express from 'express';
import mongoose from 'mongoose';
import TransportOrder from '../../models/Order/TransportOrder.js';
import Transport from '../../models/transport.js';
import { protect } from '../../middleware/auth.js';
import { getMarketplaceCommissionPercent, splitAmountPaise } from '../../services/marketplaceFinance.js';

const router = express.Router();

router.post('/', protect, async (req, res) => {
  let reservedTransportId = null;
  let reservedPassengers = 0;
  try {
    const { transportId, travelDate, passengers } = req.body;
    const passengerCount = Number(passengers);
    const travel = new Date(travelDate);
    if (!mongoose.isValidObjectId(transportId)) return res.status(400).json({ message: 'Select a valid transport' });
    if (!Number.isInteger(passengerCount) || passengerCount < 1 || passengerCount > 20) {
      return res.status(400).json({ message: 'Passenger count must be between 1 and 20' });
    }
    if (!Number.isFinite(travel.getTime()) || travel < new Date(new Date().setHours(0, 0, 0, 0))) {
      return res.status(400).json({ message: 'Choose a valid travel date' });
    }

    const transport = await Transport.findOneAndUpdate(
      { _id: transportId, availability: true, seats: { $gte: passengerCount } },
      { $inc: { seats: -passengerCount } },
      { new: true },
    );
    if (!transport) {
      const exists = await Transport.exists({ _id: transportId });
      return res.status(exists ? 409 : 404).json({
        message: exists ? 'Transport is unavailable or does not have enough seats' : 'Transport not found',
      });
    }

    reservedTransportId = transport._id;
    reservedPassengers = passengerCount;
    const totalPrice = passengerCount * transport.price;
    const allocation = splitAmountPaise(Math.round(totalPrice * 100), await getMarketplaceCommissionPercent());
    const order = await TransportOrder.create({
      user: req.user.id,
      transport: transport._id,
      travelDate: travel,
      passengers: passengerCount,
      totalPrice,
      vendor: transport.owner,
      commissionPercent: allocation.commissionPercent,
      totalAmountPaise: allocation.totalAmountPaise,
      commissionAmountPaise: allocation.commissionAmountPaise,
      vendorAmountPaise: allocation.vendorAmountPaise,
    });
    reservedTransportId = null;
    return res.status(201).json(order);
  } catch (error) {
    if (reservedTransportId) {
      try {
        await Transport.updateOne({ _id: reservedTransportId }, { $inc: { seats: reservedPassengers } });
      } catch (releaseError) {
        console.error('Failed to restore seats after transport booking error:', releaseError.message);
      }
    }
    console.error('Transport booking request failed:', error.message);
    return res.status(500).json({ message: 'Could not create transport booking request' });
  }
});

router.get('/my', protect, async (req, res) => {
  try {
    const orders = await TransportOrder.find({ user: req.user.id })
      .populate('transport', 'name type from to price images duration')
      .sort({ createdAt: -1 });
    res.json(orders);
  } catch (error) {
    console.error('Failed to load transport bookings:', error.message);
    res.status(500).json({ message: 'Could not load transport bookings' });
  }
});

router.post('/:id/cancel', protect, async (req, res) => {
  try {
    const order = await TransportOrder.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });
    if (order.user.toString() !== req.user.id) return res.status(403).json({ message: 'Unauthorized' });
    if (order.status !== 'pending') return res.status(409).json({ message: 'This booking can no longer be cancelled' });
    order.cancellationRequested = true;
    await order.save();
    return res.json({ message: 'Cancellation request submitted', status: order.status });
  } catch (error) {
    console.error('Failed to request transport cancellation:', error.message);
    return res.status(500).json({ message: 'Could not submit cancellation request' });
  }
});

export default router;
