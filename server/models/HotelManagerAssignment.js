import mongoose from 'mongoose';

const assignmentSchema = new mongoose.Schema({
  managerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  hotelId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hotel', required: true, index: true },
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  assignedAt: { type: Date, default: Date.now },
  assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  assignmentStatus: { type: String, enum: ['active', 'revoked'], default: 'active', index: true },
  revokedAt: { type: Date },
  revokedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  revokeReason: { type: String, trim: true, maxlength: 500, default: '' },
}, { timestamps: true });

// A manager can be assigned to one hotel at a time. A hotel can have multiple
// active managers, each represented by its own hotel-specific assignment.
assignmentSchema.index(
  { managerId: 1 },
  { unique: true, partialFilterExpression: { assignmentStatus: 'active' }, name: 'one_active_hotel_per_manager' },
);
assignmentSchema.index({ hotelId: 1, assignmentStatus: 1 });

export default mongoose.model('HotelManagerAssignment', assignmentSchema);
