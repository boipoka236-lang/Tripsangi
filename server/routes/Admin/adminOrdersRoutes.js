import express from 'express';
import { auth, verifyAdmin } from '../../middleware/auth.js';
import HotelOrder from '../../models/Order/HotelOrder.js';
import TransportOrder from '../../models/Order/TransportOrder.js';

const router = express.Router();

/* ==================== GET ALL ORDERS (ADMIN) ==================== */
router.get('/', auth, verifyAdmin, async (req, res) => {
  try {
    const [hotelOrders, transportOrders] = await Promise.all([
      HotelOrder.find()
        .populate('user', 'name email')
        .populate('hotel', 'name location price')
        .sort({ createdAt: -1 })
        .lean(),
      TransportOrder.find()
        .populate('user', 'name email')
        .populate('transport', 'name type from to price')
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    const combined = [
      ...hotelOrders.map((o) => ({ ...o, orderType: 'hotel' })),
      ...transportOrders.map((o) => ({ ...o, orderType: 'transport' })),
    ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    res.json(combined);
  } catch (error) {
    console.error('❌ Admin fetch orders error:', error.message);
    res.status(500).json({ message: 'Failed to fetch orders' });
  }
});

/* ==================== UPDATE ORDER STATUS (ADMIN) ==================== */
router.patch('/:id', auth, verifyAdmin, async (req, res) => {
  try {
    const { status } = req.body;
    let updated = await HotelOrder.findByIdAndUpdate(req.params.id, { status }, { new: true });
    if (!updated) {
      updated = await TransportOrder.findByIdAndUpdate(req.params.id, { status }, { new: true });
    }
    if (!updated) return res.status(404).json({ message: 'Order not found' });
    res.json(updated);
  } catch (error) {
    console.error('❌ Admin update order error:', error.message);
    res.status(500).json({ message: 'Failed to update order status' });
  }
});

export default router;
