import mongoose from 'mongoose';

const hotelCommissionConfigSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    hotel: { type: mongoose.Schema.Types.ObjectId, ref: 'Hotel' },
    commissionPercent: { type: Number, min: 0, max: 100, required: true, default: 15 },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);

export default mongoose.model('HotelCommissionConfig', hotelCommissionConfigSchema);
