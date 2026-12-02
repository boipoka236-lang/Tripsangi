import express from 'express';
import { auth } from '../../middleware/auth.js';
import UserVehicle from '../../models/UserVehicle.js';

const router = express.Router();

router.use(auth);

/* -------------------- GET MY VEHICLES -------------------- */
router.get('/', async (req, res) => {
  try {
    const vehicles = await UserVehicle.find({ owner: req.user.userId }).sort({ createdAt: -1 });
    res.json(vehicles);
  } catch (error) {
    console.error('❌ Fetch user vehicles error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
});

/* -------------------- ADD VEHICLE -------------------- */
router.post('/', async (req, res) => {
  try {
    const {
      name,
      vehicleType,
      registrationNumber,
      fuelType,
      mileageKmPerLitre,
      seats,
      costPerKm,
      currentLocation,
      coordinates,
      isAvailable,
    } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ message: 'Vehicle name is required' });
    }

    const vehicle = await UserVehicle.create({
      owner: req.user.userId,
      name: name.trim(),
      vehicleType: vehicleType || 'car',
      registrationNumber: registrationNumber || '',
      fuelType: fuelType || 'petrol',
      mileageKmPerLitre: Number(mileageKmPerLitre) || 15,
      seats: Number(seats) || 4,
      costPerKm: costPerKm !== undefined && costPerKm !== '' ? Number(costPerKm) : 7,
      currentLocation: currentLocation || '',
      coordinates:
        coordinates && coordinates.lat !== undefined && coordinates.lng !== undefined
          ? { lat: Number(coordinates.lat), lng: Number(coordinates.lng) }
          : undefined,
      isAvailable: isAvailable !== undefined ? Boolean(isAvailable) : true,
    });

    res.status(201).json(vehicle);
  } catch (error) {
    console.error('❌ Create user vehicle error:', error.message);
    res.status(500).json({ message: 'Error creating vehicle' });
  }
});

/* -------------------- UPDATE VEHICLE -------------------- */
router.put('/:id', async (req, res) => {
  try {
    const vehicle = await UserVehicle.findById(req.params.id);
    if (!vehicle) return res.status(404).json({ message: 'Vehicle not found' });

    if (vehicle.owner.toString() !== req.user.userId) {
      return res.status(403).json({ message: 'Not authorized to update this vehicle' });
    }

    const updated = await UserVehicle.findByIdAndUpdate(req.params.id, req.body, { new: true });
    res.json(updated);
  } catch (error) {
    console.error('❌ Update user vehicle error:', error.message);
    res.status(500).json({ message: 'Error updating vehicle' });
  }
});

/* -------------------- DELETE VEHICLE -------------------- */
router.delete('/:id', async (req, res) => {
  try {
    const vehicle = await UserVehicle.findById(req.params.id);
    if (!vehicle) return res.status(404).json({ message: 'Vehicle not found' });

    if (vehicle.owner.toString() !== req.user.userId) {
      return res.status(403).json({ message: 'Not authorized to delete this vehicle' });
    }

    await vehicle.deleteOne();
    res.json({ message: 'Vehicle deleted successfully' });
  } catch (error) {
    console.error('❌ Delete user vehicle error:', error.message);
    res.status(500).json({ message: 'Error deleting vehicle' });
  }
});

export default router;
