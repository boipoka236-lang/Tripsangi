import express from 'express';
import crypto from 'crypto';
import mongoose from 'mongoose';
import { protect } from '../middleware/auth.js';
import User from '../models/UserModel.js';
import Coupon from '../models/Imp/coupon.js';
import Order from '../models/Imp/Order.js';
import HotelOrder from '../models/Order/HotelOrder.js';
import MarketplaceLedgerEntry from '../models/MarketplaceLedgerEntry.js';
import { createRazorpayRefund, fetchRazorpayPaymentRefunds, fetchRazorpayPaymentTransfers, reverseRazorpayTransfer, RazorpayError } from '../services/razorpay.js';

const router = express.Router();

/* -------------------- SUPER ADMIN GUARD -------------------- */
function superAdminOnly(req, res, next) {
  if (req.user.role !== 'superadmin') {
    return res.status(403).json({ message: 'Super Admin access only' });
  }
  next();
}

/* ==================== ADMIN MANAGEMENT ==================== */

// Get all admins
router.get('/admins', protect, superAdminOnly, async (req, res) => {
  try {
    const admins = await User.find({ role: 'admin' }).select('-password');
    res.json(admins);
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch admins' });
  }
});

// Update admin permissions
router.put('/admins/:id/permissions', protect, superAdminOnly, async (req, res) => {
  try {
    const { permissions } = req.body;
    await User.findByIdAndUpdate(req.params.id, { permissions });
    res.json({ message: 'Admin permissions updated' });
  } catch (error) {
    res.status(500).json({ message: 'Failed to update permissions' });
  }
});

// Set admin service charge
router.put('/admins/:id/service-charge', protect, superAdminOnly, async (req, res) => {
  try {
    const { percent } = req.body;
    await User.findByIdAndUpdate(req.params.id, {
      serviceChargePercent: percent,
    });
    res.json({ message: 'Service charge updated' });
  } catch (error) {
    res.status(500).json({ message: 'Failed to update service charge' });
  }
});

// Block / Unblock admin
router.put('/admins/:id/status', protect, superAdminOnly, async (req, res) => {
  try {
    const { isBlocked } = req.body;
    await User.findByIdAndUpdate(req.params.id, { isBlocked });
    res.json({ message: 'Admin status updated' });
  } catch (error) {
    res.status(500).json({ message: 'Failed to update admin status' });
  }
});

/* ==================== COUPON MANAGEMENT ==================== */

// Create coupon
router.post('/coupons', protect, superAdminOnly, async (req, res) => {
  try {
    const coupon = new Coupon(req.body);
    await coupon.save();
    res.status(201).json(coupon);
  } catch (error) {
    res.status(500).json({ message: 'Failed to create coupon' });
  }
});

// Get all coupons
router.get('/coupons', protect, superAdminOnly, async (req, res) => {
  try {
    const coupons = await Coupon.find();
    res.json(coupons);
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch coupons' });
  }
});

// Delete coupon
router.delete('/coupons/:id', protect, superAdminOnly, async (req, res) => {
  try {
    await Coupon.findByIdAndDelete(req.params.id);
    res.json({ message: 'Coupon deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Failed to delete coupon' });
  }
});

/* ==================== ORDER / PAYMENT MANAGEMENT ==================== */

// Get all orders (Hotel + Platform)
router.get('/orders', protect, superAdminOnly, async (req, res) => {
  try {
    const [platformOrders, hotelOrders] = await Promise.all([
      Order.find().populate('user', 'name email').populate('admin', 'name email').sort({ createdAt: -1 }).lean(),
      HotelOrder.find()
        .populate('user', 'name email')
        .populate({
          path: 'hotel',
          select: 'name location admin manager',
          populate: [
            { path: 'admin', select: 'name email' },
            { path: 'manager', select: 'name email' },
          ],
        })
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    const combined = [
      ...hotelOrders.map((o) => ({
        ...o,
        orderType: 'hotel',
        totalAmount: o.totalPrice || 0,
      })),
      ...platformOrders.map((o) => ({ ...o, orderType: 'platform' })),
    ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    res.json(combined);
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch orders' });
  }
});

// Get total revenue & commission (Super Admin Dashboard)
router.get('/orders/stats', protect, superAdminOnly, async (req, res) => {
  try {
    const [orders, hotelOrders] = await Promise.all([Order.find(), HotelOrder.find()]);

    const platformAmount = orders.reduce((sum, o) => sum + (o.totalAmount || 0), 0);
    const paidHotelOrders = hotelOrders.filter((order) => order.paymentStatus === 'paid');
    const hotelAmount = paidHotelOrders.reduce((sum, order) => sum + (order.totalPrice || 0), 0);
    const totalAmount = platformAmount + hotelAmount;
    const totalCommission =
      orders.reduce((sum, o) => sum + (o.commissionAmount || 0), 0) +
      paidHotelOrders.reduce((sum, order) => sum + (order.commissionAmount || 0), 0);

    res.json({
      totalOrders: orders.length + hotelOrders.length,
      totalAmount,
      totalCommission,
    });
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch order statistics' });
  }
});

router.post('/hotel-orders/:id/refund', protect, superAdminOnly, async (req, res) => {
  let lockedBooking;
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid hotel booking ID.' });
    const original = await HotelOrder.findById(req.params.id);
    if (!original) return res.status(404).json({ message: 'Hotel booking not found.' });
    if (original.paymentStatus !== 'paid' || !original.transactionId) return res.status(409).json({ message: 'Only captured hotel payments can be refunded.' });

    const totalPaise = Number(original.totalAmountPaise) || Math.round(Number(original.totalPrice) * 100);
    const refundedBefore = Number(original.refundAmountPaise) || 0;
    const remainingPaise = totalPaise - refundedBefore;
    const isRecovery = ['pending', 'failed'].includes(original.refundStatus) && original.pendingRefundAmountPaise > 0 && original.refundRequestId;
    const amountPaise = isRecovery ? original.pendingRefundAmountPaise : (req.body.amountPaise === undefined ? remainingPaise : Number(req.body.amountPaise));
    if (!Number.isSafeInteger(amountPaise) || amountPaise < 100 || amountPaise > remainingPaise) {
      return res.status(400).json({ message: 'Refund amount must be at least ₹1 and no greater than the unrefunded booking balance.' });
    }
    if (original.refundStatus === 'pending' && !isRecovery) return res.status(409).json({ message: 'A refund request is already being processed.' });
    const requestId = isRecovery ? original.refundRequestId : crypto.randomUUID();
    lockedBooking = await HotelOrder.findOneAndUpdate(
      {
        _id: original._id,
        paymentStatus: 'paid',
        $and: [
          { $or: [{ refundAmountPaise: refundedBefore }, ...(refundedBefore === 0 ? [{ refundAmountPaise: { $exists: false } }] : [])] },
          { $or: isRecovery
            ? [{ refundStatus: original.refundStatus }]
            : [{ refundStatus: { $in: ['not_requested', 'processed'] } }, { refundStatus: { $exists: false } }] },
        ],
      },
      { $set: { refundStatus: 'pending', refundRequestId: requestId, pendingRefundAmountPaise: amountPaise } },
      { new: true },
    );
    if (!lockedBooking) return res.status(409).json({ message: 'Booking refund state changed; refresh and try again.' });

    const existingRefunds = await fetchRazorpayPaymentRefunds(lockedBooking.transactionId);
    let refund = existingRefunds.find((item) => item.notes?.refundRequestId === requestId);

    const cumulativeRefund = refundedBefore + amountPaise;
    const targetVendorReversal = totalPaise > 0
      ? Math.round((Number(lockedBooking.vendorAmountPaise) * cumulativeRefund) / totalPaise)
      : 0;
    if (targetVendorReversal > 0 && lockedBooking.vendor) {
      const vendor = await User.findById(lockedBooking.vendor).select('+razorpayLinkedAccountId');
      if (!vendor || !/^acc_[A-Za-z0-9]+$/.test(vendor.razorpayLinkedAccountId || '')) {
        throw new Error('The booking vendor Linked Account cannot be resolved for transfer reversal.');
      }
      const transfers = await fetchRazorpayPaymentTransfers(lockedBooking.transactionId);
      const routeTransfer = transfers.find((transfer) => (transfer.recipient || transfer.account) === vendor.razorpayLinkedAccountId);
      if (routeTransfer) {
        lockedBooking.razorpayTransferId = routeTransfer.id;
        const alreadyReversed = Number(routeTransfer.amount_reversed) || 0;
        const amountToReverse = Math.max(0, targetVendorReversal - alreadyReversed);
        if (amountToReverse > 0) {
          await reverseRazorpayTransfer(routeTransfer.id, amountToReverse, { bookingId: String(lockedBooking._id), refundRequestId: requestId });
        }
        const reversalEntryKey = `transfer-reversal:${routeTransfer.id}:${targetVendorReversal}`;
        await MarketplaceLedgerEntry.updateOne(
          { entryKey: reversalEntryKey },
          { $setOnInsert: { entryKey: reversalEntryKey, entryType: 'transfer_reversal', bookingId: lockedBooking._id, bookingModel: 'HotelOrder', category: 'hotel', vendor: lockedBooking.vendor, amountPaise: targetVendorReversal, transferId: routeTransfer.id, transferStatus: targetVendorReversal >= Number(routeTransfer.amount) ? 'reversed' : 'partially_reversed', sourceEventId: requestId } },
          { upsert: true },
        );
        lockedBooking.transferStatus = targetVendorReversal >= Number(routeTransfer.amount) ? 'reversed' : targetVendorReversal > 0 ? 'partially_reversed' : lockedBooking.transferStatus;
      }
    }

    if (!refund) {
      refund = await createRazorpayRefund(lockedBooking.transactionId, amountPaise, { bookingId: String(lockedBooking._id), refundRequestId: requestId });
    }
    if (refund.status === 'failed') throw new Error('Razorpay rejected the refund. Review the payment in the Razorpay dashboard before retrying.');
    if (refund.status !== 'processed') {
      lockedBooking.razorpayRefundId = refund.id;
      lockedBooking.transferStatus = lockedBooking.transferStatus;
      await lockedBooking.save();
      return res.status(202).json({ bookingId: lockedBooking._id, refundId: refund.id, refundStatus: 'pending', pendingRefundAmountPaise: amountPaise });
    }
    const refundAmount = Number(refund.amount) || amountPaise;
    await MarketplaceLedgerEntry.updateOne(
      { entryKey: `refund:${refund.id}` },
      { $setOnInsert: { entryKey: `refund:${refund.id}`, entryType: 'refund', bookingId: lockedBooking._id, bookingModel: 'HotelOrder', category: 'hotel', vendor: lockedBooking.vendor, amountPaise: refundAmount, paymentId: lockedBooking.transactionId, sourceEventId: requestId } },
      { upsert: true },
    );
    lockedBooking = await HotelOrder.findById(lockedBooking._id);
    if (!lockedBooking.refundIds?.includes(refund.id)) {
      await HotelOrder.updateOne(
        { _id: lockedBooking._id, refundIds: { $ne: refund.id } },
        { $inc: { refundAmountPaise: refundAmount }, $addToSet: { refundIds: refund.id } },
      );
      lockedBooking = await HotelOrder.findById(lockedBooking._id);
    }
    const finalRefundTotal = Number(lockedBooking.refundAmountPaise) || refundAmount;
    lockedBooking.refundStatus = 'processed';
    lockedBooking.razorpayRefundId = refund.id;
    lockedBooking.refundedAt = new Date();
    lockedBooking.refundRequestId = '';
    lockedBooking.pendingRefundAmountPaise = 0;
    if (finalRefundTotal >= totalPaise) {
      lockedBooking.paymentStatus = 'refunded';
      if (!['checked_in', 'checked_out', 'completed'].includes(lockedBooking.status)) lockedBooking.status = 'cancelled';
    }
    await lockedBooking.save();
    return res.json({ bookingId: lockedBooking._id, refundId: refund.id, refundStatus: lockedBooking.refundStatus, refundedAmountPaise: finalRefundTotal, paymentStatus: lockedBooking.paymentStatus, transferStatus: lockedBooking.transferStatus });
  } catch (error) {
    if (lockedBooking) {
      await HotelOrder.updateOne({ _id: lockedBooking._id, refundStatus: 'pending' }, { $set: { refundStatus: 'failed' } }).catch(() => {});
    }
    if (error instanceof RazorpayError) return res.status(error.statusCode).json({ message: error.message, recoverable: Boolean(lockedBooking?.refundRequestId) });
    console.error('Hotel booking refund failed:', error.message);
    return res.status(409).json({ message: error.message || 'Could not complete hotel booking refund.', recoverable: Boolean(lockedBooking?.refundRequestId) });
  }
});

// Get all users (for role promotion / overview)
router.get('/users', protect, superAdminOnly, async (req, res) => {
  try {
    const users = await User.find().select('-password').sort({ createdAt: -1 });
    res.json(users);
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch users' });
  }
});

// Update user role
router.put('/users/:id/role', protect, superAdminOnly, async (req, res) => {
  try {
    const { role } = req.body;
    if (!['user', 'vehicle_owner', 'admin', 'superadmin'].includes(role)) {
      return res.status(400).json({ message: 'Hotel owner roles are created through owner registration; hotel manager roles are assigned only by invitation.' });
    }
    const updated = await User.findByIdAndUpdate(req.params.id, { role }, { new: true }).select('-password');
    if (!updated) return res.status(404).json({ message: 'User not found' });
    res.json(updated);
  } catch (error) {
    res.status(500).json({ message: 'Failed to update user role' });
  }
});

export default router;
