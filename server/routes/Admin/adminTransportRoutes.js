import express from 'express';
import { auth, verifyAdmin } from '../../middleware/auth.js';
import Transport from '../../models/transport.js';
import Location from '../../models/Location.js';

const router = express.Router();

/* -------------------- GET ALL TRANSPORTS -------------------- */
router.get('/', auth, verifyAdmin, async (req, res) => {
  try {
    const { type, locationId, availability } = req.query;
    const query = {};

    if (type) query.type = type;
    if (locationId) query.location = locationId;
    if (availability) query.availability = availability === 'true';

    const transports = await Transport.find(query).lean();
    const locations = await Location.find().select('name country').lean();
    const locMap = new Map(locations.map((l) => [String(l._id), l]));

    const populated = transports.map((t) => ({
      ...t,
      location: t.location ? locMap.get(String(t.location)) || t.location : null,
    }));

    res.status(200).json(populated);
  } catch (error) {
    console.error('❌ Error fetching transports:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
});

/* -------------------- CREATE TRANSPORT -------------------- */
router.post('/', auth, verifyAdmin, async (req, res) => {
  try {
    const payload = { ...req.body };
    if (!payload.location) delete payload.location;
    if (Array.isArray(payload.images)) payload.images = payload.images.filter(Boolean);
    if (Array.isArray(payload.stopage)) payload.stopage = payload.stopage.filter(Boolean);

    const newTransport = new Transport(payload);
    const savedTransport = await newTransport.save();

    // Optionally, add transport reference to location
    if (payload.location) {
      await Location.findByIdAndUpdate(payload.location, {
        $push: { transports: savedTransport._id },
      });
    }

    res.status(201).json(savedTransport);
  } catch (error) {
    console.error('❌ Error creating transport:', error.message);
    res.status(500).json({ message: 'Error creating transport', error: error.message });
  }
});

/* -------------------- UPDATE TRANSPORT -------------------- */
router.put('/:id', auth, verifyAdmin, async (req, res) => {
  try {
    const payload = { ...req.body };
    if (!payload.location) delete payload.location;
    if (Array.isArray(payload.images)) payload.images = payload.images.filter(Boolean);
    if (Array.isArray(payload.stopage)) payload.stopage = payload.stopage.filter(Boolean);

    const updatedTransport = await Transport.findByIdAndUpdate(req.params.id, payload, {
      new: true,
    });

    res.status(200).json(updatedTransport);
  } catch (error) {
    console.error('❌ Error updating transport:', error.message);
    res.status(500).json({ message: 'Error updating transport', error: error.message });
  }
});

/* -------------------- DELETE TRANSPORT -------------------- */
router.delete('/:id', auth, verifyAdmin, async (req, res) => {
  try {
    const transport = await Transport.findById(req.params.id);
    if (!transport) return res.status(404).json({ message: 'Transport not found' });

    // Optionally remove reference from location
    if (transport.location) {
      await Location.findByIdAndUpdate(transport.location, {
        $pull: { transports: transport._id },
      });
    }

    await Transport.findByIdAndDelete(req.params.id);
    res.status(200).json({ message: 'Transport deleted successfully' });
  } catch (error) {
    console.error('❌ Error deleting transport:', error.message);
    res.status(500).json({ message: 'Error deleting transport', error });
  }
});

export default router;
