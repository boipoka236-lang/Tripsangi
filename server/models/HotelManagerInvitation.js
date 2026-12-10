import mongoose from 'mongoose';

const invitationSchema = new mongoose.Schema({
  hotelId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hotel', required: true, index: true },
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  email: { type: String, required: true, lowercase: true, trim: true, index: true },
  employeeName: { type: String, required: true, trim: true, maxlength: 120 },
  phone: { type: String, default: '', trim: true, maxlength: 20 },
  tokenHash: { type: String, required: true, unique: true, select: false },
  status: { type: String, enum: ['pending', 'accepted', 'revoked', 'expired'], default: 'pending', index: true },
  expiresAt: { type: Date, required: true },
  acceptedAt: { type: Date },
  acceptedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  revokedAt: { type: Date },
  revokedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

invitationSchema.index({ email: 1, hotelId: 1 }, {
  unique: true,
  partialFilterExpression: { status: 'pending' },
  name: 'one_pending_hotel_invitation_per_email',
});

export default mongoose.model('HotelManagerInvitation', invitationSchema);
