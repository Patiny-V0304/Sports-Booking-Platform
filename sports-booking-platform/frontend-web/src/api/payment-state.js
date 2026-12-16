import { bookingStatus, createdAtMillis } from './domain.js';

export function paymentState(booking, purpose, now = Date.now()) {
  const status = bookingStatus(booking, now);
  if (['CANCELLED', 'EXPIRED', 'NO_SHOW'].includes(status)) return 'CLOSED';
  if (purpose === 'BALANCE') {
    if (['CHECKED_IN', 'COMPLETED'].includes(status) && Number(booking.balancePaid || 0) >= Number(booking.remainingAmount)) return 'PAID';
    return status === 'CHECKED_IN' ? 'READY' : 'WAITING';
  }
  if (['BOOKED', 'CHECKED_IN', 'COMPLETED'].includes(status) && Number(booking.depositPaid || 0) >= Number(booking.depositAmount)) return 'PAID';
  return status === 'PENDING' && Number.isFinite(createdAtMillis(booking.depositDeadline)) ? 'READY' : 'WAITING';
}

export function bookingAmounts(booking) {
  const paid = Number(booking.depositPaid || 0) + Number(booking.balancePaid || 0);
  const total = Number(booking.depositAmount || 0) + Number(booking.remainingAmount || 0);
  return { total, paid, due: Math.max(0, total - paid) };
}

export function ownerActionAvailable(booking, type, now = Date.now()) {
  const status = bookingStatus(booking, now);
  const start = createdAtMillis(`${booking.playDate}T${booking.startTime}`);
  const end = createdAtMillis(`${booking.playDate}T${booking.endTime}`);
  if (type === 'confirm') return status === 'REQUESTED' && now < start;
  if (type === 'cancel') return ['REQUESTED', 'PENDING', 'BOOKED'].includes(status);
  if (type === 'no-show') return status === 'BOOKED' && now >= start + 15 * 60000;
  if (type === 'complete') return status === 'CHECKED_IN' && now >= end && bookingAmounts(booking).due === 0;
  return false;
}
