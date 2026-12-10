import express from 'express';
import mongoose from 'mongoose';
import { auth } from '../../middleware/auth.js';
import UserVehicle from '../../models/UserVehicle.js';

const router = express.Router();
const vehicleTypes = ['car', 'bike', 'suv', 'scooter', 'ev', 'van', 'other'];
const fuelTypes = ['petrol', 'diesel', 'electric', 'cng', 'hybrid'];

function parseVehicleFields(input, { partial = false } = {}) {
  const fields = {};
  const has = (key) => Object.prototype.hasOwnProperty.call(input, key);
  const stringField = (key, maxLength, required = false) => {
    if (!has(key)) {
      if (partial) return;
      if (required) throw new Error(`${key} must be valid text and cannot be empty.`);
      fields[key] = '';
      return;
    }
    const value = input[key];
    if (typeof value !== 'string' || value.trim().length > maxLength || (required && !value.trim())) {
      throw new Error(`${key} must be valid text${required ? ' and cannot be empty' : ''}.`);
    }
    fields[key] = value.trim();
  };
  const numberField = (key, { min, max, integer = false, fallback } = {}) => {
    if (!has(key)) {
      if (!partial && fallback !== undefined) fields[key] = fallback;
      return;
    }
    const value = Number(input[key]);
    if (!Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value))) {
      throw new Error(`${key} must be a valid number between ${min} and ${max}.`);
    }
    fields[key] = value;
  };

  stringField('name', 100, true);
  if (has('vehicleType') || !partial) {
    const value = input.vehicleType ?? 'car';
    if (typeof value !== 'string' || !vehicleTypes.includes(value)) throw new Error('Choose a valid vehicle type.');
    fields.vehicleType = value;
  }
  stringField('registrationNumber', 30);
  if (has('fuelType') || !partial) {
    const value = input.fuelType ?? 'petrol';
    if (typeof value !== 'string' || !fuelTypes.includes(value)) throw new Error('Choose a valid fuel type.');
    fields.fuelType = value;
  }
  numberField('mileageKmPerLitre', { min: 1, max: 1000, fallback: 15 });
  numberField('seats', { min: 1, max: 100, integer: true, fallback: 4 });
  numberField('costPerKm', { min: 0, max: 100000, fallback: 7 });
  stringField('currentLocation', 160);
  if (has('coordinates')) {
    const { lat, lng } = input.coordinates || {};
    const latitude = Number(lat);
    const longitude = Number(lng);
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      throw new Error('Provide valid latitude and longitude coordinates.');
    }
    fields.coordinates = { lat: latitude, lng: longitude };
  }
  if (has('isAvailable')) {
    if (typeof input.isAvailable !== 'boolean') throw new Error('Availability must be true or false.');
    fields.isAvailable = input.isAvailable;
  }
  return fields;
}

router.use(auth);

router.get('/', async (req, res) => {
  try {
    const vehicles = await UserVehicle.find({ owner: req.user.id }).sort({ createdAt: -1 });
    return res.json(vehicles);
  } catch (error) {
    console.error('Vehicle list fetch failed:', error.message);
    return res.status(500).json({ message: 'Could not load vehicles.' });
  }
});

router.post('/', async (req, res) => {
  try {
    const fields = parseVehicleFields(req.body || {});
    const vehicle = await UserVehicle.create({ ...fields, owner: req.user.id, isAvailable: fields.isAvailable ?? true });
    return res.status(201).json(vehicle);
  } catch (error) {
    if (error instanceof Error && !('code' in error)) return res.status(400).json({ message: error.message });
    console.error('Vehicle creation failed:', error.message);
    return res.status(500).json({ message: 'Could not create vehicle.' });
  }
});

router.put('/:id', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid vehicle ID.' });
    const fields = parseVehicleFields(req.body || {}, { partial: true });
    if (Object.keys(fields).length === 0) return res.status(400).json({ message: 'Provide at least one valid vehicle field to update.' });
    const vehicle = await UserVehicle.findOneAndUpdate(
      { _id: req.params.id, owner: req.user.id },
      { $set: fields },
      { new: true, runValidators: true },
    );
    if (!vehicle) {
      const exists = await UserVehicle.exists({ _id: req.params.id });
      return res.status(exists ? 403 : 404).json({ message: exists ? 'Not authorized to update this vehicle.' : 'Vehicle not found.' });
    }
    return res.json(vehicle);
  } catch (error) {
    if (error instanceof Error && !('code' in error)) return res.status(400).json({ message: error.message });
    console.error('Vehicle update failed:', error.message);
    return res.status(500).json({ message: 'Could not update vehicle.' });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid vehicle ID.' });
    const vehicle = await UserVehicle.findOneAndDelete({ _id: req.params.id, owner: req.user.id });
    if (!vehicle) return res.status(404).json({ message: 'Vehicle not found.' });
    return res.json({ message: 'Vehicle deleted successfully.' });
  } catch (error) {
    console.error('Vehicle delete failed:', error.message);
    return res.status(500).json({ message: 'Could not delete vehicle.' });
  }
});

export default router;
