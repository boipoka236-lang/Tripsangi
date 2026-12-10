import express from 'express';
import User from '../../models/UserModel.js';
import { auth as protect } from '../../middleware/auth.js';

import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { uploadCloudinaryImage } from '../../middleware/uploadMiddleware.js';
import Memory from '../../models/Memory.js';

const router = express.Router();

/* -------------------- REGISTER USER -------------------- */
router.post('/register', async (req, res) => {
  try {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
    if (!name || name.length > 120 || !/^\S+@\S+\.\S+$/.test(email) || password.length < 6 || !/^\+[1-9]\d{7,14}$/.test(phone)) {
      return res.status(400).json({ message: 'Provide a name, valid email, password of at least 6 characters, and phone with country code.' });
    }
    const userExists = await User.findOne({ email });
    if (userExists) return res.status(400).json({ message: 'User already exists' });
    const user = await User.create({ name, email, password, phone, homeLocation: { city: 'Not provided', country: 'India' } });
    return res.status(201).json({ message: 'User registered successfully', user: { id: user._id, name: user.name, email: user.email, phone: user.phone, role: user.role } });
  } catch (error) {
    if (error?.code === 11000) return res.status(409).json({ message: 'An account with this email already exists.' });
    console.error('User registration failed:', error.message);
    return res.status(500).json({ message: 'Could not register user.' });
  }
});

/* -------------------- LOGIN USER -------------------- */
router.post('/login', async (req, res) => {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!email || !password) return res.status(400).json({ message: 'Email and password are required.' });
    const user = await User.findOne({ email }).select('+password');
    if (!user || !(await user.matchPassword(password))) return res.status(401).json({ message: 'Invalid email or password.' });
    if (user.isBlocked) return res.status(403).json({ message: 'Account is blocked. Contact platform support.' });
    if (!process.env.JWT_SECRET) return res.status(503).json({ message: 'Authentication is not configured.' });
    const token = jwt.sign({ userId: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '7d' });
    return res.json({ id: user._id, name: user.name, email: user.email, role: user.role, token });
  } catch (error) {
    console.error('User login failed:', error.message);
    return res.status(500).json({ message: 'Could not sign in.' });
  }
});

/* -------------------- GET USER PROFILE -------------------- */
router.get('/profile', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password');
    if (!user) return res.status(404).json({ message: 'User not found' });

    res.json(user);
  } catch (error) {
    console.error('Error fetching user profile:', error);
    res.status(500).json({ message: 'Internal Server Error' });
  }
});

/* -------------------- UPLOAD PROFILE PHOTO -------------------- */
router.put('/upload-profile-photo', protect, uploadCloudinaryImage('photo'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'Choose a JPG, PNG or WebP image smaller than 5 MB.' });
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    user.profilePhoto = req.file.path;
    await user.save();

    res.json({ message: 'Profile photo uploaded', profilePhoto: user.profilePhoto });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Image upload failed' });
  }
});

/* -------------------- MEMORY SHARING -------------------- */

// Create a new memory (text + optional image) for a place
router.post('/memory', protect, uploadCloudinaryImage('image'), async (req, res) => {
  try {
    const { placeId, text } = req.body;

    if (typeof placeId !== 'string' || !placeId.trim() || placeId.length > 100 ||
        typeof text !== 'string' || !text.trim() || text.length > 5000) {
      return res.status(400).json({ message: 'A place ID and memory text of 1 to 5000 characters are required.' });
    }

    const memory = await Memory.create({
      user: req.user.id,
      placeId,
      text,
      image: req.file ? req.file.path : null,
    });

    res.status(201).json({ message: 'Memory shared successfully', memory });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Failed to share memory' });
  }
});
// GET memories by a specific user (optionally filter by place)
router.get('/memories/user/:personId', protect, async (req, res) => {
  try {
    const { personId } = req.params;
    const { placeId } = req.query; // optional query to filter by place
    if (!mongoose.isValidObjectId(personId)) return res.status(400).json({ message: 'Invalid user ID.' });
    if (placeId !== undefined && (typeof placeId !== 'string' || placeId.length > 100)) {
      return res.status(400).json({ message: 'Invalid place ID.' });
    }

    // Build query dynamically
    const query = { user: personId };
    if (placeId) query.placeId = placeId;

    const memories = await Memory.find(query)
      .populate('user', 'name profilePhoto')
      .sort({ createdAt: -1 });

    res.json(memories);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Failed to fetch memories' });
  }
});

// Get all memories for a specific place
router.get('/memories/:placeId', protect, async (req, res) => {
  try {
    const { placeId } = req.params;

    const memories = await Memory.find({ placeId }).populate('user', 'name profilePhoto');
    res.json(memories);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Failed to fetch memories' });
  }
});

// Delete memory (only owner)
router.delete('/memory/:id', protect, async (req, res) => {
  try {
    const memory = await Memory.findById(req.params.id);
    if (!memory) return res.status(404).json({ message: 'Memory not found' });

    if (memory.user.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Unauthorized' });
    }

    await memory.remove();
    res.json({ message: 'Memory deleted successfully' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Failed to delete memory' });
  }
});

export default router;
