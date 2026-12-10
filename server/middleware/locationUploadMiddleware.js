import multer from 'multer';
import { CloudinaryStorage } from 'multer-storage-cloudinary';
import cloudinary, { isCloudinaryConfigured } from '../config/cloudinary.js';

const storage = new CloudinaryStorage({
  cloudinary,
  params: {
    folder: 'tripsangi/locations',
    allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
    resource_type: 'image',
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024, files: 10 },
  fileFilter: (_req, file, callback) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
      callback(new Error('Only JPG, PNG, and WebP images are allowed'));
      return;
    }
    callback(null, true);
  },
});

export const uploadLocationImages = (req, res, next) => {
  if (!req.is('multipart/form-data')) return next();
  if (!isCloudinaryConfigured) {
    return res.status(503).json({ message: 'Location photo storage is not configured on the server.' });
  }

  upload.array('images', 10)(req, res, (error) => {
    if (!error) return next();
    const isValidationError = error.code === 'LIMIT_FILE_SIZE' || error.code === 'LIMIT_FILE_COUNT' || error.code === 'LIMIT_UNEXPECTED_FILE' || error.message === 'Only JPG, PNG, and WebP images are allowed';
    console.error('Location image upload failed:', {
      name: error.name,
      code: error.code,
      message: error.message,
    });
    return res.status(isValidationError ? 400 : 502).json({
      message: isValidationError
        ? error.message || 'Choose up to 10 JPG, PNG or WebP images, no larger than 5 MB each.'
        : 'The photo storage service could not save these images. Please try again.',
    });
  });
};
