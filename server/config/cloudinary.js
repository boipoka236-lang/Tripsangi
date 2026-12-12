import './env.js';
import cloudinary from 'cloudinary';

const client = cloudinary.v2;
const credentials = {
  cloud_name: process.env.CLOUDINARY_CLOUD?.trim() || process.env.CLOUDINARY_CLOUD_NAME?.trim(),
  api_key: process.env.CLOUDINARY_API_KEY?.trim(),
  api_secret: process.env.CLOUDINARY_API_SECRET?.trim(),
};

function configureCloudinary() {
  try {
    // The SDK reads CLOUDINARY_URL when separate credentials are absent.
    const explicitCredentials = Object.values(credentials).every(Boolean) ? credentials : {};
    const { cloud_name, api_key, api_secret } = client.config({ ...explicitCredentials, secure: true });
    return Boolean(cloud_name && api_key && api_secret);
  } catch {
    console.error('Cloudinary configuration is invalid. Check CLOUDINARY_URL in the server environment.');
    return false;
  }
}

export const isCloudinaryConfigured = configureCloudinary();
export default client;
