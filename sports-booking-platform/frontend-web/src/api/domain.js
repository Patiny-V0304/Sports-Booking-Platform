export const SPORTS = { BADMINTON: 'Cầu lông', PICKLEBALL: 'Pickleball', TABLE_TENNIS: 'Bóng bàn' };
export const DISTRICTS = ['Quận 10', 'Quận 11', 'Bình Thạnh', 'TP. Thủ Đức', 'Tân Bình', 'Quận 1', 'Dĩ An'];
export const normalizeText = value => value.toLowerCase().normalize('NFD')
  .replace(/\p{M}/gu, '').replaceAll('đ', 'd').replace(/[^a-z0-9]+/g, ' ').trim();
export const LEVELS = { NEWBIE: 'Mới bắt đầu', INTERMEDIATE: 'Trung bình', GOOD: 'Khá', EXCELLENT: 'Nâng cao' };
export const STATUS = { REQUESTED: 'Chờ chủ sân xác nhận', PENDING: 'Chờ cọc 40.000đ', BOOKED: 'Đã đặt sân', CHECKED_IN: 'Đã check-in', COMPLETED: 'Đã hoàn thành', CANCELLED: 'Đã hủy', EXPIRED: 'Hết hạn', NO_SHOW: 'Vắng mặt' };
export function today() {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const get = key => p.find(x => x.type === key).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}
export function addDays(day, count) {
  const date = new Date(`${day}T12:00:00`); date.setDate(date.getDate() + count);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
export const money = value => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(Number(value || 0));
export const dateLabel = (day, options = {}) => new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', ...options }).format(new Date(`${day}T12:00:00`));
export const timeLabel = time => time?.slice(0, 5) || '';
export function isDateString(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
  const date = new Date(`${value}T12:00:00`);
  return Number.isFinite(date.getTime()) && `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` === value;
}
export const createdAtMillis = value => Date.parse(/(?:Z|[+-]\d{2}:?\d{2})$/.test(value || '') ? value : `${value}+07:00`);
export function hasLeadTime(slot, minutes, now = Date.now()) {
  const start = createdAtMillis(`${slot.playDate}T${slot.startTime}`);
  return start >= now + minutes * 60000;
}

export function bookableSlots(slots, minutes = 30, now = Date.now()) {
  return slots.map(s => s.status === 'AVAILABLE' && s.playDate && !hasLeadTime(s, minutes, now)
    ? { ...s, status: 'TOO_SOON' } : s);
}

export function ticketLabel(b) {
  if (['PENDING', 'CHECKED_IN'].includes(b.status)) {
    const item = b.status === 'PENDING' ? 'cọc' : 'phần còn lại';
    if (b.transferStatus === 'REPORTED') return 'Đang đối soát ' + item;
    if (b.transferStatus === 'REJECTED') return 'Chưa xác nhận ' + item;
  }
  return STATUS[b.status];
}

export function requestDeadlineMillis(booking) {
  if (booking.requestDeadline) return createdAtMillis(booking.requestDeadline);
  const start = createdAtMillis(`${booking.playDate}T${booking.startTime}`);
  const created = createdAtMillis(booking.createdAt);
  const cutoff = start - 20 * 60000;
  return Number.isFinite(created) ? Math.min(cutoff, created + 30 * 60000) : cutoff;
}

export function bookingStatus(booking, now = Date.now()) {
  if (booking.status === 'REQUESTED' && now >= requestDeadlineMillis(booking)) return 'EXPIRED';
  return booking.status === 'PENDING' && now >= createdAtMillis(booking.depositDeadline) ? 'EXPIRED' : booking.status;
}

export function bookingNotice(booking) {
  const status = bookingStatus(booking);
  if (status === 'EXPIRED') {
    if (booking.cancelReason === 'SLOT_TAKEN') return 'Ca này đã được giữ cho khách khác.';
    if (booking.cancelReason === 'PAYMENT_TIMEOUT' || booking.depositDeadline) return 'Đã hết thời gian chờ cọc.';
    return 'Đã quá hạn xác nhận của chủ sân.';
  }
  if (status !== 'REQUESTED' && status !== 'PENDING') return '';
  const time = status === 'REQUESTED' ? requestDeadlineMillis(booking) : createdAtMillis(booking.depositDeadline);
  if (!Number.isFinite(time)) return '';
  const label = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(time);
  return (status === 'REQUESTED' ? 'Hạn xác nhận ' : 'Giữ sân đến ') + label;
}
export function cancelPreview(booking, now = Date.now()) {
  const hours = (new Date(`${booking.playDate}T${booking.startTime}+07:00`).getTime() - now) / 3600000;
  const paid = Number(booking.depositPaid || 0);
  const refundPercentage = paid > 0 && hours >= 2 ? 100 : 0;
  return { refundPercentage, estimatedRefundAmount: paid * refundPercentage / 100, canRescheduleInstead: booking.status === 'BOOKED' && hours >= 2 && !booking.rescheduleCount };
}
export function filterFacilities(facilities, filters) {
  const query = normalizeText(filters.query || '');
  const area = normalizeText(filters.area || '').replace(/^tp /, '');
  return facilities.map(f => {
    if (!Array.isArray(f.slots)) return f;
    const slots = bookableSlots(f.slots).filter(s => (!filters.sport || s.sportType === filters.sport)
      && (!filters.time || s.startTime.slice(0, 5) >= filters.time)
      && (!filters.maxPrice || Number(s.price) <= Number(filters.maxPrice)));
    const prices = slots.filter(s => s.status === 'AVAILABLE').map(s => Number(s.price)).filter(Number.isFinite);
    return { ...f, slots, price: prices.length ? Math.min(...prices) : null };
  }).filter(f => (!filters.sport || f.sports.includes(filters.sport))
    && (!area || ` ${normalizeText(f.address)} `.includes(` ${area} `))
    && (!query || normalizeText(`${f.name} ${f.address}`).includes(query))
    && (!filters.maxPrice || f.price != null && f.price <= Number(filters.maxPrice))
    && (!filters.indoor || f.isOutdoor === false)
    && (!filters.topRated || Number(f.ratingAvg) >= 4.5)
    && (!filters.time || f.slots.some(s => s.status === 'AVAILABLE' && s.startTime.slice(0, 5) >= filters.time)));
}
