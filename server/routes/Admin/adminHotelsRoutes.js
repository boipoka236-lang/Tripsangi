import express from 'express';
import { auth, verifyAdmin } from '../../middleware/auth.js';
import Hotel from '../../models/hotel.js';
import Location from '../../models/Location.js';

const router = express.Router();

/* ==================== GET ALL HOTELS ==================== */
router.get('/', auth, verifyAdmin, async (req, res) => {
  try {
    const { locationId } = req.query;
    const query = locationId ? { location: locationId } : {};

    // Normal admin can only see their own hotels; superadmin sees all
    if (req.user.role === 'admin') {
      query.admin = req.user.userId;
    }

    const hotels = await Hotel.find(query).sort({ createdAt: -1 });
    res.status(200).json(hotels);
  } catch (err) {
    console.error('❌ Fetch hotels error:', err.message);
    res.status(500).json({ message: 'Server error' });
  }
});

/* ==================== GET SINGLE HOTEL ==================== */
router.get('/:id', auth, verifyAdmin, async (req, res) => {
  try {
    const hotel = await Hotel.findById(req.params.id);
    if (!hotel) return res.status(404).json({ message: 'Hotel not found' });

    if (req.user.role === 'admin' && hotel.admin?.toString() !== req.user.userId) {
      return res.status(403).json({ message: 'Not authorized to access this hotel' });
    }

    res.status(200).json(hotel);
  } catch (err) {
    console.error('❌ Fetch hotel error:', err.message);
    res.status(500).json({ message: 'Server error' });
  }
});

/* ==================== CREATE HOTEL ==================== */
router.post('/', auth, verifyAdmin, async (req, res) => {
  try {
    const payload = {
      ...req.body,
      admin: req.user.userId,
    };
    if (payload.image && !payload.images) {
      payload.images = [payload.image];
    }
    const hotel = await Hotel.create(payload);

    if (req.body.locationId) {
      await Location.findByIdAndUpdate(req.body.locationId, {
        $push: { hotels: hotel._id },
      });
    }

    res.status(201).json(hotel);
  } catch (err) {
    console.error('❌ Create hotel error:', err.message);
    res.status(500).json({ message: 'Error creating hotel' });
  }
});

/* ==================== UPDATE HOTEL ==================== */
router.put('/:id', auth, verifyAdmin, async (req, res) => {
  try {
    const existing = await Hotel.findById(req.params.id);
    if (!existing) return res.status(404).json({ message: 'Hotel not found' });

    if (req.user.role === 'admin' && existing.admin?.toString() !== req.user.userId) {
      return res.status(403).json({ message: 'Not authorized to update this hotel' });
    }

    const payload = { ...req.body };
    if (payload.image && !payload.images) {
      payload.images = [payload.image];
    }
    const hotel = await Hotel.findByIdAndUpdate(req.params.id, payload, {
      new: true,
    });

    res.status(200).json(hotel);
  } catch (err) {
    console.error('❌ Update hotel error:', err.message);
    res.status(500).json({ message: 'Error updating hotel' });
  }
});

/* ==================== DELETE HOTEL ==================== */
router.delete('/:id', auth, verifyAdmin, async (req, res) => {
  try {
    const hotel = await Hotel.findById(req.params.id);
    if (!hotel) return res.status(404).json({ message: 'Hotel not found' });

    if (req.user.role === 'admin' && hotel.admin?.toString() !== req.user.userId) {
      return res.status(403).json({ message: 'Not authorized to delete this hotel' });
    }

    if (hotel.location) {
      await Location.findByIdAndUpdate(hotel.location, {
        $pull: { hotels: hotel._id },
      });
    }

    await hotel.deleteOne();
    res.status(200).json({ message: 'Hotel deleted successfully' });
  } catch (err) {
    console.error('❌ Delete hotel error:', err.message);
    res.status(500).json({ message: 'Error deleting hotel' });
  }
});

/* ==================== ADD ROOM ==================== */
router.post('/:hotelId/rooms', auth, verifyAdmin, async (req, res) => {
  try {
    const hotel = await Hotel.findById(req.params.hotelId);
    if (!hotel) return res.status(404).json({ message: 'Hotel not found' });

    hotel.rooms.push(req.body);
    await hotel.save();

    res.status(201).json({ message: 'Room added', rooms: hotel.rooms });
  } catch (err) {
    console.error('❌ Add room error:', err.message);
    res.status(500).json({ message: 'Error adding room' });
  }
});

/* ==================== UPDATE ROOM ==================== */
router.put('/:hotelId/rooms/:roomId', auth, verifyAdmin, async (req, res) => {
  try {
    const hotel = await Hotel.findById(req.params.hotelId);
    if (!hotel) return res.status(404).json({ message: 'Hotel not found' });

    const room = hotel.rooms.id(req.params.roomId);
    if (!room) return res.status(404).json({ message: 'Room not found' });

    Object.assign(room, req.body);
    await hotel.save();

    res.status(200).json({ message: 'Room updated', room });
  } catch (err) {
    console.error('❌ Update room error:', err.message);
    res.status(500).json({ message: 'Error updating room' });
  }
});

/* ==================== DELETE ROOM ==================== */
router.delete('/:hotelId/rooms/:roomId', auth, verifyAdmin, async (req, res) => {
  try {
    const hotel = await Hotel.findById(req.params.hotelId);
    if (!hotel) return res.status(404).json({ message: 'Hotel not found' });

    const room = hotel.rooms.id(req.params.roomId);
    if (!room) return res.status(404).json({ message: 'Room not found' });

    room.deleteOne();
    await hotel.save();

    res.status(200).json({ message: 'Room deleted' });
  } catch (err) {
    console.error('❌ Delete room error:', err.message);
    res.status(500).json({ message: 'Error deleting room' });
  }
});

/* ==================== UPDATE ROOM AVAILABILITY ==================== */
router.patch('/:hotelId/rooms/:roomId/availability', auth, verifyAdmin, async (req, res) => {
  try {
    const { availableRooms } = req.body;

    const hotel = await Hotel.findById(req.params.hotelId);
    if (!hotel) return res.status(404).json({ message: 'Hotel not found' });

    const room = hotel.rooms.id(req.params.roomId);
    if (!room) return res.status(404).json({ message: 'Room not found' });

    room.availableRooms = availableRooms;
    await hotel.save();

    res.status(200).json({
      message: 'Availability updated',
      availableRooms: room.availableRooms,
    });
  } catch (err) {
    console.error('❌ Availability error:', err.message);
    res.status(500).json({ message: 'Error updating availability' });
  }
});

export default router;
