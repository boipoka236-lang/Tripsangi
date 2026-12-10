import express from 'express';
import mongoose from 'mongoose';
import { protect } from '../middleware/auth.js';
import User from '../models/UserModel.js';
import Hotel from '../models/hotel.js';
import HotelReview from '../models/HotelReview.js';
import HotelCommissionConfig from '../models/HotelCommissionConfig.js';
import HotelManagerAssignment from '../models/HotelManagerAssignment.js';
import HotelOwnerCompliance from '../models/HotelOwnerCompliance.js';
import HotelOwnerBankVerification from '../models/HotelOwnerBankVerification.js';
import VendorVerificationEvent from '../models/VendorVerificationEvent.js';
import { decryptOwnerField, maskEncryptedOwnerPan, readOwnerDocument } from '../services/secureOwnerDocuments.js';
import { fetchRazorpayLinkedAccountReadiness, RazorpayError } from '../services/razorpay.js';
import { requireEligibleVendor, VendorEligibilityError } from '../services/marketplaceFinance.js';
import { isKycApproved } from '../services/vendorVerificationWorkflow.js';

const router = express.Router();

router.get('/hotels', protect, superAdminOnly, async (req, res) => {
  try {
    const hotels = await Hotel.find()
      .populate('admin', 'name email')
      .populate('manager', 'name email')
      .populate('managers', 'name email')
      .populate('owners', 'name email role')
      .populate('owner', 'name email role')
      .sort({ createdAt: -1 });
    res.json(hotels);
  } catch (error) {
    res.status(500).json({ message: 'Could not load platform hotels' });
  }
});

router.get('/hotel-vendors', protect, superAdminOnly, async (_req, res) => {
  try {
    if (process.env.RAZORPAY_ROUTE_ENABLED !== 'true') return res.json([]);
    const vendors = await User.find({
      role: 'hotel_owner',
      isBlocked: { $ne: true },
      razorpayLinkedAccountStatus: 'activated',
      vendorKycStatus: 'verified',
      vendorBankVerificationStatus: 'verified',
      vendorSettlementStatus: 'active',
    })
      .select('name email +razorpayLinkedAccountId +razorpayRouteProductId')
      .sort({ name: 1 })
      .lean();
    const readiness = await Promise.all(vendors.map(async (vendor) => {
      try {
        await requireEligibleVendor(vendor._id, 'hotel_owner');
        return { _id: vendor._id, name: vendor.name, email: vendor.email };
      } catch {
        return null;
      }
    }));
    res.json(readiness.filter(Boolean));
  } catch (error) {
    res.status(500).json({ message: 'Could not load payout-ready hotel vendors' });
  }
});

router.get('/hotel-owners', protect, superAdminOnly, async (_req, res) => {
  try {
    const owners = await User.find({ role: { $in: ['hotel_owner', 'vehicle_owner'] } })
      .select('name email phone role vendorBusinessName vendorBusinessAddress vendorGstin vendorApplicationStatus vendorKycStatus vendorBankVerificationStatus razorpayLinkedAccountStatus vendorSettlementStatus isBlocked createdAt +razorpayLinkedAccountId')
      .sort({ createdAt: -1 }).lean();
    const compliance = await HotelOwnerCompliance.find({ owner: { $in: owners.map((owner) => owner._id) } }).select('owner ownerRole documentsStatus documents').lean();
    const banks = await HotelOwnerBankVerification.find({ owner: { $in: owners.map((owner) => owner._id) } }).select('owner status accountNumberLast4 reviewNote updatedAt').lean();
    const byOwner = new Map(compliance.map((record) => [String(record.owner), record]));
    const bankByOwner = new Map(banks.map((record) => [String(record.owner), record]));
    res.json(owners.map((owner) => {
      const record = byOwner.get(String(owner._id));
      const bank = bankByOwner.get(String(owner._id));
      return { ...owner, razorpayLinkedAccountId: owner.razorpayLinkedAccountId || '', vendorBusinessName: owner.vendorBusinessName || (owner.role === 'vehicle_owner' ? 'Vehicle owner' : 'Hotel owner'), documentsStatus: record?.documentsStatus || 'not_submitted', bankVerification: bank ? { status: bank.status, accountNumberLast4: bank.accountNumberLast4, reviewNote: bank.reviewNote, updatedAt: bank.updatedAt } : { status: 'not_started', accountNumberLast4: '', reviewNote: '' }, panLast4: '', documents: (record?.documents || []).map(({ _id, documentType, originalName, contentType }) => ({ _id, documentType, originalName, contentType })) };
    }));
  } catch (error) {
    console.error('Could not load hotel owner applications:', error.message);
    res.status(500).json({ message: 'Could not load hotel owner applications.' });
  }
});

router.get('/hotel-owners/:id/compliance', protect, superAdminOnly, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid owner ID.' });
    const record = await HotelOwnerCompliance.findOne({ owner: req.params.id }).select('+panEncrypted').lean();
    if (!record) return res.status(404).json({ message: 'Owner compliance documents not found.' });
    res.json({ documentsStatus: record.documentsStatus, panLast4: maskEncryptedOwnerPan(record.panEncrypted), documents: (record.documents || []).map(({ _id, documentType, originalName, contentType, uploadedAt }) => ({ _id, documentType, originalName, contentType, uploadedAt })) });
  } catch (error) {
    console.error('Could not load hotel owner compliance record:', error.message);
    res.status(500).json({ message: 'Could not load owner compliance record.' });
  }
});

router.get('/hotel-owners/:id/documents/:documentId', protect, superAdminOnly, async (req, res) => {
  try {
    if (![req.params.id, req.params.documentId].every(mongoose.isValidObjectId)) return res.status(400).json({ message: 'Invalid document reference.' });
    const compliance = await HotelOwnerCompliance.findOne({ owner: req.params.id });
    const document = compliance?.documents.id(req.params.documentId);
    if (!document) return res.status(404).json({ message: 'Owner document not found.' });
    const privateDocument = await readOwnerDocument(document.fileId);
    if (!privateDocument) return res.status(404).json({ message: 'Private owner document is unavailable.' });
    res.set({ 'Content-Type': privateDocument.contentType, 'Content-Disposition': `inline; filename="${String(privateDocument.filename).replace(/["\\\r\n]/g, '_')}"`, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
    res.send(privateDocument.buffer);
  } catch (error) {
    console.error('Could not retrieve protected hotel owner document:', error.message);
    res.status(500).json({ message: 'Could not retrieve owner document.' });
  }
});

router.patch('/hotel-owners/:id/compliance', protect, superAdminOnly, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id) || !['verified', 'rejected', 'pending'].includes(req.body.status)) {
      return res.status(400).json({ message: 'Provide a valid owner and compliance decision.' });
    }
    const note = typeof req.body.note === 'string' ? req.body.note.trim().slice(0, 1000) : '';
    if (req.body.status === 'rejected' && !note) return res.status(400).json({ message: 'A rejection reason is required.' });
    const record = await HotelOwnerCompliance.findOne({ owner: req.params.id });
    if (!record) return res.status(404).json({ message: 'Owner compliance documents not found.' });
    if (req.body.status === 'verified' && !['identity', 'business'].every((type) => record.documents.some((doc) => doc.documentType === type))) {
      return res.status(409).json({ message: 'Identity and business or vehicle ownership documents are required before verification.' });
    }
    record.documentsStatus = req.body.status;
    record.reviewedBy = req.user.id;
    record.reviewedAt = new Date();
    record.reviewNote = note;
    await record.save();
    const ownerRole = record.ownerRole || 'hotel_owner';
    await User.updateOne({ _id: record.owner, role: ownerRole }, {
      $set: {
        vendorKycStatus: req.body.status === 'verified' ? 'verified' : req.body.status === 'rejected' ? 'rejected' : 'pending',
        vendorApplicationStatus: req.body.status === 'verified' ? 'verified' : req.body.status === 'rejected' ? 'rejected' : 'pending',
      },
    });
    await VendorVerificationEvent.create({ owner: record.owner, stage: 'kyc', action: req.body.status === 'verified' ? 'approved' : req.body.status === 'rejected' ? 'rejected' : 'submitted', actor: req.user.id, status: req.body.status === 'verified' ? 'approved' : req.body.status, reason: note });
    res.json({ documentsStatus: record.documentsStatus, reviewedAt: record.reviewedAt, reviewNote: record.reviewNote });
  } catch (error) {
    console.error('Could not update hotel owner compliance review:', error.message);
    res.status(500).json({ message: 'Could not update owner compliance review.' });
  }
});

router.patch('/hotel-owners/:id/bank-verification', protect, superAdminOnly, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id) || !['verified', 'rejected', 'pending'].includes(req.body.status)) return res.status(400).json({ message: 'Provide a valid bank verification decision.' });
    const note = typeof req.body.note === 'string' ? req.body.note.trim().slice(0, 1000) : '';
    if (req.body.status !== 'pending' && !note) return res.status(400).json({ message: 'Add a review note describing the bank verification check.' });
    const compliance = await HotelOwnerCompliance.findOne({ owner: req.params.id }).select('documentsStatus').lean();
    if (!isKycApproved(compliance?.documentsStatus)) return res.status(403).json({ message: 'Approve KYC before reviewing bank verification.' });
    const bank = await HotelOwnerBankVerification.findOne({ owner: req.params.id });
    if (!bank) return res.status(404).json({ message: 'No bank verification submission exists.' });
    bank.status = req.body.status; bank.reviewNote = note; bank.reviewedBy = req.user.id; bank.reviewedAt = new Date();
    await bank.save();
    await User.updateOne({ _id: bank.owner }, { $set: { vendorBankVerificationStatus: bank.status, vendorSettlementStatus: 'pending' } });
    await VendorVerificationEvent.create({ owner: bank.owner, stage: 'bank', action: bank.status === 'verified' ? 'approved' : bank.status === 'rejected' ? 'rejected' : 'submitted', actor: req.user.id, status: bank.status, reason: note });
    return res.json({ status: bank.status, accountNumberLast4: bank.accountNumberLast4, reviewNote: bank.reviewNote, reviewedAt: bank.reviewedAt });
  } catch (error) {
    console.error('Bank verification review failed:', error.message);
    return res.status(500).json({ message: 'Could not update bank verification status.' });
  }
});

router.get('/hotel-owners/:id/bank-verification/details', protect, superAdminOnly, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid owner ID.' });
    const bank = await HotelOwnerBankVerification.findOne({ owner: req.params.id })
      .select('+holderEncrypted +accountNumberEncrypted +ifscEncrypted +bankNameEncrypted')
      .lean();
    if (!bank) return res.status(404).json({ message: 'No bank verification submission exists.' });
    res.set({ 'Cache-Control': 'private, no-store', 'Pragma': 'no-cache' });
    return res.json({
      status: bank.status,
      accountHolderName: decryptOwnerField(bank.holderEncrypted),
      accountNumber: decryptOwnerField(bank.accountNumberEncrypted),
      ifscCode: decryptOwnerField(bank.ifscEncrypted),
      bankName: decryptOwnerField(bank.bankNameEncrypted),
      accountNumberLast4: bank.accountNumberLast4,
      reviewNote: bank.reviewNote,
      reviewedAt: bank.reviewedAt,
      updatedAt: bank.updatedAt,
    });
  } catch (error) {
    console.error('Protected bank verification review failed:', error.message);
    return res.status(500).json({ message: 'Could not load protected bank verification details.' });
  }
});

router.get('/hotel-owners/:id/verification-events', protect, superAdminOnly, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid owner ID.' });
  const events = await VendorVerificationEvent.find({ owner: req.params.id }).populate('actor', 'name email').sort({ createdAt: -1 }).lean();
  return res.json(events);
});

router.get('/hotel-manager-assignments', protect, superAdminOnly, async (_req, res) => {
  try {
    const assignments = await HotelManagerAssignment.find()
      .populate('managerId', 'name email')
      .populate('hotelId', 'name owner')
      .populate('ownerId assignedBy revokedBy', 'name email')
      .sort({ createdAt: -1 }).lean();
    res.json(assignments);
  } catch (error) {
    console.error('Could not load hotel manager assignment history:', error.message);
    res.status(500).json({ message: 'Could not load manager assignment history.' });
  }
});

router.patch('/hotel-manager-assignments/:id/revoke', protect, superAdminOnly, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid assignment ID.' });
    const assignment = await HotelManagerAssignment.findOneAndUpdate(
      { _id: req.params.id, assignmentStatus: 'active' },
      { $set: { assignmentStatus: 'revoked', revokedAt: new Date(), revokedBy: req.user.id, revokeReason: 'Revoked by Super Admin' } },
      { new: true },
    );
    if (!assignment) return res.status(404).json({ message: 'Active manager assignment not found.' });
    await Hotel.updateOne({ _id: assignment.hotelId }, { $pull: { managers: assignment.managerId } });
    const replacement = await HotelManagerAssignment.findOne({ hotelId: assignment.hotelId, assignmentStatus: 'active' }).select('managerId').sort({ assignedAt: 1 });
    await Hotel.updateOne({ _id: assignment.hotelId, manager: assignment.managerId }, replacement ? { $set: { manager: replacement.managerId } } : { $unset: { manager: 1 } });
    res.json({ message: 'Manager assignment revoked.', assignment });
  } catch (error) {
    console.error('Could not revoke hotel manager assignment:', error.message);
    res.status(500).json({ message: 'Could not revoke manager assignment.' });
  }
});

router.patch('/hotel-owners/:id/status', protect, superAdminOnly, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id) || typeof req.body.isBlocked !== 'boolean') {
      return res.status(400).json({ message: 'Provide a valid owner ID and boolean isBlocked value.' });
    }
    const owner = await User.findOneAndUpdate({ _id: req.params.id, role: { $in: ['hotel_owner', 'vehicle_owner'] } }, { isBlocked: req.body.isBlocked }, { new: true })
      .select('name email role isBlocked');
    if (!owner) return res.status(404).json({ message: 'Marketplace owner not found.' });
    res.json(owner);
  } catch (error) {
    res.status(500).json({ message: 'Could not update hotel owner status.' });
  }
});

router.post('/hotel-owners/:id/razorpay-route-account', protect, superAdminOnly, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid hotel owner ID.' });
    if (process.env.RAZORPAY_ROUTE_ENABLED !== 'true') return res.status(503).json({ message: 'Enable Razorpay Route for this platform before activating vendor settlements.' });
    const accountId = typeof req.body?.accountId === 'string' ? req.body.accountId.trim() : '';
    const productId = typeof req.body?.productId === 'string' ? req.body.productId.trim() : '';
    const vendor = await User.findOne({ _id: req.params.id, role: 'hotel_owner' }).select('+razorpayLinkedAccountId +razorpayRouteProductId');
    if (!vendor) return res.status(404).json({ message: 'Hotel owner account not found.' });
    const compliance = await HotelOwnerCompliance.findOne({ owner: vendor._id }).select('documentsStatus').lean();
    if (vendor.vendorKycStatus !== 'verified' || !isKycApproved(compliance?.documentsStatus)) {
      return res.status(409).json({ message: 'Complete and approve the owner’s identity and hotel business verification before linking payouts.' });
    }
    const readiness = await fetchRazorpayLinkedAccountReadiness(accountId, productId);
    if (!readiness.eligible) {
      vendor.razorpayLinkedAccountStatus = readiness.accountStatus === 'suspended' ? 'suspended'
        : readiness.accountStatus === 'rejected' ? 'rejected'
          : readiness.accountStatus === 'under_review' ? 'under_review' : 'submitted';
      vendor.vendorSettlementStatus = 'pending';
      await vendor.save();
      await VendorVerificationEvent.create({ owner: vendor._id, stage: 'razorpay', action: 'provider_status', actor: req.user.id, status: vendor.razorpayLinkedAccountStatus, reason: 'Razorpay did not confirm activated settlement eligibility.', providerReference: readiness.accountId || accountId });
      return res.status(409).json({ message: 'Razorpay has not confirmed an activated account and settlement configuration. Payouts remain blocked.' });
    }
    vendor.razorpayLinkedAccountId = readiness.accountId;
    vendor.razorpayRouteProductId = readiness.productId;
    vendor.razorpayLinkedAccountStatus = 'activated';
    vendor.vendorSettlementStatus = 'active';
    await vendor.save();
    await VendorVerificationEvent.create({ owner: vendor._id, stage: 'razorpay', action: 'provider_status', actor: req.user.id, status: 'activated', reason: 'Razorpay confirmed the linked account and settlement configuration.', providerReference: readiness.accountId });
    return res.json({ message: 'Razorpay confirmed the linked account and settlement configuration. Vendor payouts are enabled.', eligible: true });
  } catch (error) {
    if (error instanceof RazorpayError) return res.status(error.statusCode).json({ message: error.statusCode === 400 ? error.message : 'Could not verify this account with Razorpay. Payouts remain blocked.' });
    console.error('Razorpay Route account verification failed:', error.message);
    return res.status(500).json({ message: 'Could not verify this account with Razorpay. Payouts remain blocked.' });
  }
});

router.patch('/hotels/:id/vendor', protect, superAdminOnly, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid hotel ID' });
    }
    const hotel = await Hotel.findById(req.params.id);
    if (!hotel) return res.status(404).json({ message: 'Hotel not found' });

    const { vendorId } = req.body;
    if (vendorId === null || vendorId === '') {
      hotel.owner = undefined;
    } else {
      if (typeof vendorId !== 'string' || !mongoose.isValidObjectId(vendorId)) {
        return res.status(400).json({ message: 'Choose a valid hotel vendor' });
      }
      const vendor = await requireEligibleVendor(vendorId, 'hotel_owner');
      hotel.owner = vendor._id;
      hotel.owners = [...new Set([...(hotel.owners || []).map(String), String(vendor._id)])];
    }

    await hotel.save();
    await hotel.populate('owner', 'name email role');
    return res.json(hotel);
  } catch (error) {
    if (error instanceof VendorEligibilityError) {
      return res.status(error.statusCode).json({ message: error.message });
    }
    console.error('Could not assign hotel marketplace vendor:', error.message);
    return res.status(500).json({ message: 'Could not assign hotel marketplace vendor' });
  }
});

router.patch('/hotels/:id/owners', protect, superAdminOnly, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id) || !Array.isArray(req.body?.ownerIds) || req.body.ownerIds.length < 1 || req.body.ownerIds.length > 20) {
      return res.status(400).json({ message: 'Choose between 1 and 20 hotel owners.' });
    }
    if (req.body.ownerIds.some((id) => typeof id !== 'string' || !mongoose.isValidObjectId(id))) return res.status(400).json({ message: 'Every hotel owner must be a valid account.' });
    const ownerIds = [...new Set(req.body.ownerIds.map(String))];
    const owners = await User.find({ _id: { $in: ownerIds }, role: 'hotel_owner', isBlocked: { $ne: true } }).select('_id');
    if (owners.length !== ownerIds.length) return res.status(400).json({ message: 'Only active hotel owner accounts can be assigned.' });
    const hotel = await Hotel.findById(req.params.id);
    if (!hotel) return res.status(404).json({ message: 'Hotel not found.' });
    if (hotel.owner && !ownerIds.includes(String(hotel.owner))) return res.status(409).json({ message: 'Keep the current marketplace payout owner in the owner list, or change the payout owner first.' });
    hotel.owners = ownerIds;
    await hotel.save();
    await hotel.populate('owners', 'name email');
    return res.json({ owners: hotel.owners });
  } catch (error) {
    console.error('Hotel co-owner update failed:', error.message);
    return res.status(500).json({ message: 'Could not update hotel owners.' });
  }
});

router.patch('/hotels/:id/status', protect, superAdminOnly, async (req, res) => {
  try {
    const { status, reason = '' } = req.body;
    if (!['approved', 'rejected', 'suspended'].includes(status)) {
      return res.status(400).json({ message: 'Choose approved, rejected, or suspended' });
    }
    const hotel = await Hotel.findByIdAndUpdate(
      req.params.id,
      { status, approvalReason: typeof reason === 'string' ? reason.slice(0, 1000) : '' },
      { new: true, runValidators: true },
    );
    if (!hotel) return res.status(404).json({ message: 'Hotel not found' });
    res.json(hotel);
  } catch (error) {
    res.status(500).json({ message: 'Could not update hotel listing status' });
  }
});

router.get('/hotel-reviews', protect, superAdminOnly, async (_req, res) => {
  try {
    const reviews = await HotelReview.find()
      .populate('hotel', 'name')
      .populate('user', 'name email')
      .populate('booking', 'checkInDate checkOutDate status')
      .sort({ createdAt: -1 });
    res.json(reviews);
  } catch (error) {
    res.status(500).json({ message: 'Could not load hotel reviews' });
  }
});

router.patch('/hotel-reviews/:id/moderation', protect, superAdminOnly, async (req, res) => {
  try {
    const { status, reason = '' } = req.body;
    if (!['published', 'hidden'].includes(status)) {
      return res.status(400).json({ message: 'Review status must be published or hidden' });
    }
    const review = await HotelReview.findByIdAndUpdate(
      req.params.id,
      { status, moderationReason: typeof reason === 'string' ? reason.slice(0, 1000) : '', moderatedBy: req.user.id },
      { new: true, runValidators: true },
    );
    if (!review) return res.status(404).json({ message: 'Review not found' });
    const aggregate = await HotelReview.aggregate([
      { $match: { hotel: review.hotel, status: 'published' } },
      { $group: { _id: null, rating: { $avg: '$rating' }, count: { $sum: 1 } } },
    ]);
    const totals = aggregate[0] ?? { rating: 0, count: 0 };
    await Hotel.findByIdAndUpdate(review.hotel, {
      rating: Math.round(totals.rating * 10) / 10,
      reviewCount: totals.count,
    });
    res.json(review);
  } catch (error) {
    res.status(500).json({ message: 'Could not moderate hotel review' });
  }
});

router.get('/hotel-commission', protect, superAdminOnly, async (_req, res) => {
  try {
    const settings = await HotelCommissionConfig.find().populate('hotel', 'name').sort({ key: 1 });
    res.json(settings);
  } catch (error) {
    res.status(500).json({ message: 'Could not load hotel commission settings' });
  }
});

router.put('/hotel-commission', protect, superAdminOnly, async (req, res) => {
  try {
    const percent = Number(req.body.commissionPercent);
    const hotelId = req.body.hotelId;
    if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
      return res.status(400).json({ message: 'Commission must be between 0 and 100 percent' });
    }
    let key = 'default';
    if (hotelId) {
      if (!/^[a-f\d]{24}$/i.test(String(hotelId))) return res.status(400).json({ message: 'Invalid hotel ID' });
      const hotelExists = await Hotel.exists({ _id: hotelId });
      if (!hotelExists) return res.status(404).json({ message: 'Hotel not found' });
      key = `hotel:${hotelId}`;
    }
    const setting = await HotelCommissionConfig.findOneAndUpdate(
      { key },
      { key, hotel: hotelId || undefined, commissionPercent: percent, updatedBy: req.user.id },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
    );
    res.json(setting);
  } catch (error) {
    res.status(500).json({ message: 'Could not save hotel commission setting' });
  }
});


function superAdminOnly(req, res, next) {
  if (req.user.role !== 'superadmin') return res.status(403).json({ message: 'Super Admin access only' });
  next();
}

export default router;
