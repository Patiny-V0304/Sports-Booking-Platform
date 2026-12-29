export function createBookingApi(request) {
  const post = (path, body = {}, options = {}) => request(path, { ...options, method: 'POST', body: JSON.stringify(body) });
  return {
    bookings: () => request('/bookings/mine'),
    myReviews: () => request('/facilities/reviews/mine'),
    facilityReviews: (id, page = 0, stars = 0) =>
      request(`/facilities/${id}/reviews?${new URLSearchParams({ page, ...(stars ? { stars } : {}) })}`),
    reviewFacility: (bookingId, starRating, comment = '') =>
      post('/reviews/post-match', { bookingId, facilityReview: { starRating, comment: comment.trim() || null } }),
    paymentConfig: () => request('/payments/config'),
    booking: id => request(`/bookings/${id}`),
    createBooking: body => post('/bookings', body),
    createPayment: id => post(`/bookings/${id}/payment`, {}, { timeoutMs: 45000 }),
    paymentStatus: (id, purpose) => request(`/bookings/${id}/payment-status?${new URLSearchParams({ purpose })}`),
    reportBankTransfer: id => post(`/payments/bank/${id}/report`),
    pendingBankTransfers: (bookingCode = '') => request('/admin/bank-transfers' +
      (bookingCode ? '?' + new URLSearchParams({ bookingCode }) : '')),
    reviewBankTransfer: (id, body) => post(`/admin/bank-transfers/${id}`, body),
    bankRefunds: () => request('/admin/bank-refunds'),
    confirmBankRefund: (id, transferReference) => post(`/admin/bank-refunds/${id}`, { transferReference }),
    pay: id => post(`/bookings/${id}/simulate-payment`),
    confirmBooking: id => post(`/bookings/${id}/confirm`),
    cancelPreview: (id, reason = 'USER_CANCEL') => request(`/bookings/${id}/cancel-preview?${new URLSearchParams({ reason })}`),
    cancel: (id, expectedRefund) => post(`/bookings/${id}/cancel`, { cancelReason: 'USER_CANCEL', expectedRefund }),
    ownerCancel: id => post(`/bookings/${id}/cancel`, { cancelReason: 'OWNER_CANCEL' }),
    reschedule: (id, slotId) => request(`/bookings/${id}/reschedule?${new URLSearchParams({ newSlotId: slotId })}`, { method: 'PUT' }),
    ownerFacilities: () => request('/facilities/mine'),
    ownerBookings: facilityId => request(`/bookings/owner?${new URLSearchParams({ facilityId })}`),
    checkInPreview: token => post('/bookings/check-in-preview', { qrToken: token.trim() }),
    checkIn: token => post('/bookings/verify-qr', { qrToken: token.trim() }),
    completeBooking: id => post(`/bookings/${id}/complete`),
    markNoShow: id => post(`/bookings/${id}/no-show`),
    ownerWallet: () => request('/owner-wallet'),
    requestWithdrawal: body => post('/owner-wallet/withdrawals', body),
    pendingWithdrawals: () => request('/admin/withdrawals'),
    processWithdrawal: (id, body) => post(`/admin/withdrawals/${id}`, body),
  };
}
