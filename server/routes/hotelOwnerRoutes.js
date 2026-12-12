import crypto from 'crypto';
import express from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { protect } from '../middleware/auth.js';
import Hotel from '../models/hotel.js';
import HotelOrder from '../models/Order/HotelOrder.js';
import HotelManagerAssignment from '../models/HotelManagerAssignment.js';
import HotelManagerInvitation from '../models/HotelManagerInvitation.js';
import User from '../models/UserModel.js';
import HotelOwnerCompliance from '../models/HotelOwnerCompliance.js';
import Location from '../models/Location.js';
import TouristSpot from '../models/TouristSpot.js';
import { uploadHotelImages, uploadSingleHotelImage } from '../middleware/hotelUploadMiddleware.js';
import { uploadTouristSpotImages } from '../middleware/touristSpotUploadMiddleware.js';
import cloudinary, { isCloudinaryConfigured } from '../config/cloudinary.js';
import { hotelOwnerQuery, isHotelOwner } from '../services/hotelAccess.js';
import { normalizeInternationalPhone } from '../services/phone.js';

const router = express.Router();
const deleteCloudinaryPhotos = (keys) => Promise.allSettled(
  keys.filter(Boolean).map((key) => cloudinary.uploader.destroy(key, { resource_type: 'image' })),
);

const ownerOnly = (req, res, next) => {
  if (req.user?.role !== 'hotel_owner') {
    return res.status(403).json({ message: 'Hotel owner access only.' });
  }
  return next();
};

router.post('/invitations/accept', async (req, res) => {
  let createdAssignmentId;
  let assignedHotelId;
  let assignedManagerId;
  try {
    const rawToken = typeof req.body?.token === 'string' ? req.body.token : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!/^[a-f\d]{64}$/i.test(rawToken) || password.length < 8) {
      return res.status(400).json({ message: 'A valid invitation and password of at least 8 characters are required.' });
    }
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const invitation = await HotelManagerInvitation.findOne({
      tokenHash,
      status: 'pending',
      expiresAt: { $gt: new Date() },
    }).select('+tokenHash');
    if (!invitation) return res.status(410).json({ message: 'This hotel manager invitation is invalid, expired or already used.' });
    if (!process.env.JWT_SECRET) return res.status(503).json({ message: 'Login token service is not configured.' });

    let manager = await User.findOne({ email: invitation.email }).select('+password');
    if (manager) {
      if (!['user', 'hotel_manager'].includes(manager.role)) {
        return res.status(409).json({ message: 'This account cannot accept a hotel manager invitation.' });
      }
      if (!(await manager.matchPassword(password))) {
        return res.status(401).json({ message: 'The password does not match this email account.' });
      }
      if (manager.role !== 'hotel_manager') manager.role = 'hotel_manager';
      if (!manager.phone) manager.phone = invitation.phone;
      if (!manager.name || manager.name === invitation.email) manager.name = name || invitation.employeeName;
      await manager.save();
    } else {
      if (!name) return res.status(400).json({ message: 'Enter your full name to create the invited manager account.' });
      manager = await User.create({
        name,
        email: invitation.email,
        password,
        phone: invitation.phone,
        role: 'hotel_manager',
        homeLocation: { city: 'Not provided', country: 'India' },
      });
    }

    if (await HotelManagerAssignment.exists({ managerId: manager._id, assignmentStatus: 'active' })) {
      return res.status(409).json({ message: 'This manager already has an active hotel assignment. Ask the current hotel owner to revoke it before accepting another.' });
    }
    const hotel = await Hotel.findById(invitation.hotelId);
    if (!hotel || !isHotelOwner(hotel, invitation.ownerId)) return res.status(404).json({ message: 'The hotel for this invitation is no longer available to its owner.' });

    const assignment = await HotelManagerAssignment.create({
      managerId: manager._id,
      hotelId: hotel._id,
      ownerId: invitation.ownerId,
      assignedBy: invitation.ownerId,
      assignmentStatus: 'active',
    });
    createdAssignmentId = assignment._id;
    assignedHotelId = hotel._id;
    assignedManagerId = manager._id;

    await Hotel.updateOne({ _id: hotel._id }, { $addToSet: { managers: manager._id } });
    await Hotel.updateOne({ _id: hotel._id, $or: [{ manager: null }, { manager: { $exists: false } }] }, { $set: { manager: manager._id } });
    invitation.status = 'accepted';
    invitation.acceptedAt = new Date();
    invitation.acceptedBy = manager._id;
    await invitation.save();

    const token = jwt.sign({ userId: manager._id, role: manager.role }, process.env.JWT_SECRET, { expiresIn: '7d' });
    return res.status(200).json({
      token,
      user: { id: manager._id, name: manager.name, email: manager.email, role: manager.role },
      hotel: { id: hotel._id, name: hotel.name },
    });
  } catch (error) {
    if (createdAssignmentId) {
      await Hotel.updateOne({ _id: assignedHotelId }, { $pull: { managers: assignedManagerId } }).catch(() => {});
      await Hotel.updateOne({ _id: assignedHotelId, manager: assignedManagerId }, { $unset: { manager: 1 } }).catch(() => {});
      await HotelManagerAssignment.deleteOne({ _id: createdAssignmentId }).catch(() => {});
    }
    if (error?.code === 11000) {
      return res.status(409).json({ message: 'This manager or hotel already has an active assignment.' });
    }
    console.error('Hotel manager invitation acceptance failed:', error.message);
    return res.status(500).json({ message: error.message || 'Could not accept this invitation.' });
  }
});

router.use(protect, ownerOnly);

router.post('/tourist-spots', uploadTouristSpotImages, async (req, res) => {
  try {
    const hotelId = typeof req.body?.hotelId === 'string' ? req.body.hotelId : '';
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    if (!mongoose.isValidObjectId(hotelId)) return res.status(400).json({ message: 'Select one of your hotels.' });
    if (!name || name.length > 160 || !description || description.length > 5000) {
      return res.status(400).json({ message: 'Enter a spot name and a description of up to 5,000 characters.' });
    }

    const hotel = await Hotel.findOne({ _id: hotelId, ...hotelOwnerQuery(req.user.id) })
      .select('_id name locationId');
    if (!hotel) return res.status(404).json({ message: 'Hotel not found for this owner.' });
    if (!hotel.locationId || !mongoose.isValidObjectId(hotel.locationId)) {
      return res.status(409).json({ message: 'This hotel needs an assigned TripSangi location before you can add a tourist spot. Update the hotel location first.' });
    }
    const location = await Location.findById(hotel.locationId).select('_id');
    if (!location) return res.status(409).json({ message: 'The hotel location is no longer available. Update the hotel location first.' });

    const images = (req.files || []).map((file) => file.path).filter((url) => typeof url === 'string' && url.startsWith('https://'));
    if ((req.files || []).length !== images.length) return res.status(502).json({ message: 'A tourist spot photo could not be saved. Please upload it again.' });
    const spot = await TouristSpot.create({
      name,
      location: String(hotel.locationId),
      description,
      images,
      bestTime: typeof req.body.bestTime === 'string' ? req.body.bestTime.trim().slice(0, 160) : '',
      entryFee: typeof req.body.entryFee === 'string' ? req.body.entryFee.trim().slice(0, 160) : '',
      duration: typeof req.body.duration === 'string' ? req.body.duration.trim().slice(0, 160) : '',
      price: typeof req.body.price === 'string' ? req.body.price.trim().slice(0, 80) : '',
    });
    await Location.updateOne({ _id: hotel.locationId }, { $addToSet: { touristSpots: spot._id } });
    return res.status(201).json({ message: 'Tourist spot added to the location attached to your hotel.', spot });
  } catch (error) {
    console.error('Hotel owner tourist spot creation failed:', error.message);
    return res.status(500).json({ message: 'Could not add this tourist spot.' });
  }
});

router.get('/dashboard', async (req, res) => {
  try {
    const hotels = await Hotel.find(hotelOwnerQuery(req.user.id))
      .select('_id name location locationId address description status rooms manager managers owners checkInTime checkOutTime allowEarlyCheckIn allowLateCheckOut googleMapsLink coordinates images coverImage amenities price createdAt')
      .populate('manager', 'name email')
      .populate('managers', 'name email')
      .populate('owners', 'name email')
      .lean();
    const hotelIds = hotels.map((hotel) => hotel._id);
    const orders = await HotelOrder.find({ hotel: { $in: hotelIds } })
      .select('hotel status paymentStatus refundAmountPaise transferStatus settlementStatus totalPrice totalAmountPaise commissionAmountPaise vendorAmountPaise checkInDate checkOutDate')
      .lean();
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const endOfToday = new Date(startOfToday);
    endOfToday.setDate(endOfToday.getDate() + 1);
    const paid = orders.filter((order) => order.paymentStatus === 'paid');
    const totals = paid.reduce((sum, order) => ({
      grossPaise: sum.grossPaise + (Number(order.totalAmountPaise) || Math.round((Number(order.totalPrice) || 0) * 100)),
      commissionPaise: sum.commissionPaise + (Number(order.commissionAmountPaise) || 0),
      vendorPaise: sum.vendorPaise + (Number(order.vendorAmountPaise) || 0),
    }), { grossPaise: 0, commissionPaise: 0, vendorPaise: 0 });
    res.json({
      hotels,
      stats: {
        totalHotels: hotels.length,
        verifiedHotels: hotels.filter((hotel) => hotel.status === 'approved').length,
        pendingHotels: hotels.filter((hotel) => !hotel.status || hotel.status === 'pending').length,
        totalBookings: orders.length,
        arrivalsToday: orders.filter((order) => order.checkInDate >= startOfToday && order.checkInDate < endOfToday).length,
        departuresToday: orders.filter((order) => order.checkOutDate >= startOfToday && order.checkOutDate < endOfToday).length,
        grossBookingValuePaise: totals.grossPaise,
        platformCommissionPaise: totals.commissionPaise,
        providerEarningsPaise: totals.vendorPaise,
        pendingTransfers: paid.filter((order) => order.transferStatus === 'pending' || order.transferStatus === 'created').length,
        successfulTransfers: paid.filter((order) => order.transferStatus === 'processed').length,
        refunds: orders.filter((order) => order.paymentStatus === 'refunded' || Number(order.refundAmountPaise) > 0).length,
      },
    });
  } catch (error) {
    console.error('Hotel owner dashboard load failed:', error.message);
    res.status(500).json({ message: 'Could not load hotel owner dashboard.' });
  }
});

router.get('/profile', async (req, res) => {
  try {
    const owner = await User.findOne({ _id: req.user.id, role: 'hotel_owner' })
      .select('name email phone vendorBusinessName vendorLegalName vendorBusinessAddress vendorGstin vendorApplicationStatus vendorKycStatus vendorBankVerificationStatus razorpayLinkedAccountStatus vendorSettlementStatus')
      .lean();
    if (!owner) return res.status(404).json({ message: 'Hotel owner profile not found.' });
    const compliance = await HotelOwnerCompliance.findOne({ owner: owner._id }).select('documentsStatus').lean();
    res.json({ ...owner, documentsStatus: compliance?.documentsStatus || 'not_submitted' });
  } catch (error) {
    console.error('Hotel owner profile load failed:', error.message);
    res.status(500).json({ message: 'Could not load hotel owner profile.' });
  }
});

router.put('/profile', async (req, res) => {
  try {
    const owner = await User.findOne({ _id: req.user.id, role: 'hotel_owner' });
    if (!owner) return res.status(404).json({ message: 'Hotel owner profile not found.' });
    const businessName = typeof req.body.businessName === 'string' ? req.body.businessName.trim() : owner.vendorBusinessName;
    const legalName = typeof req.body.legalName === 'string' ? req.body.legalName.trim() : owner.vendorLegalName;
    const businessAddress = typeof req.body.businessAddress === 'string' ? req.body.businessAddress.trim() : owner.vendorBusinessAddress;
    const gstin = typeof req.body.gstin === 'string' ? req.body.gstin.trim().toUpperCase() : owner.vendorGstin;
    if (!businessName || businessName.length > 180 || !businessAddress || businessAddress.length > 500 || legalName.length > 180) {
      return res.status(400).json({ message: 'Provide a valid business name, legal name and address.' });
    }
    if (gstin && !/^[0-9A-Z]{15}$/.test(gstin)) return res.status(400).json({ message: 'GSTIN must contain 15 letters and numbers.' });
    owner.vendorBusinessName = businessName;
    owner.vendorLegalName = legalName;
    owner.vendorBusinessAddress = businessAddress;
    owner.vendorGstin = gstin;
    await owner.save();
    res.json({ message: 'Business profile updated.' });
  } catch (error) {
    console.error('Hotel owner profile update failed:', error.message);
    res.status(500).json({ message: 'Could not update hotel owner profile.' });
  }
});

router.get('/bookings', async (req, res) => {
  try {
    const hotels = await Hotel.find(hotelOwnerQuery(req.user.id)).select('_id');
    const orders = await HotelOrder.find({ hotel: { $in: hotels.map((hotel) => hotel._id) } })
      .populate('hotel', 'name location')
      .populate('user', 'name email')
      .sort({ createdAt: -1 });
    res.json(orders);
  } catch (error) {
    console.error('Hotel owner bookings load failed:', error.message);
    res.status(500).json({ message: 'Could not load owned hotel bookings.' });
  }
});

router.get('/assignments', async (req, res) => {
  try {
    const hotels = await Hotel.find(hotelOwnerQuery(req.user.id)).select('_id');
    const assignments = await HotelManagerAssignment.find({ hotelId: { $in: hotels.map((hotel) => hotel._id) } })
      .populate('managerId', 'name email phone')
      .populate('hotelId', 'name')
      .populate('assignedBy revokedBy', 'name email')
      .sort({ createdAt: -1 });
    res.json(assignments);
  } catch (error) {
    console.error('Hotel manager assignment history load failed:', error.message);
    res.status(500).json({ message: 'Could not load manager assignment history.' });
  }
});

router.get('/invitations', async (req, res) => {
  try {
    const hotels = await Hotel.find(hotelOwnerQuery(req.user.id)).select('_id');
    const invitations = await HotelManagerInvitation.find({ hotelId: { $in: hotels.map((hotel) => hotel._id) } })
      .select('-tokenHash')
      .populate('hotelId', 'name')
      .sort({ createdAt: -1 });
    res.json(invitations.map((invitation) => {
      if (invitation.status === 'pending' && invitation.expiresAt <= new Date()) invitation.status = 'expired';
      return invitation;
    }));
  } catch (error) {
    console.error('Hotel manager invitations load failed:', error.message);
    res.status(500).json({ message: 'Could not load manager invitations.' });
  }
});

router.post('/hotels', async (req, res) => {
  try {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const location = typeof req.body?.location === 'string' ? req.body.location.trim() : '';
    if (!name || !location) return res.status(400).json({ message: 'Hotel name and location are required.' });
    const roomsInput = Array.isArray(req.body.rooms) ? req.body.rooms : [];
    if (roomsInput.length > 20) return res.status(400).json({ message: 'A hotel can have at most 20 room categories.' });
    const roomNames = new Set();
    const allRoomNumbers = new Set();
    const rooms = roomsInput.map((room) => {
      if (!room || typeof room !== 'object' || Array.isArray(room)) throw new Error('Invalid room category details.');
      const roomName = typeof room?.name === 'string' ? room.name.trim() : '';
      const rawRoomNumbers = room.roomNumbers;
      if (rawRoomNumbers !== undefined && (!Array.isArray(rawRoomNumbers) || rawRoomNumbers.some((value) => typeof value !== 'string' || value.length > 30))) {
        throw new Error(`Room numbers for ${roomName || 'category'} must be short text values.`);
      }
      const roomNumbers = Array.isArray(rawRoomNumbers) ? [...new Set(rawRoomNumbers.map((value) => value.trim()).filter(Boolean))] : [];
      const price = Number(room?.price);
      const maxAdults = Number(room?.maxAdults);
      const maxChildren = Number(room?.maxChildren);
      const bedCount = Number(room?.bedCount);
      const extraPersonCharge = Number(room?.extraPersonCharge || 0);
      if (!roomName || roomName.length > 100 || roomNames.has(roomName.toLowerCase())) throw new Error('Room categories need unique names.');
      if (!roomNumbers.length || !Number.isFinite(price) || price < 0 || !Number.isInteger(maxAdults) || maxAdults < 1 || !Number.isInteger(maxChildren) || maxChildren < 0 || !Number.isInteger(bedCount) || bedCount < 1 || !Number.isFinite(extraPersonCharge) || extraPersonCharge < 0) {
        throw new Error(`Complete pricing, guest capacity, beds and physical room numbers for ${roomName}.`);
      }
      if (roomNumbers.some((roomNumber) => allRoomNumbers.has(roomNumber))) throw new Error('Physical room numbers must be unique across the hotel.');
      const facilities = Array.isArray(room.facilities) ? room.facilities : [];
      if (facilities.some((item) => typeof item !== 'string' || item.length > 80)) throw new Error(`Facilities for ${roomName} must be short text values.`);
      roomNames.add(roomName.toLowerCase());
      roomNumbers.forEach((roomNumber) => allRoomNumbers.add(roomNumber));
      return {
        name: roomName,
        type: ['Standard', 'Deluxe', 'Suite', 'Family', 'Executive'].includes(room.type) ? room.type : 'Standard',
        price,
        maxAdults,
        maxChildren,
        maxGuests: maxAdults + maxChildren,
        bedType: typeof room.bedType === 'string' ? room.bedType.slice(0, 60) : '',
        bedCount,
        extraPersonCharge,
        facilities: facilities.slice(0, 30).map((item) => item.trim()).filter(Boolean),
        roomNumbers,
        totalRooms: roomNumbers.length,
        availableRooms: roomNumbers.length,
        physicalRooms: roomNumbers.map((roomNumber) => ({ roomNumber, maxCapacity: maxAdults + maxChildren, status: 'available', housekeepingStatus: 'clean' })),
      };
    });
    const imageUrls = Array.isArray(req.body.images)
      ? [...new Set(req.body.images.filter((value) => typeof value === 'string').map((value) => value.trim()).filter(Boolean))]
      : [];
    if (imageUrls.length > 10 || imageUrls.some((value) => !/^https:\/\//i.test(value))) return res.status(400).json({ message: 'Hotel photo URLs must use HTTPS and no more than 10 URLs are allowed.' });
    if (req.body.amenities !== undefined && !Array.isArray(req.body.amenities)) return res.status(400).json({ message: 'Hotel facilities must be a list of text values.' });
    const amenities = Array.isArray(req.body.amenities) ? req.body.amenities : [];
    if (amenities.some((item) => typeof item !== 'string' || item.length > 80)) return res.status(400).json({ message: 'Hotel facilities must be short text values.' });
    const lat = req.body.coordinates?.lat === '' || req.body.coordinates?.lat === undefined ? undefined : Number(req.body.coordinates.lat);
    const lng = req.body.coordinates?.lng === '' || req.body.coordinates?.lng === undefined ? undefined : Number(req.body.coordinates.lng);
    if ((lat !== undefined && (!Number.isFinite(lat) || lat < -90 || lat > 90)) || (lng !== undefined && (!Number.isFinite(lng) || lng < -180 || lng > 180)) || ((lat === undefined) !== (lng === undefined))) {
      return res.status(400).json({ message: 'Provide both valid Google Map coordinates.' });
    }
    for (const field of ['checkInTime', 'checkOutTime']) {
      if (req.body[field] && !/^([01]\d|2[0-3]):[0-5]\d$/.test(req.body[field])) return res.status(400).json({ message: `${field} must be a valid 24-hour time.` });
    }
    const hotel = await Hotel.create({
      name,
      location,
      locationId: mongoose.isValidObjectId(req.body.locationId) ? req.body.locationId : undefined,
      address: typeof req.body.address === 'string' ? req.body.address.trim() : '',
      description: typeof req.body.description === 'string' ? req.body.description.trim() : '',
      price: Number.isFinite(Number(req.body.price)) ? Math.max(0, Number(req.body.price)) : 0,
      images: imageUrls,
      amenities: amenities.slice(0, 50).map((item) => item.trim()).filter(Boolean),
      coverImage: imageUrls[0] || '',
      imageAssets: imageUrls.map((url, index) => ({ url, objectKey: '', isPrimary: index === 0 })),
      googleMapsLink: typeof req.body.googleMapsLink === 'string' ? req.body.googleMapsLink.trim().slice(0, 1000) : '',
      coordinates: lat === undefined ? undefined : { lat, lng },
      rooms,
      owner: req.user.id,
      owners: [req.user.id],
      status: 'pending',
      checkInTime: req.body.checkInTime || '',
      checkOutTime: req.body.checkOutTime || '',
      allowEarlyCheckIn: req.body.allowEarlyCheckIn === true,
      allowLateCheckOut: req.body.allowLateCheckOut === true,
    });
    res.status(201).json(hotel);
  } catch (error) {
    console.error('Owner hotel creation failed:', error.message);
    const validationError = /room categories|room numbers|complete pricing|physical room numbers|facilities|invalid room category/i.test(error.message || '');
    res.status(validationError ? 400 : 500).json({ message: validationError ? error.message : 'Could not create hotel.' });
  }
});

router.post('/hotels/:hotelId/images', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.hotelId)) return res.status(400).json({ message: 'Invalid hotel ID.' });
    const hotel = await Hotel.findOne({ _id: req.params.hotelId, ...hotelOwnerQuery(req.user.id) })
      .select('images imageAssets coverImage __v');
    if (!hotel) return res.status(404).json({ message: 'Hotel not found for this owner.' });
    if (hotel.images?.length >= 10) return res.status(400).json({ message: 'A hotel can have no more than 10 photos.' });
    req.hotel = hotel;
    return next();
  } catch (error) {
    console.error('Hotel image ownership check failed:', error.message);
    return res.status(500).json({ message: 'Could not verify hotel ownership.' });
  }
}, uploadHotelImages, async (req, res) => {
  const uploads = (req.files || []).map(({ path: url, filename: objectKey }) => ({ url, objectKey }));
  if (!uploads.length) return res.status(400).json({ message: 'Choose at least one hotel photo.' });
  const discardUploads = () => deleteCloudinaryPhotos(uploads.map(({ objectKey }) => objectKey));
  const hotel = req.hotel;
  const images = [...(hotel.images || []), ...uploads.map(({ url }) => url)];
  if (images.length > 10) {
    await discardUploads();
    return res.status(400).json({ message: 'A hotel can have no more than 10 photos.' });
  }
  if (uploads.some(({ url, objectKey }) => typeof url !== 'string' || !url.startsWith('https://') || !objectKey)) {
    await discardUploads();
    return res.status(502).json({ message: 'The photo storage service returned an incomplete upload. Please try again.' });
  }
  try {
    hotel.images = images;
    hotel.coverImage ||= images[0];
    hotel.imageAssets = [...(hotel.imageAssets || []), ...uploads.map((upload) => ({
      ...upload,
      isPrimary: upload.url === hotel.coverImage,
    }))];
    // Document.save sends its extra filter directly to MongoDB.
    hotel.$where = hotelOwnerQuery(new mongoose.Types.ObjectId(req.user.id));
    await hotel.save({ validateModifiedOnly: true });
    return res.status(201).json({ images: hotel.images, imageAssets: hotel.imageAssets, coverImage: hotel.coverImage });
  } catch (error) {
    if (error instanceof mongoose.Error.VersionError || error instanceof mongoose.Error.DocumentNotFoundError) {
      await discardUploads();
      return res.status(409).json({ message: 'This hotel changed during the upload. Refresh the hotel and try again.' });
    }
    console.error('Hotel owner image upload failed:', error.message);
    return res.status(500).json({ message: 'Could not save hotel photos.' });
  }
});

router.patch('/hotels/:hotelId/images', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.hotelId)) return res.status(400).json({ message: 'Invalid hotel ID.' });
    const hotel = await Hotel.findOne({ _id: req.params.hotelId, ...hotelOwnerQuery(req.user.id) });
    if (!hotel) return res.status(404).json({ message: 'Hotel not found for this owner.' });
    const removeUrls = Array.isArray(req.body?.removeUrls) ? req.body.removeUrls.filter((url) => typeof url === 'string') : [];
    const primaryUrl = typeof req.body?.primaryUrl === 'string' ? req.body.primaryUrl : '';
    if (removeUrls.length > 10 || removeUrls.some((url) => !hotel.images.includes(url))) {
      return res.status(400).json({ message: 'Choose photos that belong to this hotel.' });
    }
    const removedAssets = (hotel.imageAssets || []).filter((asset) => removeUrls.includes(asset.url));
    const remaining = hotel.images.filter((url) => !removeUrls.includes(url));
    if (primaryUrl && !remaining.includes(primaryUrl)) return res.status(400).json({ message: 'The cover photo must be one of the hotel photos.' });
    hotel.images = remaining;
    hotel.imageAssets = (hotel.imageAssets || []).filter((asset) => !removeUrls.includes(asset.url));
    const coverImage = primaryUrl || (remaining.includes(hotel.coverImage) ? hotel.coverImage : remaining[0] || '');
    hotel.coverImage = coverImage;
    hotel.imageAssets = hotel.imageAssets.map((asset) => ({ ...asset.toObject(), isPrimary: asset.url === coverImage }));
    await hotel.save({ validateModifiedOnly: true });

    const stillReferenced = await Hotel.find({ _id: { $ne: hotel._id }, $or: [
      { images: { $in: removeUrls } }, { coverImage: { $in: removeUrls } }, { 'imageAssets.url': { $in: removeUrls } },
    ] }).select('images coverImage imageAssets');
    const referencedUrls = new Set(stillReferenced.flatMap((record) => [
      ...(record.images || []), record.coverImage, ...(record.imageAssets || []).map((asset) => asset.url),
    ]).filter(Boolean));
    const deletedKeys = removedAssets.filter((asset) => asset.objectKey && !referencedUrls.has(asset.url)).map((asset) => asset.objectKey);
    if (deletedKeys.length && isCloudinaryConfigured) {
      await deleteCloudinaryPhotos(deletedKeys);
    }
    return res.json({ images: hotel.images, imageAssets: hotel.imageAssets, coverImage: hotel.coverImage });
  } catch (error) {
    console.error('Hotel photo update failed:', error.message);
    return res.status(500).json({ message: 'Could not update hotel photos.' });
  }
});

router.put('/hotels/:hotelId', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.hotelId)) return res.status(400).json({ message: 'Invalid hotel ID.' });
    const hotel = await Hotel.findOne({ _id: req.params.hotelId, ...hotelOwnerQuery(req.user.id) });
    if (!hotel) return res.status(404).json({ message: 'Hotel not found for this owner.' });
    const stringFields = ['name', 'location', 'address', 'description', 'city', 'state', 'country', 'pinCode', 'contactNumber', 'contactEmail', 'checkInTime', 'checkOutTime', 'cancellationPolicy'];
    for (const field of stringFields) {
      if (req.body[field] === undefined) continue;
      if (typeof req.body[field] !== 'string' || req.body[field].length > 2000) return res.status(400).json({ message: `Invalid ${field}.` });
      if (['name', 'location', 'address', 'description', 'city', 'state', 'country', 'pinCode', 'contactNumber', 'contactEmail', 'checkInTime', 'checkOutTime', 'cancellationPolicy'].includes(field)) {
        hotel[field] = req.body[field].trim();
      }
    }
    for (const field of ['allowEarlyCheckIn', 'allowLateCheckOut']) {
      if (req.body[field] !== undefined) {
        if (typeof req.body[field] !== 'boolean') return res.status(400).json({ message: `Invalid ${field}.` });
        hotel[field] = req.body[field];
      }
    }
    for (const field of ['checkInTime', 'checkOutTime']) {
      if (req.body[field] !== undefined && req.body[field] !== '' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(req.body[field])) {
        return res.status(400).json({ message: `${field} must be a valid 24-hour time.` });
      }
    }
    if (req.body.amenities !== undefined) {
      if (!Array.isArray(req.body.amenities) || req.body.amenities.some((item) => typeof item !== 'string' || item.length > 80)) {
        return res.status(400).json({ message: 'Amenities must be a list of short text values.' });
      }
      hotel.amenities = req.body.amenities.slice(0, 50).map((item) => item.trim()).filter(Boolean);
    }
    if (req.body.locationId !== undefined) {
      if (typeof req.body.locationId !== 'string' || (req.body.locationId && !mongoose.isValidObjectId(req.body.locationId))) {
        return res.status(400).json({ message: 'Choose a valid location.' });
      }
      hotel.locationId = req.body.locationId || undefined;
    }
    if (req.body.googleMapsLink !== undefined) {
      if (typeof req.body.googleMapsLink !== 'string' || req.body.googleMapsLink.length > 1000) return res.status(400).json({ message: 'Invalid Google Maps URL.' });
      hotel.googleMapsLink = req.body.googleMapsLink.trim();
    }
    if (req.body.coordinates !== undefined) {
      const lat = Number(req.body.coordinates?.lat);
      const lng = Number(req.body.coordinates?.lng);
      if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
        return res.status(400).json({ message: 'Provide valid map coordinates.' });
      }
      hotel.coordinates = { lat, lng };
    }
    if (req.body.images !== undefined) {
      if (!Array.isArray(req.body.images) || req.body.images.some((image) => typeof image !== 'string')) {
        return res.status(400).json({ message: 'Hotel photos must be secure image URLs.' });
      }
      const imageUrls = [...new Set(req.body.images.map((image) => image.trim()).filter(Boolean))];
      if (imageUrls.some((image) => !/^https:\/\//i.test(image)) || (hotel.images || []).length + imageUrls.length > 10) {
        return res.status(400).json({ message: 'Photo URLs must use HTTPS and a hotel can have no more than 10 photos.' });
      }
      hotel.images = [...new Set([...(hotel.images || []), ...imageUrls])];
      const tracked = new Set((hotel.imageAssets || []).map((asset) => asset.url));
      hotel.imageAssets = [...(hotel.imageAssets || []), ...imageUrls.filter((url) => !tracked.has(url)).map((url) => ({ url, objectKey: '', isPrimary: false }))];
      if (!hotel.coverImage && hotel.images.length) hotel.coverImage = hotel.images[0];
    }
    if (req.body.price !== undefined) {
      const price = Number(req.body.price);
      if (!Number.isFinite(price) || price < 0) return res.status(400).json({ message: 'Price must be zero or greater.' });
      hotel.price = price;
    }
    if (typeof hotel.name !== 'string' || !hotel.name.trim() || typeof hotel.location !== 'string' || !hotel.location.trim()) {
      return res.status(400).json({ message: 'Hotel name and location are required.' });
    }
    await hotel.save({ validateModifiedOnly: true });
    res.json(hotel);
  } catch (error) {
    console.error('Hotel owner property update failed:', error.message);
    if (error instanceof mongoose.Error.ValidationError) {
      const details = Object.values(error.errors).map((fieldError) => fieldError.message).filter(Boolean);
      return res.status(400).json({ message: details.join(' ') || 'Check the hotel details and try again.' });
    }
    res.status(500).json({ message: 'Could not update hotel property.' });
  }
});

router.delete('/hotels/:hotelId', async (req, res) => {
  try {
    const { hotelId } = req.params;
    if (!mongoose.isValidObjectId(hotelId)) return res.status(400).json({ message: 'Invalid hotel ID.' });
    const hotel = await Hotel.findOne({ _id: hotelId, ...hotelOwnerQuery(req.user.id) });
    if (!hotel) return res.status(404).json({ message: 'Hotel not found for this owner.' });
    const primaryOwnerId = hotel.owner || hotel.owners?.[0];
    if (String(primaryOwnerId || '') !== String(req.user.id)) {
      return res.status(403).json({ message: 'Only the primary hotel owner can delete this property.' });
    }

    if (await HotelOrder.exists({ hotel: hotel._id })) {
      return res.status(409).json({ message: 'This hotel has booking history and cannot be deleted. Contact TripSangi support if the property must be removed.' });
    }

    const removedAt = new Date();
    await Promise.all([
      HotelManagerAssignment.updateMany(
        { hotelId: hotel._id, assignmentStatus: 'active' },
        { $set: { assignmentStatus: 'revoked', revokedAt: removedAt, revokedBy: req.user.id, revokeReason: 'Hotel removed by owner.' } },
      ),
      HotelManagerInvitation.updateMany(
        { hotelId: hotel._id, status: 'pending' },
        { $set: { status: 'revoked', revokedAt: removedAt, revokedBy: req.user.id } },
      ),
    ]);
    await hotel.deleteOne();
    return res.json({ message: 'Hotel deleted.' });
  } catch (error) {
    console.error('Hotel owner property deletion failed:', error.message);
    return res.status(500).json({ message: 'Could not delete this hotel.' });
  }
});

router.post('/hotels/:hotelId/rooms', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.hotelId)) return res.status(400).json({ message: 'Invalid hotel ID.' });
    const hotel = await Hotel.findOne({ _id: req.params.hotelId, ...hotelOwnerQuery(req.user.id) });
    if (!hotel) return res.status(404).json({ message: 'Hotel not found for this owner.' });
    const inputRooms = req.body?.rooms;
    if (!Array.isArray(inputRooms) || inputRooms.length < 1 || hotel.rooms.length + inputRooms.length > 20) {
      return res.status(400).json({ message: 'Add between 1 and 20 room categories; a hotel can have at most 20.' });
    }

    const names = new Set(hotel.rooms.map((room) => room.name.trim().toLowerCase()));
    const roomNumbersInUse = new Set(hotel.rooms.flatMap((room) => [
      ...(room.roomNumbers || []),
      ...(room.physicalRooms || []).map((physicalRoom) => physicalRoom.roomNumber),
    ]));
    const additions = inputRooms.map((room) => {
      if (!room || typeof room !== 'object' || Array.isArray(room)) throw new Error('Invalid room category details.');
      const name = typeof room.name === 'string' ? room.name.trim() : '';
      const type = ['Standard', 'Deluxe', 'Suite', 'Family', 'Executive'].includes(room.type) ? room.type : 'Standard';
      const price = Number(room.price);
      const maxAdults = Number(room.maxAdults);
      const maxChildren = Number(room.maxChildren);
      const bedCount = Number(room.bedCount);
      const extraPersonCharge = Number(room.extraPersonCharge || 0);
      const rawRoomNumbers = room.roomNumbers;
      if (!name || name.length > 100 || names.has(name.toLowerCase())) throw new Error('Room category names must be unique and no longer than 100 characters.');
      if (!Array.isArray(rawRoomNumbers) || !rawRoomNumbers.length || rawRoomNumbers.length > 300 || rawRoomNumbers.some((number) => typeof number !== 'string' || !number.trim() || number.length > 30)) {
        throw new Error(`Add valid physical room numbers for ${name}.`);
      }
      const roomNumbers = [...new Set(rawRoomNumbers.map((number) => number.trim()))];
      if (roomNumbers.length !== rawRoomNumbers.length || roomNumbers.some((number) => roomNumbersInUse.has(number))) {
        throw new Error('Room numbers must be unique across this hotel.');
      }
      if (!Number.isFinite(price) || price < 0 || !Number.isInteger(maxAdults) || maxAdults < 1 || maxAdults > 30 ||
          !Number.isInteger(maxChildren) || maxChildren < 0 || maxChildren > 30 || !Number.isInteger(bedCount) || bedCount < 1 || bedCount > 30 ||
          !Number.isFinite(extraPersonCharge) || extraPersonCharge < 0) {
        throw new Error(`Enter valid pricing, guest capacity and bed details for ${name}.`);
      }
      const facilities = Array.isArray(room.facilities) ? room.facilities : [];
      if (facilities.some((item) => typeof item !== 'string' || item.length > 80)) throw new Error(`Facilities for ${name} must be short text values.`);
      names.add(name.toLowerCase());
      roomNumbers.forEach((number) => roomNumbersInUse.add(number));
      return {
        name, type, price, maxAdults, maxChildren, maxGuests: maxAdults + maxChildren,
        bedType: typeof room.bedType === 'string' ? room.bedType.slice(0, 60) : '',
        bedCount, extraPersonCharge, facilities: facilities.slice(0, 30).map((item) => item.trim()).filter(Boolean),
        roomNumbers, totalRooms: roomNumbers.length, availableRooms: roomNumbers.length,
        physicalRooms: roomNumbers.map((roomNumber) => ({ roomNumber, maxCapacity: maxAdults + maxChildren, status: 'available', housekeepingStatus: 'clean' })),
      };
    });
    hotel.rooms.push(...additions);
    await hotel.save();
    return res.status(201).json({ rooms: hotel.rooms });
  } catch (error) {
    console.error('Owner room category creation failed:', error.message);
    const clientError = /room category|room numbers|pricing|capacity|facilities|physical/i.test(error.message || '');
    return res.status(clientError ? 400 : 500).json({ message: clientError ? error.message : 'Could not add room categories.' });
  }
});

router.post('/hotels/:hotelId/rooms/:roomId/physical-rooms', async (req, res) => {
  try {
    const { hotelId, roomId } = req.params;
    if (!mongoose.isValidObjectId(hotelId) || !mongoose.isValidObjectId(roomId)) {
      return res.status(400).json({ message: 'Invalid hotel or room category ID.' });
    }
    const hotel = await Hotel.findOne({ _id: hotelId, ...hotelOwnerQuery(req.user.id) });
    if (!hotel) return res.status(404).json({ message: 'Hotel not found for this owner.' });
    const category = hotel.rooms.id(roomId);
    if (!category) return res.status(404).json({ message: 'Room category not found.' });

    const roomNumber = typeof req.body?.roomNumber === 'string' ? req.body.roomNumber.trim() : '';
    if (!roomNumber || roomNumber.length > 30) return res.status(400).json({ message: 'Enter a room number of 1 to 30 characters.' });
    const allRoomNumbers = hotel.rooms.flatMap((room) => [
      ...(room.roomNumbers || []),
      ...(room.physicalRooms || []).map((physicalRoom) => physicalRoom.roomNumber),
    ]).filter((value) => typeof value === 'string').map((value) => value.trim().toLowerCase());
    if (allRoomNumbers.includes(roomNumber.toLowerCase())) {
      return res.status(409).json({ message: 'That room number is already used in this hotel.' });
    }

    const categoryStatus = ['maintenance', 'blocked'].includes(category.availabilityStatus) ? category.availabilityStatus : 'available';
    const representedNumbers = new Set((category.physicalRooms || []).map((physicalRoom) => physicalRoom.roomNumber.trim().toLowerCase()));
    for (const existingNumber of category.roomNumbers || []) {
      const normalizedNumber = existingNumber.trim().toLowerCase();
      if (normalizedNumber && !representedNumbers.has(normalizedNumber)) {
        category.physicalRooms.push({
          roomNumber: existingNumber,
          maxCapacity: Number(category.maxGuests) || (Number(category.maxAdults) || 2) + (Number(category.maxChildren) || 0),
          status: categoryStatus,
          housekeepingStatus: categoryStatus === 'available' ? 'clean' : 'dirty',
        });
        representedNumbers.add(normalizedNumber);
      }
    }
    if (category.physicalRooms.length >= 300) return res.status(400).json({ message: 'This room category already has the maximum of 300 physical rooms.' });
    category.physicalRooms.push({
      roomNumber,
      maxCapacity: Number(category.maxGuests) || (Number(category.maxAdults) || 2) + (Number(category.maxChildren) || 0),
      status: categoryStatus,
      housekeepingStatus: categoryStatus === 'available' ? 'clean' : 'dirty',
    });
    const uniqueNumbers = new Map();
    for (const existingNumber of [...(category.roomNumbers || []), roomNumber]) {
      const normalizedNumber = existingNumber.trim().toLowerCase();
      if (normalizedNumber && !uniqueNumbers.has(normalizedNumber)) uniqueNumbers.set(normalizedNumber, existingNumber);
    }
    category.roomNumbers = [...uniqueNumbers.values()];
    category.totalRooms = category.physicalRooms.length;
    const sellableRooms = category.physicalRooms.filter((physicalRoom) =>
      physicalRoom.status === 'available' && !physicalRoom.awaitingHousekeeping && ['clean', 'inspected', undefined].includes(physicalRoom.housekeepingStatus),
    ).length;
    category.availableRooms = ['available', null, undefined].includes(category.availabilityStatus) ? sellableRooms : 0;
    await hotel.save();
    const physicalRoom = category.physicalRooms[category.physicalRooms.length - 1];
    return res.status(201).json({
      physicalRoom,
      category: { id: String(category._id), totalRooms: category.totalRooms, availableRooms: category.availableRooms },
    });
  } catch (error) {
    console.error('Owner physical room creation failed:', error.message);
    if (error instanceof mongoose.Error.ValidationError) return res.status(400).json({ message: 'Check the room number and try again.' });
    return res.status(500).json({ message: 'Could not add this room.' });
  }
});

router.post('/hotels/:hotelId/rooms/:roomId/physical-rooms/:physicalRoomId/image', async (req, res, next) => {
  try {
    const { hotelId, roomId, physicalRoomId } = req.params;
    if (![hotelId, roomId, physicalRoomId].every(mongoose.isValidObjectId)) {
      return res.status(400).json({ message: 'Invalid hotel or room ID.' });
    }
    const hotel = await Hotel.findOne({ _id: hotelId, ...hotelOwnerQuery(req.user.id) });
    if (!hotel) return res.status(404).json({ message: 'Hotel not found for this owner.' });
    const category = hotel.rooms.id(roomId);
    if (!category) return res.status(404).json({ message: 'Room category not found.' });
    const physicalRoom = category.physicalRooms.id(physicalRoomId);
    if (!physicalRoom) return res.status(404).json({ message: 'Physical room not found.' });
    req.hotel = hotel;
    req.physicalRoom = physicalRoom;
    return next();
  } catch (error) {
    console.error('Physical room image ownership check failed:', error.message);
    return res.status(500).json({ message: 'Could not verify room access.' });
  }
}, uploadSingleHotelImage, async (req, res) => {
  try {
    if (typeof req.file?.path !== 'string' || !req.file.path.startsWith('https://')) {
      return res.status(400).json({ message: 'Choose one JPG, PNG or WebP room image.' });
    }
    req.physicalRoom.image = req.file.path;
    await req.hotel.save();
    return res.json({ image: req.physicalRoom.image });
  } catch (error) {
    console.error('Physical room image save failed:', error.message);
    return res.status(500).json({ message: 'Could not save this room image.' });
  }
});

router.put('/hotels/:hotelId/rooms/:roomId', async (req, res) => {
  try {
    const { hotelId, roomId } = req.params;
    if (!mongoose.isValidObjectId(hotelId) || !mongoose.isValidObjectId(roomId)) return res.status(400).json({ message: 'Invalid hotel or room ID.' });
    const hotel = await Hotel.findOne({ _id: hotelId, ...hotelOwnerQuery(req.user.id) });
    if (!hotel) return res.status(404).json({ message: 'Hotel not found for this owner.' });
    const room = hotel.rooms.id(roomId);
    if (!room) return res.status(404).json({ message: 'Room category not found.' });
    const input = req.body || {};
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    const type = ['Standard', 'Deluxe', 'Suite', 'Family', 'Executive'].includes(input.type) ? input.type : '';
    const price = Number(input.price), maxAdults = Number(input.maxAdults), maxChildren = Number(input.maxChildren);
    const bedCount = Number(input.bedCount), extraPersonCharge = Number(input.extraPersonCharge || 0);
    const roomNumbers = Array.isArray(input.roomNumbers) ? [...new Set(input.roomNumbers.map((value) => typeof value === 'string' ? value.trim() : ''))] : [];
    const facilities = Array.isArray(input.facilities) ? input.facilities : [];
    if (!name || name.length > 100 || !type || !roomNumbers.length || roomNumbers.length > 300 || roomNumbers.some((value) => !value || value.length > 30) ||
      !Number.isFinite(price) || price < 0 || !Number.isInteger(maxAdults) || maxAdults < 1 || maxAdults > 30 || !Number.isInteger(maxChildren) || maxChildren < 0 || maxChildren > 30 ||
      !Number.isInteger(bedCount) || bedCount < 1 || bedCount > 30 || !Number.isFinite(extraPersonCharge) || extraPersonCharge < 0 ||
      facilities.length > 30 || facilities.some((item) => typeof item !== 'string' || item.length > 80)) {
      return res.status(400).json({ message: 'Enter valid category details, pricing, capacity, facilities and room numbers.' });
    }
    if (hotel.rooms.some((other) => String(other._id) !== roomId && other.name.trim().toLowerCase() === name.toLowerCase())) return res.status(409).json({ message: 'Room category names must be unique.' });
    const usedNumbers = new Set(hotel.rooms.filter((other) => String(other._id) !== roomId).flatMap((other) => other.roomNumbers || []).map((value) => value.toLowerCase()));
    if (roomNumbers.length !== new Set(roomNumbers.map((value) => value.toLowerCase())).size || roomNumbers.some((value) => usedNumbers.has(value.toLowerCase()))) return res.status(409).json({ message: 'Room numbers must be unique across this hotel.' });
    const existingPhysical = room.physicalRooms || [];
    const retained = new Set(roomNumbers);
    const removed = existingPhysical.filter((unit) => !retained.has(unit.roomNumber));
    if (removed.some((unit) => unit.status !== 'available' || unit.awaitingHousekeeping)) return res.status(409).json({ message: 'Occupied, reserved or unclean rooms cannot be removed from inventory.' });
    const activeOrders = await HotelOrder.find({ hotel: hotel._id, roomId, status: { $nin: ['cancelled', 'rejected'] }, paymentStatus: { $ne: 'refunded' } }).select('roomUnitIds');
    const protectedUnitIds = new Set(activeOrders.flatMap((order) => order.roomUnitIds || []).map(String));
    if (removed.length && activeOrders.some((order) => (order.roomUnitIds || []).length === 0)) return res.status(409).json({ message: 'Room inventory cannot be reduced while a booking without room assignment uses this category.' });
    if (removed.some((unit) => protectedUnitIds.has(String(unit._id)))) return res.status(409).json({ message: 'A room assigned to a booking cannot be removed.' });
    const byNumber = new Map(existingPhysical.map((unit) => [unit.roomNumber, unit]));
    room.name = name; room.type = type; room.price = price; room.maxAdults = maxAdults; room.maxChildren = maxChildren;
    room.maxGuests = maxAdults + maxChildren; room.bedType = typeof input.bedType === 'string' ? input.bedType.slice(0, 60) : '';
    room.bedCount = bedCount; room.extraPersonCharge = extraPersonCharge; room.facilities = facilities.map((item) => item.trim()).filter(Boolean);
    room.roomNumbers = roomNumbers;
    room.physicalRooms = roomNumbers.map((roomNumber) => byNumber.get(roomNumber) || ({ roomNumber, maxCapacity: maxAdults + maxChildren, status: 'available', housekeepingStatus: 'clean' }));
    room.totalRooms = roomNumbers.length;
    room.availableRooms = room.physicalRooms.filter((unit) => unit.status === 'available' && !unit.awaitingHousekeeping).length;
    await hotel.save();
    return res.json({ room });
  } catch (error) {
    console.error('Owner room category update failed:', error.message);
    return res.status(500).json({ message: 'Could not update this room category.' });
  }
});

router.delete('/hotels/:hotelId/rooms/:roomId', async (req, res) => {
  try {
    const { hotelId, roomId } = req.params;
    if (!mongoose.isValidObjectId(hotelId) || !mongoose.isValidObjectId(roomId)) return res.status(400).json({ message: 'Invalid hotel or room ID.' });
    const hotel = await Hotel.findOne({ _id: hotelId, ...hotelOwnerQuery(req.user.id) });
    if (!hotel) return res.status(404).json({ message: 'Hotel not found for this owner.' });
    const room = hotel.rooms.id(roomId);
    if (!room) return res.status(404).json({ message: 'Room category not found.' });
    if (await HotelOrder.exists({ hotel: hotel._id, roomId })) {
      return res.status(409).json({ message: 'This category is linked to booking history and cannot be deleted.' });
    }
    room.deleteOne();
    await hotel.save();
    return res.json({ message: 'Room category deleted.' });
  } catch (error) {
    console.error('Owner room category deletion failed:', error.message);
    return res.status(500).json({ message: 'Could not delete this room category.' });
  }
});

router.post('/hotels/:hotelId/invitations', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.hotelId)) return res.status(400).json({ message: 'Invalid hotel ID.' });
    const hotel = await Hotel.findOne({ _id: req.params.hotelId, ...hotelOwnerQuery(req.user.id) }).select('_id name');
    if (!hotel) return res.status(404).json({ message: 'Hotel not found for this owner.' });
    const employeeName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const phone = normalizeInternationalPhone(req.body?.phone);
    if (!employeeName || employeeName.length > 120 || !/^\S+@\S+\.\S+$/.test(email) || !phone) {
      return res.status(400).json({ message: 'Enter the manager name, a valid email and a phone number with country code, such as +919876543210.' });
    }
    const employee = await User.findOne({ email }).select('_id role');
    if (employee && !['user', 'hotel_manager'].includes(employee.role)) {
      return res.status(409).json({ message: 'This account cannot be invited as a hotel manager.' });
    }
    if (employee && await HotelManagerAssignment.exists({ managerId: employee._id, assignmentStatus: 'active' })) {
      return res.status(409).json({ message: 'This employee already has an active hotel assignment.' });
    }
    const rawToken = crypto.randomBytes(32).toString('hex');
    const invitation = await HotelManagerInvitation.create({
      hotelId: hotel._id,
      ownerId: req.user.id,
      email,
      employeeName,
      phone,
      tokenHash: crypto.createHash('sha256').update(rawToken).digest('hex'),
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });
    const baseUrl = String(process.env.FRONTEND_URL || process.env.VITE_APP_URL || 'http://localhost:5173').replace(/\/$/, '');
    const invitationUrl = `${baseUrl}/hotel-manager/invitations/accept?token=${rawToken}`;
    let delivery = 'link';
    if (process.env.RESEND_API_KEY && process.env.EMAIL_FROM) {
      const emailResponse = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM,
          to: [email],
          subject: `Hotel manager invitation: ${hotel.name}`,
          html: `<p>${escapeHtml(employeeName)}, you were invited to manage ${escapeHtml(hotel.name)}.</p><p><a href="${escapeHtml(invitationUrl)}">Accept invitation</a></p><p>This link expires in 7 days.</p>`,
        }),
      });
      if (emailResponse.ok) delivery = 'email';
      else console.error('Hotel manager invitation email delivery failed:', emailResponse.status);
    }
    return res.status(201).json({ invitation: { _id: invitation._id, email, employeeName, hotelId: hotel._id, status: invitation.status, expiresAt: invitation.expiresAt }, invitationUrl, delivery });
  } catch (error) {
    if (error?.code === 11000) return res.status(409).json({ message: 'A pending invitation already exists for this employee and hotel.' });
    console.error('Hotel manager invitation creation failed:', error.message);
    return res.status(500).json({ message: 'Could not create this hotel manager invitation.' });
  }
});

router.post('/hotels/:hotelId/managers', async (req, res) => {
  let managerId;
  let assignmentId;
  try {
    if (!mongoose.isValidObjectId(req.params.hotelId)) return res.status(400).json({ message: 'Invalid hotel ID.' });
    const hotel = await Hotel.findOne({ _id: req.params.hotelId, ...hotelOwnerQuery(req.user.id) }).select('_id name');
    if (!hotel) return res.status(404).json({ message: 'Hotel not found for this owner.' });
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const phone = normalizeInternationalPhone(req.body?.phone);
    if (!name || name.length > 120 || !/^\S+@\S+\.\S+$/.test(email) || !phone || password.length < 8 || password.length > 128) {
      return res.status(400).json({ message: 'Enter the manager’s name, a valid email, an international phone number and a password of at least 8 characters.' });
    }
    if (await User.exists({ email })) return res.status(409).json({ message: 'That email already belongs to a TripSangi account. Use an invitation so its owner can approve the hotel connection.' });
    const manager = await User.create({
      name,
      email,
      password,
      phone,
      role: 'hotel_manager',
      homeLocation: { city: 'Not provided', country: 'India' },
    });
    managerId = manager._id;
    const assignment = await HotelManagerAssignment.create({
      managerId: manager._id,
      hotelId: hotel._id,
      ownerId: req.user.id,
      assignedBy: req.user.id,
      assignmentStatus: 'active',
    });
    assignmentId = assignment._id;
    await Hotel.updateOne({ _id: hotel._id }, { $addToSet: { managers: manager._id } });
    await Hotel.updateOne({ _id: hotel._id, $or: [{ manager: null }, { manager: { $exists: false } }] }, { $set: { manager: manager._id } });
    return res.status(201).json({ manager: { _id: manager._id, name: manager.name, email: manager.email, phone: manager.phone }, hotel: { _id: hotel._id, name: hotel.name } });
  } catch (error) {
    if (managerId) {
      await Hotel.updateOne({ _id: req.params.hotelId }, { $pull: { managers: managerId } }).catch(() => {});
      if (assignmentId) await HotelManagerAssignment.deleteOne({ _id: assignmentId }).catch(() => {});
      await Hotel.updateOne({ _id: req.params.hotelId, manager: managerId }, { $unset: { manager: 1 } }).catch(() => {});
      await User.deleteOne({ _id: managerId }).catch(() => {});
    }
    if (error?.code === 11000) return res.status(409).json({ message: 'That email or manager assignment already exists.' });
    console.error('Hotel manager account creation failed:', error.message);
    return res.status(500).json({ message: 'Could not create this manager account.' });
  }
});

router.put('/hotels/:hotelId/managers/:managerId', async (req, res) => {
  try {
    if (![req.params.hotelId, req.params.managerId].every(mongoose.isValidObjectId)) return res.status(400).json({ message: 'Invalid hotel or manager ID.' });
    const hotel = await Hotel.findOne({ _id: req.params.hotelId, ...hotelOwnerQuery(req.user.id) }).select('_id');
    if (!hotel) return res.status(404).json({ message: 'Hotel not found for this owner.' });
    const assignment = await HotelManagerAssignment.exists({ hotelId: hotel._id, managerId: req.params.managerId, assignmentStatus: 'active' });
    if (!assignment) return res.status(404).json({ message: 'This manager is not connected to the selected hotel.' });
    const manager = await User.findOne({ _id: req.params.managerId, role: 'hotel_manager' }).select('+password');
    if (!manager) return res.status(404).json({ message: 'Manager account not found.' });
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : manager.name;
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : manager.email;
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const phone = req.body?.phone === undefined ? manager.phone : normalizeInternationalPhone(req.body.phone);
    if (!name || name.length > 120 || !/^\S+@\S+\.\S+$/.test(email) || !phone || (password && (password.length < 8 || password.length > 128))) {
      return res.status(400).json({ message: 'Enter a valid name, email and international phone number. A new password must contain at least 8 characters.' });
    }
    if (await User.exists({ _id: { $ne: manager._id }, email })) return res.status(409).json({ message: 'That email is already used by another TripSangi account.' });
    manager.name = name;
    manager.email = email;
    manager.phone = phone;
    if (password) manager.password = password;
    await manager.save();
    return res.json({ manager: { _id: manager._id, name: manager.name, email: manager.email, phone: manager.phone } });
  } catch (error) {
    if (error?.code === 11000) return res.status(409).json({ message: 'That email is already used by another TripSangi account.' });
    console.error('Hotel manager account update failed:', error.message);
    return res.status(500).json({ message: 'Could not update this manager account.' });
  }
});

router.delete('/invitations/:invitationId', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.invitationId)) return res.status(400).json({ message: 'Invalid invitation ID.' });
    const ownedHotels = await Hotel.find(hotelOwnerQuery(req.user.id)).select('_id');
    const invitation = await HotelManagerInvitation.findOneAndUpdate(
      { _id: req.params.invitationId, hotelId: { $in: ownedHotels.map((hotel) => hotel._id) }, status: 'pending' },
      { $set: { status: 'revoked', revokedAt: new Date(), revokedBy: req.user.id } },
      { new: true },
    );
    if (!invitation) return res.status(404).json({ message: 'Pending invitation not found.' });
    res.json({ message: 'Invitation revoked.' });
  } catch (error) {
    console.error('Hotel manager invitation revoke failed:', error.message);
    res.status(500).json({ message: 'Could not revoke this invitation.' });
  }
});

router.delete('/hotels/:hotelId/managers/:managerId', async (req, res) => {
  try {
    if (![req.params.hotelId, req.params.managerId].every(mongoose.isValidObjectId)) return res.status(400).json({ message: 'Invalid hotel or manager ID.' });
    const hotel = await Hotel.findOne({ _id: req.params.hotelId, ...hotelOwnerQuery(req.user.id) });
    if (!hotel) return res.status(404).json({ message: 'Hotel not found for this owner.' });
    const assignment = await HotelManagerAssignment.findOneAndUpdate(
      { hotelId: hotel._id, managerId: req.params.managerId, assignmentStatus: 'active' },
      { $set: { assignmentStatus: 'revoked', revokedAt: new Date(), revokedBy: req.user.id, revokeReason: 'Revoked by hotel owner' } },
      { new: true },
    );
    if (!assignment) return res.status(404).json({ message: 'Active manager assignment not found.' });
    await Hotel.updateOne({ _id: hotel._id }, { $pull: { managers: req.params.managerId } });
    const replacement = await HotelManagerAssignment.findOne({ hotelId: hotel._id, assignmentStatus: 'active' }).select('managerId').sort({ assignedAt: 1 });
    if (String(hotel.manager || '') === req.params.managerId) {
      await Hotel.updateOne({ _id: hotel._id }, replacement ? { $set: { manager: replacement.managerId } } : { $unset: { manager: 1 } });
    }
    const stillAssigned = await HotelManagerAssignment.exists({ managerId: req.params.managerId, assignmentStatus: 'active' });
    if (!stillAssigned) {
      await User.updateOne({ _id: req.params.managerId, role: 'hotel_manager' }, { $set: { role: 'user', permissions: [] } });
    }
    res.json({ message: 'Manager access removed from this hotel. The login account is retained with regular user access for record history.', assignment });
  } catch (error) {
    console.error('Hotel manager assignment revoke failed:', error.message);
    res.status(500).json({ message: 'Could not revoke this hotel manager assignment.' });
  }
});

export default router;

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}
