import mongoose from 'mongoose';

const vendorVerificationEventSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  stage: { type: String, enum: ['kyc', 'bank', 'razorpay'], required: true },
  action: { type: String, enum: ['submitted', 'approved', 'rejected', 'onboarding_requested', 'provider_status'], required: true },
  actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  status: { type: String, required: true },
  reason: { type: String, maxlength: 1000, default: '' },
  providerReference: { type: String, maxlength: 80, default: '' },
}, { timestamps: true, strict: true });

vendorVerificationEventSchema.pre('findOneAndUpdate', function preventUpdates() { throw new Error('Verification history is append-only.'); });
for (const operation of ['updateOne', 'updateMany', 'replaceOne', 'deleteOne', 'deleteMany', 'findOneAndDelete', 'findOneAndReplace']) {
  vendorVerificationEventSchema.pre(operation, function preventMutation() { throw new Error('Verification history is append-only.'); });
}
vendorVerificationEventSchema.pre('bulkWrite', function preventBulkMutation() { throw new Error('Verification history is append-only.'); });

export default mongoose.model('VendorVerificationEvent', vendorVerificationEventSchema);
