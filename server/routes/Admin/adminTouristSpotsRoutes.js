import express from 'express';
import { body, validationResult } from 'express-validator';
import mongoose from 'mongoose';
import TouristSpot from '../../models/TouristSpot.js';
import Location from '../../models/Location.js';
import { auth, verifyAdmin, optionalAuth } from '../../middleware/auth.js';

const router = express.Router();

// ==============================
// 1️⃣ Get All Tourist Spots (Optional Location Filter)
// ==============================
router.get('/', optionalAuth, async (req, res) => {
  try {
    const { locationId } = req.query;
    const query = locationId ? { location: locationId } : {};

    const [spots, locations] = await Promise.all([
      TouristSpot.find(query).lean(),
      Location.find().select('name country').lean(),
    ]);
    const locMap = new Map(locations.map((l) => [String(l._id), l]));

    const populated = spots.map((s) => ({
      ...s,
      location: s.location ? locMap.get(String(s.location)) || { _id: String(s.location), name: String(s.location) } : { _id: '', name: '' },
    }));

    res.status(200).json(populated);
  } catch (error) {
    console.error('❌ Error fetching tourist spots:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
});

// ==============================
// 2️⃣ Get a Specific Tourist Spot by ID
// ==============================
router.get('/:id', optionalAuth, async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid tourist spot ID' });
    }

    const spot = await TouristSpot.findById(id).populate('location', 'name country');
    if (!spot) return res.status(404).json({ message: 'Tourist spot not found' });

    res.status(200).json(spot);
  } catch (error) {
    console.error('❌ Error fetching tourist spot:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
});

// ==============================
// 3️⃣ Add a New Tourist Spot (Admin Only)
// ==============================
router.post(
  '/',
  auth,
  verifyAdmin,
  [
    body('name').trim().notEmpty().withMessage('Name is required'),
    body('location').notEmpty().withMessage('Location is required'),
    body('description').trim().notEmpty().withMessage('Description is required'),
    body('images').optional().isArray(),
    body('googleMapLink').optional().trim(),
    body('bestTime').optional().trim(),
    body('entryFee').optional().trim(),
    body('duration').optional().trim(),
    body('price').optional().trim(),
    body('category').optional().trim(),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ message: errors.array()[0]?.msg || 'Validation error', errors: errors.array() });
    }

    const { location, googleMapLink, coordinates, images, ...data } = req.body;

    if (!mongoose.Types.ObjectId.isValid(location)) {
      return res.status(400).json({ message: 'Invalid location ID' });
    }

    try {
      const parsedCoords =
        coordinates &&
        typeof coordinates === 'object' &&
        coordinates.lat !== null &&
        coordinates.lng !== null &&
        coordinates.lat !== '' &&
        coordinates.lng !== '' &&
        !Number.isNaN(Number(coordinates.lat)) &&
        !Number.isNaN(Number(coordinates.lng))
          ? { lat: Number(coordinates.lat), lng: Number(coordinates.lng) }
          : undefined;

      const cleanImages = Array.isArray(images) ? images.filter(Boolean) : [];

      const spot = new TouristSpot({
        ...data,
        images: cleanImages,
        location,
        coordinates: parsedCoords,
      });

      await spot.save();

      const locDoc = await Location.findById(location).select('name country').lean();
      res.status(201).json({
        ...spot.toObject(),
        location: locDoc || { _id: location, name: '' },
      });
    } catch (error) {
      console.error('❌ Error creating tourist spot:', error.message);
      res.status(500).json({ message: 'Server error', error: error.message });
    }
  },
);

// ==============================
// 4️⃣ Update a Tourist Spot (Admin Only)
// ==============================
router.put('/:id', auth, verifyAdmin, async (req, res) => {
  const { id } = req.params;

  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ message: 'Invalid tourist spot ID' });
  }

  try {
    const updatedTouristSpot = await TouristSpot.findByIdAndUpdate(id, req.body, { new: true });
    if (!updatedTouristSpot) return res.status(404).json({ message: 'TouristSpot not found' });

    res.status(200).json(updatedTouristSpot);
  } catch (error) {
    console.error('❌ Error updating tourist spot:', error.message);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// ==============================
// 5️⃣ Delete a Tourist Spot (Admin Only)
// ==============================
router.delete('/:id', auth, verifyAdmin, async (req, res) => {
  const { id } = req.params;

  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ message: 'Invalid tourist spot ID' });
  }

  try {
    const deletedSpot = await TouristSpot.findByIdAndDelete(id);
    if (!deletedSpot) return res.status(404).json({ message: 'Tourist spot not found' });

    res.status(200).json({ message: 'Tourist spot deleted successfully' });
  } catch (error) {
    console.error('❌ Error deleting tourist spot:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;
