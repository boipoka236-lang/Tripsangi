import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import { Readable, Writable } from 'node:stream';
import HotelManagerAssignment from '../models/HotelManagerAssignment.js';
import HotelManagerInvitation from '../models/HotelManagerInvitation.js';
import HotelOrder from '../models/Order/HotelOrder.js';
import UserModel from '../models/UserModel.js';
import HotelOwnerCompliance from '../models/HotelOwnerCompliance.js';
import HotelOwnerBankVerification from '../models/HotelOwnerBankVerification.js';
import { isKycApproved, publicKycStatus } from '../services/vendorVerificationWorkflow.js';
import { splitAmountPaise, requireHotelMarketplaceVendor } from '../services/marketplaceFinance.js';
import { getVendorPayoutReadiness } from '../services/marketplaceFinance.js';
import { createRazorpayOrder, fetchRazorpayLinkedAccountReadiness, isValidRazorpayPaymentSignature } from '../services/razorpay.js';
import { hasHotelManagerAccess, hotelOwnerIds, hotelOwnerQuery, isHotelOwner } from '../services/hotelAccess.js';
import { normalizeInternationalPhone } from '../services/phone.js';
import { decryptOwnerDocumentBuffer, encryptOwnerDocumentBuffer, encryptOwnerPan, maskEncryptedOwnerPan } from '../services/secureOwnerDocuments.js';
import { isSellablePhysicalRoom, recordRoomCheckout, setRoomHousekeeping } from '../services/hotelRoomOperations.js';

const activeRouteProduct = {
  id: 'acc_prd_test',
  account_id: 'acc_test',
  product_name: 'route',
  activation_status: 'activated',
  active_configuration: { settlements: { account_number: 'private', ifsc_code: 'private' } },
};

describe('hotel owner and manager security invariants', () => {
  it('keeps bank and Route setup locked until an administrator-approved KYC record exists', () => {
    for (const status of [undefined, 'not_submitted', 'pending', 'rejected']) assert.equal(isKycApproved(status), false);
    assert.equal(isKycApproved('verified'), true);
    assert.equal(publicKycStatus('verified'), 'approved');
    assert.equal(publicKycStatus('pending'), 'pending');
    assert.equal(publicKycStatus('rejected'), 'rejected');
    assert.equal(publicKycStatus(undefined), 'not_submitted');
  });

  it('keeps bank verification owner-scoped and excludes encrypted details from ordinary queries', () => {
    for (const field of ['holderEncrypted', 'accountNumberEncrypted', 'ifscEncrypted', 'bankNameEncrypted']) {
      assert.equal(HotelOwnerBankVerification.schema.path(field).options.select, false);
    }
    assert.ok(HotelOwnerBankVerification.schema.indexes().some(([keys, options]) => options.unique && Object.hasOwn(keys, 'owner')));
  });

  it('accepts international manager phone formats and rejects local-only numbers', () => {
    assert.equal(normalizeInternationalPhone('+91 98765 43210'), '+919876543210');
    assert.equal(normalizeInternationalPhone('+1 (415) 555-0123'), '+14155550123');
    assert.equal(normalizeInternationalPhone('9876543210'), '');
  });

  it('allows multiple managers per hotel while limiting each manager to one active hotel', () => {
    const uniquePartialIndexes = HotelManagerAssignment.schema.indexes()
      .filter(([, options]) => options.unique && options.partialFilterExpression?.assignmentStatus === 'active');
    assert.equal(uniquePartialIndexes.length, 1);
    assert.ok(uniquePartialIndexes.some(([keys]) => Object.hasOwn(keys, 'managerId')));
    assert.ok(!uniquePartialIndexes.some(([keys]) => Object.hasOwn(keys, 'hotelId')));
    assert.ok(HotelManagerAssignment.schema.indexes().some(([keys, options]) => !options.unique && Object.hasOwn(keys, 'hotelId')));
  });

  it('authorizes every listed co-owner while retaining a legacy primary owner', () => {
    const hotel = { owner: 'owner-old', owners: ['owner-secondary'] };
    assert.deepEqual(hotelOwnerIds(hotel), ['owner-old', 'owner-secondary']);
    assert.equal(isHotelOwner(hotel, 'owner-secondary'), true);
    assert.equal(isHotelOwner(hotel, 'unrelated-user'), false);
    assert.deepEqual(hotelOwnerQuery('owner-secondary'), { $or: [{ owner: 'owner-secondary' }, { owners: 'owner-secondary' }] });
  });

  it('authorizes a manager through the active hotel-specific assignment rather than frontend-selected hotel data', async () => {
    const originalExists = HotelManagerAssignment.exists;
    let queried;
    HotelManagerAssignment.exists = async (query) => { queried = query; return { _id: 'active-assignment' }; };
    try {
      assert.equal(await hasHotelManagerAccess({ _id: 'hotel-1', manager: 'legacy-manager', managers: [] }, 'assigned-manager'), true);
      assert.deepEqual(queried, { hotelId: 'hotel-1', managerId: 'assigned-manager', assignmentStatus: 'active' });
      HotelManagerAssignment.exists = async () => null;
      assert.equal(await hasHotelManagerAccess({ _id: 'hotel-1', manager: 'assigned-manager' }, 'assigned-manager'), false);
    } finally {
      HotelManagerAssignment.exists = originalExists;
    }
  });

  it('keeps payouts blocked unless both TripSangi checks and Route are ready', () => {
    const vendor = { vendorKycStatus: 'verified', vendorBankVerificationStatus: 'verified', razorpayLinkedAccountStatus: 'activated', vendorSettlementStatus: 'active', razorpayLinkedAccountId: 'acc_test' };
    assert.equal(getVendorPayoutReadiness(vendor, 'verified', true, true).payoutsBlocked, false);
    const hotelVendor = { ...vendor, role: 'hotel_owner' };
    assert.equal(getVendorPayoutReadiness(hotelVendor, 'verified', true, true, 'pending').payoutsBlocked, true);
    assert.equal(getVendorPayoutReadiness(hotelVendor, 'verified', true, true, 'verified').payoutsBlocked, false);
    assert.equal(getVendorPayoutReadiness(vendor, 'pending', true).payoutsBlocked, true);
    assert.equal(getVendorPayoutReadiness(vendor, 'verified', false, true).payoutsBlocked, true);
    const statuses = [
      [{ ...vendor, vendorKycStatus: 'pending' }, 'verified', 'identity and business review'],
      [{ ...vendor, razorpayLinkedAccountStatus: 'not_started' }, 'verified', 'linked account is not activated'],
      [{ ...vendor, razorpayLinkedAccountStatus: 'under_review' }, 'verified', 'reviewing your linked account'],
      [{ ...vendor, razorpayLinkedAccountStatus: 'rejected' }, 'verified', 'has not approved the linked account'],
      [{ ...vendor, vendorSettlementStatus: 'pending' }, 'verified', 'Payouts are currently blocked'],
    ];
    for (const [state, documents, expected] of statuses) {
      const result = getVendorPayoutReadiness(state, documents, true, false);
      assert.equal(result.payoutsBlocked, true);
      assert.ok(result.actions.some((action) => action.message.includes(expected)));
    }
  });

  it('uses a sole owner-array entry as the payout owner and rejects ambiguous multi-owner payout routing', async () => {
    const original = {
      findById: UserModel.findById,
      findCompliance: HotelOwnerCompliance.findOne,
      findBankVerification: HotelOwnerBankVerification.findOne,
      routeEnabled: process.env.RAZORPAY_ROUTE_ENABLED,
      keyId: process.env.RAZORPAY_KEY_ID,
      keySecret: process.env.RAZORPAY_KEY_SECRET,
      fetch: globalThis.fetch,
    };
    process.env.RAZORPAY_ROUTE_ENABLED = 'true';
    process.env.RAZORPAY_KEY_ID = 'test-key';
    process.env.RAZORPAY_KEY_SECRET = 'test-secret';
    const vendor = {
      _id: 'owner-one', role: 'hotel_owner', isBlocked: false,
      razorpayLinkedAccountStatus: 'activated', vendorKycStatus: 'verified',
      vendorBankVerificationStatus: 'verified', vendorSettlementStatus: 'active',
      razorpayLinkedAccountId: 'acc_test', razorpayRouteProductId: 'acc_prd_test',
      save: async () => undefined,
    };
    UserModel.findById = () => ({ select: async () => vendor });
    HotelOwnerCompliance.findOne = () => ({ select: () => ({ lean: async () => ({ documentsStatus: 'verified' }) }) });
    HotelOwnerBankVerification.findOne = () => ({ select: () => ({ lean: async () => ({ status: 'verified' }) }) });
    globalThis.fetch = async () => ({ ok: true, json: async () => globalThis.fetch.count++ === 0
      ? { id: 'acc_test', status: 'created' }
      : activeRouteProduct });
    globalThis.fetch.count = 0;
    try {
      let saved = false;
      const hotel = { owner: null, owners: ['owner-one'], manager: null, save: async () => { saved = true; } };
      assert.equal((await requireHotelMarketplaceVendor(hotel))._id, 'owner-one');
      assert.equal(String(hotel.owner), 'owner-one');
      assert.equal(saved, true);
      await assert.rejects(
        requireHotelMarketplaceVendor({ owner: null, owners: ['owner-one', 'owner-two'] }),
        /multiple owners but no payout owner selected/i,
      );
    } finally {
      UserModel.findById = original.findById;
      HotelOwnerCompliance.findOne = original.findCompliance;
      HotelOwnerBankVerification.findOne = original.findBankVerification;
      globalThis.fetch = original.fetch;
      if (original.routeEnabled === undefined) delete process.env.RAZORPAY_ROUTE_ENABLED; else process.env.RAZORPAY_ROUTE_ENABLED = original.routeEnabled;
      if (original.keyId === undefined) delete process.env.RAZORPAY_KEY_ID; else process.env.RAZORPAY_KEY_ID = original.keyId;
      if (original.keySecret === undefined) delete process.env.RAZORPAY_KEY_SECRET; else process.env.RAZORPAY_KEY_SECRET = original.keySecret;
    }
  });

  it('uses the Razorpay v2 Route endpoints and requires an activated product with settlement details', async (t) => {
    const prior = { keyId: process.env.RAZORPAY_KEY_ID, keySecret: process.env.RAZORPAY_KEY_SECRET, routeEnabled: process.env.RAZORPAY_ROUTE_ENABLED };
    process.env.RAZORPAY_KEY_ID = 'test-key';
    process.env.RAZORPAY_KEY_SECRET = 'test-secret';
    process.env.RAZORPAY_ROUTE_ENABLED = 'true';
    let accountStatus = 'created';
    let product = activeRouteProduct;
    const transfer = { account: 'acc_test', amount: 850, currency: 'INR' };
    t.mock.method(globalThis, 'fetch', async (url, options) => {
      switch (url) {
        case 'https://api.razorpay.com/v2/accounts/acc_test':
          return { ok: true, json: async () => ({ id: 'acc_test', status: accountStatus }) };
        case 'https://api.razorpay.com/v2/accounts/acc_test/products/acc_prd_test':
          return { ok: true, json: async () => product };
        case 'https://api.razorpay.com/v1/orders':
          assert.equal(options.method, 'POST');
          assert.deepEqual(JSON.parse(options.body), {
            amount: 1000, currency: 'INR', receipt: 'booking-test', transfers: [transfer],
          });
          return { ok: true, json: async () => ({ id: 'order_test', amount: 1000, currency: 'INR' }) };
        default:
          assert.fail('Unexpected Razorpay URL: ' + url);
      }
    });
    try {
      const ready = await fetchRazorpayLinkedAccountReadiness('acc_test', 'acc_prd_test');
      assert.equal(ready.eligible, true);
      assert.equal(ready.linkedAccountStatus, 'activated');
      assert.equal(JSON.stringify(ready).includes('private'), false);
      product = { ...activeRouteProduct, activation_status: 'under_review' };
      const pending = await fetchRazorpayLinkedAccountReadiness('acc_test', 'acc_prd_test');
      assert.equal(pending.eligible, false);
      assert.equal(pending.linkedAccountStatus, 'under_review');
      product = { ...activeRouteProduct, account_id: 'acc_other' };
      assert.equal((await fetchRazorpayLinkedAccountReadiness('acc_test', 'acc_prd_test')).eligible, false);
      product = { ...activeRouteProduct, active_configuration: { settlements: {} } };
      assert.equal((await fetchRazorpayLinkedAccountReadiness('acc_test', 'acc_prd_test')).eligible, false);
      product = activeRouteProduct;
      accountStatus = 'suspended';
      const suspended = await fetchRazorpayLinkedAccountReadiness('acc_test', 'acc_prd_test');
      assert.equal(suspended.eligible, false);
      assert.equal(suspended.linkedAccountStatus, 'suspended');
      const order = await createRazorpayOrder({ bookingId: 'booking-test', amountPaise: 1000, transfers: [transfer] });
      assert.equal(order.id, 'order_test');
    } finally {
      if (prior.keyId === undefined) delete process.env.RAZORPAY_KEY_ID; else process.env.RAZORPAY_KEY_ID = prior.keyId;
      if (prior.keySecret === undefined) delete process.env.RAZORPAY_KEY_SECRET; else process.env.RAZORPAY_KEY_SECRET = prior.keySecret;
      if (prior.routeEnabled === undefined) delete process.env.RAZORPAY_ROUTE_ENABLED; else process.env.RAZORPAY_ROUTE_ENABLED = prior.routeEnabled;
    }
  });

  it('passes hotel photo multipart data through the Cloudinary v2 streaming API', { timeout: 3000 }, async (t) => {
    const previousUrl = process.env.CLOUDINARY_URL;
    process.env.CLOUDINARY_URL = 'cloudinary://test-key:test-secret@tripsangi-test';
    t.after(() => {
      if (previousUrl === undefined) delete process.env.CLOUDINARY_URL;
      else process.env.CLOUDINARY_URL = previousUrl;
    });
    const { default: sdk } = await import('cloudinary');
    t.mock.method(sdk.uploader, 'upload_stream', () => { throw new Error('The storage adapter requires Cloudinary v2.'); });
    const upload = t.mock.method(sdk.v2.uploader, 'upload_stream', (options, complete) => {
      assert.equal(options.folder, 'tripsangi/hotels');
      return new Writable({
        write(_chunk, _encoding, done) { done(); },
        final(done) {
          complete(null, { secure_url: 'https://example.test/hotel.png', public_id: 'tripsangi/hotels/photo' });
          done();
        },
      });
    });
    const { uploadHotelImages } = await import('../middleware/hotelUploadMiddleware.js');
    const form = new FormData();
    form.append('images', new Blob(['photo'], { type: 'image/png' }), 'hotel.png');
    const request = new Request('https://example.test', { method: 'POST', body: form });
    const bytes = Buffer.from(await request.arrayBuffer());
    const req = Readable.from(bytes);
    req.headers = { 'content-type': request.headers.get('content-type'), 'content-length': String(bytes.length) };
    await new Promise((resolve, reject) => {
      const res = { status: (status) => ({ json: ({ message }) => reject(new Error(status + ' ' + message)) }) };
      uploadHotelImages(req, res, resolve);
    });
    assert.equal(upload.mock.callCount(), 1);
    assert.equal(req.files[0].path, 'https://example.test/hotel.png');
    assert.equal(req.files[0].filename, 'tripsangi/hotels/photo');
  });

  it('stores only hashed invitation tokens and keeps pending invite uniqueness', () => {
    assert.equal(HotelManagerInvitation.schema.path('tokenHash').options.select, false);
    assert.ok(HotelManagerInvitation.schema.indexes().some(([keys, options]) =>
      options.unique && options.partialFilterExpression?.status === 'pending' && Object.hasOwn(keys, 'email')));
  });

  it('splits booking amount in integer paise and snapshots the default commission', () => {
    const split = splitAmountPaise(1_000_000, 15);
    assert.deepEqual(split, {
      commissionPercent: 15,
      totalAmountPaise: 1_000_000,
      commissionAmountPaise: 150_000,
      vendorAmountPaise: 850_000,
    });
    assert.equal(HotelOrder.schema.path('commissionPercent').options.default, 15);
    assert.ok(HotelOrder.schema.path('vendor').options.ref === 'User');
  });

  it('accepts only the matching Razorpay HMAC-SHA256 payment signature', () => {
    const keySecret = 'test-secret';
    const orderId = 'order_test';
    const paymentId = 'pay_test';
    const signature = crypto.createHmac('sha256', keySecret).update(`${orderId}|${paymentId}`).digest('hex');
    assert.equal(isValidRazorpayPaymentSignature({ orderId, paymentId, signature, keySecret }), true);
    assert.equal(isValidRazorpayPaymentSignature({ orderId, paymentId, signature: '0'.repeat(64), keySecret }), false);
  });

  it('encrypts owner PAN before persistence and exposes only its masked suffix', () => {
    const prior = process.env.VENDOR_PII_ENCRYPTION_KEY;
    process.env.VENDOR_PII_ENCRYPTION_KEY = crypto.randomBytes(32).toString('hex');
    try {
      const encrypted = encryptOwnerPan('ABCDE1234F');
      assert.notEqual(encrypted, 'ABCDE1234F');
      assert.equal(maskEncryptedOwnerPan(encrypted), '••••••234F');
    } finally {
      if (prior === undefined) delete process.env.VENDOR_PII_ENCRYPTION_KEY;
      else process.env.VENDOR_PII_ENCRYPTION_KEY = prior;
    }
  });

  it('encrypts document bytes before retrieving the GCM authentication tag and rejects tampering', () => {
    const prior = process.env.VENDOR_PII_ENCRYPTION_KEY;
    process.env.VENDOR_PII_ENCRYPTION_KEY = crypto.randomBytes(32).toString('hex');
    try {
      const original = Buffer.from('%PDF-test private document');
      const encrypted = encryptOwnerDocumentBuffer(original);
      assert.deepEqual(decryptOwnerDocumentBuffer(encrypted), original);
      encrypted[encrypted.length - 1] ^= 1;
      assert.throws(() => decryptOwnerDocumentBuffer(encrypted));
    } finally {
      if (prior === undefined) delete process.env.VENDOR_PII_ENCRYPTION_KEY;
      else process.env.VENDOR_PII_ENCRYPTION_KEY = prior;
    }
  });

  it('keeps a checked-out room blocked until housekeeping completes', () => {
    const room = { status: 'occupied', housekeepingStatus: 'clean', awaitingHousekeeping: false, maintenanceDetails: '', operations: [] };
    recordRoomCheckout(room, 'booking-1', 'manager-1', new Date('2026-12-03T12:00:00Z'));
    assert.equal(room.status, 'blocked');
    assert.equal(room.housekeepingStatus, 'dirty');
    assert.equal(isSellablePhysicalRoom(room), false);
    setRoomHousekeeping(room, 'cleaning_in_progress', 'manager-1');
    assert.equal(isSellablePhysicalRoom(room), false);
    setRoomHousekeeping(room, 'inspected', 'manager-1');
    assert.equal(room.status, 'available');
    assert.equal(isSellablePhysicalRoom(room), true);
    assert.deepEqual(room.operations.map((operation) => operation.action), ['check_out', 'housekeeping', 'housekeeping']);
  });
});
