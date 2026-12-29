import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequest } from './transport.js';
import { createBookingApi } from './booking-api.js';
import { paymentState, bookingAmounts, ownerActionAvailable } from './payment-state.js';

function client(fetcher, session = { mode: 'live', accessToken: 'test-token' }) {
  const memory = new Map([['sannha-session', JSON.stringify(session)]]);
  let expired = 0;
  const request = createRequest({ fetcher, storage: () => ({ getItem: key => memory.get(key), removeItem: key => memory.delete(key) }), expire: () => expired++ });
  return { api: createBookingApi(request), request, memory, expired: () => expired };
}
const ok = data => Response.json({ status: 200, message: 'OK', data });
const booking = { id: 'booking-1', bookingCode: 'BK-1', status: 'PENDING', playDate: '2026-12-08', startTime: '18:00:00', endTime: '19:00:00', depositDeadline: '2026-12-08T17:00:00+07:00', depositAmount: 40000, remainingAmount: 80000, depositPaid: 0, balancePaid: 0 };

test('booking UI calls the live request, confirmation, checkout and check-in contracts with JWT', async () => {
  const calls = [];
  let current = { ...booking, status: 'REQUESTED' };
  const { api } = client(async (url, options) => {
    assert.equal(options.headers.Authorization, 'Bearer test-token');
    calls.push({ url, method: options.method || 'GET', body: options.body && JSON.parse(options.body) });
    if (url === '/api/v1/bookings') return ok({ booking: current, paymentMode: 'AWAITING_OWNER' });
    if (url.endsWith('/confirm')) { current = { ...current, status: 'PENDING' }; return ok(current); }
    if (url.endsWith('/payment')) return ok({ paymentMode: 'VIETQR_MANUAL', amount: current.status === 'PENDING' ? 40000 : 80000, orderId: 'order-1', qrCodeUrl: 'vietqr-payload' });
    if (url.endsWith('/verify-qr')) { current = { ...current, status: 'CHECKED_IN' }; return ok(current); }
    return ok(current);
  });
  const body = { slotId: 'slot-1', contactName: 'Khách', contactPhone: '0901234567', note: 'Gọi trước', hasMatchmaking: false };
  assert.equal((await api.createBooking(body)).booking.status, 'REQUESTED');
  await api.confirmBooking('booking-1');
  const checkout = await api.createPayment('booking-1');
  assert.equal(checkout.paymentMode, 'VIETQR_MANUAL');
  assert.equal(checkout.qrCodeUrl, 'vietqr-payload');
  assert.equal(checkout.amount, 40000);
  assert.equal((await api.booking('booking-1')).depositPaid, 0, 'Creating checkout never marks payment as paid');
  current = { ...current, status: 'BOOKED', depositPaid: 40000 }; // An admin has verified the bank transfer.
  assert.equal(paymentState(await api.booking('booking-1'), 'DEPOSIT'), 'PAID');
  await api.checkIn(' QR-token with spaces ');
  assert.equal((await api.createPayment('booking-1')).amount, 80000);
  assert.equal(calls.find(c => c.url.endsWith('/bookings')).method, 'POST');
  assert.deepEqual(calls[0].body, body);
  assert.deepEqual(calls.find(c => c.url.endsWith('/verify-qr')), { url: '/api/v1/bookings/verify-qr', method: 'POST', body: { qrToken: 'QR-token with spaces' } });
  assert.equal(calls.some(c => c.url.includes('simulate-payment')), false);
});

test('owner and admin operations use distinct backend endpoints and preserve withdrawal retry identifier', async () => {
  const calls = [];
  const { api } = client(async (url, options) => { calls.push({ url, options }); return ok({}); });
  await api.ownerFacilities(); await api.ownerBookings('facility-1');
  await api.cancelPreview('booking-1', 'OWNER_CANCEL'); await api.ownerCancel('booking-1');
  await api.completeBooking('booking-1'); await api.markNoShow('booking-1');
  await api.ownerWallet(); await api.pendingWithdrawals();
  const withdrawal = { requestId: 'same-request', amount: 20000, bankName: 'VCB', accountNumber: '123456789', accountName: 'CHU SAN' };
  await api.requestWithdrawal(withdrawal); await api.requestWithdrawal(withdrawal);
  await api.processWithdrawal('withdraw-1', { status: 'PAID', transferReference: 'bank-ref' });
  assert.ok(calls.some(c => c.url === '/api/v1/bookings/booking-1/cancel-preview?reason=OWNER_CANCEL'));
  assert.deepEqual(JSON.parse(calls.find(c => c.url.endsWith('/cancel')).options.body), { cancelReason: 'OWNER_CANCEL' });
  assert.deepEqual(calls.filter(c => c.url === '/api/v1/owner-wallet/withdrawals').map(c => JSON.parse(c.options.body)), [withdrawal, withdrawal]);
  assert.deepEqual(JSON.parse(calls.at(-1).options.body), { status: 'PAID', transferReference: 'bank-ref' });
});

test('expired session clears authentication and preserves the server error', async () => {
  const c = client(async () => Response.json({ message: 'Phiên đã hết hạn' }, { status: 401 }));
  await assert.rejects(c.api.bookings(), /Phiên đã hết hạn/);
  assert.equal(c.memory.has('sannha-session'), false); assert.equal(c.expired(), 1);
});

test('demo credentials and corrupt storage cannot be forwarded as live authentication', async () => {
  const c = client(async (url, options) => { assert.equal(options.headers.Authorization, undefined); return ok([]); }, { mode: 'demo', accessToken: 'DEMO_ONLY' });
  await c.api.bookings();
  c.memory.set('sannha-session', '{corrupt'); await c.api.bookings();
});

test('proxy fallback HTML is reported as an error instead of a successful empty result', async () => {
  const c = client(async () => new Response('<html>frontend</html>', { headers: { 'Content-Type': 'text/html' } }));
  await assert.rejects(c.api.bookings(), /dữ liệu không hợp lệ/);
});

test('court feedback sends only ticket, rating and comment and supports filtered pages', async () => {
  const calls = [];
  const { api } = client(async (url, options) => {
    calls.push({ url, options });
    return ok(null);
  });
  await api.reviewFacility('ticket', 5, '  Tuyệt  ');
  await api.myReviews();
  await api.facilityReviews('court', 1, 5);
  await api.facilityReviews('court');
  assert.equal(calls[0].url, '/api/v1/reviews/post-match');
  assert.equal(calls[0].options.method, 'POST');
  assert.deepEqual(JSON.parse(calls[0].options.body), { bookingId: 'ticket', facilityReview: { starRating: 5, comment: 'Tuyệt' } });
  assert.equal(calls[1].url, '/api/v1/facilities/reviews/mine');
  assert.equal(calls[2].url, '/api/v1/facilities/court/reviews?page=1&stars=5');
  assert.equal(calls[3].url, '/api/v1/facilities/court/reviews?page=0');
});

test('closed bookings never show successful checkout even with a previously paid deposit', () => {
  for (const status of ['CANCELLED', 'EXPIRED', 'NO_SHOW']) {
    assert.equal(paymentState({ ...booking, status, depositPaid: 40000 }, 'DEPOSIT'), 'CLOSED');
  }
  assert.equal(paymentState(booking, 'DEPOSIT', Date.parse(booking.depositDeadline)), 'CLOSED');
  const request = { ...booking, status: 'REQUESTED', depositDeadline: null, createdAt: '2026-12-08T16:30:00' };
  const deadline = Date.parse('2026-12-08T17:00:00+07:00');
  assert.equal(paymentState(request, 'DEPOSIT', deadline - 1), 'WAITING');
  assert.equal(paymentState(request, 'DEPOSIT', deadline), 'CLOSED');
});

test('balance checkout waits for check-in and full verified payment', () => {
  assert.equal(paymentState({ ...booking, status: 'BOOKED', depositPaid: 40000 }, 'BALANCE'), 'WAITING');
  assert.equal(paymentState({ ...booking, status: 'CHECKED_IN', depositPaid: 40000 }, 'BALANCE'), 'READY');
  assert.equal(paymentState({ ...booking, status: 'CHECKED_IN', depositPaid: 40000, balancePaid: 80000 }, 'BALANCE'), 'PAID');
  assert.deepEqual(bookingAmounts({ ...booking, depositPaid: 40000 }), { total: 120000, paid: 40000, due: 80000 });
});

test('owner completion and no-show buttons follow backend time and payment requirements', () => {
  const start = Date.parse('2026-12-08T18:00:00+07:00'), end = Date.parse('2026-12-08T19:00:00+07:00');
  const paid = { ...booking, status: 'CHECKED_IN', depositPaid: 40000, balancePaid: 80000 };
  assert.equal(ownerActionAvailable(paid, 'complete', end - 1), false);
  assert.equal(ownerActionAvailable(paid, 'complete', end), true);
  assert.equal(ownerActionAvailable({ ...paid, balancePaid: 0 }, 'complete', end), false);
  assert.equal(ownerActionAvailable({ ...paid, status: 'BOOKED' }, 'no-show', start + 15 * 60000 - 1), false);
  assert.equal(ownerActionAvailable({ ...paid, status: 'BOOKED' }, 'no-show', start + 15 * 60000), true);
});

 test('bank reports and admin reviews use separate contracts; a null payment status is valid', async () => {
  const calls = [];
  const c = client(async (url, options) => { calls.push({ url, options }); return Response.json({ status: 200, message: 'OK' }); });
  assert.equal(await c.api.paymentStatus('booking-1', 'DEPOSIT'), null);
  await c.api.reportBankTransfer('order-1');
  await c.api.reviewBankTransfer('order-1', { status: 'CONFIRMED', receivedAmount: 40000, bankTransactionRef: 'BANK123' });
  await c.api.confirmBankRefund('refund-1', 'REFUND123');
  assert.equal(calls[0].url, '/api/v1/bookings/booking-1/payment-status?purpose=DEPOSIT');
  assert.equal(calls[1].url, '/api/v1/payments/bank/order-1/report');
  assert.equal(calls[2].url, '/api/v1/admin/bank-transfers/order-1');
  assert.deepEqual(JSON.parse(calls[3].options.body), { transferReference: 'REFUND123' });
});
