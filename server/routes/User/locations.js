import express from 'express';
import mongoose from 'mongoose';

import Location from '../../models/Location.js';
import TouristSpot from '../../models/TouristSpot.js';
import Hotel from '../../models/hotel.js';
import Transport from '../../models/transport.js';
import { haversineKm, resolveCoords } from '../../utils/geo.js';

const router = express.Router();

/* =====================================================
   GET NEAREST LOCATIONS FROM CURRENT COORDINATES
   GET /api/locations/nearest?lat=&lng=&limit=
===================================================== */
router.get('/nearest', async (req, res) => {
  try {
    const lat = parseFloat(req.query.lat);
    const lng = parseFloat(req.query.lng);
    const limit = req.query.limit ? parseInt(req.query.limit, 10) : 6;

    if (Number.isNaN(lat) || Number.isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return res.status(400).json({ message: 'Valid lat and lng query parameters are required' });
    }

    const locations = await Location.find()
      .select('name city country images googleMapsLink coordinates description')
      .lean();

    const withDistance = locations
      .map((loc) => {
        const coords = resolveCoords(loc);
        if (!coords) return null;
        return {
          ...loc,
          image: loc.images?.[0] || 'https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=800&q=80',
          coordinates: coords,
          distanceKm: haversineKm(lat, lng, coords.lat, coords.lng),
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, Number.isNaN(limit) ? 6 : limit);

    res.json({
      userLocation: { lat, lng },
      count: withDistance.length,
      locations: withDistance,
    });
  } catch (error) {
    serverError(res, error);
  }
});

/* =====================================================
   Helpers
===================================================== */

const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id);

const serverError = (res, error) => {
  console.error('❌ Server Error:', error.message);
  return res.status(500).json({ message: 'Server error' });
};

/* =====================================================
   GET ALL LOCATIONS (Search Supported)
   GET /api/locations?search=
===================================================== */
router.get('/', async (req, res) => {
  try {
    const { search } = req.query;

    const query = search
      ? {
          $or: [
            { name: { $regex: search, $options: 'i' } },
            { city: { $regex: search, $options: 'i' } },
            { country: { $regex: search, $options: 'i' } },
          ],
        }
      : {};

    const locations = await Location.find(query)
      .select('name city country images googleMapsLink')
      .sort({ name: 1 })
      .lean()
      .then((locs) =>
        locs.map((loc) => ({
          ...loc,
          image: loc.images?.[0] || 'https://via.placeholder.com/400x300',
        })),
      );

    res.status(200).json(locations);
  } catch (error) {
    serverError(res, error);
  }
});

/* =====================================================
   GET SINGLE LOCATION (FULL DETAILS)
   GET /api/locations/:id
===================================================== */
router.get('/:id', async (req, res) => {
  const { id } = req.params;

  if (!isValidObjectId(id)) {
    return res.status(400).json({ message: 'Invalid location ID' });
  }

  try {
    const location = await Location.findById(id)
      .populate('touristSpots', 'name image images location coordinates description')
      .populate('hotels', 'name price rating image images location coordinates')
      .populate('transports', 'name type price from to duration')
      .lean();

    if (!location) {
      return res.status(404).json({ message: 'Location not found' });
    }

    res.status(200).json({
      ...location,
      image: location.images?.[0] || 'https://via.placeholder.com/400x300',
      touristSpots: location.touristSpots || [],
      hotels: location.hotels || [],
      transports: location.transports || [],
    });
  } catch (error) {
    serverError(res, error);
  }
});

/* =====================================================
   GET TOURIST SPOTS BY LOCATION
   GET /api/locations/:id/tourist-spots
===================================================== */
router.get('/:id/tourist-spots', async (req, res) => {
  const { id } = req.params;

  if (!isValidObjectId(id)) {
    return res.status(400).json({ message: 'Invalid location ID' });
  }

  try {
    const spots = await TouristSpot.find({ location: id })
      .select('name image coordinates')
      .sort({ name: 1 });

    res.status(200).json(spots);
  } catch (error) {
    serverError(res, error);
  }
});

/* =====================================================
   GET HOTELS BY LOCATION
   GET /api/locations/:id/hotels
===================================================== */
router.get('/:id/hotels', async (req, res) => {
  const { id } = req.params;

  if (!isValidObjectId(id)) {
    return res.status(400).json({ message: 'Invalid location ID' });
  }

  try {
    const hotels = await Hotel.find({
      $and: [
        { $or: [{ status: 'approved' }, { status: { $exists: false } }] },
        { $or: [{ locationId: id }, { location: id }] },
      ],
    })
      .select('name price rating image images location locationId coordinates')
      .sort({ price: 1 });

    res.status(200).json(hotels);
  } catch (error) {
    serverError(res, error);
  }
});

/* =====================================================
   GET TRANSPORTS BY LOCATION
   GET /api/locations/:id/transports
===================================================== */
router.get('/:id/transports', async (req, res) => {
  const { id } = req.params;

  if (!isValidObjectId(id)) {
    return res.status(400).json({ message: 'Invalid location ID' });
  }

  try {
    const transports = await Transport.find({ location: id })
      .select('name type price')
      .sort({ price: 1 });

    res.status(200).json(transports);
  } catch (error) {
    serverError(res, error);
  }
});

export default router;
