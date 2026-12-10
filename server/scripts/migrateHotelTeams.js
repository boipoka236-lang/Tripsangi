import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import Hotel from '../models/hotel.js';
import HotelManagerAssignment from '../models/HotelManagerAssignment.js';
import User from '../models/UserModel.js';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(scriptDirectory, '../.env') });
dotenv.config();

if (!process.env.MONGO_URI) throw new Error('MONGO_URI is required to run this migration.');

try {
  await mongoose.connect(process.env.MONGO_URI);
  const hotelsCollection = mongoose.connection.collection('hotels');
  await hotelsCollection.updateMany({ owner: { $type: 'objectId' } }, [
    { $set: { owners: { $setUnion: [{ $ifNull: ['$owners', []] }, ['$owner']] } } },
  ]);
  await hotelsCollection.updateMany({ manager: { $type: 'objectId' } }, [
    { $set: { managers: { $setUnion: [{ $ifNull: ['$managers', []] }, ['$manager']] } } },
  ]);

  let migratedAssignments = 0;
  let manualReview = 0;
  const legacyHotels = await Hotel.find({ manager: { $exists: true, $ne: null } }).select('_id owner owners manager').lean();
  for (const hotel of legacyHotels) {
    const existing = await HotelManagerAssignment.exists({ hotelId: hotel._id, managerId: hotel.manager, assignmentStatus: 'active' });
    if (existing) continue;
    const manager = await User.findOne({ _id: hotel.manager, role: 'hotel_manager' }).select('_id');
    const ownerId = hotel.owner || hotel.owners?.[0];
    if (!manager || !ownerId || await HotelManagerAssignment.exists({ managerId: hotel.manager, assignmentStatus: 'active' })) {
      manualReview += 1;
      console.warn(`Manual review required for hotel ${hotel._id}: legacy manager assignment could not be safely recreated.`);
      continue;
    }
    await HotelManagerAssignment.create({ managerId: manager._id, hotelId: hotel._id, ownerId, assignedBy: ownerId, assignmentStatus: 'active' });
    migratedAssignments += 1;
  }

  const assignmentsCollection = mongoose.connection.collection('hotelmanagerassignments');
  const collectionExists = await mongoose.connection.db.listCollections({ name: 'hotelmanagerassignments' }).hasNext();
  if (collectionExists) {
    const indexes = await assignmentsCollection.indexes();
    if (indexes.some((index) => index.name === 'one_active_manager_per_hotel')) {
      await assignmentsCollection.dropIndex('one_active_manager_per_hotel');
    }
  }
  await HotelManagerAssignment.createIndexes();
  console.log(`Hotel team migration complete. Legacy manager assignments restored: ${migratedAssignments}; manual review: ${manualReview}.`);
} finally {
  await mongoose.disconnect();
}
