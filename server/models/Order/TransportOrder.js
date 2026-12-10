import mongoose from 'mongoose';

const transportOrderSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },

    transport: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Transport',
      required: true,
    },

    travelDate: {
      type: Date,
      required: true,
    },

    passengers: {
      type: Number,
      required: true,
      min: 1,
    },

    totalPrice: {
      type: Number,
      required: true,
    },
    vendor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    commissionPercent: { type: Number, min: 0, max: 100, default: 15 },
    totalAmountPaise: { type: Number, min: 0, default: 0 },
    commissionAmountPaise: { type: Number, min: 0, default: 0 },
    vendorAmountPaise: { type: Number, min: 0, default: 0 },
    paymentStatus: { type: String, enum: ['created', 'authorized', 'captured', 'failed', 'refunded'], default: 'created' },
    paymentId: { type: String, default: '', index: true },
    razorpayOrderId: { type: String, default: '', index: true },
    razorpayTransferId: { type: String, default: '', index: true },
    transferStatus: { type: String, enum: ['pending', 'created', 'processed', 'failed', 'reversed'], default: 'pending' },
    settlementStatus: { type: String, enum: ['pending', 'settled', 'on_hold', 'failed'], default: 'pending' },

    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'cancelled'],
      default: 'pending',
    },

    cancellationRequested: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true },
);

export default mongoose.model('TransportOrder', transportOrderSchema);
