import express from 'express';
import { auth, verifyHotelManager } from '../middleware/auth.js';
import Hotel from '../models/hotel.js';
import HotelOrder from '../models/Order/HotelOrder.js';
import HotelManagerAssignment from '../models/HotelManagerAssignment.js';
import { uploadHotelImages } from '../middleware/hotelUploadMiddleware.js';
import { isSellablePhysicalRoom, recordRoomCheckout, setRoomHousekeeping } from '../services/hotelRoomOperations.js';
import { hasHotelManagerAccess, hotelOwnerQuery, isHotelOwner } from '../services/hotelAccess.js';

const router = express.Router();

const hotelLocalParts = (date = new Date()) => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: process.env.HOTEL_TIME_ZONE || 'Asia/Kolkata',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(date).reduce((out, part) => ({ ...out, [part.type]: part.value }), {});
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
};

const canManageHotel = async (hotel, user) => {
  const userId = user.id || user.userId;
  if (user.role === 'superadmin') return true;
  if (user.role === 'hotel_owner') return isHotelOwner(hotel, userId);
  if (user.role === 'admin') return hotel.admin?.toString() === userId;
  if (user.role !== 'hotel_manager') return false;
  return hasHotelManagerAccess(hotel, userId);
};

// All routes require authentication + hotel_manager (or admin/superadmin)
router.use(auth, verifyHotelManager);

/* ==================== GET MY HOTELS ==================== */
router.get('/hotels/:id/availability', async (req, res) => {
  try {
    const { id } = req.params;
    const checkIn = new Date(`${req.query.checkInDate}T00:00:00.000Z`);
    const checkOut = new Date(`${req.query.checkOutDate}T00:00:00.000Z`);
    if (!Number.isFinite(checkIn.getTime()) || !Number.isFinite(checkOut.getTime()) || checkOut <= checkIn) {
      return res.status(400).json({ message: 'Choose a valid check-in and check-out date.' });
    }
    const hotel = await Hotel.findById(id);
    if (!hotel) return res.status(404).json({ message: 'Hotel not found.' });
    if (!await canManageHotel(hotel, req.user)) return res.status(403).json({ message: 'Not authorized to view this hotel inventory.' });
    const categories = (hotel.rooms ?? []).map((category) => {
      const units = category.physicalRooms ?? [];
      const reservedIds = new Set((category.reservations ?? []).filter((reservation) =>
        (reservation.status === 'confirmed' || (reservation.status === 'pending' && (!reservation.expiresAt || reservation.expiresAt > new Date()))) && reservation.checkInDate < checkOut && reservation.checkOutDate > checkIn
      ).flatMap((reservation) => reservation.unitIds ?? []));
      const eligible = units.filter((unit) => isSellablePhysicalRoom(unit));
      const booked = eligible.filter((unit) => reservedIds.has(String(unit._id)));
      const available = eligible.filter((unit) => !reservedIds.has(String(unit._id)));
      const maintenance = units.filter((unit) => ['maintenance', 'blocked'].includes(unit.status) || unit.awaitingHousekeeping || !['clean', 'inspected', undefined].includes(unit.housekeepingStatus));
      return { id: String(category._id), name: category.name, type: category.type, price: category.price, images: category.images ?? [], total: units.length, available: category.availabilityStatus === 'available' || !category.availabilityStatus ? available.length : 0, booked: booked.length, maintenance: maintenance.length, rooms: units.map((unit) => ({ id: String(unit._id), roomNumber: unit.roomNumber, status: reservedIds.has(String(unit._id)) ? 'booked' : unit.status, available: !reservedIds.has(String(unit._id)) && isSellablePhysicalRoom(unit), image: unit.image ?? '' })) };
    });
    res.json({ hotel: { id: String(hotel._id), name: hotel.name, location: hotel.location }, summary: { total: categories.reduce((n, c) => n + c.total, 0), available: categories.reduce((n, c) => n + c.available, 0), booked: categories.reduce((n, c) => n + c.booked, 0), maintenance: categories.reduce((n, c) => n + c.maintenance, 0) }, categories });
  } catch (error) {
    console.error('Manager availability lookup failed:', error.message);
    res.status(500).json({ message: 'Could not load room availability.' });
  }
});

router.get('/hotels', async (req, res) => {
  try {
    let hotels;
    if (req.user.role === 'superadmin') {
      hotels = await Hotel.find().sort({ createdAt: -1 });
    } else if (req.user.role === 'hotel_owner') {
      hotels = await Hotel.find(hotelOwnerQuery(req.user.id)).populate('owners', 'name email').populate('owner', 'name email').sort({ createdAt: -1 });
    } else if (req.user.role === 'hotel_manager') {
      const activeAssignments = await HotelManagerAssignment.find({ managerId: req.user.id, assignmentStatus: 'active' }).select('hotelId');
      hotels = await Hotel.find({ _id: { $in: activeAssignments.map((assignment) => assignment.hotelId) } }).populate('owners', 'name email').populate('owner', 'name email').sort({ createdAt: -1 });
    } else {
      hotels = await Hotel.find({ admin: req.user.id }).sort({ createdAt: -1 });
    }
    res.json(hotels);
  } catch (error) {
    console.error('❌ Manager fetch hotels error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
});

/* ==================== CREATE HOTEL ==================== */
router.post('/hotels', async (req, res) => {
  try {
    if (req.user.role !== 'hotel_owner') {
      return res.status(403).json({ message: 'Only hotel owners can create hotels.' });
    }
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
      rating: Number(rating) || 0,
      availableRooms: Math.max(0, Number(availableRooms) || 0),
      images: imageList,
      coordinates:
        coordinates && coordinates.lat !== '' && coordinates.lng !== ''
          ? { lat: Number(coordinates.lat), lng: Number(coordinates.lng) }
          : undefined,
      bestTime,
      owner: req.user.id,
      owners: [req.user.id],
      status: 'pending',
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

    if (!await canManageHotel(hotel, req.user)) {
      return res.status(403).json({ message: 'Not authorized to update this hotel' });
    }

    if (req.user.role !== 'hotel_owner' && req.user.role !== 'superadmin') {
      return res.status(403).json({ message: 'Hotel managers cannot edit hotel ownership or profile settings.' });
    }

    const updates = { ...req.body };
    delete updates.status;
    delete updates.admin;
    delete updates.manager;
    delete updates.owner;
    if (updates.image && !updates.images) {
      updates.images = [updates.image];
    }
    if (updates.coordinates) {
      updates.coordinates = {
        lat: Number(updates.coordinates.lat),
        lng: Number(updates.coordinates.lng),
      };
    }

    const updated = await Hotel.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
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

    if (!await canManageHotel(hotel, req.user)) {
      return res.status(403).json({ message: 'Not authorized to delete this hotel' });
    }

    if (req.user.role !== 'hotel_owner' && req.user.role !== 'superadmin') {
      return res.status(403).json({ message: 'Hotel managers cannot delete hotels.' });
    }

    await hotel.deleteOne();
    res.json({ message: 'Hotel deleted successfully' });
  } catch (error) {
    console.error('❌ Manager delete hotel error:', error.message);
    res.status(500).json({ message: 'Error deleting hotel' });
  }
});

router.post('/hotels/:id/images', uploadHotelImages, async (req, res) => {
  try {
    const hotel = await Hotel.findById(req.params.id);
    if (!hotel) return res.status(404).json({ message: 'Hotel not found' });
    if (!await canManageHotel(hotel, req.user)) {
      return res.status(403).json({ message: 'Not authorized to upload images for this hotel' });
    }
    const images = Array.isArray(req.files) ? req.files.map((file) => file.path).filter(Boolean) : [];
    if (images.length === 0) return res.status(400).json({ message: 'Choose at least one hotel image' });
    hotel.images = [...(hotel.images ?? []), ...images];
    if (!hotel.coverImage) hotel.coverImage = images[0];
    await hotel.save();
    res.status(201).json({ images: hotel.images, coverImage: hotel.coverImage });
  } catch (error) {
    console.error('Hotel image upload failed:', error.message);
    res.status(500).json({ message: 'Could not save hotel images' });
  }
});

/* ==================== ADD ROOM VARIETY ==================== */
router.post('/hotels/:id/rooms', async (req, res) => {
  try {
    const hotel = await Hotel.findById(req.params.id);
    if (!hotel) return res.status(404).json({ message: 'Hotel not found' });

    if (!await canManageHotel(hotel, req.user)) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    const { name, type, price, amenities, maxAdults, maxChildren, bedType, bedCount, sizeSqFt, isAc, extraPersonCharge, facilities, description } = req.body;
    if (typeof name !== 'string' || !name.trim() || !Number.isFinite(Number(price)) || Number(price) < 0) {
      return res.status(400).json({ message: 'Room name and price are required' });
    }

    const roomNumbers = Array.isArray(req.body.roomNumbers)
      ? [...new Set(req.body.roomNumbers.map((value) => String(value).trim()).filter(Boolean))]
      : typeof req.body.roomNumbers === 'string'
        ? [...new Set(req.body.roomNumbers.split(/[,\n]/).map((value) => value.trim()).filter(Boolean))]
        : [];
    if (roomNumbers.length === 0) return res.status(400).json({ message: 'Add at least one unique room number' });
    const existingRoomNumbers = new Set(hotel.rooms.flatMap((room) => room.roomNumbers ?? []).map((value) => value.trim().toLowerCase()));
    const duplicateRoomNumber = roomNumbers.find((roomNumber) => existingRoomNumbers.has(roomNumber.toLowerCase()));
    if (duplicateRoomNumber) return res.status(409).json({ message: `Room number ${duplicateRoomNumber} already exists at this hotel.` });
    const maxCapacityPerRoom = Number(req.body.maxCapacity);
    if (req.body.maxCapacity !== undefined && (!Number.isInteger(maxCapacityPerRoom) || maxCapacityPerRoom < 1 || maxCapacityPerRoom > 30)) {
      return res.status(400).json({ message: 'Each physical room capacity must be between 1 and 30 guests.' });
    }

    hotel.rooms.push({
      name,
      type: type || 'Standard',
      price: Number(price),
      roomNumbers,
      physicalRooms: roomNumbers.map((roomNumber) => ({
        roomNumber,
        floor: typeof req.body.floor === 'string' ? req.body.floor.trim().slice(0, 40) : '',
        maxCapacity: maxCapacityPerRoom || Number(maxAdults) + Number(maxChildren) || 2,
        status: 'available',
      })),
      totalRooms: roomNumbers.length,
      availableRooms: roomNumbers.length,
      description: typeof description === 'string' ? description : '',
      maxAdults: Math.max(1, Number(maxAdults) || 2),
      maxChildren: Math.max(0, Number(maxChildren) || 0),
      bedType: typeof bedType === 'string' ? bedType : '',
      bedCount: Math.max(1, Number(bedCount) || 1),
      sizeSqFt: Number.isFinite(Number(sizeSqFt)) ? Number(sizeSqFt) : undefined,
      isAc: isAc !== false,
      extraPersonCharge: Math.max(0, Number(extraPersonCharge) || 0),
      facilities: Array.isArray(facilities) ? facilities : [],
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

router.patch('/hotels/:id/rooms/:roomId/physical-rooms/:physicalRoomId', async (req, res) => {
  try {
    const { status, housekeepingStatus, maintenanceDetails, notes = '' } = req.body;
    if (!['available', 'occupied', 'reserved', 'maintenance', 'blocked'].includes(status)) {
      if (status !== undefined) return res.status(400).json({ message: 'Invalid physical room status' });
    }
    if (housekeepingStatus !== undefined && !['clean', 'dirty', 'cleaning_in_progress', 'inspected'].includes(housekeepingStatus)) {
      return res.status(400).json({ message: 'Invalid housekeeping status' });
    }
    if (status === undefined && housekeepingStatus === undefined && maintenanceDetails === undefined && notes === '') {
      return res.status(400).json({ message: 'Provide a room operation update' });
    }
    if (status !== undefined && ['occupied', 'reserved'].includes(status)) {
      return res.status(409).json({ message: 'Room occupancy is controlled by booking check-in and check-out.' });
    }
    const hotel = await Hotel.findById(req.params.id);
    if (!hotel) return res.status(404).json({ message: 'Hotel not found' });
    if (!await canManageHotel(hotel, req.user)) {
      return res.status(403).json({ message: 'Not authorized to manage this hotel' });
    }
    const category = hotel.rooms.id(req.params.roomId);
    const physicalRoom = category?.physicalRooms.id(req.params.physicalRoomId);
    if (!physicalRoom) return res.status(404).json({ message: 'Physical room not found' });
    if (status !== undefined && ['occupied', 'reserved'].includes(physicalRoom.status)) {
      return res.status(409).json({ message: 'Occupied or reserved rooms can only be released through booking check-out.' });
    }
    if (status !== undefined) physicalRoom.status = status;
    if (housekeepingStatus !== undefined) physicalRoom.housekeepingStatus = housekeepingStatus;
    if (maintenanceDetails !== undefined) {
      physicalRoom.maintenanceDetails = typeof maintenanceDetails === 'string' ? maintenanceDetails.slice(0, 500) : '';
      if (maintenanceDetails) physicalRoom.status = 'maintenance';
      else if (physicalRoom.status === 'maintenance') {
        physicalRoom.status = 'blocked';
        physicalRoom.housekeepingStatus = 'dirty';
        physicalRoom.awaitingHousekeeping = true;
      }
    }
    if (status === 'available' && !['clean', 'inspected'].includes(physicalRoom.housekeepingStatus)) {
      return res.status(409).json({ message: 'A room must be clean or inspected before it can become available.' });
    }
    if (status === 'maintenance' || status === 'blocked' || (maintenanceDetails && maintenanceDetails.trim())) {
      physicalRoom.awaitingHousekeeping = false;
    }
    if (typeof notes === 'string' && notes) physicalRoom.notes = notes.slice(0, 500);
    if (housekeepingStatus !== undefined) setRoomHousekeeping(physicalRoom, housekeepingStatus, req.user.id);
    else {
      const action = maintenanceDetails !== undefined ? 'maintenance' : 'status_change';
      physicalRoom.operations.push({ action, performedBy: req.user.id, details: String(maintenanceDetails ?? notes ?? status ?? '').slice(0, 500) });
    }
    if (maintenanceDetails === '' && physicalRoom.status === 'maintenance') {
      physicalRoom.status = 'blocked';
      physicalRoom.housekeepingStatus = 'dirty';
      physicalRoom.awaitingHousekeeping = true;
    }
    await hotel.save();
    res.json(physicalRoom);
  } catch (error) {
    console.error('Physical room update failed:', error.message);
    res.status(500).json({ message: 'Could not update physical room' });
  }
});

/* ==================== DELETE ROOM VARIETY ==================== */
router.delete('/hotels/:id/rooms/:roomId', async (req, res) => {
  try {
    const hotel = await Hotel.findById(req.params.id);
    if (!hotel) return res.status(404).json({ message: 'Hotel not found' });

    if (!await canManageHotel(hotel, req.user)) {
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
    let hotelIds;
    if (req.user.role === 'superadmin') hotelIds = null;
    else if (req.user.role === 'hotel_owner') hotelIds = (await Hotel.find(hotelOwnerQuery(req.user.id)).select('_id')).map((hotel) => hotel._id);
    else if (req.user.role === 'hotel_manager') hotelIds = (await HotelManagerAssignment.find({ managerId: req.user.id, assignmentStatus: 'active' }).distinct('hotelId'));
    else hotelIds = (await Hotel.find({ admin: req.user.id }).select('_id')).map((hotel) => hotel._id);
    const hotelFilter = hotelIds ? { hotel: { $in: hotelIds } } : {};

    const orders = await HotelOrder.find(hotelFilter)
      .populate('hotel', 'name location price checkInTime checkOutTime allowEarlyCheckIn allowLateCheckOut')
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
    if (!['checked_in', 'checked_out'].includes(status)) {
      return res.status(400).json({ message: 'Staff can only record guest check-in or check-out here.' });
    }

    const order = await HotelOrder.findById(req.params.orderId).populate('hotel');
    if (!order) return res.status(404).json({ message: 'Order not found' });

    if (!order.hotel || !await canManageHotel(order.hotel, req.user)) {
      return res.status(403).json({ message: 'Not authorized to update this order' });
    }

    if (status === 'checked_in' && (order.status !== 'confirmed' || order.paymentStatus !== 'paid')) {
      return res.status(409).json({ message: 'Only confirmed, paid bookings can check in.' });
    }
    if (status === 'checked_out' && order.status !== 'checked_in') {
      return res.status(409).json({ message: 'Only checked-in guests can check out.' });
    }
    const localNow = hotelLocalParts();
    const currentDate = localNow.date;
    const checkInDate = new Date(order.checkInDate).toISOString().slice(0, 10);
    const checkOutDate = new Date(order.checkOutDate).toISOString().slice(0, 10);
    const isBeforeStandardCheckIn = currentDate < checkInDate || (currentDate === checkInDate && order.hotel.checkInTime && localNow.time < order.hotel.checkInTime);
    if (status === 'checked_in' && isBeforeStandardCheckIn && !order.hotel.allowEarlyCheckIn) {
      return res.status(409).json({ message: 'Early check-in has not been authorized for this hotel.' });
    }
    const isAfterStandardCheckOut = currentDate > checkOutDate || (currentDate === checkOutDate && order.hotel.checkOutTime && localNow.time > order.hotel.checkOutTime);
    if (status === 'checked_out' && isAfterStandardCheckOut && !order.hotel.allowLateCheckOut) {
      return res.status(409).json({ message: 'Late checkout has not been authorized for this hotel.' });
    }
    const hotel = await Hotel.findById(order.hotel._id);
    const room = hotel?.rooms.id(order.roomId);
    if (!room) return res.status(409).json({ message: 'The booking has no assigned room category.' });
    let units = (order.roomUnitIds ?? []).map((id) => room.physicalRooms.id(id)).filter(Boolean);
    if (status === 'checked_in' && !units.length) {
      const otherReservedUnits = new Set((room.reservations ?? [])
        .filter((reservation) => reservation.bookingId.toString() !== order._id.toString() &&
          (reservation.status === 'confirmed' || (reservation.status === 'pending' && (!reservation.expiresAt || reservation.expiresAt > new Date()))) &&
          reservation.checkInDate < order.checkOutDate && reservation.checkOutDate > order.checkInDate)
        .flatMap((reservation) => reservation.unitIds ?? []));
      units = room.physicalRooms.filter((unit) => isSellablePhysicalRoom(unit) && !otherReservedUnits.has(String(unit._id))).slice(0, order.roomCount);
      if (units.length !== order.roomCount) return res.status(409).json({ message: 'Not enough physical rooms are available for check-in.' });
      order.roomUnitIds = units.map((unit) => String(unit._id));
    }
    if (status === 'checked_in' && (units.length !== order.roomCount || units.some((unit) => unit.status !== 'available' || !['clean', 'inspected'].includes(unit.housekeepingStatus)))) {
      return res.status(409).json({ message: 'The room units reserved for this booking are no longer ready for check-in.' });
    }
    if (status === 'checked_out' && units.length !== order.roomCount) {
      return res.status(409).json({ message: 'Assigned physical room inventory is incomplete.' });
    }
    if (status === 'checked_out' && units.some((unit) => unit.status !== 'occupied')) {
      return res.status(409).json({ message: 'Assigned rooms are not occupied by this booking.' });
    }
    const now = new Date();
    for (const unit of units) {
      if (status === 'checked_in') {
        unit.status = 'occupied';
        unit.operations.push({ action: status, booking: order._id, performedBy: req.user.id, occurredAt: now });
      } else recordRoomCheckout(unit, order._id, req.user.id, now);
    }
    order.status = status;
    if (status === 'checked_in') { order.checkedInAt = now; order.checkedInBy = req.user.id; }
    else { order.checkedOutAt = now; order.checkedOutBy = req.user.id; }
    await hotel.save();
    await order.save();
    res.json(order);
  } catch (error) {
    console.error('❌ Manager update order error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;
