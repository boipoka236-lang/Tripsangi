import mongoose from 'mongoose';

const hotelOrderSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },

    hotel: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Hotel',
      required: true,
    },

    checkInDate: {
      type: Date,
      required: true,
    },

    checkOutDate: {
      type: Date,
      required: true,
    },

    guests: {
      type: Number,
      default: 1,
    },

    adults: { type: Number, default: 1 },
    children: { type: Number, default: 0 },
    roomCount: { type: Number, min: 1, default: 1 },

    roomId: {
      type: String,
    },

    roomName: {
      type: String,
      default: 'Standard Room',
    },

    roomPrice: {
      type: Number,
      default: 0,
    },

    roomUnitIds: [{ type: String }],
    extraGuestCharges: { type: Number, default: 0 },
    taxAmount: { type: Number, default: 0 },
    commissionPercent: { type: Number, min: 0, max: 100, default: 15 },
    commissionAmount: { type: Number, min: 0, default: 0 },
    ownerAmount: { type: Number, min: 0, default: 0 },
    totalAmountPaise: { type: Number, min: 0, default: 0 },
    commissionAmountPaise: { type: Number, min: 0, default: 0 },
    vendorAmountPaise: { type: Number, min: 0, default: 0 },
    gatewayFeePaise: { type: Number, min: 0, default: 0 },
    gatewayTaxPaise: { type: Number, min: 0, default: 0 },
    vendor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    razorpayTransferId: { type: String, default: '', index: true },
    transferStatus: { type: String, enum: ['pending', 'created', 'processed', 'failed', 'reversed', 'partially_reversed'], default: 'pending' },
    settlementStatus: { type: String, enum: ['pending', 'settled', 'on_hold', 'failed'], default: 'pending' },

    totalPrice: {
      type: Number,
      required: true,
    },

    discountAmount: {
      type: Number,
      default: 0,
    },

    couponCode: {
      type: String,
      default: '',
    },

    paymentMethod: {
      type: String,
      enum: ['razorpay', 'pay_at_hotel'],
      default: 'razorpay',
    },

    paymentStatus: {
      type: String,
      enum: ['pending', 'paid', 'failed', 'refunded'],
      default: 'pending',
    },
    refundStatus: { type: String, enum: ['not_requested', 'pending', 'processed', 'failed'], default: 'not_requested' },
    refundAmountPaise: { type: Number, min: 0, default: 0 },
    razorpayRefundId: { type: String, default: '', index: true },
    refundIds: { type: [String], default: [] },
    refundedAt: { type: Date },
    refundRequestId: { type: String, default: '' },
    pendingRefundAmountPaise: { type: Number, min: 0, default: 0 },

    transactionId: {
      type: String,
      default: '',
    },
    razorpayOrderId: { type: String, default: '', index: true },
    paymentExpiresAt: { type: Date },

    status: {
      type: String,
      enum: ['pending', 'approved', 'confirmed', 'rejected', 'cancelled', 'checked_in', 'checked_out', 'completed'],
      default: 'pending',
    },

    checkedInAt: { type: Date },
    checkedInBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    checkedOutAt: { type: Date },
    checkedOutBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },

    cancellationRequested: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true },
);

export default mongoose.model('HotelOrder', hotelOrderSchema);
