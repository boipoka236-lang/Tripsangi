import mongoose from 'mongoose';

// Comment sub-schema
const commentSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    text: { type: String, required: true },
  },
  { timestamps: true },
);

const roomSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    type: { type: String, default: 'Standard' },
    price: { type: Number, required: true },
    availableRooms: { type: Number, default: 1 },
    amenities: [{ type: String }],
  },
  { _id: true },
);

const hotelSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    location: {
      type: String, // City / address text
      required: true,
    },
    locationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Location',
    },
    coordinates: {
      lat: { type: Number },
      lng: { type: Number },
    },
    description: {
      type: String,
      default: '',
    },
    images: [{ type: String }], // multiple hotel photos
    bestTime: String,
    entryFee: String,
    duration: String,
    price: { type: Number, default: 0 },
    rating: { type: Number, default: 0 },
    availableRooms: { type: Number, default: 10 },
    rooms: [roomSchema],
    manager: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    admin: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    comments: [commentSchema],
    likes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    cancellationRequested: { type: Boolean, default: false },
  },
  { timestamps: true },
);

export default mongoose.model('Hotel', hotelSchema);
