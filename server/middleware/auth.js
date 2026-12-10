import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import User from '../models/UserModel.js';

/* ==============================
 🔎 Extract Token Helper
 ============================== */
const extractToken = (req) => {
  if (req.cookies?.token) return req.cookies.token;
  if (req.headers.authorization?.startsWith('Bearer')) {
    return req.headers.authorization.split(' ')[1];
  }
  return null;
};

/* ==============================
 🛡️ Main Auth Middleware
 ============================== */
export const auth = async (req, res, next) => {
  const token = extractToken(req);

  if (!token) {
    return res.status(401).json({ message: 'Unauthorized: No token provided' });
  }

  try {
    if (!process.env.JWT_SECRET) return res.status(503).json({ message: 'Authentication is not configured.' });
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const userId = decoded.userId || decoded.id;
    if (typeof userId !== 'string' || !mongoose.isValidObjectId(userId)) {
      return res.status(401).json({ message: 'Unauthorized: Invalid or expired token' });
    }
    const account = await User.findById(userId).select('role permissions isBlocked');
    if (!account) return res.status(401).json({ message: 'Unauthorized: Account no longer exists' });
    if (account.isBlocked) return res.status(403).json({ message: 'Account is blocked. Contact platform support.' });
    req.user = {
      ...decoded,
      userId: String(account._id),
      id: String(account._id),
      role: account.role,
      permissions: account.permissions,
    }; // { userId, id, role }
    req.userId = String(account._id); // for backward compatibility
    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError' || error.name === 'NotBeforeError') {
      return res.status(401).json({ message: 'Unauthorized: Invalid or expired token' });
    }
    console.error('Authentication lookup failed:', error.message);
    return res.status(503).json({ message: 'Could not verify your account right now.' });
  }
};

/* ==============================
 🟡 Optional Auth Middleware
 ============================== */
export const optionalAuth = (req, res, next) => {
  const token = extractToken(req);

  if (!token) return next();
  return auth(req, res, next);
};

/* ==============================
 🔒 Verify Admin Access
 ============================== */
export const verifyAdmin = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ message: 'Unauthorized' });
  }

  if (req.user.role !== 'admin' && req.user.role !== 'superadmin') {
    return res.status(403).json({ message: 'Admins only' });
  }

  next();
};

/* ==============================
 🔒 Verify Hotel Manager Access
 ============================== */
export const verifyHotelManager = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ message: 'Unauthorized' });
  }

  if (!['hotel_manager', 'hotel_owner', 'admin', 'superadmin'].includes(req.user.role)) {
    return res.status(403).json({ message: 'Hotel managers or admins only' });
  }

  next();
};

export const verifyHotelOwner = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ message: 'Unauthorized' });
  }

  if (!['hotel_owner', 'admin', 'superadmin'].includes(req.user.role)) {
    return res.status(403).json({ message: 'Hotel owner access only' });
  }

  next();
};

/* ==============================
 🔒 Verify Super Admin Access
 ============================== */
export const verifySuperAdmin = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ message: 'Unauthorized' });
  }

  if (req.user.role !== 'superadmin') {
    return res.status(403).json({ message: 'Super Admin access only' });
  }

  next();
};
/* ==============================
 🔑 Legacy alias for backward compatibility
 ============================== */
export const verifyToken = auth;
export const protect = auth; // Add this line at the bottom
