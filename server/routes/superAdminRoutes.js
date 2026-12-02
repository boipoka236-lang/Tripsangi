import express from 'express';
import { protect } from '../middleware/auth.js';
import User from '../models/UserModel.js';
import Coupon from '../models/Imp/coupon.js';
import Order from '../models/Imp/Order.js';
import HotelOrder from '../models/Order/HotelOrder.js';

const router = express.Router();

/* -------------------- SUPER ADMIN GUARD -------------------- */
const superAdminOnly = (req, res, next) => {
  if (req.user.role !== 'superadmin') {
    return res.status(403).json({ message: 'Super Admin access only' });
  }
  next();
};

/* ==================== ADMIN MANAGEMENT ==================== */

// Get all admins
router.get('/admins', protect, superAdminOnly, async (req, res) => {
  try {
    const admins = await User.find({ role: 'admin' }).select('-password');
    res.json(admins);
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch admins' });
  }
});

// Update admin permissions
router.put('/admins/:id/permissions', protect, superAdminOnly, async (req, res) => {
  try {
    const { permissions } = req.body;
    await User.findByIdAndUpdate(req.params.id, { permissions });
    res.json({ message: 'Admin permissions updated' });
  } catch (error) {
    res.status(500).json({ message: 'Failed to update permissions' });
  }
});

// Set admin service charge
router.put('/admins/:id/service-charge', protect, superAdminOnly, async (req, res) => {
  try {
    const { percent } = req.body;
    await User.findByIdAndUpdate(req.params.id, {
      serviceChargePercent: percent,
    });
    res.json({ message: 'Service charge updated' });
  } catch (error) {
    res.status(500).json({ message: 'Failed to update service charge' });
  }
});

// Block / Unblock admin
router.put('/admins/:id/status', protect, superAdminOnly, async (req, res) => {
  try {
    const { isBlocked } = req.body;
    await User.findByIdAndUpdate(req.params.id, { isBlocked });
    res.json({ message: 'Admin status updated' });
  } catch (error) {
    res.status(500).json({ message: 'Failed to update admin status' });
  }
});

/* ==================== COUPON MANAGEMENT ==================== */

// Create coupon
router.post('/coupons', protect, superAdminOnly, async (req, res) => {
  try {
    const coupon = new Coupon(req.body);
    await coupon.save();
    res.status(201).json(coupon);
  } catch (error) {
    res.status(500).json({ message: 'Failed to create coupon' });
  }
});

// Get all coupons
router.get('/coupons', protect, superAdminOnly, async (req, res) => {
  try {
    const coupons = await Coupon.find();
    res.json(coupons);
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch coupons' });
  }
});

// Delete coupon
router.delete('/coupons/:id', protect, superAdminOnly, async (req, res) => {
  try {
    await Coupon.findByIdAndDelete(req.params.id);
    res.json({ message: 'Coupon deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Failed to delete coupon' });
  }
});

/* ==================== ORDER / PAYMENT MANAGEMENT ==================== */

// Get all orders (Hotel + Platform)
router.get('/orders', protect, superAdminOnly, async (req, res) => {
  try {
    const [platformOrders, hotelOrders] = await Promise.all([
      Order.find().populate('user', 'name email').populate('admin', 'name email').sort({ createdAt: -1 }).lean(),
      HotelOrder.find().populate('user', 'name email').populate('hotel', 'name location').sort({ createdAt: -1 }).lean(),
    ]);

    const combined = [
      ...hotelOrders.map((o) => ({
        ...o,
        orderType: 'hotel',
        totalAmount: o.totalPrice || 0,
      })),
      ...platformOrders.map((o) => ({ ...o, orderType: 'platform' })),
    ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    res.json(combined);
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch orders' });
  }
});

// Get total revenue & commission (Super Admin Dashboard)
router.get('/orders/stats', protect, superAdminOnly, async (req, res) => {
  try {
    const [orders, hotelOrders] = await Promise.all([Order.find(), HotelOrder.find()]);

    const platformAmount = orders.reduce((sum, o) => sum + (o.totalAmount || 0), 0);
    const hotelAmount = hotelOrders.reduce((sum, o) => sum + (o.totalPrice || 0), 0);
    const totalAmount = platformAmount + hotelAmount;
    const totalCommission =
      orders.reduce((sum, o) => sum + (o.commissionAmount || 0), 0) +
      Math.round(hotelAmount * 0.1);

    res.json({
      totalOrders: orders.length + hotelOrders.length,
      totalAmount,
      totalCommission,
    });
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch order statistics' });
  }
});

// Get all users (for role promotion / overview)
router.get('/users', protect, superAdminOnly, async (req, res) => {
  try {
    const users = await User.find().select('-password').sort({ createdAt: -1 });
    res.json(users);
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch users' });
  }
});

// Update user role
router.put('/users/:id/role', protect, superAdminOnly, async (req, res) => {
  try {
    const { role } = req.body;
    if (!['user', 'hotel_manager', 'admin', 'superadmin'].includes(role)) {
      return res.status(400).json({ message: 'Invalid role' });
    }
    const updated = await User.findByIdAndUpdate(req.params.id, { role }, { new: true }).select('-password');
    if (!updated) return res.status(404).json({ message: 'User not found' });
    res.json(updated);
  } catch (error) {
    res.status(500).json({ message: 'Failed to update user role' });
  }
});

export default router;
