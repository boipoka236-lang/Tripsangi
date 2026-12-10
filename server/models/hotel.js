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
    description: { type: String, default: '' },
    images: [{ type: String }],
    price: { type: Number, required: true },
    totalRooms: { type: Number, min: 0, default: 1 },
    availableRooms: { type: Number, default: 1 },
    availabilityStatus: {
      type: String,
      enum: ['available', 'maintenance', 'blocked'],
      default: 'available',
    },
    // Retained for legacy hotel records; new availability uses room inventory.
    availability: { type: Boolean, default: undefined },
    roomNumbers: [{ type: String, trim: true }],
    physicalRooms: [
      {
        roomNumber: { type: String, trim: true, required: true },
        image: { type: String, trim: true, default: '' },
        floor: { type: String, trim: true, default: '' },
        maxCapacity: { type: Number, min: 1, default: 2 },
        status: { type: String, enum: ['available', 'occupied', 'reserved', 'maintenance', 'blocked'], default: 'available' },
        awaitingHousekeeping: { type: Boolean, default: false },
        housekeepingStatus: { type: String, enum: ['clean', 'dirty', 'cleaning_in_progress', 'inspected'], default: 'clean' },
        notes: { type: String, default: '' },
        maintenanceDetails: { type: String, default: '' },
        operations: [{
          action: { type: String, enum: ['check_in', 'check_out', 'housekeeping', 'maintenance', 'status_change'], required: true },
          booking: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelOrder' },
          performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
          occurredAt: { type: Date, default: Date.now },
          details: { type: String, default: '' },
        }],
      },
    ],
    maxAdults: { type: Number, min: 1, default: 2 },
    maxChildren: { type: Number, min: 0, default: 0 },
    maxGuests: { type: Number, min: 1 },
    bedType: { type: String, default: '' },
    bedCount: { type: Number, min: 1, default: 1 },
    sizeSqFt: { type: Number, min: 0 },
    bathroomType: { type: String, default: '' },
    isAc: { type: Boolean, default: true },
    facilities: [{ type: String }],
    extraPersonCharge: { type: Number, min: 0, default: 0 },
    reservations: [
      {
        bookingId: { type: mongoose.Schema.Types.ObjectId, required: true },
        unitIds: [{ type: String }],
        checkInDate: { type: Date, required: true },
        checkOutDate: { type: Date, required: true },
        roomCount: { type: Number, min: 1, default: 1 },
        status: { type: String, enum: ['pending', 'confirmed'], default: 'pending' },
        expiresAt: { type: Date },
      },
    ],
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
    address: { type: String, default: '' },
    city: { type: String, default: '' },
    state: { type: String, default: '' },
    country: { type: String, default: 'India' },
    pinCode: { type: String, default: '' },
    contactNumber: { type: String, default: '' },
    contactEmail: { type: String, lowercase: true, trim: true, default: '' },
    amenities: [{ type: String }],
    checkInTime: { type: String, default: '' },
    checkOutTime: { type: String, default: '' },
    allowEarlyCheckIn: { type: Boolean, default: false },
    allowLateCheckOut: { type: Boolean, default: false },
    cancellationPolicy: { type: String, default: '' },
    logo: { type: String, default: '' },
    coverImage: { type: String, default: '' },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'suspended'],
      default: 'pending',
      index: true,
    },
    approvalReason: { type: String, default: '' },
    locationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Location',
    },
    coordinates: {
      lat: { type: Number },
      lng: { type: Number },
    },
    googleMapsLink: {
      type: String,
      default: '',
    },
    ratings: [
      {
        user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        rating: { type: Number, min: 1, max: 5 },
      },
    ],
    description: {
      type: String,
      default: '',
    },
    images: [{ type: String }], // multiple hotel photos
    imageAssets: [{
      url: { type: String, required: true },
      objectKey: { type: String, default: '' },
      isPrimary: { type: Boolean, default: false },
      uploadedAt: { type: Date, default: Date.now },
    }],
    bestTime: String,
    entryFee: String,
    duration: String,
    price: { type: Number, default: 0 },
    rating: { type: Number, default: 0 },
    reviewCount: { type: Number, default: 0 },
    availableRooms: { type: Number, default: 0 },
    rooms: [roomSchema],
    manager: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    // `owner` and `manager` remain the primary/legacy references while older
    // deployments migrate to these multi-user relationships.
    owners: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true }],
    managers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true }],
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      index: true,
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
