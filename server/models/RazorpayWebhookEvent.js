import mongoose from 'mongoose';

const razorpayWebhookEventSchema = new mongoose.Schema({
  eventId: { type: String, required: true, unique: true, immutable: true },
  event: { type: String, required: true, immutable: true },
  payloadHash: { type: String, required: true, immutable: true },
  processedAt: { type: Date, default: null },
}, { timestamps: true });

export default mongoose.model('RazorpayWebhookEvent', razorpayWebhookEventSchema);
