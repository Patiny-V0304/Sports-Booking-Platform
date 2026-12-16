import { today, addDays, bookingStatus, cancelPreview } from './domain.js';

export const demoFacilities = [
  { id: 'demo-1', name: 'Sân cầu lông Kỳ Hòa', address: '796 Sư Vạn Hạnh, Quận 10, TP. Hồ Chí Minh', sports: ['BADMINTON'], price: 120000, ratingAvg: 4.9, reviews: 128, distance: 1.2, isOutdoor: false, image: '/images/badminton.jpg', label: 'Được yêu thích', amenities: ['Bãi giữ xe', 'Phòng thay đồ', 'Nước uống'], latitude: 10.777, longitude: 106.667 },
  { id: 'demo-2', name: 'The Green Pickleball Club', address: '28 Thảo Điền, TP. Thủ Đức, TP. Hồ Chí Minh', sports: ['PICKLEBALL'], price: 180000, ratingAvg: 4.8, reviews: 86, distance: 3.5, isOutdoor: true, image: '/images/pickleball.jpg', label: 'Không gian xanh', amenities: ['Bãi giữ xe', 'Cho thuê vợt', 'Khu nghỉ ngơi'], latitude: 10.803, longitude: 106.731 },
  { id: 'demo-3', name: 'CLB bóng bàn Hoa Lư', address: '2 Đinh Tiên Hoàng, Bình Thạnh, TP. Hồ Chí Minh', sports: ['TABLE_TENNIS'], price: 80000, ratingAvg: 4.7, reviews: 64, distance: 2.1, isOutdoor: false, image: '/images/table-tennis.svg', amenities: ['Điều hòa', 'Cho thuê vợt', 'Bãi giữ xe'], latitude: 10.794, longitude: 106.7 },
  { id: 'demo-4', name: 'Sân cầu lông Phú Thọ', address: '219 Lý Thường Kiệt, Quận 11, TP. Hồ Chí Minh', sports: ['BADMINTON'], price: 100000, ratingAvg: 4.6, reviews: 92, distance: 4.2, isOutdoor: false, image: '/images/badminton.jpg', amenities: ['Bãi giữ xe', 'Nước uống'], latitude: 10.766, longitude: 106.655 },
  { id: 'demo-5', name: 'Riverside Pickleball', address: '18 Nguyễn Hữu Cảnh, Bình Thạnh, TP. Hồ Chí Minh', sports: ['PICKLEBALL'], price: 150000, ratingAvg: 4.8, reviews: 48, distance: 2.8, isOutdoor: true, image: '/images/hero-court.jpg', amenities: ['Bãi giữ xe', 'Cho thuê vợt'], latitude: 10.791, longitude: 106.719 },
  { id: 'demo-6', name: 'CLB bóng bàn Tân Bình', address: '78 Hoàng Hoa Thám, Tân Bình, TP. Hồ Chí Minh', sports: ['TABLE_TENNIS'], price: 60000, ratingAvg: 4.5, reviews: 37, distance: 5.3, isOutdoor: false, image: '/images/table-tennis.svg', amenities: ['Điều hòa', 'Bãi giữ xe'], latitude: 10.802, longitude: 106.646 },
];
const KEY = 'sannha-demo-v2';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || { bookings: [], joins: [], lobbies: [] }; } catch { return { bookings: [], joins: [], lobbies: [] }; } };
const write = data => { localStorage.setItem(KEY, JSON.stringify(data)); };
function checkInBooking(token) {
  const b = read().bookings.find(x => x.qrCheckinToken === token.trim());
  if (!b) throw new Error('Mã check-in không hợp lệ.');
  if (b.status === 'CHECKED_IN') return b;
  const start = Date.parse(`${b.playDate}T${b.startTime}+07:00`);
  const end = Date.parse(`${b.playDate}T${b.endTime}+07:00`);
  if (b.status !== 'BOOKED' || Date.now() < start - 30 * 60000 || Date.now() > end)
    throw new Error('Chỉ check-in từ 30 phút trước đến hết khung giờ đã đặt, với vé đã thanh toán cọc.');
  return b;
}
export const demoUser = { userId: 'demo-player', fullName: 'Minh Anh', role: 'PLAYER', reliabilityScore: 100, accessToken: 'DEMO_ONLY' };
export function demoSlots(facilityId, day) {
  const f = demoFacilities.find(x => x.id === facilityId);
  if (!f) return [];
  const booked = read().bookings;
  return ['A1', 'A2'].flatMap((court, c) => Array.from({ length: 15 }, (_, i) => {
    const hour = i + 7, slotId = `${f.id}|${day}|${court}|${hour}`;
    const booking = booked.find(b => b.slotId === slotId && ['PENDING', 'BOOKED', 'CHECKED_IN', 'COMPLETED'].includes(bookingStatus(b)));
    const past = new Date(`${day}T${String(hour).padStart(2, '0')}:00:00+07:00`).getTime() <= Date.now();
    return { slotId, courtId: court, courtName: `Sân ${court}`, sportType: f.sports[0], playDate: day,
      startTime: `${String(hour).padStart(2, '0')}:00:00`, endTime: `${String(hour + 1).padStart(2, '0')}:00:00`,
      price: f.price + (hour >= 17 ? 20000 : 0), status: past ? 'UNAVAILABLE' : booking ? booking.status === 'PENDING' ? 'LOCKED' : 'BOOKED' : (i + c * 3) % 7 === 2 ? 'BOOKED' : 'AVAILABLE' };
  }));
}
export function demoLobbies() {
  return [
    { id: 'lobby-1', hostId: 'another-1', facilityId: 'demo-1', facilityName: 'Sân cầu lông Kỳ Hòa', sportType: 'BADMINTON', playDate: addDays(today(), 1), startTime: '18:00', endTime: '20:00', maxRecruits: 4, currentRecruits: 2, requiredSkillLevel: 'INTERMEDIATE', shareAmountPerPerson: 70000, status: 'OPEN', title: 'Cầu lông sau giờ làm', hostName: 'Hoàng Nam' },
    { id: 'lobby-2', hostId: 'another-2', facilityId: 'demo-2', facilityName: 'The Green Pickleball Club', sportType: 'PICKLEBALL', playDate: addDays(today(), 1), startTime: '17:00', endTime: '19:00', maxRecruits: 3, currentRecruits: 1, requiredSkillLevel: 'NEWBIE', shareAmountPerPerson: 90000, status: 'OPEN', title: 'Làm quen với pickleball', hostName: 'Thảo Linh' },
    { id: 'lobby-3', hostId: 'another-3', facilityId: 'demo-3', facilityName: 'CLB bóng bàn Hoa Lư', sportType: 'TABLE_TENNIS', playDate: addDays(today(), 2), startTime: '19:00', endTime: '20:00', maxRecruits: 2, currentRecruits: 1, requiredSkillLevel: 'GOOD', shareAmountPerPerson: 50000, status: 'OPEN', title: 'Giao lưu bóng bàn buổi tối', hostName: 'Đức Huy' },
    ...read().lobbies,
  ];
}
export const demo = {
  facilities: async ({ date }) => demoFacilities.map(f => ({ ...f, slots: demoSlots(f.id, date) })),
  facility: async id => { const f = demoFacilities.find(x => x.id === id); if (!f) throw new Error('Không tìm thấy sân.'); return f; },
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
    if (request.voucherCode) throw new Error('Bản trải nghiệm chưa có mã ưu đãi này. Vui lòng bỏ mã để tiếp tục.');
    const booking = { ...slot, id: crypto.randomUUID(), bookingCode: `SN-${Date.now().toString().slice(-7)}`, slotId: slot.slotId,
      bookerId: user.userId, facilityId: facility.id, facilityName: facility.name, sportType: slot.sportType, courtPrice: slot.price,
      contactName: request.contactName || user.fullName, contactPhone: request.contactPhone || '0901234567', note: request.note,
      depositPaid: 0, balancePaid: 0, depositAmount: 40000, remainingAmount: slot.price - 40000, status: 'REQUESTED', createdAt: new Date().toISOString(),
      hasMatchmaking: request.hasMatchmaking, rescheduleCount: 0, qrCheckinToken: `DEMO-${crypto.randomUUID()}` };
    const data = read(); data.bookings.unshift(booking); write(data);
    return { booking, paymentMode: 'AWAITING_OWNER' };
  },
  booking: async id => { const b = read().bookings.find(x => x.id === id); if (!b) throw new Error('Không tìm thấy đơn.'); return { ...b, status: bookingStatus(b) }; },
  paymentStatus: async () => null,
  createPayment: async id => { const b = await demo.booking(id); if (!['PENDING', 'CHECKED_IN'].includes(b.status)) throw new Error('Đơn chưa sẵn sàng thanh toán.'); return { paymentMode: 'SIMULATION', amount: b.status === 'PENDING' ? b.depositAmount : b.remainingAmount }; },
  confirmBooking: async id => {
    const data = read(), b = data.bookings.find(x => x.id === id);
    if (!b || b.status !== 'REQUESTED') throw new Error('Đơn không còn chờ xác nhận.');
    const slot = demoSlots(b.facilityId, b.playDate).find(s => s.slotId === b.slotId);
    if (!slot || slot.status !== 'AVAILABLE') throw new Error('Khung giờ đã được giữ cho đơn khác.');
    b.status = 'PENDING'; b.confirmedAt = new Date().toISOString(); b.depositDeadline = new Date(Date.now() + 300000).toISOString(); write(data); return b;
  },
  ownerCancel: async id => {
    const data = read(), b = data.bookings.find(x => x.id === id);
    if (!b || !['REQUESTED', 'PENDING', 'BOOKED'].includes(bookingStatus(b))) throw new Error('Đơn không còn có thể hủy.');
    b.refundAmount = b.depositPaid || 0; b.status = 'CANCELLED'; write(data); return b;
  },
  pay: async id => {
    const data = read(), b = data.bookings.find(x => x.id === id);
    if (!b || bookingStatus(b) === 'EXPIRED') throw new Error('Đã hết thời gian giữ chỗ. Vui lòng đặt lại.');
    if (b.status === 'CHECKED_IN') { b.balancePaid = b.remainingAmount; write(data); return b; }
    if (b.status !== 'PENDING' && b.status !== 'BOOKED') throw new Error('Đơn không thể thanh toán.');
    b.status = 'BOOKED'; b.depositPaid = b.depositAmount; write(data); return b;
  },
  cancelPreview: async (id, reason) => { const b = read().bookings.find(x => x.id === id); if (!b) throw new Error('Không tìm thấy đơn.'); return reason === 'OWNER_CANCEL' ? { refundPercentage: b.depositPaid ? 100 : 0, estimatedRefundAmount: b.depositPaid || 0 } : cancelPreview(b); },
  cancel: async id => {
    const data = read(), b = data.bookings.find(x => x.id === id);
    if (!b || !['REQUESTED', 'PENDING', 'BOOKED'].includes(bookingStatus(b))) throw new Error('Đơn không còn có thể hủy.');
    b.refundAmount = cancelPreview(b).estimatedRefundAmount; b.status = 'CANCELLED';
    data.lobbies = data.lobbies.filter(l => l.bookingId !== id); write(data); return b;
  },
  reschedule: async (id, slotId, facility, day) => {
    const data = read(), b = data.bookings.find(x => x.id === id);
    if (!b || !cancelPreview(b).canRescheduleInstead) throw new Error('Đơn không đủ điều kiện đổi lịch.');
    const slot = demoSlots(facility.id, day).find(s => s.slotId === slotId);
    if (!slot || slot.status !== 'AVAILABLE' || slot.price !== b.courtPrice) throw new Error('Chọn khung giờ trống có cùng giá với lịch cũ.');
    Object.assign(b, slot, { slotId, rescheduleCount: 1, status: 'BOOKED' });
    for (const lobby of data.lobbies.filter(l => l.bookingId === id)) {
      Object.assign(lobby, { playDate: b.playDate, startTime: b.startTime, endTime: b.endTime });
    }
    write(data); return b;
  },
  lobbies: async () => demoLobbies(),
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
