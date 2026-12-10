import express from 'express';
import mongoose from 'mongoose';
import { protect } from '../middleware/auth.js';
import HotelOrder from '../models/Order/HotelOrder.js';
import TransportOrder from '../models/Order/TransportOrder.js';
import MarketplaceLedgerEntry from '../models/MarketplaceLedgerEntry.js';
import User from '../models/UserModel.js';
import HotelOwnerCompliance from '../models/HotelOwnerCompliance.js';
import HotelOwnerBankVerification from '../models/HotelOwnerBankVerification.js';
import VendorVerificationEvent from '../models/VendorVerificationEvent.js';
import { uploadOwnerComplianceDocuments } from '../middleware/ownerComplianceUpload.js';
import { deleteOwnerDocuments, encryptOwnerField, encryptOwnerPan, readOwnerDocument, storeOwnerDocument } from '../services/secureOwnerDocuments.js';
import { getVendorPayoutReadiness } from '../services/marketplaceFinance.js';
import { fetchRazorpayLinkedAccountReadiness } from '../services/razorpay.js';
import { isKycApproved, publicKycStatus } from '../services/vendorVerificationWorkflow.js';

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
      User.findById(req.user.id).select('role vendorBusinessName vendorLegalName vendorBusinessAddress vendorApplicationStatus vendorKycStatus vendorBankVerificationStatus razorpayLinkedAccountStatus vendorSettlementStatus isBlocked +razorpayLinkedAccountId +razorpayRouteProductId'),
      HotelOwnerCompliance.findOne({ owner: req.user.id }).select('documentsStatus reviewNote documents.documentType documents.originalName documents.uploadedAt').lean(),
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
      reviewNote: compliance?.reviewNote || '',
      linkedAccountReference: owner.razorpayLinkedAccountId ? `…${owner.razorpayLinkedAccountId.slice(-4)}` : '',
      documents: (compliance?.documents || []).map(({ _id, documentType, originalName, uploadedAt }) => ({ _id, documentType, originalName, uploadedAt })),
    };
    const [bank, onboardingRequest, verificationEvents] = await Promise.all([
      HotelOwnerBankVerification.findOne({ owner: req.user.id }).select('status accountNumberLast4 reviewNote updatedAt').lean(),
      VendorVerificationEvent.findOne({ owner: req.user.id, stage: 'razorpay', action: 'onboarding_requested' }).sort({ createdAt: -1 }).select('createdAt status').lean(),
      VendorVerificationEvent.find({ owner: req.user.id }).select('stage action status reason createdAt').sort({ createdAt: -1 }).limit(8).lean(),
    ]);
    const routeEnabled = process.env.RAZORPAY_ROUTE_ENABLED === 'true';
    let providerConfirmed = false;
    if (routeEnabled && owner.razorpayLinkedAccountStatus === 'activated' && owner.razorpayLinkedAccountId && owner.razorpayRouteProductId) {
      try {
        const providerState = await fetchRazorpayLinkedAccountReadiness(owner.razorpayLinkedAccountId, owner.razorpayRouteProductId);
        providerConfirmed = providerState.eligible;
        if (!providerConfirmed) {
          owner.vendorSettlementStatus = 'pending';
          if (['rejected', 'suspended'].includes(providerState.accountStatus)) owner.razorpayLinkedAccountStatus = providerState.accountStatus;
          await owner.save();
          state.vendorSettlementStatus = owner.vendorSettlementStatus;
          state.razorpayLinkedAccountStatus = owner.razorpayLinkedAccountStatus;
        }
      } catch {
        providerConfirmed = false;
      }
    }
    return res.json({ ...state, kycStatus: publicKycStatus(state.documentsStatus), bankVerification: bank ? { status: bank.status, accountNumberLast4: bank.accountNumberLast4, reviewNote: bank.reviewNote, updatedAt: bank.updatedAt } : null, razorpayOnboardingRequestedAt: onboardingRequest?.createdAt || null, verificationEvents, vendorBusinessName: owner.vendorBusinessName, vendorLegalName: owner.vendorLegalName, vendorBusinessAddress: owner.vendorBusinessAddress, payoutReadiness: getVendorPayoutReadiness(owner, state.documentsStatus, routeEnabled, providerConfirmed, bank?.status), routeEnabled });
  } catch (error) {
    console.error('Vendor compliance status load failed:', error.message);
    return res.status(500).json({ message: 'Could not load verification status.' });
  }
});

router.get('/verification-events', protect, async (req, res) => {
  if (!requireVendor(req, res)) return;
  try {
    const events = await VendorVerificationEvent.find({ owner: req.user.id })
      .select('stage action status reason createdAt')
      .sort({ createdAt: -1 }).limit(20).lean();
    return res.json(events);
  } catch (error) {
    console.error('Owner verification history load failed:', error.message);
    return res.status(500).json({ message: 'Could not load verification history.' });
  }
});

router.get('/compliance/documents/:documentId', protect, async (req, res) => {
  if (!requireVendor(req, res)) return;
  if (!mongoose.isValidObjectId(req.params.documentId)) return res.status(400).json({ message: 'Invalid document reference.' });
  try {
    const compliance = await HotelOwnerCompliance.findOne({ owner: req.user.id });
    const document = compliance?.documents.id(req.params.documentId);
    if (!document) return res.status(404).json({ message: 'Your document was not found.' });
    const file = await readOwnerDocument(document.fileId);
    if (!file) return res.status(404).json({ message: 'Your secure document is unavailable.' });
    res.set({ 'Content-Type': file.contentType, 'Content-Disposition': `inline; filename="${String(file.filename).replace(/["\\\r\n]/g, '_')}"`, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
    return res.send(file.buffer);
  } catch (error) {
    console.error('Owner document preview failed:', error.message);
    return res.status(500).json({ message: 'Could not open your document.' });
  }
});

router.post('/compliance', protect, (req, res, next) => requireVendor(req, res) ? next() : undefined, uploadOwnerComplianceDocuments, async (req, res) => {
  if (!requireVendor(req, res)) return;
  const uploadedIds = [];
  let documentsSaved = false;
  try {
    const pan = typeof req.body?.pan === 'string' ? req.body.pan.trim().toUpperCase() : '';
    const legalName = typeof req.body?.legalName === 'string' ? req.body.legalName.trim() : '';
    const businessName = typeof req.body?.businessName === 'string' ? req.body.businessName.trim() : '';
    const businessAddress = typeof req.body?.businessAddress === 'string' ? req.body.businessAddress.trim() : '';
    if (!/^[A-Z]{5}\d{4}[A-Z]$/.test(pan)) return res.status(400).json({ message: 'Enter a valid PAN before submitting.' });
    if (!legalName || legalName.length > 180 || !businessName || businessName.length > 180 || !businessAddress || businessAddress.length > 500) {
      return res.status(400).json({ message: 'Enter a valid legal name, business name and business address.' });
    }
    const identityFile = req.files?.identityDocument?.[0];
    const businessFile = req.files?.businessDocument?.[0];
    const current = await HotelOwnerCompliance.findOne({ owner: req.user.id });
    if (current && current.documentsStatus !== 'rejected') {
      return res.status(409).json({ message: current.documentsStatus === 'pending' ? 'Your KYC submission is already under review.' : 'Your KYC is already approved; contact support to update approved details.' });
    }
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
    await User.updateOne({ _id: req.user.id, role: req.user.role }, { $set: { vendorLegalName: legalName, vendorBusinessName: businessName, vendorBusinessAddress: businessAddress, vendorKycStatus: 'pending', vendorApplicationStatus: 'pending' } });
    await VendorVerificationEvent.create({ owner: req.user.id, stage: 'kyc', action: 'submitted', actor: req.user.id, status: 'pending' });
    if (oldFileIds.length) await deleteOwnerDocuments(oldFileIds);
    return res.status(200).json({ message: 'Your documents were submitted securely for review.', documentsStatus: record.documentsStatus });
  } catch (error) {
    if (uploadedIds.length && !documentsSaved) await deleteOwnerDocuments(uploadedIds);
    console.error('Vendor compliance submission failed:', error.message);
    return res.status(error.statusCode || 500).json({ message: error.statusCode === 503 ? error.message : 'Could not submit verification documents.' });
  }
});

router.get('/bank-verification', protect, async (req, res) => {
  if (!requireVendor(req, res)) return;
  const record = await HotelOwnerBankVerification.findOne({ owner: req.user.id }).select('status accountNumberLast4 reviewNote reviewedAt updatedAt').lean();
  return res.json(record || { status: 'not_started', accountNumberLast4: '', reviewNote: '' });
});

router.post('/bank-verification', protect, async (req, res) => {
  if (!requireVendor(req, res)) return;
  try {
    const compliance = await HotelOwnerCompliance.findOne({ owner: req.user.id }).select('documentsStatus').lean();
    if (req.user.role === 'hotel_owner' && !isKycApproved(compliance?.documentsStatus)) return res.status(403).json({ message: 'Bank verification unlocks after an administrator approves your KYC.' });
    const holder = typeof req.body?.accountHolderName === 'string' ? req.body.accountHolderName.trim() : '';
    const account = typeof req.body?.accountNumber === 'string' ? req.body.accountNumber.replace(/\s/g, '') : '';
    const ifsc = typeof req.body?.ifscCode === 'string' ? req.body.ifscCode.trim().toUpperCase() : '';
    const bankName = typeof req.body?.bankName === 'string' ? req.body.bankName.trim() : '';
    if (!holder || holder.length > 180 || !/^\d{8,18}$/.test(account) || !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc) || !bankName || bankName.length > 120) return res.status(400).json({ message: 'Enter a valid account holder, 8–18 digit account number, IFSC code and bank name.' });
    const existingBank = await HotelOwnerBankVerification.findOne({ owner: req.user.id }).select('status').lean();
    if (existingBank?.status === 'pending' || existingBank?.status === 'verified') return res.status(409).json({ message: existingBank.status === 'pending' ? 'Your bank details are already under review.' : 'Your bank account is verified. Contact support if you need to update it.' });
    const record = await HotelOwnerBankVerification.findOneAndUpdate({ owner: req.user.id }, {
      $set: { holderEncrypted: encryptOwnerField(holder), accountNumberEncrypted: encryptOwnerField(account), accountNumberLast4: account.slice(-4), ifscEncrypted: encryptOwnerField(ifsc), bankNameEncrypted: encryptOwnerField(bankName), status: 'pending', reviewNote: '', reviewedBy: null, reviewedAt: null },
      $setOnInsert: { owner: req.user.id },
    }, { new: true, upsert: true, runValidators: true }).select('status accountNumberLast4 updatedAt').lean();
    await VendorVerificationEvent.create({ owner: req.user.id, stage: 'bank', action: 'submitted', actor: req.user.id, status: 'pending' });
    await User.updateOne({ _id: req.user.id }, { $set: { vendorBankVerificationStatus: 'pending', vendorSettlementStatus: 'pending' } });
    return res.status(200).json({ message: 'Bank details submitted securely for review.', bankVerification: record });
  } catch (error) {
    console.error('Owner bank verification submission failed:', error.message);
    return res.status(500).json({ message: 'Could not submit bank verification details.' });
  }
});

router.post('/razorpay-route/onboarding-request', protect, async (req, res) => {
  if (!requireVendor(req, res)) return;
  try {
    const compliance = await HotelOwnerCompliance.findOne({ owner: req.user.id }).select('documentsStatus').lean();
    if (req.user.role === 'hotel_owner' && !isKycApproved(compliance?.documentsStatus)) return res.status(403).json({ message: 'Razorpay onboarding unlocks after an administrator approves your KYC.' });
    if (process.env.RAZORPAY_ROUTE_ENABLED !== 'true') return res.status(503).json({ message: 'TripSangi Route onboarding is not enabled yet. Contact platform support.' });
    await VendorVerificationEvent.create({ owner: req.user.id, stage: 'razorpay', action: 'onboarding_requested', actor: req.user.id, status: 'requested' });
    return res.status(202).json({ message: 'Your Route onboarding request was sent to the TripSangi platform team. Razorpay account activation is not automatic.' });
  } catch (error) {
    console.error('Route onboarding request failed:', error.message);
    return res.status(500).json({ message: 'Could not request Razorpay onboarding.' });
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
