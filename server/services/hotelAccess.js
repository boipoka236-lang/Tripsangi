import HotelManagerAssignment from '../models/HotelManagerAssignment.js';

export function hotelOwnerQuery(userId) {
  return { $or: [{ owner: userId }, { owners: userId }] };
}

export function hotelOwnerIds(hotel) {
  return [...new Set([...(hotel?.owner ? [String(hotel.owner._id || hotel.owner)] : []), ...((hotel?.owners || []).map((owner) => String(owner?._id || owner)))])];
}

export function isHotelOwner(hotel, userId) {
  return hotelOwnerIds(hotel).includes(String(userId));
}

export async function hasHotelManagerAccess(hotel, userId) {
  if (!hotel || !userId) return false;
  return Boolean(await HotelManagerAssignment.exists({
    hotelId: hotel._id,
    managerId: userId,
    assignmentStatus: 'active',
  }));
}
