export function isSellablePhysicalRoom(unit) {
  return unit?.status === 'available' && ['clean', 'inspected'].includes(unit.housekeepingStatus || 'clean');
}

export function recordRoomCheckout(unit, bookingId, performedBy, occurredAt = new Date()) {
  if (unit.status !== 'occupied') throw new Error('Only occupied rooms can be checked out.');
  unit.status = 'blocked';
  unit.housekeepingStatus = 'dirty';
  unit.awaitingHousekeeping = true;
  unit.operations.push({ action: 'check_out', booking: bookingId, performedBy, occurredAt });
}

export function setRoomHousekeeping(unit, housekeepingStatus, performedBy, occurredAt = new Date()) {
  if (!['clean', 'dirty', 'cleaning_in_progress', 'inspected'].includes(housekeepingStatus)) {
    throw new Error('Invalid housekeeping status.');
  }
  unit.housekeepingStatus = housekeepingStatus;
  if (unit.awaitingHousekeeping && ['clean', 'inspected'].includes(housekeepingStatus) && !unit.maintenanceDetails) {
    unit.status = 'available';
    unit.awaitingHousekeeping = false;
  }
  unit.operations.push({ action: 'housekeeping', performedBy, occurredAt, details: housekeepingStatus });
}
