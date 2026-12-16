import { useEffect, useRef, useState } from 'react';
import { Bell } from 'lucide-react';
import { api } from '../api/client';
import { balanceReminders } from '../api/check-in.js';
import { bookingAmounts } from '../api/payment-state.js';
import { dateLabel, money, timeLabel } from '../api/domain';
import { useApp } from '../context';
import { Modal, useLoad, Loading, ErrorState } from './ui';

export default function PaymentReminders() {
  const { user, version, notify, openPayment } = useApp();
  const [open, setOpen] = useState(false);
  const seen = useRef(new Set());
  const resource = useLoad(() => api.bookings(), [user.userId, version], { pollInterval: 10000 });
  const reminders = balanceReminders(resource.data || []);
  useEffect(() => {
    const fresh = reminders.filter(b => !seen.current.has(b.id));
    reminders.forEach(b => seen.current.add(b.id));
    if (fresh.length) notify(`Chủ sân đã xác nhận bạn đến sân. Vui lòng thanh toán phần còn lại cho ${fresh.length} vé trong Thông báo.`);
  }, [resource.data]);
  return <>
    <button type="button" className="header-subtle-btn payment-reminder-button" aria-label={`Thông báo thanh toán${reminders.length ? `: ${reminders.length} vé cần thanh toán` : ''}`} onClick={() => setOpen(true)}>
      <Bell size={19} />{reminders.length > 0 && <span className="payment-reminder-count">{reminders.length}</span>}
    </button>
    {open && <Modal title="Thông báo thanh toán" onClose={() => setOpen(false)}>
      <p className="muted">Tự động cập nhật mỗi 10 giây. Thông báo được giữ đến khi khoản thanh toán được xác minh.</p>
      {resource.loading ? <Loading /> : resource.error ? <ErrorState message={resource.error} retry={resource.reload} /> : <>
        {resource.refreshError && <p className="form-error" role="alert">{resource.refreshError}<button className="text-button" onClick={resource.reload}>Thử lại</button></p>}
        {!reminders.length && <p>Không có khoản thanh toán còn lại đang chờ.</p>}
        {reminders.map(booking => <article className="payment-reminder" key={booking.id}>
          <h3>Chủ sân đã xác nhận bạn đến sân</h3>
          <p>{booking.facilityName} · {booking.courtName}<br />{dateLabel(booking.playDate)} · {timeLabel(booking.startTime)}–{timeLabel(booking.endTime)}</p>
          <p className="small mono">{booking.bookingCode}</p>
          <p>Vui lòng thanh toán <strong>{money(bookingAmounts(booking).due)}</strong> còn lại.</p>
          <button className="button primary" onClick={() => { setOpen(false); openPayment(booking); }}>Thanh toán phần còn lại</button>
        </article>)}
      </>}
    </Modal>}
  </>;
}
