import express from 'express';
import Hotel from '../../models/hotel.js';
import Location from '../../models/Location.js';
import { auth,protect,verifyAdmin } from '../../middleware/auth.js';
import { haversineKm, resolveCoords } from '../../utils/geo.js';

const router = express.Router();

/* -------------------- GET NEAREST HOTELS -------------------- */
router.get('/nearest', async (req, res) => {
  try {
    const lat = parseFloat(req.query.lat);
    const lng = parseFloat(req.query.lng);
    const maxDistance = req.query.maxDistance ? parseFloat(req.query.maxDistance) : null;
    const limit = req.query.limit ? parseInt(req.query.limit, 10) : 20;

    if (Number.isNaN(lat) || Number.isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return res.status(400).json({ message: 'Valid lat and lng query parameters are required' });
    }

    const [hotels, locations] = await Promise.all([
      Hotel.find().lean(),
      Location.find().select('name city country coordinates').lean(),
    ]);

    const locationMap = new Map(locations.map((l) => [String(l._id), l]));

    const withDistance = hotels
      .map((hotel) => {
        const coords = resolveCoords(hotel, locationMap);
        if (!coords) return null;
        const distanceKm = haversineKm(lat, lng, coords.lat, coords.lng);
        const refLoc = hotel.location ? locationMap.get(String(hotel.location)) : null;
        const displayLocation = refLoc
          ? `${refLoc.name}${refLoc.country ? `, ${refLoc.country}` : ''}`
          : typeof hotel.location === 'string'
            ? hotel.location
            : 'India';

        return {
          ...hotel,
          location: displayLocation,
          coordinates: coords,
          distanceKm,
        };
      })
      .filter((h) => h !== null && (maxDistance === null || Number.isNaN(maxDistance) || h.distanceKm <= maxDistance))
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, Number.isNaN(limit) ? 20 : limit);

    res.json({
      userLocation: { lat, lng },
      count: withDistance.length,
      hotels: withDistance,
    });
  } catch (error) {
    console.error('❌ Error fetching nearest hotels:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
});




/* -------------------- GET ALL HOTELS -------------------- */
router.get('/', async (req, res) => {
  try {
    const hotels = await Hotel.find().sort({ createdAt: -1 });
    res.json(hotels);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

/* -------------------- GET HOTELS BY LOCATION -------------------- */
router.get('/location/:location', async (req, res) => {
  try {
    const location = req.params.location;

    const hotels = await Hotel.find({
      location: { $regex: location, $options: 'i' }, // case-insensitive
    }).sort({ createdAt: -1 });

    res.json(hotels);
  } catch (error) {
    console.error('❌ Error fetching hotels by location:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
});

// Add comment
router.post('/:id/comment', protect, async (req, res) => {
  const { text } = req.body;
  if (!text) return res.status(400).json({ message: 'Comment text is required' });

  const hotel = await Hotel.findById(req.params.id);
  if (!hotel) return res.status(404).json({ message: 'Hotel not found' });

  hotel.comments.push({ user: req.user.id, text });
  await hotel.save();
  res.json(hotel.comments);
});
router.put('/:id/like', protect, async (req, res) => {
  const hotel = await Hotel.findById(req.params.id);
  if (!hotel) return res.status(404).json({ message: 'Hotel not found' });

  const userId = req.user.id;
  if (hotel.likes.includes(userId)) {
    hotel.likes = hotel.likes.filter((id) => id.toString() !== userId);
  } else {
    hotel.likes.push(userId);
  }
  await hotel.save();
  res.json({ likes: hotel.likes.length });
});

/* -------------------- GET HOTEL BY ID -------------------- */
router.get('/:id', async (req, res) => {
  try {
    const hotel = await Hotel.findById(req.params.id).populate('comments.user', 'name').lean();
    if (!hotel) return res.status(404).json({ message: 'Hotel not found' });

    let locationText = typeof hotel.location === 'string' ? hotel.location : '';
    let resolvedCoords = hotel.coordinates;
    if (hotel.location && /^[a-f\d]{24}$/i.test(String(hotel.location))) {
      const refLoc = await Location.findById(hotel.location).select('name city country coordinates').lean();
      if (refLoc) {
        locationText = `${refLoc.name}${refLoc.country ? `, ${refLoc.country}` : ''}`;
        if (!resolvedCoords?.lat) resolvedCoords = resolveCoords(refLoc);
      }
    }
    if (!resolvedCoords?.lat) {
      resolvedCoords = resolveCoords({ ...hotel, location: locationText });
    }

    res.json({
      ...hotel,
      location: locationText || 'India',
      coordinates: resolvedCoords,
    });
  } catch (error) {
    console.error('❌ Error fetching hotel:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
});

/* -------------------- REQUEST CANCELLATION -------------------- */
router.post('/:id/cancel', protect, async (req, res) => {
  try {
    const hotel = await Hotel.findById(req.params.id);
    if (!hotel) return res.status(404).json({ message: 'Hotel not found' });

    // Mark as cancellation requested
    hotel.cancellationRequested = true;
    await hotel.save();

    res.json({ message: 'Cancellation request sent. Waiting for approval.' });
  } catch (error) {
    console.error('❌ Failed to request cancellation:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
});
/* -------------------- UPDATE ROOM AVAILABILITY -------------------- */
router.patch(
  '/:hotelId/rooms/:roomId/availability',
  auth,
  verifyAdmin,
  async (req, res) => {
    try {
      const { availableRooms } = req.body;

      const hotel = await Hotel.findById(req.params.hotelId);
      if (!hotel) return res.status(404).json({ message: 'Hotel not found' });

      const room = hotel.rooms.id(req.params.roomId);
      if (!room) return res.status(404).json({ message: 'Room not found' });

      room.availableRooms = availableRooms;
      await hotel.save();

      res.status(200).json({
        message: 'Room availability updated',
        availableRooms: room.availableRooms,
      });
    } catch (error) {
      console.error('❌ Error updating availability:', error.message);
      res.status(500).json({ message: 'Error updating availability', error });
    }
  }
);
/* -------------------- UPDATE ROOM -------------------- */
router.put('/:hotelId/rooms/:roomId', auth, verifyAdmin, async (req, res) => {
  try {
    const hotel = await Hotel.findById(req.params.hotelId);
    if (!hotel) return res.status(404).json({ message: 'Hotel not found' });

    const room = hotel.rooms.id(req.params.roomId);
    if (!room) return res.status(404).json({ message: 'Room not found' });

    Object.assign(room, req.body);
    await hotel.save();

    res.status(200).json({
      message: 'Room updated successfully',
      room,
    });
  } catch (error) {
    console.error('❌ Error updating room:', error.message);
    res.status(500).json({ message: 'Error updating room', error });
  }
});
/* -------------------- ADD ROOM TO HOTEL -------------------- */
router.post('/:hotelId/rooms', auth, verifyAdmin, async (req, res) => {
  try {
    const hotel = await Hotel.findById(req.params.hotelId);
    if (!hotel) return res.status(404).json({ message: 'Hotel not found' });

    hotel.rooms.push(req.body); // room object
    await hotel.save();

    res.status(201).json({
      message: 'Room added successfully',
      rooms: hotel.rooms,
    });
  } catch (error) {
    console.error('❌ Error adding room:', error.message);
    res.status(500).json({ message: 'Error adding room', error });
  }
});

/* -------------------- DELETE ROOM -------------------- */
router.delete('/:hotelId/rooms/:roomId', auth, verifyAdmin, async (req, res) => {
  try {
    const hotel = await Hotel.findById(req.params.hotelId);
    if (!hotel) return res.status(404).json({ message: 'Hotel not found' });

    const room = hotel.rooms.id(req.params.roomId);
    if (!room) return res.status(404).json({ message: 'Room not found' });

    room.deleteOne();
    await hotel.save();

    res.status(200).json({ message: 'Room deleted successfully' });
  } catch (error) {
    console.error('❌ Error deleting room:', error.message);
    res.status(500).json({ message: 'Error deleting room', error });
  }
});


export default router;
