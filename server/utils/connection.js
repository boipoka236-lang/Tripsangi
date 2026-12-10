import mongoose from 'mongoose';
import HotelManagerAssignment from '../models/HotelManagerAssignment.js';
import HotelManagerInvitation from '../models/HotelManagerInvitation.js';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config();

const connectDB = async () => {
  const mongoURI = process.env.MONGO_URI;
  if (!mongoURI) {
    console.error('❌ MongoDB URI is missing. Check your .env file.');
    process.exit(1);
  }

  try {
    await mongoose.connect(mongoURI);
    // Enforce the active-assignment invariant even when automatic index
    // creation is disabled in a production environment.
    await Promise.all([HotelManagerAssignment.createIndexes(), HotelManagerInvitation.createIndexes()]);
    console.log('✅ MongoDB connected successfully');
  } catch (error) {
    console.error('❌ MongoDB connection failed:', error.message);
    process.exit(1);
  }
};

export default connectDB;
