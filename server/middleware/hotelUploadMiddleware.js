import multer from 'multer';
import { CloudinaryStorage } from 'multer-storage-cloudinary';
import cloudinary, { isCloudinaryConfigured } from '../config/cloudinary.js';

const storage = new CloudinaryStorage({
  cloudinary,
  params: {
    folder: 'tripsangi/hotels',
    allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
    resource_type: 'image',
  },
});

const hotelUpload = multer({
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

export default hotelUpload;

export const uploadHotelImages = (req, res, next) => {
  if (!isCloudinaryConfigured) {
    return res.status(503).json({ message: 'Hotel photo storage is not configured on the server.' });
  }
  hotelUpload.array('images', 10)(req, res, (error) => {
    if (error) {
      const isFileValidationError = error.code === 'LIMIT_FILE_SIZE' || error.code === 'LIMIT_FILE_COUNT' || error.code === 'LIMIT_UNEXPECTED_FILE' || error.message === 'Only JPG, PNG, and WebP images are allowed';
      console.error('Hotel image upload middleware failed:', {
        name: error.name,
        code: error.code,
        providerCode: error.http_code,
        message: error.message,
      });
      return res.status(isFileValidationError ? 400 : 502).json({
        message: isFileValidationError
          ? error.message || 'Choose up to 10 JPG, PNG or WebP photos, no larger than 5 MB each.'
          : 'The photo storage service could not save these images. Please try again.',
      });
    }
    return next();
  });
};

export const uploadSingleHotelImage = (req, res, next) => {
  if (!isCloudinaryConfigured) {
    return res.status(503).json({ message: 'Hotel photo storage is not configured on the server.' });
  }
  hotelUpload.single('image')(req, res, (error) => {
    if (error) {
      const isFileValidationError = error.code === 'LIMIT_FILE_SIZE' || error.code === 'LIMIT_FILE_COUNT' || error.code === 'LIMIT_UNEXPECTED_FILE' || error.message === 'Only JPG, PNG, and WebP images are allowed';
      console.error('Hotel room image upload failed:', {
        name: error.name,
        code: error.code,
        providerCode: error.http_code,
        message: error.message,
      });
      return res.status(isFileValidationError ? 400 : 502).json({
        message: isFileValidationError
          ? error.message || 'Choose one JPG, PNG or WebP photo, no larger than 5 MB.'
          : 'The photo storage service could not save this image. Please try again.',
      });
    }
    return next();
  });
};
