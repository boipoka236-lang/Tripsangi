import multer from 'multer';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 3, fields: 16 },
  fileFilter: (_req, file, callback) => {
    if (!['application/pdf', 'image/jpeg', 'image/png'].includes(file.mimetype)) {
      callback(new Error('Compliance documents must be PDF, JPG or PNG files.'));
      return;
    }
    callback(null, true);
  },
});

export const uploadOwnerComplianceDocuments = (req, res, next) => {
  upload.fields([
    { name: 'identityDocument', maxCount: 1 },
    { name: 'businessDocument', maxCount: 1 },
  ])(req, res, (error) => {
    if (error) return res.status(400).json({ message: error.message || 'Compliance document upload failed.' });
    next();
  });
};
