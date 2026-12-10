import mongoose from 'mongoose';
import Hotel from '../models/hotel.js';

const isNonNegativeInteger = (value) => Number.isInteger(Number(value)) && Number(value) >= 0;
const isPositiveInteger = (value) => Number.isInteger(Number(value)) && Number(value) > 0;

/**
 * Older hotel documents stored room categories without subdocument IDs and
 * used `type`, `maxGuests`, and a boolean `availability` field. Persist stable
 * room IDs and map those legacy fields without replacing real prices or names.
 */
export async function ensureHotelRoomIds(hotelId) {
  if (!mongoose.isValidObjectId(hotelId)) return null;

  const _id = new mongoose.Types.ObjectId(String(hotelId));
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const source = await Hotel.collection.findOne({ _id });
    if (!source) return null;
    if (!Array.isArray(source.rooms) || source.rooms.length === 0) return source;

    if (source.rooms.some((room) => !room || typeof room !== 'object')) {
      throw new Error('Hotel contains an incomplete room record that needs owner review');
    }
    const needsNormalization = source.rooms.some((room) =>
      !mongoose.isValidObjectId(room._id) ||
      typeof room.name !== 'string' ||
      !room.name.trim() ||
      (typeof room.availability === 'boolean' &&
        (!Number.isInteger(room.totalRooms) || !Number.isInteger(room.availableRooms))) ||
      (isPositiveInteger(room.maxGuests) && !isPositiveInteger(room.maxAdults)),
    );
    if (!needsNormalization) return source;

    const rooms = source.rooms.map((room) => {
      const hasExplicitTotal = isNonNegativeInteger(room.totalRooms);
      const hasExplicitAvailable = isNonNegativeInteger(room.availableRooms);
      const legacyAvailable = room.availability !== false;
      const totalRooms = hasExplicitTotal
        ? Number(room.totalRooms)
        : hasExplicitAvailable
          ? Number(room.availableRooms)
          : legacyAvailable
            ? 1
            : 0;
      const availableRooms = hasExplicitAvailable
        ? Number(room.availableRooms)
        : legacyAvailable
          ? totalRooms
          : 0;
      const roomName = typeof room.name === 'string' && room.name.trim()
        ? room.name.trim()
        : typeof room.type === 'string'
          ? room.type.trim()
          : '';

      return {
        ...room,
        _id: mongoose.isValidObjectId(room._id)
          ? new mongoose.Types.ObjectId(String(room._id))
          : new mongoose.Types.ObjectId(),
        name: roomName,
        type: typeof room.type === 'string' && room.type.trim() ? room.type.trim() : roomName,
        totalRooms,
        availableRooms,
        availabilityStatus: room.availabilityStatus || (legacyAvailable ? 'available' : 'blocked'),
        maxAdults: isPositiveInteger(room.maxAdults)
          ? Number(room.maxAdults)
          : isPositiveInteger(room.maxGuests)
            ? Number(room.maxGuests)
            : 2,
        maxChildren: isNonNegativeInteger(room.maxChildren) ? Number(room.maxChildren) : 0,
        amenities: Array.isArray(room.amenities) ? room.amenities : [],
        images: Array.isArray(room.images) ? room.images : [],
        roomNumbers: Array.isArray(room.roomNumbers) ? room.roomNumbers : [],
        physicalRooms: Array.isArray(room.physicalRooms)
          ? room.physicalRooms.map((physicalRoom) => ({
              ...physicalRoom,
              _id: mongoose.isValidObjectId(physicalRoom._id)
                ? new mongoose.Types.ObjectId(String(physicalRoom._id))
                : new mongoose.Types.ObjectId(),
            }))
          : [],
        reservations: Array.isArray(room.reservations) ? room.reservations : [],
      };
    });

    // Compare the original inventory in the update filter so concurrent
    // bookings or edits win cleanly; retry against the latest document.
    const versionFilter = Object.prototype.hasOwnProperty.call(source, '__v')
      ? { __v: source.__v }
      : { __v: { $exists: false } };
    const result = await Hotel.collection.updateOne(
      { _id, ...versionFilter, rooms: source.rooms },
      { $set: { rooms }, $inc: { __v: 1 } },
    );
    if (result.modifiedCount === 1) {
      return Hotel.collection.findOne({ _id });
    }
  }

  throw new Error('Hotel inventory changed while legacy room data was being normalized');
}
