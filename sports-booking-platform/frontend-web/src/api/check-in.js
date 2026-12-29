import { bookingAmounts } from './payment-state.js';

export function checkInToken(value) {
  const input = String(value || '').trim();
  let token = input;
  if (/^https?:\/\//i.test(input) || input.startsWith('/')) {
    const url = new URL(input, 'https://sannha.local');
    if (url.pathname !== '/check-in') throw new Error('Đường dẫn không phải vé check-in Sân Nhà.');
    token = new URLSearchParams(url.hash.slice(1)).get('token') || url.searchParams.get('token') || '';
  }
  if (!token || token.length > 100 || /[\s/?#&]/.test(token)) throw new Error('Mã check-in không hợp lệ.');
  return token;
}

export function checkInPath(token) {
  return `/check-in#${new URLSearchParams({ token: checkInToken(token) })}`;
}

export function checkInUrl(token, origin) {
  return new URL(checkInPath(token), origin).href;
}

// The booking record keeps reminders available across reloads until payment is verified.
export function balanceReminders(bookings) {
  return bookings.filter(b => b.status === 'CHECKED_IN' && !['REPORTED', 'REJECTED'].includes(b.transferStatus) && bookingAmounts(b).due > 0);
}
