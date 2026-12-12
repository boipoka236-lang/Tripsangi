import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import mongoose from 'mongoose';

import connectDB from '../utils/connection.js';
import authRoutes from '../routes/auth.js';
import adminRoutes from '../routes/Admin/adminRoutes.js';
import hotelRoutes from '../routes/User/hotels.js';
import locationRoutes from '../routes/User/locations.js';
import touristSpotRoutes from '../routes/User/touristSpots.js';
import transportRoutes from '../routes/User/transport.js';
import hotelOrderRoutes from '../routes/Order/HotelOrder.js';
import hotelManagerRoutes from '../routes/hotelManagerRoutes.js';
import hotelOwnerRoutes from '../routes/hotelOwnerRoutes.js';
import marketplaceFinanceRoutes from '../routes/marketplaceFinance.js';
import userVehicleRoutes from '../routes/User/userVehicleRoutes.js';
import superAdminRoutes from '../routes/superAdminRoutes.js';
import superAdminHotelMarketplaceRoutes from '../routes/superAdminHotelMarketplaceRoutes.js';
import aiRoutePlanningRoutes from '../routes/User/aiRoutePlanning.js';
import User from '../models/UserModel.js';
import Hotel from '../models/hotel.js';
import HotelOrder from '../models/Order/HotelOrder.js';
import TouristSpot from '../models/TouristSpot.js';
import UserVehicle from '../models/UserVehicle.js';
import HotelManagerAssignment from '../models/HotelManagerAssignment.js';
import HotelManagerInvitation from '../models/HotelManagerInvitation.js';

dotenv.config();

let server;
let baseUrl;
const suffix = Date.now();
const createdUserIds = [];
const createdHotelIds = [];
const createdOrderIds = [];
const createdSpotIds = [];
const createdVehicleIds = [];

let userToken;
let managerToken;
let ownerToken;
let ownerUserId;
let secondOwnerToken;
let secondOwnerUserId;
let superAdminToken;
let managerUserId;
let adminToken;
let kolkataHotelId;
let darjeelingHotelId;
let bookingOrderId;

async function api(path, { method = 'GET', token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: res.status, data };
}

describe('Travel App Full-Stack API Test Suite', () => {
  before(async () => {
    await connectDB();

    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use('/api/auth', authRoutes);
    app.use('/api/admin', adminRoutes);
    app.use('/api/hotels', hotelRoutes);
    app.use('/api/locations', locationRoutes);
    app.use('/api/tourist-spots', touristSpotRoutes);
    app.use('/api/transport', transportRoutes);
    app.use('/api/orders/hotels', hotelOrderRoutes);
    app.use('/api/hotel-manager', hotelManagerRoutes);
    app.use('/api/hotel-owner', hotelOwnerRoutes);
    app.use('/api/marketplace-finance', marketplaceFinanceRoutes);
    app.use('/api/user-vehicles', userVehicleRoutes);
    app.use('/api/superadmin', superAdminRoutes);
    app.use('/api/superadmin', superAdminHotelMarketplaceRoutes);
    app.use('/api/ai', aiRoutePlanningRoutes);

    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const addr = server.address();
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (createdOrderIds.length) {
      await HotelOrder.deleteMany({ _id: { $in: createdOrderIds } });
    }
    await HotelManagerAssignment.deleteMany({ $or: [{ ownerId: { $in: createdUserIds } }, { managerId: { $in: createdUserIds } }] });
    await HotelManagerInvitation.deleteMany({ ownerId: { $in: createdUserIds } });
    if (createdVehicleIds.length) {
      await UserVehicle.deleteMany({ _id: { $in: createdVehicleIds } });
    }
    if (createdSpotIds.length) {
      await TouristSpot.deleteMany({ _id: { $in: createdSpotIds } });
    }
    if (createdHotelIds.length) {
      await Hotel.deleteMany({ _id: { $in: createdHotelIds } });
    }
    if (createdUserIds.length) {
      await User.deleteMany({ _id: { $in: createdUserIds } });
    }
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.connection.close();
  });

  it('1. Registers a normal user and blocks self-registration as admin', async () => {
    const res = await api('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Test Traveler',
        email: `traveler_${suffix}@example.com`,
        phone: '+919876543201',
        password: 'password123',
        role: 'admin', // should be downgraded to 'user'
        homeLocation: { city: 'Kolkata', country: 'India' },
        interests: ['nature'],
      },
    });
    assert.equal(res.status, 201);
    assert.equal(res.data.user.role, 'user');
    assert.ok(res.data.token);
    userToken = res.data.token;
    createdUserIds.push(res.data.user.id);
  });

  it('2. Public registration cannot create a hotel_manager account', async () => {
    const res = await api('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Test Hotel Manager',
        email: `manager_${suffix}@example.com`,
        phone: '+919876543202',
        password: 'password123',
        role: 'hotel_manager',
        homeLocation: { city: 'Darjeeling', country: 'India' },
        interests: ['nature'],
      },
    });
    assert.equal(res.status, 201);
    assert.equal(res.data.user.role, 'user');
    assert.ok(res.data.token);
    managerToken = res.data.token;
    managerUserId = res.data.user.id;
    createdUserIds.push(managerUserId);
  });

  it('3. Logs in an admin account and verifies /api/auth/me', async () => {
    const adminUser = await User.create({
      name: 'Test Admin',
      email: `admin_${suffix}@example.com`,
      password: 'password123',
      role: 'admin',
      homeLocation: { city: 'Delhi', country: 'India' },
    });
    createdUserIds.push(adminUser._id);

    const ownerUser = await User.create({
      name: 'Test Hotel Owner',
      email: `owner_${suffix}@example.com`,
      password: 'password123',
      role: 'hotel_owner',
      vendorBusinessName: 'Test Hospitality',
      vendorApplicationStatus: 'pending',
      homeLocation: { city: 'Kolkata', country: 'India' },
    });
    ownerUserId = ownerUser._id.toString();
    createdUserIds.push(ownerUser._id);
    const ownerLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { email: `owner_${suffix}@example.com`, password: 'password123' },
    });
    assert.equal(ownerLogin.status, 200);
    ownerToken = ownerLogin.data.token;

    const secondOwner = await User.create({
      name: 'Second Test Owner', email: `owner2_${suffix}@example.com`, password: 'password123', role: 'hotel_owner',
      vendorBusinessName: 'Second Test Hospitality', vendorApplicationStatus: 'pending', homeLocation: { city: 'Delhi', country: 'India' },
    });
    secondOwnerUserId = secondOwner._id.toString();
    createdUserIds.push(secondOwner._id);
    const secondOwnerLogin = await api('/api/auth/login', {
      method: 'POST', body: { email: `owner2_${suffix}@example.com`, password: 'password123' },
    });
    assert.equal(secondOwnerLogin.status, 200);
    secondOwnerToken = secondOwnerLogin.data.token;

    const loginRes = await api('/api/auth/login', {
      method: 'POST',
      body: { email: `admin_${suffix}@example.com`, password: 'password123' },
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.data.user.role, 'admin');
    adminToken = loginRes.data.token;

    const meRes = await api('/api/auth/me', { token: adminToken });
    assert.equal(meRes.status, 200);
    assert.equal(meRes.data.role, 'admin');

    const unauthRes = await api('/api/auth/me');
    assert.equal(unauthRes.status, 401);
  });

  it('4. Enforces role-based access control across User, Hotel Manager, and Admin', async () => {
    const userToManager = await api('/api/hotel-manager/hotels', { token: userToken });
    assert.equal(userToManager.status, 403);

    const userToAdmin = await api('/api/admin/hotels', { token: userToken });
    assert.equal(userToAdmin.status, 403);

    const managerToAdmin = await api('/api/admin/hotels', { token: managerToken });
    assert.equal(managerToAdmin.status, 403);

    const adminOverview = await api('/api/admin/stats/overview', { token: adminToken });
    assert.equal(adminOverview.status, 200);
    assert.equal(adminOverview.data.success, true);
  });

  it('5. Hotel owner creates properties and invites a manager with one active assignment', async () => {
    const forbiddenCreate = await api('/api/hotel-manager/hotels', {
      method: 'POST', token: managerToken, body: { name: 'Should not create', location: 'Kolkata' },
    });
    assert.equal(forbiddenCreate.status, 403);
    const h1 = await api('/api/hotel-manager/hotels', {
      method: 'POST',
      token: ownerToken,
      body: {
        name: `Kolkata Grand ${suffix}`,
        location: 'Kolkata, West Bengal',
        description: 'Luxury stay in central Kolkata',
        price: 3500,
        rating: 4.6,
        availableRooms: 12,
        coordinates: { lat: 22.5726, lng: 88.3639 },
      },
    });
    assert.equal(h1.status, 201);
    kolkataHotelId = h1.data._id;
    createdHotelIds.push(kolkataHotelId);

    const h2 = await api('/api/hotel-owner/hotels', {
      method: 'POST',
      token: ownerToken,
      body: {
        name: `Darjeeling Mist ${suffix}`,
        location: 'Darjeeling, West Bengal',
        description: 'Scenic mountain hotel',
        price: 4200,
        rating: 4.8,
        availableRooms: 8,
        coordinates: { lat: 27.041, lng: 88.2663 },
      },
    });
    assert.equal(h2.status, 201);
    darjeelingHotelId = h2.data._id;
    createdHotelIds.push(darjeelingHotelId);

    const listRes = await api('/api/hotel-manager/hotels', { token: ownerToken });
    assert.equal(listRes.status, 200);
    assert.ok(listRes.data.some((h) => h._id === kolkataHotelId));
    assert.ok(listRes.data.some((h) => h._id === darjeelingHotelId));

    const invite = await api(`/api/hotel-owner/hotels/${kolkataHotelId}/invitations`, {
      method: 'POST', token: ownerToken,
      body: { name: 'Test Hotel Manager', email: `manager_${suffix}@example.com`, phone: '+919876543210' },
    });
    assert.equal(invite.status, 201);
    const tokenMatch = invite.data.invitationUrl.match(/[?&]token=([a-f\d]{64})/i);
    assert.ok(tokenMatch, 'the invitation response should contain a one-time acceptance link');
    const acceptance = await api('/api/hotel-owner/invitations/accept', {
      method: 'POST', body: { token: tokenMatch[1], name: 'Test Hotel Manager', password: 'password123' },
    });
    assert.equal(acceptance.status, 200);
    managerToken = acceptance.data.token;
    assert.equal(acceptance.data.user.role, 'hotel_manager');

    const secondInvite = await api(`/api/hotel-owner/hotels/${darjeelingHotelId}/invitations`, {
      method: 'POST', token: ownerToken,
      body: { name: 'Test Hotel Manager', email: `manager_${suffix}@example.com`, phone: '+919876543210' },
    });
    assert.equal(secondInvite.status, 409, 'an already-assigned manager cannot be invited to another active hotel');

    const assignments = await api('/api/hotel-owner/assignments', { token: ownerToken });
    assert.equal(assignments.status, 200);
    assert.equal(assignments.data.filter((item) => item.assignmentStatus === 'active').length, 1);
    await assert.rejects(
      HotelManagerAssignment.create({ managerId: managerUserId, hotelId: darjeelingHotelId, ownerId: ownerUserId, assignedBy: ownerUserId }),
      (error) => error.code === 11000,
      'MongoDB must reject a second active hotel assignment for the same manager',
    );

    const otherOwnerHotel = await api('/api/hotel-owner/hotels', {
      method: 'POST', token: secondOwnerToken, body: { name: `Owner Two Hotel ${suffix}`, location: 'Delhi' },
    });
    assert.equal(otherOwnerHotel.status, 201);
    createdHotelIds.push(otherOwnerHotel.data._id);
    const ownerScope = await api('/api/hotel-owner/dashboard', { token: ownerToken });
    assert.equal(ownerScope.status, 200);
    assert.ok(ownerScope.data.hotels.every((hotel) => [kolkataHotelId, darjeelingHotelId].includes(hotel._id)));
    assert.ok(!ownerScope.data.hotels.some((hotel) => hotel._id === otherOwnerHotel.data._id));
    const crossOwnerEdit = await api(`/api/hotel-owner/hotels/${otherOwnerHotel.data._id}`, {
      method: 'PUT', token: ownerToken, body: { name: 'Unauthorized change' },
    });
    assert.equal(crossOwnerEdit.status, 404);
    const managerCrossHotelEdit = await api(`/api/hotel-manager/hotels/${otherOwnerHotel.data._id}`, {
      method: 'PUT', token: managerToken, body: { name: 'Unauthorized manager edit' },
    });
    assert.equal(managerCrossHotelEdit.status, 403);
    const managerOwnerSettings = await api(`/api/hotel-manager/hotels/${kolkataHotelId}`, {
      method: 'PUT', token: managerToken, body: { owner: secondOwnerUserId, price: 1 },
    });
    assert.equal(managerOwnerSettings.status, 403);
    const managerFinance = await api('/api/marketplace-finance/vendor', { token: managerToken });
    assert.equal(managerFinance.status, 403);

    const updateRes = await api(`/api/hotel-manager/hotels/${kolkataHotelId}`, {
      method: 'PUT',
      token: ownerToken,
      body: { price: 3800 },
    });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.data.price, 3800);
  });

  it('6. Nearest Hotels API validates coords and sorts hotels by current location distance', async () => {
    await Hotel.updateMany({ _id: { $in: [kolkataHotelId, darjeelingHotelId] } }, { $set: { status: 'approved' } });
    const badRes = await api('/api/hotels/nearest');
    assert.equal(badRes.status, 400);

    // Query from Kolkata coordinates
    const nearRes = await api('/api/hotels/nearest?lat=22.5726&lng=88.3639');
    assert.equal(nearRes.status, 200);
    assert.ok(Array.isArray(nearRes.data.hotels));

    const kolkataIdx = nearRes.data.hotels.findIndex((h) => h._id === kolkataHotelId);
    const darjeelingIdx = nearRes.data.hotels.findIndex((h) => h._id === darjeelingHotelId);
    assert.ok(kolkataIdx !== -1, 'Kolkata hotel should appear in nearest results');
    assert.ok(darjeelingIdx !== -1, 'Darjeeling hotel should appear in nearest results');
    assert.ok(kolkataIdx < darjeelingIdx, 'Kolkata hotel should be closer than Darjeeling hotel');
    assert.equal(nearRes.data.hotels[kolkataIdx].distanceKm, 0);

    // Filter within 50 km should include Kolkata hotel and exclude Darjeeling hotel
    const radiusRes = await api('/api/hotels/nearest?lat=22.5726&lng=88.3639&maxDistance=50');
    assert.equal(radiusRes.status, 200);
    assert.ok(radiusRes.data.hotels.some((h) => h._id === kolkataHotelId));
    assert.ok(!radiusRes.data.hotels.some((h) => h._id === darjeelingHotelId));
  });

  it('7. Hotel staff are limited to operational booking actions and the manager sees only assigned hotels', async () => {
    const managerHotels = await api('/api/hotel-manager/hotels', { token: managerToken });
    assert.equal(managerHotels.status, 200);
    assert.deepEqual(managerHotels.data.map((hotel) => hotel._id), [kolkataHotelId]);
    const managerOrders = await api('/api/hotel-manager/orders', { token: managerToken });
    assert.equal(managerOrders.status, 200);
    const unsafeConfirmation = await api(`/api/hotel-manager/orders/${new mongoose.Types.ObjectId()}/status`, {
      method: 'PATCH', token: managerToken, body: { status: 'confirmed' },
    });
    assert.equal(unsafeConfirmation.status, 400);
  });

  it('8. Public travel endpoints return 200 OK', async () => {
    const [hotels, locations, spots, transports] = await Promise.all([
      api('/api/hotels'),
      api('/api/locations'),
      api('/api/tourist-spots'),
      api('/api/transport'),
    ]);
    assert.equal(hotels.status, 200);
    assert.equal(locations.status, 200);
    assert.equal(spots.status, 200);
    assert.equal(transports.status, 200);
  });

  it('9. Nearest Tourist Spots API returns spots sorted from user current location', async () => {
    const nearSpot = await TouristSpot.create({
      name: `Victoria Memorial ${suffix}`,
      location: 'Kolkata, West Bengal',
      description: 'Iconic monument in Kolkata',
      coordinates: { lat: 22.5448, lng: 88.3426 },
    });
    const farSpot = await TouristSpot.create({
      name: `Tiger Hill ${suffix}`,
      location: 'Darjeeling, West Bengal',
      description: 'Sunrise viewpoint',
      coordinates: { lat: 26.995, lng: 88.295 },
    });
    createdSpotIds.push(nearSpot._id, farSpot._id);

    const badRes = await api('/api/tourist-spots/nearest');
    assert.equal(badRes.status, 400);

    const res = await api('/api/tourist-spots/nearest?lat=22.5726&lng=88.3639');
    assert.equal(res.status, 200);
    const idxNear = res.data.spots.findIndex((s) => s._id === String(nearSpot._id));
    const idxFar = res.data.spots.findIndex((s) => s._id === String(farSpot._id));
    assert.ok(idxNear !== -1 && idxFar !== -1);
    assert.ok(idxNear < idxFar, 'Kolkata spot should be closer than Darjeeling spot');
  });

  it('10. User Vehicle CRUD works with ownership enforcement', async () => {
    const unauth = await api('/api/user-vehicles');
    assert.equal(unauth.status, 401);

    const createRes = await api('/api/user-vehicles', {
      method: 'POST',
      token: userToken,
      body: {
        name: `My Swift ${suffix}`,
        vehicleType: 'car',
        fuelType: 'petrol',
        mileageKmPerLitre: 18,
        seats: 5,
        costPerKm: 6,
        currentLocation: 'Kolkata',
      },
    });
    assert.equal(createRes.status, 201);
    const vehicleId = createRes.data._id;
    createdVehicleIds.push(vehicleId);

    const listRes = await api('/api/user-vehicles', { token: userToken });
    assert.equal(listRes.status, 200);
    assert.ok(listRes.data.some((v) => v._id === vehicleId));

    // Another user (managerToken) cannot delete this user's vehicle
    const forbiddenDelete = await api(`/api/user-vehicles/${vehicleId}`, {
      method: 'DELETE',
      token: managerToken,
    });
    assert.equal(forbiddenDelete.status, 404);

    const updateRes = await api(`/api/user-vehicles/${vehicleId}`, {
      method: 'PUT',
      token: userToken,
      body: { mileageKmPerLitre: 20 },
    });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.data.mileageKmPerLitre, 20);
  });

  it('11. SuperAdmin endpoints enforce superadmin role and manage admins & users', async () => {
    const adminForbidden = await api('/api/superadmin/admins', { token: adminToken });
    assert.equal(adminForbidden.status, 403);

    const saUser = await User.create({
      name: 'Test SuperAdmin',
      email: `superadmin_${suffix}@example.com`,
      password: 'password123',
      role: 'superadmin',
      homeLocation: { city: 'Kolkata', country: 'India' },
    });
    createdUserIds.push(saUser._id);

    const saLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { email: `superadmin_${suffix}@example.com`, password: 'password123' },
    });
    assert.equal(saLogin.status, 200);
    const saToken = saLogin.data.token;
    superAdminToken = saToken;

    const adminsRes = await api('/api/superadmin/admins', { token: saToken });
    assert.equal(adminsRes.status, 200);
    assert.ok(Array.isArray(adminsRes.data));

    const usersRes = await api('/api/superadmin/users', { token: saToken });
    assert.equal(usersRes.status, 200);
    assert.ok(Array.isArray(usersRes.data));

    const statsRes = await api('/api/superadmin/orders/stats', { token: saToken });
    assert.equal(statsRes.status, 200);
    assert.ok('totalOrders' in statsRes.data);
    const ownerRecords = await api('/api/superadmin/hotel-owners', { token: saToken });
    assert.equal(ownerRecords.status, 200);
    assert.ok(ownerRecords.data.some((owner) => owner._id === ownerUserId));
    const assignmentRecords = await api('/api/superadmin/hotel-manager-assignments', { token: saToken });
    assert.equal(assignmentRecords.status, 200);
    assert.ok(assignmentRecords.data.some((assignment) => assignment.managerId?._id === managerUserId));
  });

  it('12. Admin orders endpoint returns combined hotel and transport orders', async () => {
    const res = await api('/api/admin/orders', { token: adminToken });
    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.data));
  });

  it('13. Nearest locations & AI actual budget endpoints work', async () => {
    const nearLocs = await api('/api/locations/nearest?lat=22.5726&lng=88.3639&limit=5');
    assert.equal(nearLocs.status, 200);
    assert.ok(Array.isArray(nearLocs.data.locations));

    const aiRes = await api('/api/ai/plan-route', {
      method: 'POST',
      body: {
        destinations: ['Kolkata', 'Darjeeling'],
        days: 3,
        travelers: 2,
        targetBudget: 20000,
      },
    });
    assert.equal(aiRes.status, 200);
    assert.ok(aiRes.data.budgetBreakdown.actualTotalCost > 0);
    assert.equal(aiRes.data.itinerary.length, 3);
    assert.ok(aiRes.data.totalDistanceKm > 0);
  });

  it('14. Hotel Manager can add inventory; booking refuses a non-Razorpay method and a non-payout-ready vendor', async () => {
    const roomRes = await api(`/api/hotel-manager/hotels/${kolkataHotelId}/rooms`, {
      method: 'POST',
      token: managerToken,
      body: {
        name: 'Royal Suite',
        type: 'Suite',
        price: 5500,
        availableRooms: 3,
        roomNumbers: ['301', '302', '303'],
        amenities: ['King Bed', 'Balcony'],
      },
    });
    assert.equal(roomRes.status, 201);
    const addedRoom = roomRes.data.rooms.find((r) => r.name === 'Royal Suite');
    assert.ok(addedRoom);
    await Hotel.updateOne({ _id: kolkataHotelId }, { $set: { status: 'approved' } });

    const detailRes = await api(`/api/hotels/${kolkataHotelId}`);
    assert.equal(detailRes.status, 200);
    assert.ok(detailRes.data.rooms.some((r) => r.name === 'Royal Suite'));

    const checkIn = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const checkOut = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
    const bookRes = await api('/api/orders/hotels', {
      method: 'POST',
      token: userToken,
      body: {
        hotelId: kolkataHotelId,
        checkInDate: checkIn,
        checkOutDate: checkOut,
        guests: 2,
        roomId: addedRoom._id,
        paymentMethod: 'razorpay',
      },
    });
    assert.equal(bookRes.status, 409);
    assert.match(bookRes.data.message, /KYC|payout-ready|marketplace vendor|Razorpay/i);
    const offlinePayment = await api('/api/orders/hotels', {
      method: 'POST', token: userToken,
      body: { hotelId: kolkataHotelId, checkInDate: checkIn, checkOutDate: checkOut, guests: 2, roomId: addedRoom._id, paymentMethod: 'pay_at_hotel' },
    });
    assert.equal(offlinePayment.status, 400);

    const reviewWithoutStay = await api(`/api/hotels/${kolkataHotelId}/reviews`, {
      method: 'POST',
      token: userToken,
      body: { bookingId: new mongoose.Types.ObjectId(), rating: 5 },
    });
    assert.equal(reviewWithoutStay.status, 403);
  });
});
