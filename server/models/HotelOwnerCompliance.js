import mongoose from 'mongoose';

const complianceDocumentSchema = new mongoose.Schema({
  fileId: { type: mongoose.Schema.Types.ObjectId, required: true },
  documentType: { type: String, enum: ['identity', 'business'], required: true },
  originalName: { type: String, required: true, maxlength: 180 },
  contentType: { type: String, enum: ['application/pdf', 'image/jpeg', 'image/png'], required: true },
  uploadedAt: { type: Date, default: Date.now },
}, { _id: true });

const hotelOwnerComplianceSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
  ownerRole: { type: String, enum: ['hotel_owner', 'vehicle_owner'], default: 'hotel_owner', required: true },
  panEncrypted: { type: String, required: true, select: false },
  documents: { type: [complianceDocumentSchema], default: [] },
  documentsStatus: { type: String, enum: ['pending', 'verified', 'rejected'], default: 'pending' },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  reviewedAt: { type: Date },
  reviewNote: { type: String, maxlength: 1000, default: '' },
}, { timestamps: true });

export default mongoose.model('HotelOwnerCompliance', hotelOwnerComplianceSchema);
