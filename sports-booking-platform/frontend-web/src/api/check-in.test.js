import test from 'node:test';
import assert from 'node:assert/strict';
import { checkInToken, checkInPath, checkInUrl, balanceReminders } from './check-in.js';
import { createBookingApi } from './booking-api.js';

test('scanned QR opens a confirmation route and both legacy tokens and links can be entered', () => {
  const url = checkInUrl('QR-a-b-123', 'https://sannha.example.com');
  assert.equal(url, 'https://sannha.example.com/check-in#token=QR-a-b-123');
  assert.equal(checkInToken(url), 'QR-a-b-123');
  assert.equal(checkInPath(' QR-a-b-123 '), '/check-in#token=QR-a-b-123');
  assert.equal(checkInToken('/check-in?token=QR-a-b-123'), 'QR-a-b-123');
  for (const bad of ['', '/check-in', 'https://sannha.example.com/san/1', '/check-in?token=hello%20world'])
    assert.throws(() => checkInToken(bad));
});

test('preview is read-only and confirmation is a separate authenticated request', async () => {
  const calls = [];
  const api = createBookingApi(async (url, options) => { calls.push({ url, options }); return {}; });
  await api.checkInPreview(' QR-123 ');
  assert.deepEqual(calls, [{ url: '/bookings/check-in-preview', options: { method: 'POST', body: JSON.stringify({ qrToken: 'QR-123' }) } }]);
  await api.checkIn('QR-123');
  assert.equal(calls[1].url, '/bookings/verify-qr');
  assert.deepEqual(JSON.parse(calls[1].options.body), { qrToken: 'QR-123' });
  assert.equal(calls[1].options.method, 'POST');
});

test('hosts receive payment reminders only after check-in and until verified balance payment', () => {
  const booking = { id: '1', depositAmount: 40000, remainingAmount: 80000, depositPaid: 40000, balancePaid: 0 };
  assert.deepEqual(balanceReminders([{ ...booking, status: 'BOOKED' }]), []);
  const checkedIn = { ...booking, status: 'CHECKED_IN' };
  assert.deepEqual(balanceReminders([checkedIn]), [checkedIn]);
  for (const transferStatus of ['REPORTED','REJECTED'])
    assert.deepEqual(balanceReminders([{ ...checkedIn, transferStatus }]), []);
  assert.deepEqual(balanceReminders(JSON.parse(JSON.stringify([checkedIn]))), [checkedIn], 'Reminder survives a fresh load from the server');
  assert.deepEqual(balanceReminders([{ ...checkedIn, balancePaid: 80000 }]), []);
  assert.deepEqual(balanceReminders([{ ...checkedIn, remainingAmount: 0 }]), []);
  for (const status of ['CANCELLED', 'NO_SHOW', 'EXPIRED', 'COMPLETED'])
    assert.deepEqual(balanceReminders([{ ...checkedIn, status }]), []);
});
