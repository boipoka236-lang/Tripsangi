import express from 'express';
import { auth, verifyAdmin } from '../../middleware/auth.js';
import Location from '../../models/Location.js';
import TouristSpot from '../../models/TouristSpot.js';
import Hotel from '../../models/hotel.js';
import Transport from '../../models/transport.js';
import { uploadLocationImages } from '../../middleware/locationUploadMiddleware.js';

const router = express.Router();

const uploadedImageUrls = (req) => (req.files || [])
  .map((file) => file.path || file.secure_url)
  .filter((url) => typeof url === 'string' && url.startsWith('https://'));

const requestedImages = (req) => {
  const field = req.body.retainedImages ?? req.body.images;
  if (field === undefined) return undefined;
  if (Array.isArray(field)) return field.filter((url) => typeof url === 'string' && url.trim()).map((url) => url.trim());
  if (typeof field !== 'string') return [];
  try {
    const parsed = JSON.parse(field);
    return Array.isArray(parsed) ? parsed.filter((url) => typeof url === 'string' && url.trim()).map((url) => url.trim()) : [];
  } catch {
    return [];
  }
};

/* -------------------- GET ALL LOCATIONS -------------------- */
router.get('/', auth, verifyAdmin, async (req, res) => {
  try {
    const locations = await Location.find()
      .populate('touristSpots', 'name') // populate only name for dashboard
      .populate('hotels', 'name')
      .populate('transports', 'name type');

    res.status(200).json(locations);
  } catch (error) {
    console.error('❌ Error fetching locations:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
});

/* -------------------- CREATE LOCATION -------------------- */
router.post('/', auth, verifyAdmin, uploadLocationImages, async (req, res) => {
  try {
    const images = [...(requestedImages(req) || []), ...uploadedImageUrls(req)];
    if (images.length > 10) return res.status(400).json({ message: 'A location can have no more than 10 photos.' });
    const payload = {
      name: typeof req.body.name === 'string' ? req.body.name.trim() : '',
      city: typeof req.body.city === 'string' ? req.body.city.trim() : '',
      country: typeof req.body.country === 'string' ? req.body.country.trim() : '',
      description: typeof req.body.description === 'string' ? req.body.description.trim() : '',
      images,
      ...(typeof req.body.googleMapsLink === 'string' ? { googleMapsLink: req.body.googleMapsLink } : {}),
    };
    if (!payload.googleMapsLink) {
      const q = encodeURIComponent(`${payload.name || ''} ${payload.city || ''} ${payload.country || ''}`.trim());
      payload.googleMapsLink = `https://www.google.com/maps/search/?api=1&query=${q}`;
    }
    const newLocation = new Location(payload);
    const savedLocation = await newLocation.save();
    res.status(201).json(savedLocation);
  } catch (error) {
    console.error('❌ Error creating location:', error.message);
    res.status(500).json({ message: 'Error creating location', error: error.message });
  }
});

/* -------------------- UPDATE LOCATION -------------------- */
router.put('/:id', auth, verifyAdmin, uploadLocationImages, async (req, res) => {
  try {
    const location = await Location.findById(req.params.id);
    if (!location) return res.status(404).json({ message: 'Location not found' });

    for (const field of ['name', 'city', 'country', 'description', 'googleMapsLink']) {
      if (typeof req.body[field] === 'string') location[field] = req.body[field].trim();
    }
    const keptImages = requestedImages(req);
    if (keptImages !== undefined || (req.files || []).length) {
      const images = [...(keptImages ?? []), ...uploadedImageUrls(req)];
      if (images.length > 10) return res.status(400).json({ message: 'A location can have no more than 10 photos.' });
      location.images = images;
    }
    const updatedLocation = await location.save();
    res.status(200).json(updatedLocation);
  } catch (error) {
    console.error('❌ Error updating location:', error.message);
    res.status(500).json({ message: 'Error updating location', error });
  }
});

/* -------------------- DELETE LOCATION -------------------- */
router.delete('/:id', auth, verifyAdmin, async (req, res) => {
  try {
    const location = await Location.findById(req.params.id);
    if (!location) return res.status(404).json({ message: 'Location not found' });

    // Optional: Remove references in TouristSpots, Hotels, and Transports
    await TouristSpot.updateMany(
      { _id: { $in: location.touristSpots } },
      { $unset: { location: '' } },
    );
    await Hotel.updateMany({ _id: { $in: location.hotels } }, { $unset: { location: '' } });
    await Transport.updateMany({ _id: { $in: location.transports } }, { $unset: { location: '' } });

    await Location.findByIdAndDelete(req.params.id);

    res.status(200).json({ message: 'Location deleted successfully' });
  } catch (error) {
    console.error('❌ Error deleting location:', error.message);
    res.status(500).json({ message: 'Error deleting location', error });
  }
});

export default router;
