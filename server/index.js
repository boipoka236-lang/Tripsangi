import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

import adminRoutes from './routes/Admin/adminRoutes.js';
import authRoutes from './routes/auth.js';
import locationRoutes from './routes/User/locations.js';
import touristSpotRoutes from './routes/User/touristSpots.js';
import hotelRoutes from './routes/User/hotels.js';
import transportRoutes from './routes/User/transport.js';
import usermwmoryRoutes from './routes/User/usermemory.js';
import aiRoutePlanningRoutes from './routes/User/aiRoutePlanning.js';
import superAdmin from './routes/superAdminRoutes.js';
import superAdminHotelMarketplaceRoutes from './routes/superAdminHotelMarketplaceRoutes.js';
import hotelOrderRoutes from './routes/Order/HotelOrder.js';
import transportOrderRoutes from './routes/Order/TransportOrder.js';
import agencyOrderRoutes from './routes/Order/AgencyOrder.js';
import allOrdersRoutes from './routes/Order/allOrdersRoutes.js.js';
import hotelManagerRoutes from './routes/hotelManagerRoutes.js';
import hotelOwnerRoutes from './routes/hotelOwnerRoutes.js';
import userVehicleRoutes from './routes/User/userVehicleRoutes.js';
import razorpayWebhookRoutes from './routes/webhooks/razorpay.js';
import marketplaceFinanceRoutes from './routes/marketplaceFinance.js';
import connectDB from './utils/connection.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
// The server-specific environment file must override shared root defaults.
// For example, a platform administrator can enable Route here after Razorpay
// confirms marketplace activation; credentials and eligibility are still
// checked independently before any hotel booking can proceed.
dotenv.config({ path: path.join(__dirname, '.env'), override: true });

const app = express();
// Match the Vite development proxy target so the API works with the default
// configuration when server/.env does not define PORT.
const PORT = process.env.PORT || 5000;
app.disable('x-powered-by');

// =====================
// 🌐 Middleware
// =====================
app.use(express.json({
  limit: '1mb',
  verify: (req, _res, buffer) => { req.rawBody = Buffer.from(buffer); },
}));
app.use(cookieParser());
const configuredOrigins = [process.env.FRONTEND_URL, ...(process.env.CORS_ORIGINS || '').split(',')]
  .map((origin) => origin?.trim())
  .filter(Boolean);
if (process.env.NODE_ENV !== 'production') {
  configuredOrigins.push('http://localhost:5173', 'http://127.0.0.1:5173');
}
const allowedOrigins = new Set(configuredOrigins);
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(origin)) return callback(null, true);
    return callback(new Error('Origin is not allowed by CORS.'));
  },
  credentials: true,
}));
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=()');
  next();
});

// =====================
// 🗄️ Database
// =====================
connectDB();

// =====================
// 🚀 Routes
// =====================
app.use('/api/admin', adminRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/locations', locationRoutes);
app.use('/api/tourist-spots', touristSpotRoutes);
app.use('/api/hotels', hotelRoutes);
app.use('/api/transport', transportRoutes);
app.use('/api/usermemory', usermwmoryRoutes);
app.use('/api/superadmin', superAdmin);
app.use('/api/superadmin', superAdminHotelMarketplaceRoutes);
app.use('/api/hotel-manager', hotelManagerRoutes);
app.use('/api/hotel-owner', hotelOwnerRoutes);
app.use('/api/user-vehicles', userVehicleRoutes);
// 🤖 AI Route Planning
app.use('/api/ai', aiRoutePlanningRoutes);
// 📦 Orders
app.use('/api/orders/hotels', hotelOrderRoutes);
app.use('/api/orders/transports', transportOrderRoutes);
app.use('/api/orders/agencies', agencyOrderRoutes);
app.use('/api/orders', allOrdersRoutes);
app.use('/api/webhooks', razorpayWebhookRoutes);
app.use('/api/marketplace-finance', marketplaceFinanceRoutes);

// =====================
// 🏥 Health Check
// =====================
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// =====================
// 🌐 Unified Production Frontend Serving
// =====================
const uploadsPath = path.resolve(__dirname, '../project/uploads');
if (fs.existsSync(uploadsPath)) {
  app.use('/uploads', express.static(uploadsPath));
}

const distPath = path.resolve(__dirname, '../project/dist');
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

// =====================
// ❌ Error Handler
// =====================
app.use((err, req, res, next) => {
  console.error('Unhandled request error:', err.message);
  if (res.headersSent) return next(err);
  if (err.message === 'Origin is not allowed by CORS.') return res.status(403).json({ message: 'Request origin is not allowed.' });
  res.status(err.status || 500).json({ message: err.status && err.status < 500 ? err.message : 'Something went wrong!' });
});

// =====================
// 🟢 Server
// =====================
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});
