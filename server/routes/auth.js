import express from 'express';
import { body, validationResult } from 'express-validator';
import jwt from 'jsonwebtoken';
import User from '../models/UserModel.js';
import { verifyToken, verifyAdmin } from '../middleware/auth.js';
import Location from '../models/Location.js';
import HotelOwnerCompliance from '../models/HotelOwnerCompliance.js';
import { deleteOwnerDocuments, encryptOwnerPan, storeOwnerDocument } from '../services/secureOwnerDocuments.js';
import { uploadOwnerComplianceDocuments } from '../middleware/ownerComplianceUpload.js';

const router = express.Router();

const normalizePhone = (value) => typeof value === 'string' ? value.trim() : '';

router.post('/register/hotel-owner', uploadOwnerComplianceDocuments, async (req, res) => {
  const uploadedIds = [];
  let createdOwnerId;
  try {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const phone = normalizePhone(req.body?.phone);
    const vendorBusinessName = typeof req.body?.businessName === 'string' ? req.body.businessName.trim() : '';
    const vendorBusinessAddress = typeof req.body?.businessAddress === 'string' ? req.body.businessAddress.trim() : '';
    const vendorGstin = typeof req.body?.gstin === 'string' ? req.body.gstin.trim().toUpperCase() : '';
    const pan = typeof req.body?.pan === 'string' ? req.body.pan.trim().toUpperCase() : '';
    const identityFile = req.files?.identityDocument?.[0];
    const businessFile = req.files?.businessDocument?.[0];
    if (!name || name.length > 120 || !/^\S+@\S+\.\S+$/.test(email) || password.length < 8 ||
        !/^\+?[0-9][0-9\s()-]{6,19}$/.test(phone) || !vendorBusinessName || !vendorBusinessAddress || !/^[A-Z]{5}\d{4}[A-Z]$/.test(pan)) {
      return res.status(400).json({ message: 'Provide valid account and business details, a contact phone, PAN and an 8-character password.' });
    }
    if (!identityFile || !businessFile) return res.status(400).json({ message: 'Upload one identity document and one business document (PDF, JPG or PNG).' });
    if (vendorGstin && !/^[0-9A-Z]{15}$/.test(vendorGstin)) {
      return res.status(400).json({ message: 'GSTIN must contain 15 letters and numbers.' });
    }
    if (await User.exists({ email })) return res.status(409).json({ message: 'An account with this email already exists.' });
    const panEncrypted = encryptOwnerPan(pan);

    const user = await User.create({
      name,
      email,
      password,
      role: 'hotel_owner',
      homeLocation: { city: 'Not provided', country: 'India' },
      vendorBusinessName,
      vendorBusinessAddress,
      vendorContactPhone: phone,
      vendorGstin,
      vendorApplicationStatus: 'pending',
      vendorKycStatus: 'pending',
      vendorBankVerificationStatus: 'pending',
      razorpayLinkedAccountStatus: 'not_started',
      vendorSettlementStatus: 'pending',
    });
    createdOwnerId = user._id;
    const documents = [];
    for (const [file, documentType] of [[identityFile, 'identity'], [businessFile, 'business']]) {
      const fileId = await storeOwnerDocument(user._id, file, documentType);
      uploadedIds.push(fileId);
      documents.push({ fileId, documentType, originalName: String(file.originalname || 'document').slice(0, 180), contentType: file.mimetype });
    }
    await HotelOwnerCompliance.create({ owner: user._id, ownerRole: 'hotel_owner', panEncrypted, documents, documentsStatus: 'pending' });
    return res.status(201).json({
      message: 'Hotel owner account and private compliance documents submitted. Bank and Razorpay onboarding must be completed separately before payouts.',
      user: { id: user._id, name: user.name, email: user.email, role: user.role, vendorApplicationStatus: user.vendorApplicationStatus },
    });
  } catch (error) {
    if (createdOwnerId) {
      await HotelOwnerCompliance.deleteOne({ owner: createdOwnerId }).catch(() => {});
      await User.deleteOne({ _id: createdOwnerId }).catch(() => {});
    }
    if (uploadedIds.length) await deleteOwnerDocuments(uploadedIds);
    if (error?.code === 11000) return res.status(409).json({ message: 'An account with this email already exists.' });
    console.error('Hotel owner registration failed:', error.message);
    return res.status(error.statusCode || 500).json({ message: error.statusCode === 503 ? error.message : 'Could not create hotel owner account.' });
  }
});

/* ================== HELPERS ================== */
const generateToken = (user) => {
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET not configured');
  }

  return jwt.sign({ userId: user._id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: '7d',
  });
};

/* ================== REGISTER ================== */
router.post(
  '/register',
  [
    body('name').trim().notEmpty(),
    body('email').isEmail().normalizeEmail(),
    body('phone').trim().matches(/^\+[1-9]\d{7,14}$/).withMessage('Enter a phone number with country code, such as +919876543210.'),
    body('password').isLength({ min: 6 }),
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const {
        name,
        email,
        phone,
        password,
        gender,
        age,
        dateOfBirth,
        homeLocation,
        interests,
        budgetPreference,
        crowdPreference,
        travelStyle,
        emergencyContact,
        medicalNotes,
      } = req.body;

      const existingUser = await User.findOne({ email });
      if (existingUser) {
        return res.status(400).json({ message: 'User already exists' });
      }

      // Hotel manager accounts can only be created by accepting an owner invitation.
      const allowedRole = 'user';

      const user = new User({
        name,
        email,
        phone,
        password, // hashed in model
        gender,
        age,
        dateOfBirth,
        homeLocation: homeLocation?.city ? homeLocation : { city: 'Kolkata', country: 'India' },
        interests,
        budgetPreference,
        crowdPreference,
        travelStyle,
        emergencyContact,
        medicalNotes,
        role: allowedRole,
      });

      await user.save();

      const token = generateToken(user);

      res.status(201).json({
        token,
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
        },
      });
    } catch (error) {
      console.error('REGISTER ERROR:', error);
      res.status(500).json({ message: 'Server error' });
    }
  },
);

/* ================== LOGIN ================== */
router.post(
  '/login',
  [body('email').isEmail().normalizeEmail(), body('password').notEmpty()],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const { email, password } = req.body;

      const user = await User.findOne({ email }).select('+password');
      if (!user) {
        return res.status(400).json({ message: 'Invalid credentials' });
      }

      const isMatch = await user.matchPassword(password);
      if (!isMatch) {
        return res.status(400).json({ message: 'Invalid credentials' });
      }

      if (user.isBlocked) {
        return res.status(403).json({ message: 'Account is blocked. Contact Super Admin.' });
      }

      user.lastLogin = new Date();
      await user.save();

      const token = generateToken(user);

      res.json({
        token,
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
        },
      });
    } catch (error) {
      console.error('LOGIN ERROR:', error);
      res.status(500).json({ message: 'Server error' });
    }
  },
);

/* ================== LOGOUT ================== */
/* JWT is stateless – frontend deletes token */
router.post('/logout', (req, res) => {
  res.json({ message: 'Logged out successfully' });
});

/* ================== CURRENT USER ================== */
router.get('/me', verifyToken, async (req, res) => {
  try {
    const user = await User.findById(req.userId).select('-password');
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    res.json(user);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

/* ================== ADMIN ROUTES ================== */
router.get('/admin', verifyToken, verifyAdmin, (req, res) => {
  res.json({ message: 'Admin access granted' });
});

/* ================== GET ALL USERS (ADMIN) ================== */
router.get('/users', verifyToken, verifyAdmin, async (req, res) => {
  try {
    const users = await User.find({ isActive: { $ne: false } }).select('-password');
    res.json(users);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

/* ================== SOFT DELETE USER ================== */
router.delete('/users/:id', verifyToken, verifyAdmin, async (req, res) => {
  try {
    await User.findByIdAndUpdate(req.params.id, { isActive: false });
    res.json({ message: 'User deactivated successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

/* ================== PROMOTE TO ADMIN (SUPERADMIN ONLY) ================== */
router.put('/users/:id/make-admin', verifyToken, async (req, res) => {
  try {
    if (req.user?.role !== 'superadmin') {
      return res.status(403).json({ message: 'Only superadmin allowed' });
    }

    const user = await User.findByIdAndUpdate(req.params.id, { role: 'admin' }, { new: true });

    res.json({ message: 'User promoted to admin', user });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

/* ================== ADMIN PROFILE ================== */
router.get('/admin/me', verifyToken, async (req, res) => {
  try {
    const admin = await User.findById(req.userId).select('-password');
    if (!admin || !['admin', 'superadmin'].includes(admin.role)) {
      return res.status(403).json({ message: 'Access denied' });
    }
    res.json(admin);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

/* ================== PUBLIC LOCATIONS ================== */
router.get('/locations', async (req, res) => {
  try {
    const locations = await Location.find();
    res.json(locations);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;
