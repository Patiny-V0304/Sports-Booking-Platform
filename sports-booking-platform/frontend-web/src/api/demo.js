import { today, addDays, bookingStatus, cancelPreview, hasLeadTime } from './domain.js';
import { ownerActionAvailable } from './payment-state.js';

import { venues, courtNames, hours, priceAt } from './venues.js';

export const demoFacilities = venues.map(v => ({ ...v, price: Math.min(...v.weekday, ...v.weekend) }));
const KEY = 'sannha-demo-v2';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || { bookings: [], joins: [], lobbies: [] }; } catch { return { bookings: [], joins: [], lobbies: [] }; } };
const write = data => { localStorage.setItem(KEY, JSON.stringify(data)); };
function closeCompetingRequests(data, slotId) {
  for (const b of data.bookings) {
    if (b.slotId === slotId && bookingStatus(b) === 'REQUESTED') {
      b.status = 'EXPIRED';
      b.cancelReason = 'SLOT_TAKEN';
    }
  }
}
function checkInBooking(token) {
  const b = read().bookings.find(x => x.qrCheckinToken === token.trim());
  if (!b) throw new Error('Mã check-in không hợp lệ.');
  if (b.status === 'CHECKED_IN') return b;
  const start = Date.parse(`${b.playDate}T${b.startTime}+07:00`);
  const end = Date.parse(`${b.playDate}T${b.endTime}+07:00`);
  if (b.status !== 'BOOKED' || Date.now() < start - 30 * 60000 || Date.now() >= Math.min(end, start + 15 * 60000))
    throw new Error('Chỉ check-in từ 30 phút trước đến trước phút thứ 15 của ca, với vé đã thanh toán cọc.');
  return b;
}
export const demoUser = { userId: 'demo-player', fullName: 'Minh Anh', role: 'PLAYER', reliabilityScore: 100, accessToken: 'DEMO_ONLY' };
export function demoSlots(facilityId, day) {
  const f = demoFacilities.find(x => x.id === facilityId);
  if (!f) return [];
  const booked = read().bookings;
  return courtNames(f).flatMap((courtName, c) => Array.from({ length: hours.at(-1) - hours[0] }, (_, i) => {
    const court = 'A' + (c + 1);
    const hour = i + hours[0], slotId = `${f.id}|${day}|${court}|${hour}`;
    const booking = booked.find(b => b.slotId === slotId && ['PENDING', 'BOOKED', 'CHECKED_IN', 'COMPLETED'].includes(bookingStatus(b)));
    const past = new Date(`${day}T${String(hour).padStart(2, '0')}:00:00+07:00`).getTime() <= Date.now();
    return { slotId, courtId: court, courtName, sportType: f.sports[0], playDate: day,
      startTime: `${String(hour).padStart(2, '0')}:00:00`, endTime: `${String(hour + 1).padStart(2, '0')}:00:00`,
      price: priceAt(f, day, hour), status: past ? 'UNAVAILABLE' : booking ? booking.status === 'PENDING' ? 'LOCKED' : 'BOOKED' : (i + c * 3) % 7 === 2 ? 'BOOKED' : 'AVAILABLE' };
  }));
}
export function demoLobbies() {
  return [
    { id: 'lobby-1', hostId: 'another-1', facilityId: 'demo-1', facilityName: demoFacilities[0].name, sportType: 'BADMINTON', playDate: addDays(today(), 1), startTime: '18:00', endTime: '20:00', maxRecruits: 4, currentRecruits: 2, requiredSkillLevel: 'INTERMEDIATE', shareAmountPerPerson: 70000, status: 'OPEN', title: 'Cầu lông sau giờ làm', hostName: 'Hoàng Nam' },
    { id: 'lobby-2', hostId: 'another-2', facilityId: 'demo-2', facilityName: demoFacilities[1].name, sportType: 'PICKLEBALL', playDate: addDays(today(), 1), startTime: '17:00', endTime: '19:00', maxRecruits: 3, currentRecruits: 1, requiredSkillLevel: 'NEWBIE', shareAmountPerPerson: 90000, status: 'OPEN', title: 'Làm quen với pickleball', hostName: 'Thảo Linh' },
    { id: 'lobby-3', hostId: 'another-3', facilityId: 'demo-3', facilityName: demoFacilities[2].name, sportType: 'TABLE_TENNIS', playDate: addDays(today(), 2), startTime: '19:00', endTime: '20:00', maxRecruits: 2, currentRecruits: 1, requiredSkillLevel: 'GOOD', shareAmountPerPerson: 50000, status: 'OPEN', title: 'Giao lưu bóng bàn buổi tối', hostName: 'Đức Huy' },
    ...read().lobbies,
  ];
}
function demoReviews(id, page = 0, stars = 0) {
  const all = (read().reviews || []).filter(r => r.facilityId === id);
  const counts = [0, 0, 0, 0, 0];
  for (const r of all) counts[r.starRating - 1]++;
  const ratingAvg = all.length ? all.reduce((sum, r) => sum + r.starRating, 0) / all.length : 0;
  const items = all.filter(r => !stars || r.starRating === stars).slice(page * 5, page * 5 + 5)
    .map(({ id, starRating, comment, createdAt }) => ({ id, starRating, comment, createdAt }));
  return { counts, ratingAvg, total: all.length, items, page, pageSize: 5 };
}
export const demo = {
  facilities: async ({ date }) => demoFacilities.map(f => ({ ...f, ratingAvg: demoReviews(f.id).ratingAvg, slots: demoSlots(f.id, date) })),
  facility: async id => { const f = demoFacilities.find(x => x.id === id); if (!f) throw new Error('Không tìm thấy sân.'); return { ...f, ratingAvg: demoReviews(id).ratingAvg }; },
  facilityReviews: async (id, page, stars) => demoReviews(id, page, stars),
  myReviews: async () => (read().reviews || []).map(({ bookingId, starRating, comment }) => ({ bookingId, starRating, comment })),
  reviewFacility: async (bookingId, starRating, comment = '') => {
    const data = read(), b = data.bookings.find(item => item.id === bookingId);
    if (!b || b.bookerId !== demoUser.userId || b.status !== 'COMPLETED') throw new Error('Chỉ được đánh giá sau khi hoàn tất ca chơi.');
    data.reviews ??= [];
    if (data.reviews.some(r => r.bookingId === bookingId)) throw new Error('Bạn đã đánh giá sân cho vé này rồi.');
    if (!Number.isInteger(starRating) || starRating < 1 || starRating > 5 || comment.length > 500) throw new Error('Đánh giá không hợp lệ.');
    data.reviews.unshift({ id: crypto.randomUUID(), bookingId, facilityId: b.facilityId, starRating,
      comment: comment.trim() || null, createdAt: new Date().toISOString() });
    write(data);
  },
  completeBooking: async id => {
    const data = read(), b = data.bookings.find(item => item.id === id);
    if (!b || !ownerActionAvailable(b, 'complete')) throw new Error('Ca chưa kết thúc hoặc chưa thanh toán đủ.');
    b.status = 'COMPLETED'; write(data); return b;
  },
  slots: async (id, day) => demoSlots(id, day),
  login: async () => demoUser,
  register: async data => ({ ...demoUser, fullName: data.fullName, role: data.role }),
  profile: async () => ({ ...demoUser, phone: '090 123 4567', email: 'minhanh@example.com', sportProfiles: [] }),
  bookings: async () => read().bookings.map(b => ({ ...b, status: bookingStatus(b) })),
  checkInPreview: async token => checkInBooking(token),
  checkIn: async token => {
    const booking = checkInBooking(token);
    if (booking.status === 'CHECKED_IN') return booking;
    const data = read(), b = data.bookings.find(x => x.id === booking.id);
    b.status = 'CHECKED_IN'; b.checkedInAt = new Date().toISOString(); write(data); return b;
  },
  createBooking: async (request, user, facility, day) => {
    const slot = demoSlots(facility.id, day).find(s => s.slotId === request.slotId);
    if (!slot || slot.status !== 'AVAILABLE') throw new Error('Khung giờ không còn trống. Vui lòng chọn lại.');
    if (!hasLeadTime(slot, 30)) throw new Error('Vui lòng đặt trước ít nhất 30 phút.');
    if (request.voucherCode) throw new Error('Bản trải nghiệm chưa có mã ưu đãi này. Vui lòng bỏ mã để tiếp tục.');
    const booking = { ...slot, id: crypto.randomUUID(), bookingCode: `SN-${Date.now().toString().slice(-7)}`, slotId: slot.slotId,
      bookerId: user.userId, facilityId: facility.id, facilityName: facility.name, sportType: slot.sportType, courtPrice: slot.price,
      contactName: request.contactName || user.fullName, contactPhone: request.contactPhone || '0901234567', note: request.note,
      depositPaid: 0, balancePaid: 0, depositAmount: 40000, remainingAmount: slot.price - 40000, status: 'REQUESTED', createdAt: new Date().toISOString(),
      hasMatchmaking: request.hasMatchmaking, rescheduleCount: 0, qrCheckinToken: `DEMO-${crypto.randomUUID()}` };
    const data = read();
    if (data.bookings.some(b => b.bookerId === user.userId && b.slotId === slot.slotId && bookingStatus(b) === 'REQUESTED')) {
      throw new Error('Bạn đã gửi yêu cầu cho ca này. Hãy xem trong Lịch đặt.');
    }
    data.bookings.unshift(booking); write(data);
    return { booking, paymentMode: 'AWAITING_OWNER' };
  },
  booking: async id => { const b = read().bookings.find(x => x.id === id); if (!b) throw new Error('Không tìm thấy đơn.'); return { ...b, status: bookingStatus(b) }; },
  paymentStatus: async () => null,
  createPayment: async id => { const b = await demo.booking(id); if (!['PENDING', 'CHECKED_IN'].includes(b.status)) throw new Error('Đơn chưa sẵn sàng thanh toán.'); return { paymentMode: 'SIMULATION', amount: b.status === 'PENDING' ? b.depositAmount : b.remainingAmount }; },
  confirmBooking: async id => {
    const data = read(), b = data.bookings.find(x => x.id === id);
    if (!b || bookingStatus(b) !== 'REQUESTED') throw new Error('Đơn không còn chờ xác nhận.');
    const slot = demoSlots(b.facilityId, b.playDate).find(s => s.slotId === b.slotId);
    if (!slot || slot.status !== 'AVAILABLE') throw new Error('Khung giờ đã được giữ cho đơn khác.');
    b.status = 'PENDING'; b.confirmedAt = new Date().toISOString(); b.depositDeadline = new Date(Date.now() + 300000).toISOString();
    closeCompetingRequests(data, b.slotId);
    write(data); return b;
  },
  ownerCancel: async id => {
    const data = read(), b = data.bookings.find(x => x.id === id);
    if (!b || !['REQUESTED', 'PENDING', 'BOOKED'].includes(bookingStatus(b))) throw new Error('Đơn không còn có thể hủy.');
    b.refundAmount = b.depositPaid || 0; b.status = 'CANCELLED';
    for (const l of data.lobbies.filter(l => l.bookingId === id)) l.status = 'CANCELLED';
    write(data); return b;
  },
  pay: async id => {
    const data = read(), b = data.bookings.find(x => x.id === id);
    if (!b || bookingStatus(b) === 'EXPIRED') throw new Error('Đã hết thời gian giữ chỗ. Vui lòng đặt lại.');
    if (b.status === 'CHECKED_IN') { b.balancePaid = b.remainingAmount; write(data); return b; }
    if (b.status !== 'PENDING' && b.status !== 'BOOKED') throw new Error('Đơn không thể thanh toán.');
    b.status = 'BOOKED'; b.depositPaid = b.depositAmount; write(data); return b;
  },
  cancelPreview: async (id, reason) => { const b = read().bookings.find(x => x.id === id); if (!b) throw new Error('Không tìm thấy đơn.'); return reason === 'OWNER_CANCEL' ? { refundPercentage: b.depositPaid ? 100 : 0, estimatedRefundAmount: b.depositPaid || 0 } : cancelPreview(b); },
  cancel: async (id, expectedRefund) => {
    const data = read(), b = data.bookings.find(x => x.id === id);
    if (!b || !['REQUESTED', 'PENDING', 'BOOKED'].includes(bookingStatus(b))) throw new Error('Đơn không còn có thể hủy.');
    if (expectedRefund != null && expectedRefund !== cancelPreview(b).estimatedRefundAmount)
      throw new Error('Tiền hoàn đã thay đổi. Vui lòng kiểm tra lại trước khi hủy.');
    b.refundAmount = cancelPreview(b).estimatedRefundAmount; b.status = 'CANCELLED';
    for (const l of data.lobbies.filter(l => l.bookingId === id)) l.status = 'CANCELLED';
    write(data); return b;
  },
  reschedule: async (id, slotId, facility, day) => {
    const data = read(), b = data.bookings.find(x => x.id === id);
    if (!b || !cancelPreview(b).canRescheduleInstead) throw new Error('Đơn không đủ điều kiện đổi lịch.');
    const slot = demoSlots(facility.id, day).find(s => s.slotId === slotId);
    if (!slot || slot.status !== 'AVAILABLE' || !hasLeadTime(slot, 120) || slot.price !== b.courtPrice || facility.id !== b.facilityId || slot.sportType !== b.sportType)
      throw new Error('Chọn ca trống sau ít nhất 2 tiếng, cùng cụm sân, môn và giá gốc.');
    closeCompetingRequests(data, slotId);
    Object.assign(b, slot, { slotId, rescheduleCount: 1, status: 'BOOKED' });
    for (const lobby of data.lobbies.filter(l => l.bookingId === id)) {
      Object.assign(lobby, { scheduleChanged: true, playDate: b.playDate, startTime: b.startTime, endTime: b.endTime });
    }
    write(data); return b;
  },
  lobbies: async () => demoLobbies().filter(l => l.status === 'OPEN'),
  myMembership: async id => {
    if (!read().joins.includes(id)) throw new Error('Bạn chưa tham gia phòng này.');
    return { joinStatus: 'PENDING_APPROVAL', paymentStatus: 'UNPAID' };
  },
  join: async id => { const data = read(); if (data.joins.includes(id)) throw new Error('Bạn đã gửi yêu cầu cho phòng này.'); data.joins.push(id); write(data); return { joinStatus: 'PENDING_APPROVAL' }; },
  myLobbies: async () => { const data = read(); return demoLobbies().filter(l => data.joins.includes(l.id) || l.hostId === demoUser.userId); },
  createLobby: async request => {
    const data = read(), booking = data.bookings.find(x => x.id === request.bookingId);
    if (!booking || booking.status !== 'BOOKED' || !booking.hasMatchmaking) throw new Error('Chọn đơn đã xác nhận và đã bật tìm đồng đội.');
    if (data.lobbies.some(l => l.bookingId === booking.id)) throw new Error('Đơn này đã có phòng đồng đội.');
    const lobby = { ...request, id: crypto.randomUUID(), hostId: demoUser.userId, facilityId: booking.facilityId, facilityName: booking.facilityName,
      playDate: booking.playDate, startTime: booking.startTime, endTime: booking.endTime, currentRecruits: 0, status: 'OPEN', hostName: 'Minh Anh' };
    data.lobbies.push(lobby); write(data); return lobby;
  },
};
