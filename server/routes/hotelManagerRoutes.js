import express from 'express';
import { auth, verifyHotelManager } from '../middleware/auth.js';
import Hotel from '../models/hotel.js';
import HotelOrder from '../models/Order/HotelOrder.js';

const router = express.Router();

// All routes require authentication + hotel_manager (or admin/superadmin)
router.use(auth, verifyHotelManager);

/* ==================== GET MY HOTELS ==================== */
router.get('/hotels', async (req, res) => {
  try {
    const isAdmin = ['admin', 'superadmin'].includes(req.user.role);
    const filter = isAdmin ? {} : { manager: req.user.userId };
    const hotels = await Hotel.find(filter).sort({ createdAt: -1 });
    res.json(hotels);
  } catch (error) {
    console.error('❌ Manager fetch hotels error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
});

/* ==================== CREATE HOTEL ==================== */
router.post('/hotels', async (req, res) => {
  try {
    const {
      name,
      location,
      description,
      price,
      rating,
      availableRooms,
      images,
      image,
      coordinates,
      bestTime,
    } = req.body;

    if (!name || !location) {
      return res.status(400).json({ message: 'Hotel name and location are required' });
    }

    const imageList = Array.isArray(images)
      ? images.filter(Boolean)
      : image
        ? [image]
        : [];

    const hotel = await Hotel.create({
      name,
      location,
      description: description || `${name} in ${location}`,
      price: Number(price) || 0,
      rating: Number(rating) || 4.0,
      availableRooms: Number(availableRooms) || 10,
      images: imageList,
      coordinates:
        coordinates && coordinates.lat !== '' && coordinates.lng !== ''
          ? { lat: Number(coordinates.lat), lng: Number(coordinates.lng) }
          : undefined,
      bestTime,
      manager: req.user.userId,
    });

    res.status(201).json(hotel);
  } catch (error) {
    console.error('❌ Manager create hotel error:', error.message);
    res.status(500).json({ message: 'Error creating hotel' });
  }
});

/* ==================== UPDATE HOTEL ==================== */
router.put('/hotels/:id', async (req, res) => {
  try {
    const hotel = await Hotel.findById(req.params.id);
    if (!hotel) return res.status(404).json({ message: 'Hotel not found' });

    const isAdmin = ['admin', 'superadmin'].includes(req.user.role);
    if (!isAdmin && hotel.manager?.toString() !== req.user.userId) {
      return res.status(403).json({ message: 'Not authorized to update this hotel' });
    }

    const updates = { ...req.body };
    if (updates.image && !updates.images) {
      updates.images = [updates.image];
    }
    if (updates.coordinates) {
      updates.coordinates = {
        lat: Number(updates.coordinates.lat),
        lng: Number(updates.coordinates.lng),
      };
    }

    const updated = await Hotel.findByIdAndUpdate(req.params.id, updates, { new: true });
    res.json(updated);
  } catch (error) {
    console.error('❌ Manager update hotel error:', error.message);
    res.status(500).json({ message: 'Error updating hotel' });
  }
});

/* ==================== DELETE HOTEL ==================== */
router.delete('/hotels/:id', async (req, res) => {
  try {
    const hotel = await Hotel.findById(req.params.id);
    if (!hotel) return res.status(404).json({ message: 'Hotel not found' });

    const isAdmin = ['admin', 'superadmin'].includes(req.user.role);
    if (!isAdmin && hotel.manager?.toString() !== req.user.userId) {
      return res.status(403).json({ message: 'Not authorized to delete this hotel' });
    }

    await hotel.deleteOne();
    res.json({ message: 'Hotel deleted successfully' });
  } catch (error) {
    console.error('❌ Manager delete hotel error:', error.message);
    res.status(500).json({ message: 'Error deleting hotel' });
  }
});

/* ==================== ADD ROOM VARIETY ==================== */
router.post('/hotels/:id/rooms', async (req, res) => {
  try {
    const hotel = await Hotel.findById(req.params.id);
    if (!hotel) return res.status(404).json({ message: 'Hotel not found' });

    const isAdmin = ['admin', 'superadmin'].includes(req.user.role);
    if (!isAdmin && hotel.manager?.toString() !== req.user.userId) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    const { name, type, price, availableRooms, amenities } = req.body;
    if (!name || price === undefined) {
      return res.status(400).json({ message: 'Room name and price are required' });
    }

    hotel.rooms.push({
      name,
      type: type || 'Standard',
      price: Number(price),
      availableRooms: Number(availableRooms) || 1,
      amenities: Array.isArray(amenities)
        ? amenities
        : typeof amenities === 'string'
          ? amenities.split(',').map((a) => a.trim()).filter(Boolean)
          : [],
    });
    await hotel.save();
    res.status(201).json(hotel);
  } catch (error) {
    console.error('❌ Manager add room error:', error.message);
    res.status(500).json({ message: 'Error adding room' });
  }
});

/* ==================== DELETE ROOM VARIETY ==================== */
router.delete('/hotels/:id/rooms/:roomId', async (req, res) => {
  try {
    const hotel = await Hotel.findById(req.params.id);
    if (!hotel) return res.status(404).json({ message: 'Hotel not found' });

    const isAdmin = ['admin', 'superadmin'].includes(req.user.role);
    if (!isAdmin && hotel.manager?.toString() !== req.user.userId) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    const room = hotel.rooms.id(req.params.roomId);
    if (!room) return res.status(404).json({ message: 'Room not found' });
    room.deleteOne();
    await hotel.save();
    res.json(hotel);
  } catch (error) {
    console.error('❌ Manager delete room error:', error.message);
    res.status(500).json({ message: 'Error deleting room' });
  }
});

/* ==================== GET ORDERS FOR MANAGER'S HOTELS ==================== */
router.get('/orders', async (req, res) => {
  try {
    const isAdmin = ['admin', 'superadmin'].includes(req.user.role);
    let hotelFilter = {};
    if (!isAdmin) {
      const myHotels = await Hotel.find({ manager: req.user.userId }).select('_id');
      const hotelIds = myHotels.map((h) => h._id);
      hotelFilter = { hotel: { $in: hotelIds } };
    }

    const orders = await HotelOrder.find(hotelFilter)
      .populate('hotel', 'name location price')
      .populate('user', 'name email')
      .sort({ createdAt: -1 });

    res.json(orders);
  } catch (error) {
    console.error('❌ Manager fetch orders error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
});

/* ==================== UPDATE ORDER STATUS ==================== */
router.patch('/orders/:orderId/status', async (req, res) => {
  try {
    const { status } = req.body;
    const allowedStatuses = ['pending', 'approved', 'confirmed', 'completed', 'rejected', 'cancelled'];
    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({ message: 'Invalid status' });
    }

    const order = await HotelOrder.findById(req.params.orderId).populate('hotel');
    if (!order) return res.status(404).json({ message: 'Order not found' });

    const isAdmin = ['admin', 'superadmin'].includes(req.user.role);
    if (!isAdmin && order.hotel?.manager?.toString() !== req.user.userId) {
      return res.status(403).json({ message: 'Not authorized to update this order' });
    }

    order.status = status;
    await order.save();
    res.json(order);
  } catch (error) {
    console.error('❌ Manager update order error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;
