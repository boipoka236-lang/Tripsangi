import mongoose from 'mongoose';

const marketplaceLedgerEntrySchema = new mongoose.Schema({
  entryKey: { type: String, required: true, unique: true, immutable: true },
  entryType: { type: String, enum: ['commission', 'vendor_share', 'gateway_fee', 'gateway_tax', 'transfer_state', 'refund', 'transfer_reversal'], required: true, immutable: true },
  bookingId: { type: mongoose.Schema.Types.ObjectId, required: true, immutable: true },
  bookingModel: { type: String, enum: ['HotelOrder', 'TransportOrder'], required: true, immutable: true },
  category: { type: String, required: true, immutable: true },
  vendor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', immutable: true },
  amountPaise: { type: Number, min: 0, required: true, immutable: true },
  commissionRateBps: { type: Number, min: 0, max: 10000, immutable: true },
  paymentId: { type: String, default: '', immutable: true },
  transferId: { type: String, default: '', immutable: true },
  transferStatus: { type: String, default: '', immutable: true },
  settlementStatus: { type: String, default: '', immutable: true },
  sourceEventId: { type: String, default: '', immutable: true },
  createdAt: { type: Date, default: Date.now, immutable: true },
});

marketplaceLedgerEntrySchema.index({ vendor: 1, createdAt: -1 });
marketplaceLedgerEntrySchema.index({ bookingId: 1, createdAt: -1 });

export default mongoose.model('MarketplaceLedgerEntry', marketplaceLedgerEntrySchema);
