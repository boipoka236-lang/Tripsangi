import crypto from 'crypto';
import express from 'express';
import HotelOrder from '../../models/Order/HotelOrder.js';
import TransportOrder from '../../models/Order/TransportOrder.js';
import MarketplaceLedgerEntry from '../../models/MarketplaceLedgerEntry.js';
import RazorpayWebhookEvent from '../../models/RazorpayWebhookEvent.js';

const router = express.Router();
const orderModels = [
  { model: HotelOrder, name: 'HotelOrder', category: 'hotel' },
  { model: TransportOrder, name: 'TransportOrder', category: 'transport' },
];

router.post('/razorpay', async (req, res) => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  const signature = req.get('x-razorpay-signature') || '';
  const eventId = req.get('x-razorpay-event-id') || '';
  if (!secret || !Buffer.isBuffer(req.rawBody) || !eventId) {
    return res.status(503).json({ message: 'Razorpay webhook is not configured' });
  }
  const expected = crypto.createHmac('sha256', secret).update(req.rawBody).digest();
  const provided = Buffer.from(signature, 'hex');
  if (provided.length !== expected.length || !crypto.timingSafeEqual(provided, expected)) {
    return res.status(400).json({ message: 'Invalid webhook signature' });
  }

  const event = req.body?.event;
  const transfer = req.body?.payload?.transfer?.entity;
  const refund = req.body?.payload?.refund?.entity;
  const payment = req.body?.payload?.payment?.entity;
  const transferEvents = ['transfer.created', 'transfer.processed', 'transfer.failed', 'transfer.reversed', 'transfer.partially_reversed'];
  const refundEvent = event === 'payment.refunded';
  if ((!transferEvents.includes(event) || !transfer?.id) && (!refundEvent || !refund?.id || !payment?.id)) {
    return res.json({ received: true, ignored: true });
  }

  const payloadHash = crypto.createHash('sha256').update(req.rawBody).digest('hex');
  try {
    const webhookRecord = await RazorpayWebhookEvent.findOneAndUpdate(
      { eventId },
      { $setOnInsert: { eventId, event, payloadHash } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    if (webhookRecord.processedAt) return res.json({ received: true, duplicate: true });

    if (refundEvent) {
      const booking = await HotelOrder.findOne({ transactionId: payment.id });
      if (booking) {
        const refundAmountPaise = Number(refund.amount) || 0;
        if (refundAmountPaise > 0) {
          const updated = await HotelOrder.findOneAndUpdate(
            { _id: booking._id, refundIds: { $ne: refund.id } },
            { $inc: { refundAmountPaise }, $addToSet: { refundIds: refund.id }, $set: { refundStatus: 'processed', razorpayRefundId: refund.id, refundedAt: new Date(), refundRequestId: '', pendingRefundAmountPaise: 0 } },
            { new: true },
          );
          if (updated) {
            const totalPaise = Number(updated.totalAmountPaise) || Math.round(Number(updated.totalPrice) * 100);
            if (updated.refundAmountPaise >= totalPaise) {
              updated.paymentStatus = 'refunded';
              if (!['checked_in', 'checked_out', 'completed'].includes(updated.status)) updated.status = 'cancelled';
              await updated.save();
            }
          }
        }
        await MarketplaceLedgerEntry.updateOne(
          { entryKey: `refund:${refund.id}` },
          { $setOnInsert: { entryKey: `refund:${refund.id}`, entryType: 'refund', bookingId: booking._id, bookingModel: 'HotelOrder', category: 'hotel', vendor: booking.vendor, amountPaise: refundAmountPaise, paymentId: payment.id, sourceEventId: eventId } },
          { upsert: true },
        );
      }
    } else {
      const bookingId = transfer.notes?.bookingId;
      const transferStatus = transfer.transfer_status || event.split('.')[1];
      const status = ['created', 'processed', 'failed', 'reversed', 'partially_reversed'].includes(transferStatus) ? transferStatus : 'pending';
      const settlementStatus = ['pending', 'settled', 'on_hold', 'failed'].includes(transfer.settlement_status) ? transfer.settlement_status : 'pending';
      let booking = null;
      let modelName = '';
      let category = '';
      for (const candidate of orderModels) {
        if (bookingId) booking = await candidate.model.findById(bookingId);
        if (!booking) booking = await candidate.model.findOne({ razorpayTransferId: transfer.id });
        if (booking) { modelName = candidate.name; category = candidate.category; break; }
      }
      if (booking) {
        booking.razorpayTransferId = transfer.id;
        booking.transferStatus = status;
        booking.settlementStatus = settlementStatus;
        await booking.save();
        const reversalAmount = Number(transfer.amount_reversed) || (status === 'reversed' ? Number(transfer.amount) : 0) || 0;
        const entryKey = status === 'reversed' || status === 'partially_reversed'
          ? `transfer-reversal:${transfer.id}:${reversalAmount || booking.vendorAmountPaise || 0}`
          : `webhook:${eventId}`;
        await MarketplaceLedgerEntry.updateOne(
          { entryKey },
          { $setOnInsert: {
            entryKey,
            entryType: status === 'reversed' || status === 'partially_reversed' ? 'transfer_reversal' : 'transfer_state',
            bookingId: booking._id,
            bookingModel: modelName,
            category,
            vendor: booking.vendor,
            amountPaise: status === 'reversed' || status === 'partially_reversed' ? reversalAmount : Number(transfer.amount) || booking.vendorAmountPaise || 0,
            transferId: transfer.id,
            transferStatus: status,
            settlementStatus,
            sourceEventId: eventId,
          } },
          { upsert: true },
        );
      }
    }
    await RazorpayWebhookEvent.updateOne({ eventId }, { $set: { processedAt: new Date() } });
    return res.json({ received: true });
  } catch (error) {
    console.error('Razorpay Route webhook processing failed:', error.message);
    return res.status(500).json({ message: 'Webhook processing failed; Razorpay may retry' });
  }
});

export default router;
