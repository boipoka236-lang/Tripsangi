import HotelCommissionConfig from '../models/HotelCommissionConfig.js';
import User from '../models/UserModel.js';
import HotelOwnerCompliance from '../models/HotelOwnerCompliance.js';
import HotelOwnerBankVerification from '../models/HotelOwnerBankVerification.js';
import MarketplaceLedgerEntry from '../models/MarketplaceLedgerEntry.js';
import { fetchRazorpayLinkedAccountReadiness } from './razorpay.js';
import { isKycApproved } from './vendorVerificationWorkflow.js';

const DEFAULT_COMMISSION_BPS = 1500;

export class VendorEligibilityError extends Error {
  constructor(message) {
    super(message);
    this.statusCode = 409;
  }
}

export function getVendorPayoutReadiness(vendor, documentsStatus = 'not_submitted', routeEnabled = false, providerConfirmed = false, bankVerificationStatus = vendor?.vendorBankVerificationStatus) {
  const actions = [];
  const add = (message, ownerAction, adminAction) => actions.push({ message, ownerAction, adminAction });
  if (vendor?.isBlocked) add('Your TripSangi account is paused.', 'Contact TripSangi support.', 'Review and restore the owner account.');
  if (documentsStatus !== 'verified') add(documentsStatus === 'pending' ? 'Your verification documents are awaiting review.' : 'Verification documents have not been approved.', documentsStatus === 'rejected' ? 'Upload corrected identity and hotel business documents.' : documentsStatus === 'pending' ? 'Wait for the review; contact support if you need an update.' : 'Submit your identity and hotel business documents.', 'Review the submitted documents.');
  if (vendor?.vendorKycStatus !== 'verified') add('TripSangi has not completed your identity and business review.', 'Wait for the review, or upload corrected documents if they were rejected.', 'Complete or update the KYC review.');
  if (vendor?.vendorBankVerificationStatus !== 'verified' || (vendor?.role === 'hotel_owner' && bankVerificationStatus !== 'verified')) add('Your payout bank setup is not verified yet.', 'Submit bank details after KYC approval and wait for the admin bank review.', 'Review the bank submission and confirm it through the bank verification process.');
  if (vendor?.razorpayLinkedAccountStatus !== 'activated' || !/^acc_[A-Za-z0-9]+$/.test(vendor?.razorpayLinkedAccountId || '')) {
    const state = vendor?.razorpayLinkedAccountStatus || 'not_started';
    const message = state === 'needs_clarification' ? 'Razorpay needs more information for your linked account.'
      : state === 'under_review' || state === 'submitted' ? 'Razorpay is reviewing your linked account.'
        : state === 'rejected' || state === 'suspended' ? 'Razorpay has not approved the linked account.'
          : 'Your Razorpay Route linked account is not activated.';
    add(message, 'Contact TripSangi support for the linked account setup.', 'Check the Razorpay Route dashboard/API and resolve any review request.');
  }
  if (vendor?.vendorSettlementStatus !== 'active') add('Payouts are currently blocked.', 'No action is needed in this app until support confirms your payout setup.', 'Confirm Route account and settlement configuration; only activate after provider confirmation.');
  if (!routeEnabled) add('TripSangi has not enabled Razorpay Route payouts.', 'No action is needed from you.', 'Enable Route for the platform after Razorpay confirms the platform account is approved.');
  else if (!providerConfirmed && vendor?.razorpayLinkedAccountStatus === 'activated') add('The linked account could not be confirmed as payout-ready by Razorpay just now.', 'Contact TripSangi support; payouts stay paused until the account check succeeds.', 'Retry the Razorpay account and settlement-configuration check.');
  return { payoutsBlocked: actions.length > 0, actions };
}

export function splitAmountPaise(amountPaise, commissionPercent = 15) {
  if (!Number.isSafeInteger(amountPaise) || amountPaise < 0) {
    throw new Error('Marketplace amount must be a non-negative integer in paise');
  }
  const rateBps = Math.round(Number(commissionPercent) * 100);
  if (!Number.isInteger(rateBps) || rateBps < 0 || rateBps > 10000) {
    throw new Error('Marketplace commission must be between 0 and 100 percent');
  }
  const commissionAmountPaise = Math.round((amountPaise * rateBps) / 10000);
  return {
    commissionPercent: rateBps / 100,
    totalAmountPaise: amountPaise,
    commissionAmountPaise,
    vendorAmountPaise: amountPaise - commissionAmountPaise,
  };
}

export async function getMarketplaceCommissionPercent(hotelId) {
  const hotelSetting = hotelId
    ? await HotelCommissionConfig.findOne({ key: `hotel:${hotelId}` })
    : null;
  const defaultSetting = hotelSetting ? null : await HotelCommissionConfig.findOne({ key: 'default' });
  return hotelSetting?.commissionPercent ?? defaultSetting?.commissionPercent ?? DEFAULT_COMMISSION_BPS / 100;
}

export async function requireEligibleVendor(vendorId, role) {
  if (!vendorId) {
    const ownerLabel = role === 'hotel_owner' ? 'hotel owner' : 'marketplace vendor';
    throw new VendorEligibilityError(`This hotel has no assigned marketplace vendor. A platform administrator must assign a payout-ready ${ownerLabel} before checkout.`);
  }
  const vendor = await User.findById(vendorId).select('+razorpayLinkedAccountId +razorpayRouteProductId');
  if (!vendor || vendor.role !== role) throw new VendorEligibilityError('The service owner is not an eligible marketplace vendor');
  if (vendor.isBlocked) throw new VendorEligibilityError('This marketplace vendor account is blocked');
  if (role === 'hotel_owner') {
    const [compliance, bankVerification] = await Promise.all([
      HotelOwnerCompliance.findOne({ owner: vendor._id }).select('documentsStatus').lean(),
      HotelOwnerBankVerification.findOne({ owner: vendor._id }).select('status').lean(),
    ]);
    if (!isKycApproved(compliance?.documentsStatus)) {
      throw new VendorEligibilityError('This hotel is not accepting online bookings because its KYC has not been approved by TripSangi.');
    }
    if (vendor.vendorBankVerificationStatus !== 'verified' || bankVerification?.status !== 'verified') {
      throw new VendorEligibilityError('This hotel is temporarily unable to accept online bookings because its bank verification is still incomplete. Please try again after the owner completes verification.');
    }
  }
  if (role === 'hotel_owner' && process.env.RAZORPAY_ROUTE_ENABLED !== 'true') {
    throw new VendorEligibilityError('Online hotel checkout is paused because TripSangi Razorpay Route payouts are not enabled. Contact TripSangi support; the platform must enable Route after Razorpay approval.');
  }
  if (
    vendor.razorpayLinkedAccountStatus !== 'activated' ||
    vendor.vendorKycStatus !== 'verified' ||
    vendor.vendorBankVerificationStatus !== 'verified' ||
    vendor.vendorSettlementStatus !== 'active' ||
    !/^acc_[A-Za-z0-9]+$/.test(vendor.razorpayLinkedAccountId || '')
  ) {
    throw new VendorEligibilityError('This hotel is temporarily unable to accept online bookings because its payout setup is incomplete. Please choose another hotel or try again later.');
  }
  if (role !== 'hotel_owner' && process.env.RAZORPAY_ROUTE_ENABLED !== 'true') {
    throw new VendorEligibilityError('Razorpay Route payouts are paused by TripSangi. Contact platform support.');
  }
  const readiness = await fetchRazorpayLinkedAccountReadiness(vendor.razorpayLinkedAccountId, vendor.razorpayRouteProductId);
  if (!readiness.eligible) {
    vendor.vendorSettlementStatus = 'pending';
    if (readiness.accountStatus === 'suspended') vendor.razorpayLinkedAccountStatus = 'suspended';
    else if (readiness.accountStatus === 'rejected') vendor.razorpayLinkedAccountStatus = 'rejected';
    else if (readiness.accountStatus === 'activated' && readiness.productStatus === 'under_review') vendor.razorpayLinkedAccountStatus = 'under_review';
    await vendor.save();
    throw new VendorEligibilityError('Razorpay does not currently confirm an active Route account with an activated settlement configuration. Payouts are blocked; contact TripSangi support.');
  }
  return vendor;
}

// Older hotel records may have their actual owner recorded in `manager` while
// `owner` is unset. Only use that relationship when the manager is already a
// fully payout-ready hotel_owner, then persist the resolved owner for future
// bookings. A hotel_manager or any other user is never treated as a payee.
export async function requireHotelMarketplaceVendor(hotel) {
  const listedOwners = Array.isArray(hotel?.owners) ? hotel.owners : [];
  const uniqueOwnerIds = [...new Set(listedOwners.map((owner) => String(owner?._id || owner || '')).filter(Boolean))];
  const payoutOwnerId = hotel?.owner || (uniqueOwnerIds.length === 1 ? uniqueOwnerIds[0] : uniqueOwnerIds.length === 0 ? hotel?.manager : null);
  if (!payoutOwnerId && uniqueOwnerIds.length > 1) {
    throw new VendorEligibilityError('This hotel has multiple owners but no payout owner selected. A platform administrator must choose one eligible owner for booking settlements.');
  }
  const vendor = await requireEligibleVendor(payoutOwnerId, 'hotel_owner');
  if (!hotel.owner) {
    hotel.owner = vendor._id;
    hotel.owners = [...new Set([...uniqueOwnerIds, String(vendor._id)])];
    await hotel.save();
  }
  return vendor;
}

export function makeRouteTransfer({ vendor, amountPaise, bookingId, category }) {
  if (!vendor?.razorpayLinkedAccountId || amountPaise < 1) return null;
  return {
    account: vendor.razorpayLinkedAccountId,
    amount: amountPaise,
    currency: 'INR',
    notes: { bookingId: String(bookingId), category },
  };
}

export async function recordCapturedBookingAllocation(booking, category, bookingModel) {
  const base = {
    bookingId: booking._id,
    bookingModel,
    category,
    vendor: booking.vendor,
    commissionRateBps: Math.round(Number(booking.commissionPercent || 0) * 100),
    paymentId: booking.transactionId || '',
  };
  const entries = [
    MarketplaceLedgerEntry.updateOne(
      { entryKey: `booking:${booking._id}:commission` },
      { $setOnInsert: { ...base, entryKey: `booking:${booking._id}:commission`, entryType: 'commission', amountPaise: booking.commissionAmountPaise || 0 } },
      { upsert: true },
    ),
    MarketplaceLedgerEntry.updateOne(
      { entryKey: `booking:${booking._id}:vendor-share` },
      { $setOnInsert: { ...base, entryKey: `booking:${booking._id}:vendor-share`, entryType: 'vendor_share', amountPaise: booking.vendorAmountPaise || 0 } },
      { upsert: true },
    ),
  ];
  if (Number(booking.gatewayFeePaise) > 0) entries.push(MarketplaceLedgerEntry.updateOne(
    { entryKey: `booking:${booking._id}:gateway-fee` },
    { $setOnInsert: { ...base, entryKey: `booking:${booking._id}:gateway-fee`, entryType: 'gateway_fee', amountPaise: booking.gatewayFeePaise } },
    { upsert: true },
  ));
  if (Number(booking.gatewayTaxPaise) > 0) entries.push(MarketplaceLedgerEntry.updateOne(
    { entryKey: `booking:${booking._id}:gateway-tax` },
    { $setOnInsert: { ...base, entryKey: `booking:${booking._id}:gateway-tax`, entryType: 'gateway_tax', amountPaise: booking.gatewayTaxPaise } },
    { upsert: true },
  ));
  await Promise.all(entries);
}
