import express from 'express';
import mongoose from 'mongoose';
import Hotel from '../../models/hotel.js';
import HotelOrder from '../../models/Order/HotelOrder.js';
import HotelReview from '../../models/HotelReview.js';
import Location from '../../models/Location.js';
import { auth,protect,verifyAdmin } from '../../middleware/auth.js';
import { haversineKm, resolveCoords } from '../../utils/geo.js';
import { ensureHotelRoomIds } from '../../utils/ensureHotelRoomIds.js';
import { isSellablePhysicalRoom } from '../../services/hotelRoomOperations.js';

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

    const publicHotelFilter = { $or: [{ status: 'approved' }, { status: { $exists: false } }] };
    const [hotels, locations] = await Promise.all([
      Hotel.find(publicHotelFilter).lean(),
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
    const hotels = await Hotel.find({ $or: [{ status: 'approved' }, { status: { $exists: false } }] }).sort({ createdAt: -1 });
    res.json(hotels);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

/* -------------------- GET HOTELS BY LOCATION -------------------- */
router.get('/location/:location', async (req, res) => {
  try {
    const location = req.params.location;
    const hotelLocationFilter = mongoose.isValidObjectId(location)
      ? { $or: [{ locationId: location }, { location }] }
      : { location: { $regex: location.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } };

    const hotels = await Hotel.find({
      $and: [
        { $or: [{ status: 'approved' }, { status: { $exists: false } }] },
        hotelLocationFilter,
      ],
    }).sort({ createdAt: -1 });

    res.json(hotels);
  } catch (error) {
    console.error('❌ Error fetching hotels by location:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
});

router.get('/:id/reviews', async (req, res) => {
  try {
    const reviews = await HotelReview.find({ hotel: req.params.id, status: 'published' })
      .populate('user', 'name')
      .sort({ createdAt: -1 });
    res.json(reviews);
  } catch (error) {
    res.status(500).json({ message: 'Could not load hotel reviews' });
  }
});

router.get('/:id/availability', async (req, res) => {
  try {
    const checkIn = new Date(req.query.checkInDate);
    const checkOut = new Date(req.query.checkOutDate);
    if (!Number.isFinite(checkIn.getTime()) || !Number.isFinite(checkOut.getTime()) || checkOut <= checkIn) {
      return res.status(400).json({ message: 'Valid check-in and check-out dates are required' });
    }
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid hotel ID' });
    }
    await ensureHotelRoomIds(req.params.id);
    const hotel = await Hotel.findOne({
      _id: req.params.id,
      $or: [{ status: 'approved' }, { status: { $exists: false } }],
    });
    if (!hotel) return res.status(404).json({ message: 'Hotel not found' });

    const now = new Date();
    const rooms = hotel.rooms.map((room) => {
      const categoryIsBookable = room.availabilityStatus === undefined || room.availabilityStatus === null || room.availabilityStatus === 'available';
      const physicalCapacity = !categoryIsBookable
        ? 0
        : room.physicalRooms?.length
        ? room.physicalRooms.filter(isSellablePhysicalRoom).length
        : room.totalRooms ?? room.availableRooms ?? 0;
      const reserved = (room.reservations ?? []).filter(
        (reservation) =>
          (reservation.status === 'confirmed' ||
            (reservation.status === 'pending' && (!reservation.expiresAt || reservation.expiresAt > now))) &&
          reservation.checkInDate < checkOut &&
          reservation.checkOutDate > checkIn,
      ).reduce((count, reservation) => count + (Number(reservation.roomCount) || 1), 0);
      return {
        _id: room._id,
        name: room.name,
        type: room.type,
        price: room.price,
        maxAdults: room.maxAdults,
        maxChildren: room.maxChildren,
        amenities: room.amenities,
        images: room.images,
        availableRooms: Math.max(0, physicalCapacity - reserved),
      };
    });
    res.json({ hotelId: hotel._id, checkInDate: checkIn, checkOutDate: checkOut, rooms });
  } catch (error) {
    console.error('Failed to load hotel room availability:', error.message);
    res.status(500).json({ message: 'Could not load room availability' });
  }
});

router.post('/:id/reviews', protect, async (req, res) => {
  try {
    const { bookingId, rating, text = '', images = [] } = req.body;
    const ratingValue = Number(rating);
    if (!mongoose.isValidObjectId(req.params.id) || !mongoose.isValidObjectId(bookingId)) {
      return res.status(400).json({ message: 'A valid completed booking is required' });
    }
    if (!Number.isInteger(ratingValue) || ratingValue < 1 || ratingValue > 5) {
      return res.status(400).json({ message: 'Rating must be from 1 to 5 stars' });
    }
    if (typeof text !== 'string' || text.length > 3000) {
      return res.status(400).json({ message: 'Review text must be 3000 characters or fewer' });
    }
    const booking = await HotelOrder.findOne({
      _id: bookingId,
      hotel: req.params.id,
      user: req.user.id,
      status: { $in: ['checked_out', 'completed'] },
    });
    if (!booking) return res.status(403).json({ message: 'Only guests with a completed stay can review this hotel' });

    const safeImages = Array.isArray(images)
      ? images.filter((image) => typeof image === 'string' && /^https:\/\//i.test(image)).slice(0, 5)
      : [];
    const review = await HotelReview.create({
      hotel: req.params.id,
      booking: booking._id,
      user: req.user.id,
      rating: ratingValue,
      text: text.trim(),
      images: safeImages,
    });
    const aggregate = await HotelReview.aggregate([
      { $match: { hotel: new mongoose.Types.ObjectId(req.params.id), status: 'published' } },
      { $group: { _id: null, rating: { $avg: '$rating' }, count: { $sum: 1 } } },
    ]);
    const totals = aggregate[0] ?? { rating: 0, count: 0 };
    await Hotel.findByIdAndUpdate(req.params.id, {
      rating: Math.round(totals.rating * 10) / 10,
      reviewCount: totals.count,
    });
    res.status(201).json(review);
  } catch (error) {
    if (error?.code === 11000) return res.status(409).json({ message: 'This booking already has a review' });
    console.error('Failed to submit hotel review:', error.message);
    res.status(500).json({ message: 'Could not submit hotel review' });
  }
});

// Add comment
router.post('/:id/comment', protect, async (req, res) => {
  return res.status(410).json({ message: 'Hotel comments are disabled. Submit a verified review after checkout.' });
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

/* -------------------- RATE HOTEL (1-5 STARS) -------------------- */
router.post('/:id/rate', protect, async (req, res) => {
  return res.status(410).json({ message: 'A completed booking is required. Use the verified review endpoint.' });
});

/* -------------------- GET HOTEL BY ID -------------------- */
router.get('/:id', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid hotel ID' });
    }
    await ensureHotelRoomIds(req.params.id);
    const hotel = await Hotel.findOne({
      _id: req.params.id,
      $or: [{ status: 'approved' }, { status: { $exists: false } }],
    }).populate('comments.user', 'name').lean();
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
router.post('/:id/cancel', protect, async (_req, res) => {
  return res.status(410).json({ message: 'Hotels cannot be cancelled through this endpoint. Cancel your hotel booking instead.' });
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
