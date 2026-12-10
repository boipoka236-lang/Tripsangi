import multer from 'multer';
import { CloudinaryStorage } from 'multer-storage-cloudinary';
import cloudinary, { isCloudinaryConfigured } from '../config/cloudinary.js';

const storage = new CloudinaryStorage({
  cloudinary,
  params: {
    folder: 'tripsangi/tourist-spots',
    allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
    resource_type: 'image',
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024, files: 5 },
  fileFilter: (_req, file, callback) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
      return callback(new Error('Only JPG, PNG, and WebP images are allowed'));
    }
    return callback(null, true);
  },
});

export const uploadTouristSpotImages = (req, res, next) => {
  if (!isCloudinaryConfigured) {
    return res.status(503).json({ message: 'Tourist spot photo storage is not configured on the server.' });
  }

  upload.array('images', 5)(req, res, (error) => {
    if (!error) return next();
    const invalidFile = error.code === 'LIMIT_FILE_SIZE' || error.code === 'LIMIT_FILE_COUNT' ||
      error.code === 'LIMIT_UNEXPECTED_FILE' || error.message === 'Only JPG, PNG, and WebP images are allowed';
    console.error('Tourist spot image upload failed:', { code: error.code, message: error.message });
    return res.status(invalidFile ? 400 : 502).json({
      message: invalidFile ? error.message || 'Choose up to 5 JPG, PNG or WebP images under 5 MB each.' : 'Photo storage could not save these images. Please try again.',
    });
  });
};
