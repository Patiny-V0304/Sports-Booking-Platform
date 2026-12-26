import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { alertsFor } from '../api/alerts.js';
import { Bell } from 'lucide-react';
import { api, isDemo } from '../api/client';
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
  const teams = useLoad(() => isDemo ? [] : api.myLobbies(),[user.userId,version],{pollInterval:isDemo ? 0 : 20000});
  const key = 'sannha-alerts-'+user.userId;
  const [read,setRead] = useState(() => {
    try { return new Set(JSON.parse(sessionStorage.getItem(key) || '[]')); }
    catch { return new Set(); }
  });
  const alerts = alertsFor(resource.data || [],teams.data || [],user.userId);
  const unread = alerts.filter(a => !read.has(a.id)).length;
  function markRead() {
    const next = new Set(alerts.map(a => a.id));
    setRead(next);
    try { sessionStorage.setItem(key,JSON.stringify([...next])); } catch { /* Private browsing */ }
  }
  const reminders = balanceReminders(resource.data || []);
  useEffect(() => {
    const fresh = reminders.filter(b => !seen.current.has(b.id));
    reminders.forEach(b => seen.current.add(b.id));
    if (fresh.length) notify(`Chủ sân đã xác nhận bạn đến sân. Vui lòng thanh toán phần còn lại cho ${fresh.length} vé trong Thông báo.`);
  }, [resource.data]);
  const count = unread+reminders.length;
  return <>
    <button type="button" className="header-subtle-btn payment-reminder-button" aria-label={"Thông báo · "+count+" mục cần xem"} onClick={() => setOpen(true)}>
      <Bell size={19} />{count > 0 && <span className="payment-reminder-count">{count}</span>}
    </button>
    {open && <Modal title="Thông báo" onClose={() => setOpen(false)}>
      <p className="muted">Vé cập nhật mỗi 10 giây, kèo mỗi 20 giây. Nhắc thanh toán được giữ đến khi xác minh.</p>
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
      {teams.error && <ErrorState message={teams.error} retry={teams.reload}/>}
      {teams.refreshError && <p className="form-error">{teams.refreshError}</p>}
      {unread > 0 && <button className="text-button" onClick={markRead}>Đánh dấu đã đọc ({unread})</button>}
      {alerts.map(({id,item,title,link}) => <article className="payment-reminder" key={id}>
        <h3>{!read.has(id) && '● '}{title}</h3>
        <p>{item.facilityName} · {dateLabel(item.playDate)} · {timeLabel(item.startTime)}</p>
        <Link className="text-button" to={link} onClick={() => setOpen(false)}>{link === '/lich-dat' ? 'Xem lịch đặt' : 'Xem kèo của tôi'}</Link>
      </article>)}
    </Modal>}
  </>;
}
