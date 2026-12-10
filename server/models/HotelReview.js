import mongoose from 'mongoose';

const hotelReviewSchema = new mongoose.Schema(
  {
    hotel: { type: mongoose.Schema.Types.ObjectId, ref: 'Hotel', required: true, index: true },
    booking: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelOrder', required: true, unique: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    rating: { type: Number, min: 1, max: 5, required: true },
    text: { type: String, trim: true, maxlength: 3000, default: '' },
    images: [{ type: String }],
    verifiedStay: { type: Boolean, default: true },
    status: { type: String, enum: ['published', 'hidden'], default: 'published', index: true },
    moderatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    moderationReason: { type: String, default: '' },
  },
  { timestamps: true },
);

hotelReviewSchema.index({ hotel: 1, user: 1, booking: 1 }, { unique: true });

export default mongoose.model('HotelReview', hotelReviewSchema);
