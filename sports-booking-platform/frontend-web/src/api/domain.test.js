import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, today, isDateString, createdAtMillis, bookableSlots, ticketLabel, bookingStatus, cancelPreview, filterFacilities } from './domain.js';
import { demo, demoFacilities, demoSlots, demoUser } from './demo.js';

const memory = new Map();
globalThis.localStorage = { getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, String(value)), removeItem: key => memory.delete(key) };
beforeEach(() => memory.clear());

test('calendar advances across month and year boundaries', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
});
test('invalid dates from a deep link are rejected', () => {
  assert.equal(isDateString('2026-13-04'), false);
  assert.equal(isDateString('2026-02-31'), false);
  assert.equal(isDateString(null), false);
  assert.equal(isDateString('2026-12-04'), true);
});
test('backend timestamps without offset are interpreted in Vietnam time', () => {
  assert.equal(createdAtMillis('2026-12-04T18:00:00'), Date.parse('2026-12-04T11:00:00Z'));
  assert.equal(createdAtMillis('2026-12-04T11:00:00Z'), Date.parse('2026-12-04T11:00:00Z'));
});
test('pending reservation expires exactly at five minutes', () => {
  const booking = { status: 'PENDING', createdAt: '2026-12-01T11:00:00Z', depositDeadline: '2026-12-04T11:05:00Z' };
  assert.equal(bookingStatus(booking, Date.parse('2026-12-04T11:04:59Z')), 'PENDING');
  assert.equal(bookingStatus(booking, Date.parse('2026-12-04T11:05:00Z')), 'EXPIRED');
});
test('cancellation boundaries match backend rules outside the grace period', () => {
  const booking = { status: 'BOOKED', createdAt: '2026-12-01T00:00:00Z', playDate: '2026-12-04', startTime: '18:00:00', depositAmount: 40000, depositPaid: 40000, rescheduleCount: 0 };
  assert.equal(cancelPreview(booking, Date.parse('2026-12-04T12:00:00+07:00')).refundPercentage, 100);
  assert.equal(cancelPreview(booking, Date.parse('2026-12-04T16:00:00+07:00')).refundPercentage, 100);
  assert.equal(cancelPreview(booking, Date.parse('2026-12-04T16:01:00+07:00')).refundPercentage, 0);
  assert.equal(cancelPreview(booking, Date.parse('2026-12-04T16:00:00+07:00')).canRescheduleInstead, true);
  assert.equal(cancelPreview(booking, Date.parse('2026-12-04T17:01:00+07:00')).canRescheduleInstead, false);
});
test('unpaid bookings do not promise a deposit refund', () => {
  assert.equal(cancelPreview({ status: 'PENDING', createdAt: new Date().toISOString(), playDate: addDays(today(), 1), startTime: '18:00:00', depositAmount: 60000 }).estimatedRefundAmount, 0);
});
test('sport, price and indoor filters combine correctly', () => {
  const result = filterFacilities(demoFacilities, { sport: 'BADMINTON', maxPrice: 110000, indoor: true });
  assert.deepEqual(result.map(f => f.id), ['demo-4', 'demo-7', 'demo-8']);
});
test('time filtering requires a genuinely available matching slot', () => {
  const facilities = [{ ...demoFacilities[0], slots: [{ startTime: '17:00', status: 'BOOKED' }, { startTime: '16:00', status: 'AVAILABLE' }] }];
  assert.equal(filterFacilities(facilities, { time: '17:00' }).length, 0);
});
test('search ignores Vietnamese accents and counts only slots within budget', () => {
  const f = { ...demoFacilities[0], slots: [
    { status: 'AVAILABLE', price: 90000 }, { status: 'AVAILABLE', price: 160000 },
  ] };
  const [result] = filterFacilities([f], { query: 'ky hoa', maxPrice: 100000 });
  assert.equal(result.slots.length, 1);
  assert.equal(result.price, 90000);
  assert.equal(filterFacilities([f], { maxPrice: 80000 }).length, 0);
});

async function create() {
  const day = addDays(today(), 1), f = demoFacilities[0], slot = demoSlots(f.id, day).find(s => s.status === 'AVAILABLE');
  const result = await demo.createBooking({ slotId: slot.slotId, hasMatchmaking: true }, demoUser, f, day);
  await demo.confirmBooking(result.booking.id);
  return { booking: result.booking, f, day, slot };
}
test('budget filter uses prices of available hours after the requested time', () => {
  const f = { ...demoFacilities[0], slots: [
    { sportType: 'BADMINTON', startTime: '09:00', status: 'AVAILABLE', price: 80000 },
    { sportType: 'BADMINTON', startTime: '18:00', status: 'AVAILABLE', price: 180000 },
  ] };
  assert.equal(filterFacilities([f], { time: '17:00', maxPrice: 100000 }).length, 0);
  assert.equal(filterFacilities([f], { time: '17:00' })[0].price, 180000);
});
test('multi-sport facilities show the price of the selected sport', () => {
  const f = { ...demoFacilities[0], sports: ['BADMINTON', 'TABLE_TENNIS'], slots: [
    { sportType: 'TABLE_TENNIS', startTime: '18:00', status: 'AVAILABLE', price: 60000 },
    { sportType: 'BADMINTON', startTime: '18:00', status: 'AVAILABLE', price: 140000 },
  ] };
  assert.equal(filterFacilities([f], { sport: 'BADMINTON' })[0].price, 140000);
});
test('only completed tickets get one review and public feedback omits ticket and player identifiers', async () => {
  const { f, booking } = await create();
  await assert.rejects(demo.reviewFacility(booking.id, 5));
  await assert.rejects(demo.completeBooking(booking.id));
  const data = JSON.parse(memory.get('sannha-demo-v2'));
  Object.assign(data.bookings[0], { status: 'CHECKED_IN', playDate: addDays(today(), -1),
    depositPaid: booking.depositAmount, balancePaid: booking.remainingAmount });
  memory.set('sannha-demo-v2', JSON.stringify(data));
  await demo.completeBooking(booking.id);
  await assert.rejects(demo.reviewFacility(booking.id, 6));
  await assert.rejects(demo.reviewFacility(booking.id, 4, 'x'.repeat(501)));
  await demo.reviewFacility(booking.id, 4, '  Sân tốt  ');
  await assert.rejects(demo.reviewFacility(booking.id, 3));
  const page = await demo.facilityReviews(f.id);
  assert.equal(page.total, 1);
  assert.deepEqual(page.counts, [0, 0, 0, 1, 0]);
  assert.equal((await demo.facility(f.id)).ratingAvg, 4);
  assert.equal((await demo.myReviews())[0].bookingId, booking.id);
  assert.equal(page.items[0].comment, 'Sân tốt');
  assert.deepEqual(Object.keys(page.items[0]).sort(), ['comment', 'createdAt', 'id', 'starRating']);
  assert.equal((await demo.facilityReviews(f.id, 0, 5)).items.length, 0);
});

test('demo holds a slot and refuses a second booking of the same slot', async () => {
  const { f, day, slot } = await create();
  assert.equal(demoSlots(f.id, day).find(s => s.slotId === slot.slotId).status, 'LOCKED');
  await assert.rejects(demo.createBooking({ slotId: slot.slotId }, demoUser, f, day));
});
test('demo payment can be retried and keeps a single booking', async () => {
  const { booking } = await create();
  await demo.pay(booking.id); await demo.pay(booking.id);
  const bookings = await demo.bookings();
  assert.equal(bookings.length, 1);
  assert.equal(bookings[0].status, 'BOOKED');
});
test('rescheduling preserves confirmation and cancellation releases the new slot', async () => {
  const { booking, f, day, slot } = await create();
  await demo.pay(booking.id);
  const next = demoSlots(f.id, day).find(s => s.slotId !== slot.slotId && s.price === slot.price && s.status === 'AVAILABLE');
  const changed = await demo.reschedule(booking.id, next.slotId, f, day);
  assert.equal(changed.status, 'BOOKED');
  assert.equal(changed.rescheduleCount, 1);
  assert.equal(demoSlots(f.id, day).find(s => s.slotId === next.slotId).status, 'BOOKED');
  await assert.rejects(demo.reschedule(booking.id, slot.slotId, f, day));
  await demo.cancel(booking.id);
  assert.equal(demoSlots(f.id, day).find(s => s.slotId === next.slotId).status, 'AVAILABLE');
});
test('joining a demo lobby twice is rejected', async () => {
  await assert.rejects(demo.myMembership('lobby-1'));
  await demo.join('lobby-1');
  assert.equal((await demo.myMembership('lobby-1')).joinStatus, 'PENDING_APPROVAL');
  await assert.rejects(demo.join('lobby-1'));
  assert.equal((await demo.myLobbies()).length, 1);
});

test('lead times and the early confirmation cutoff use Vietnam time', () => {
  const slot = { playDate: '2026-12-17', startTime: '10:00:00', status: 'AVAILABLE' };
  const start = Date.parse('2026-12-17T10:00:00+07:00');
  for (const minutes of [30,120]) {
    const limit = start - minutes * 60000;
    assert.equal(bookableSlots([slot], minutes, limit)[0].status, 'AVAILABLE');
    assert.equal(bookableSlots([slot], minutes, limit+1)[0].status, 'TOO_SOON');
  }
  const request = {...slot, status:'REQUESTED', createdAt:'2026-12-17T09:30:00'};
  assert.equal(bookingStatus(request, start - 20 * 60000 - 1), 'REQUESTED');
  assert.equal(bookingStatus(request, start - 20 * 60000), 'EXPIRED');
});

test('ticket shows review and rejection for the correct payment stage', () => {
  assert.equal(ticketLabel({status:'PENDING', transferStatus:'REPORTED'}), 'Đang đối soát cọc');
  assert.equal(ticketLabel({status:'CHECKED_IN', transferStatus:'REJECTED'}), 'Chưa xác nhận phần còn lại');
  assert.equal(ticketLabel({status:'EXPIRED', transferStatus:'REPORTED'}), 'Hết hạn');
});

test('requests expire at the earlier of the confirmation deadline and twenty minutes before play', () => {
  const b = { status: 'REQUESTED', createdAt: '2026-12-17T09:00:00', playDate: '2026-12-17', startTime: '10:00:00' };
  const deadline = Date.parse('2026-12-17T09:30:00+07:00');
  assert.equal(bookingStatus(b, deadline - 1), 'REQUESTED');
  assert.equal(bookingStatus(b, deadline), 'EXPIRED');
  assert.equal(bookingStatus({ ...b, startTime: '09:10:00' }, deadline - 1), 'EXPIRED');
  assert.equal(bookingStatus({ ...b, requestDeadline: '2026-12-17T09:15:00' }, deadline - 1), 'EXPIRED');
});

test('free requests do not hold a slot and only one can be confirmed', async () => {
  const f = demoFacilities[0], day = addDays(today(), 1), slot = demoSlots(f.id, day).find(s => s.status === 'AVAILABLE');
  const a = await demo.createBooking({ slotId: slot.slotId }, demoUser, f, day);
  await assert.rejects(demo.createBooking({ slotId: slot.slotId }, demoUser, f, day));
  const b = await demo.createBooking({ slotId: slot.slotId }, { ...demoUser, userId: 'second-player' }, f, day);
  assert.equal(a.booking.status, 'REQUESTED');
  assert.equal(a.booking.depositAmount, 40000);
  assert.equal(demoSlots(f.id, day).find(s => s.slotId === slot.slotId).status, 'AVAILABLE');
  await assert.rejects(demo.pay(a.booking.id));
  await demo.confirmBooking(a.booking.id);
  assert.equal((await demo.booking(a.booking.id)).status, 'PENDING');
  assert.equal((await demo.booking(b.booking.id)).status, 'EXPIRED');
  assert.equal((await demo.booking(b.booking.id)).cancelReason, 'SLOT_TAKEN');
  await assert.rejects(demo.confirmBooking(b.booking.id));
});
