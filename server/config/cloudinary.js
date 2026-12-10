import cloudinary from 'cloudinary';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// This module is imported by route dependencies before server/index.js runs.
// Load the server-local environment before configuring the Cloudinary SDK.
const serverDirectory = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(serverDirectory, '../.env') });

// `CLOUDINARY_CLOUD` is the deployment variable used by TripSangi. Keep the
// Cloudinary SDK's conventional name as a backwards-compatible fallback.
const cloudName = process.env.CLOUDINARY_CLOUD || process.env.CLOUDINARY_CLOUD_NAME;

export const isCloudinaryConfigured = Boolean(
  cloudName && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET,
);

if (isCloudinaryConfigured) cloudinary.v2.config({
  cloud_name: cloudName,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

export default cloudinary;
