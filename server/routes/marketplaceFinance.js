import express from 'express';
import mongoose from 'mongoose';
import { protect } from '../middleware/auth.js';
import HotelOrder from '../models/Order/HotelOrder.js';
import TransportOrder from '../models/Order/TransportOrder.js';
import MarketplaceLedgerEntry from '../models/MarketplaceLedgerEntry.js';
import User from '../models/UserModel.js';
import HotelOwnerCompliance from '../models/HotelOwnerCompliance.js';
import { uploadOwnerComplianceDocuments } from '../middleware/ownerComplianceUpload.js';
import { deleteOwnerDocuments, encryptOwnerPan, storeOwnerDocument } from '../services/secureOwnerDocuments.js';
import { getVendorPayoutReadiness } from '../services/marketplaceFinance.js';
import { fetchRazorpayLinkedAccountReadiness } from '../services/razorpay.js';

const router = express.Router();

const requireVendor = (req, res) => {
  if (!['hotel_owner', 'vehicle_owner'].includes(req.user.role)) {
    res.status(403).json({ message: 'Vendor verification access only.' });
    return false;
  }
  return true;
};

router.get('/compliance', protect, async (req, res) => {
  if (!requireVendor(req, res)) return;
  try {
    const [owner, compliance] = await Promise.all([
      User.findById(req.user.id).select('vendorApplicationStatus vendorKycStatus vendorBankVerificationStatus razorpayLinkedAccountStatus vendorSettlementStatus isBlocked +razorpayLinkedAccountId +razorpayRouteProductId'),
      HotelOwnerCompliance.findOne({ owner: req.user.id }).select('documentsStatus documents.documentType documents.originalName documents.uploadedAt').lean(),
    ]);
    if (!owner) return res.status(404).json({ message: 'Vendor account not found.' });
    const state = {
      vendorApplicationStatus: owner.vendorApplicationStatus || 'not_started',
      vendorKycStatus: owner.vendorKycStatus || 'not_started',
      vendorBankVerificationStatus: owner.vendorBankVerificationStatus || 'not_started',
      razorpayLinkedAccountStatus: owner.razorpayLinkedAccountStatus || 'not_started',
      vendorSettlementStatus: owner.vendorSettlementStatus || 'pending',
      isBlocked: Boolean(owner.isBlocked),
      documentsStatus: compliance?.documentsStatus || 'not_submitted',
      documents: (compliance?.documents || []).map(({ _id, documentType, originalName, uploadedAt }) => ({ _id, documentType, originalName, uploadedAt })),
    };
    const routeEnabled = process.env.RAZORPAY_ROUTE_ENABLED === 'true';
    let providerConfirmed = false;
    if (routeEnabled && owner.razorpayLinkedAccountStatus === 'activated' && owner.razorpayLinkedAccountId && owner.razorpayRouteProductId) {
      try {
        const providerState = await fetchRazorpayLinkedAccountReadiness(owner.razorpayLinkedAccountId, owner.razorpayRouteProductId);
        providerConfirmed = providerState.eligible;
        if (!providerConfirmed) {
          owner.vendorSettlementStatus = 'pending';
          owner.vendorBankVerificationStatus = 'pending';
          if (['rejected', 'suspended'].includes(providerState.accountStatus)) owner.razorpayLinkedAccountStatus = providerState.accountStatus;
          await owner.save();
          state.vendorSettlementStatus = owner.vendorSettlementStatus;
          state.vendorBankVerificationStatus = owner.vendorBankVerificationStatus;
          state.razorpayLinkedAccountStatus = owner.razorpayLinkedAccountStatus;
        }
      } catch {
        providerConfirmed = false;
      }
    }
    return res.json({ ...state, payoutReadiness: getVendorPayoutReadiness(owner, state.documentsStatus, routeEnabled, providerConfirmed), routeEnabled });
  } catch (error) {
    console.error('Vendor compliance status load failed:', error.message);
    return res.status(500).json({ message: 'Could not load verification status.' });
  }
});

router.post('/compliance', protect, (req, res, next) => requireVendor(req, res) ? next() : undefined, uploadOwnerComplianceDocuments, async (req, res) => {
  if (!requireVendor(req, res)) return;
  const uploadedIds = [];
  let documentsSaved = false;
  try {
    const pan = typeof req.body?.pan === 'string' ? req.body.pan.trim().toUpperCase() : '';
    if (!/^[A-Z]{5}\d{4}[A-Z]$/.test(pan)) return res.status(400).json({ message: 'Enter a valid PAN before submitting.' });
    const identityFile = req.files?.identityDocument?.[0];
    const businessFile = req.files?.businessDocument?.[0];
    const current = await HotelOwnerCompliance.findOne({ owner: req.user.id });
    if (!current && (!identityFile || !businessFile)) {
      return res.status(400).json({ message: 'Upload one identity document and one business or vehicle ownership document.' });
    }
    const replacements = [];
    for (const [file, documentType] of [[identityFile, 'identity'], [businessFile, 'business']]) {
      if (!file) continue;
      const fileId = await storeOwnerDocument(req.user.id, file, documentType);
      uploadedIds.push(fileId);
      replacements.push({ fileId, documentType, originalName: String(file.originalname || 'document').slice(0, 180), contentType: file.mimetype });
    }
    const record = current || new HotelOwnerCompliance({ owner: req.user.id, ownerRole: req.user.role });
    const replacedTypes = new Set(replacements.map((document) => document.documentType));
    const oldFileIds = record.documents.filter((document) => replacedTypes.has(document.documentType)).map((document) => document.fileId);
    if (replacements.length) {
      const retained = record.documents.filter((document) => !replacements.some((replacement) => replacement.documentType === document.documentType));
      record.documents = [...retained, ...replacements];
    }
    record.ownerRole = req.user.role;
    record.panEncrypted = encryptOwnerPan(pan);
    record.documentsStatus = 'pending';
    record.reviewedBy = undefined;
    record.reviewedAt = undefined;
    record.reviewNote = '';
    await record.save();
    documentsSaved = true;
    await User.updateOne({ _id: req.user.id, role: req.user.role }, { $set: { vendorKycStatus: 'pending', vendorApplicationStatus: 'pending' } });
    if (oldFileIds.length) await deleteOwnerDocuments(oldFileIds);
    return res.status(200).json({ message: 'Your documents were submitted securely for review.', documentsStatus: record.documentsStatus });
  } catch (error) {
    if (uploadedIds.length && !documentsSaved) await deleteOwnerDocuments(uploadedIds);
    console.error('Vendor compliance submission failed:', error.message);
    return res.status(error.statusCode || 500).json({ message: error.statusCode === 503 ? error.message : 'Could not submit verification documents.' });
  }
});

router.get('/vendor', protect, async (req, res) => {
  if (!['hotel_owner', 'vehicle_owner'].includes(req.user.role)) {
    return res.status(403).json({ message: 'Vendor finance access only' });
  }
  try {
    const entries = await MarketplaceLedgerEntry.find({ vendor: req.user.id, ...(req.user.role === 'hotel_owner' ? { category: 'hotel' } : {}) })
      .sort({ createdAt: -1 }).limit(500).lean();
    const totals = entries.reduce((out, entry) => {
      if (entry.entryType === 'vendor_share') out.grossVendorEarningsPaise += entry.amountPaise;
      if (entry.entryType === 'gateway_fee') out.gatewayFeesPaise += entry.amountPaise;
      if (entry.entryType === 'gateway_tax') out.gatewayTaxesPaise += entry.amountPaise;
      if (entry.entryType === 'transfer_state') {
        if (entry.transferStatus === 'processed') out.transferredPaise += entry.amountPaise;
        if (entry.settlementStatus === 'settled') out.settledPaise += entry.amountPaise;
        if (entry.transferStatus === 'pending' || entry.transferStatus === 'created') out.pendingTransferPaise += entry.amountPaise;
      }
      if (entry.entryType === 'refund') out.refundedPaise += entry.amountPaise;
      return out;
    }, { grossVendorEarningsPaise: 0, gatewayFeesPaise: 0, gatewayTaxesPaise: 0, transferredPaise: 0, settledPaise: 0, pendingTransferPaise: 0, refundedPaise: 0 });
    return res.json({ currency: 'INR', totals, entries });
  } catch (error) {
    console.error('Vendor finance query failed:', error.message);
    return res.status(500).json({ message: 'Could not load vendor finance' });
  }
});

router.get('/superadmin', protect, async (req, res) => {
  if (req.user.role !== 'superadmin') return res.status(403).json({ message: 'Super Admin access only' });
  try {
    const query = {};
    if (req.query.vendorId) {
      if (!mongoose.isValidObjectId(req.query.vendorId)) return res.status(400).json({ message: 'Invalid vendor ID' });
      query.vendor = req.query.vendorId;
    }
    if (req.query.bookingId) {
      if (!mongoose.isValidObjectId(req.query.bookingId)) return res.status(400).json({ message: 'Invalid booking ID' });
      query.bookingId = req.query.bookingId;
    }
    if (req.query.category) query.category = String(req.query.category).slice(0, 40);
    if (req.query.from || req.query.to) {
      query.createdAt = {};
      if (req.query.from && Number.isFinite(Date.parse(req.query.from))) query.createdAt.$gte = new Date(req.query.from);
      if (req.query.to && Number.isFinite(Date.parse(req.query.to))) query.createdAt.$lte = new Date(req.query.to);
    }
    const entries = await MarketplaceLedgerEntry.find(query).populate('vendor', 'name email role')
      .sort({ createdAt: -1 }).limit(1000).lean();
    const totals = entries.reduce((out, entry) => {
      if (entry.entryType === 'commission') out.platformCommissionPaise += entry.amountPaise;
      if (entry.entryType === 'vendor_share') out.vendorEarningsPaise += entry.amountPaise;
      if (entry.entryType === 'gateway_fee') out.gatewayFeesPaise += entry.amountPaise;
      if (entry.entryType === 'gateway_tax') out.gatewayTaxesPaise += entry.amountPaise;
      if (entry.entryType === 'transfer_state') {
        if (entry.transferStatus === 'created' || entry.transferStatus === 'pending') out.pendingTransfersPaise += entry.amountPaise;
        if (entry.transferStatus === 'processed') out.successfulTransfersPaise += entry.amountPaise;
        if (entry.transferStatus === 'failed') out.failedTransfersPaise += entry.amountPaise;
        if (entry.settlementStatus === 'settled') out.settledPaise += entry.amountPaise;
        else if (entry.settlementStatus === 'on_hold') out.onHoldPaise += entry.amountPaise;
      }
      if (entry.entryType === 'refund') out.refundsPaise += entry.amountPaise;
      if (entry.entryType === 'transfer_reversal') out.reversedTransfersPaise += entry.amountPaise;
      return out;
    }, { platformCommissionPaise: 0, vendorEarningsPaise: 0, gatewayFeesPaise: 0, gatewayTaxesPaise: 0, pendingTransfersPaise: 0, successfulTransfersPaise: 0, failedTransfersPaise: 0, settledPaise: 0, onHoldPaise: 0, refundsPaise: 0, reversedTransfersPaise: 0 });
    return res.json({ currency: 'INR', totals, entries });
  } catch (error) {
    console.error('Super Admin finance query failed:', error.message);
    return res.status(500).json({ message: 'Could not load marketplace finance' });
  }
});

export default router;
