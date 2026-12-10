import express from 'express';
import { auth, verifyHotelOwner } from '../../middleware/auth.js';
import Hotel from '../../models/hotel.js';
import Location from '../../models/Location.js';
import { uploadHotelImages } from '../../middleware/hotelUploadMiddleware.js';
import { hotelOwnerQuery, isHotelOwner } from '../../services/hotelAccess.js';

const router = express.Router();

const adminMutationOnly = (req, res, next) => {
  if (!['admin', 'superadmin'].includes(req.user?.role)) {
    return res.status(403).json({ message: 'Use the Hotel Owner dashboard to change your hotel.' });
  }
  return next();
};

/* ==================== GET ALL HOTELS ==================== */
router.get('/', auth, verifyHotelOwner, async (req, res) => {
  try {
    const { locationId } = req.query;
    const filters = [];
    if (locationId) filters.push({ $or: [{ location: locationId }, { locationId }] });
    if (req.user.role === 'hotel_owner') filters.push(hotelOwnerQuery(req.user.userId));
    else if (req.user.role !== 'superadmin') filters.push({ admin: req.user.userId });
    const query = filters.length ? { $and: filters } : {};

    const hotels = await Hotel.find(query).sort({ createdAt: -1 });
    res.status(200).json(hotels);
  } catch (err) {
    console.error('❌ Fetch hotels error:', err.message);
    res.status(500).json({ message: 'Server error' });
  }
});

/* ==================== GET SINGLE HOTEL ==================== */
router.get('/:id', auth, verifyHotelOwner, async (req, res) => {
  try {
    const hotel = await Hotel.findById(req.params.id);
    if (!hotel) return res.status(404).json({ message: 'Hotel not found' });

    const authorized = req.user.role === 'superadmin' ||
      (req.user.role === 'hotel_owner' ? isHotelOwner(hotel, req.user.userId) : hotel.admin?.toString() === req.user.userId);
    if (!authorized) {
      return res.status(403).json({ message: 'Not authorized to access this hotel' });
    }

    res.status(200).json(hotel);
  } catch (err) {
    console.error('❌ Fetch hotel error:', err.message);
    res.status(500).json({ message: 'Server error' });
  }
});

/* ==================== CREATE HOTEL ==================== */
router.post('/', auth, verifyHotelOwner, adminMutationOnly, async (req, res) => {
  try {
    const payload = {
      ...req.body,
      admin: req.user.userId,
      status: 'pending',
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
router.put('/:id', auth, verifyHotelOwner, adminMutationOnly, async (req, res) => {
  try {
    const existing = await Hotel.findById(req.params.id);
    if (!existing) return res.status(404).json({ message: 'Hotel not found' });

    if (req.user.role !== 'superadmin' && existing.admin?.toString() !== req.user.userId) {
      return res.status(403).json({ message: 'Not authorized to update this hotel' });
    }

    const payload = { ...req.body };
    delete payload.admin;
    delete payload.manager;
    delete payload.status;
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
router.delete('/:id', auth, verifyHotelOwner, adminMutationOnly, async (req, res) => {
  try {
    const hotel = await Hotel.findById(req.params.id);
    if (!hotel) return res.status(404).json({ message: 'Hotel not found' });

    if (req.user.role !== 'superadmin' && hotel.admin?.toString() !== req.user.userId) {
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
const requireHotelOwnership = async (req, res, next) => {
  try {
    const hotelId = req.params.hotelId;
    const hotel = await Hotel.findById(hotelId);
    if (!hotel) return res.status(404).json({ message: 'Hotel not found' });
    if (req.user.role !== 'superadmin' && hotel.admin?.toString() !== req.user.userId) {
      return res.status(403).json({ message: 'Not authorized to manage this hotel' });
    }
    req.hotel = hotel;
    return next();
  } catch (error) {
    return res.status(500).json({ message: 'Could not verify hotel access' });
  }
};

router.post('/:hotelId/images', auth, verifyHotelOwner, adminMutationOnly, requireHotelOwnership, uploadHotelImages, async (req, res) => {
  try {
    const images = Array.isArray(req.files) ? req.files.map((file) => file.path).filter(Boolean) : [];
    if (images.length === 0) return res.status(400).json({ message: 'Choose at least one hotel image' });
    req.hotel.images = [...(req.hotel.images ?? []), ...images];
    if (!req.hotel.coverImage) req.hotel.coverImage = images[0];
    await req.hotel.save();
    res.status(201).json({ images: req.hotel.images, coverImage: req.hotel.coverImage });
  } catch (error) {
    res.status(500).json({ message: 'Could not save hotel images' });
  }
});

router.post('/:hotelId/rooms', auth, verifyHotelOwner, adminMutationOnly, requireHotelOwnership, async (req, res) => {
  try {
    const hotel = req.hotel;
    const roomNumbers = Array.isArray(req.body.roomNumbers)
      ? [...new Set(req.body.roomNumbers.map((value) => String(value).trim()).filter(Boolean))]
      : typeof req.body.roomNumbers === 'string'
        ? [...new Set(req.body.roomNumbers.split(/[,\n]/).map((value) => value.trim()).filter(Boolean))]
        : [];
    if (roomNumbers.length === 0) return res.status(400).json({ message: 'Add at least one unique room number' });
    hotel.rooms.push({
      ...req.body,
      physicalRooms: roomNumbers.map((roomNumber) => ({ roomNumber, status: 'available' })),
      roomNumbers,
      totalRooms: roomNumbers.length,
      availableRooms: roomNumbers.length,
    });
    await hotel.save();

    res.status(201).json({ message: 'Room added', rooms: hotel.rooms });
  } catch (err) {
    console.error('❌ Add room error:', err.message);
    res.status(500).json({ message: 'Error adding room' });
  }
});

/* ==================== UPDATE ROOM ==================== */
router.put('/:hotelId/rooms/:roomId', auth, verifyHotelOwner, adminMutationOnly, requireHotelOwnership, async (req, res) => {
  try {
    const hotel = req.hotel;

    const room = hotel.rooms.id(req.params.roomId);
    if (!room) return res.status(404).json({ message: 'Room not found' });

    const updates = { ...req.body };
    delete updates._id;
    delete updates.reservations;
    Object.assign(room, updates);
    await hotel.save();

    res.status(200).json({ message: 'Room updated', room });
  } catch (err) {
    console.error('❌ Update room error:', err.message);
    res.status(500).json({ message: 'Error updating room' });
  }
});

/* ==================== DELETE ROOM ==================== */
router.delete('/:hotelId/rooms/:roomId', auth, verifyHotelOwner, adminMutationOnly, requireHotelOwnership, async (req, res) => {
  try {
    const hotel = req.hotel;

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
router.patch('/:hotelId/rooms/:roomId/availability', auth, verifyHotelOwner, adminMutationOnly, requireHotelOwnership, async (req, res) => {
  try {
    const { availableRooms } = req.body;

    if (!Number.isInteger(Number(availableRooms)) || Number(availableRooms) < 0) {
      return res.status(400).json({ message: 'availableRooms must be a non-negative integer' });
    }
    const hotel = req.hotel;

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
