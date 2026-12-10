import mongoose from 'mongoose';

const hotelOwnerBankVerificationSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
  holderEncrypted: { type: String, required: true, select: false },
  accountNumberEncrypted: { type: String, required: true, select: false },
  accountNumberLast4: { type: String, required: true },
  ifscEncrypted: { type: String, required: true, select: false },
  bankNameEncrypted: { type: String, required: true, select: false },
  status: { type: String, enum: ['pending', 'verified', 'rejected'], default: 'pending', index: true },
  reviewNote: { type: String, maxlength: 1000, default: '' },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  reviewedAt: { type: Date },
}, { timestamps: true });

export default mongoose.model('HotelOwnerBankVerification', hotelOwnerBankVerificationSchema);
