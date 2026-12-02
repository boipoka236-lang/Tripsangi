import mongoose from 'mongoose';

const userVehicleSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    vehicleType: {
      type: String,
      enum: ['car', 'bike', 'suv', 'scooter', 'ev', 'van', 'other'],
      default: 'car',
    },
    registrationNumber: {
      type: String,
      trim: true,
      default: '',
    },
    fuelType: {
      type: String,
      enum: ['petrol', 'diesel', 'electric', 'cng', 'hybrid'],
      default: 'petrol',
    },
    mileageKmPerLitre: {
      type: Number,
      default: 15,
      min: 1,
    },
    seats: {
      type: Number,
      default: 4,
      min: 1,
    },
    costPerKm: {
      type: Number,
      default: 7,
      min: 0,
    },
    currentLocation: {
      type: String,
      default: '',
    },
    coordinates: {
      lat: { type: Number },
      lng: { type: Number },
    },
    isAvailable: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true },
);

export default mongoose.model('UserVehicle', userVehicleSchema);
