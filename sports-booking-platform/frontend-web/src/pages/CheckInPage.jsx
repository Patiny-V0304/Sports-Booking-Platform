import { useEffect, useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { api } from '../api/client';
import { checkInToken } from '../api/check-in.js';
import { bookingAmounts } from '../api/payment-state.js';
import { dateLabel, money, timeLabel } from '../api/domain';
import { useApp } from '../context';
import { useLoad, Loading, ErrorState, EmptyState } from '../components/ui';

export default function CheckInPage() {
  const { search, hash } = useLocation();
  const navigate = useNavigate();
  const { user, openAuth } = useApp();
  const [token, setToken] = useState('');
  useEffect(() => {
    if (!hash && !search) return;
    try { setToken(checkInToken('/check-in' + search + hash)); }
    catch { setToken(''); }
    navigate('/check-in', { replace: true });
  }, [hash, search, navigate]);
  const allowed = ['FACILITY_MANAGER', 'ADMIN'].includes(user?.role);
  return <div className="container page-body checkin-page">
    <span className="section-kicker">ĐÓN KHÁCH TẠI SÂN</span>
    <h1>Xác nhận check-in</h1>
    <p>Quét QR trên vé bằng camera điện thoại để mở trang này. Check-in mở từ 30 phút trước giờ chơi đến trước phút thứ 15 của ca.</p>
    {!user ? <EmptyState title="Đăng nhập tài khoản chủ sân" description="Đăng nhập để kiểm tra vé và xác nhận khách đã đến sân. Mã vé được giữ trong trang này sau đăng nhập.">
      <button className="button primary" onClick={openAuth}>Đăng nhập</button>
    </EmptyState> : !allowed ? <EmptyState title="Tài khoản không có quyền check-in" description="Vui lòng sử dụng tài khoản chủ sân quản lý cụm sân trên vé.">
      <Link className="button secondary" to="/tai-khoan">Đổi tài khoản</Link>
    </EmptyState> : token ? <CheckInConfirmation key={`${user.userId}:${token}`} token={token} /> : <CheckInEntry onTicket={setToken} />}
  </div>;
}

function CheckInEntry({ onTicket }) {
  const [error, setError] = useState('');
  function submit(event) {
    event.preventDefault();
    try { onTicket(checkInToken(new FormData(event.currentTarget).get('ticket'))); }
    catch (e) { setError(e.message); }
  }
  return <form className="form-stack" onSubmit={submit}>
    <label>Mã check-in hoặc đường dẫn QR<input name="ticket" required maxLength={2048} autoComplete="off" placeholder="Dán mã hoặc đường dẫn từ vé khách" /></label>
    {error && <p className="form-error" role="alert">{error}</p>}
    <button className="button primary">Kiểm tra vé</button>
  </form>;
}

function CheckInConfirmation({ token }) {
  const { refresh, notify } = useApp();
  const resource = useLoad(() => api.checkInPreview(checkInToken(token)), [token]);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  async function submit(event) {
    event.preventDefault();
    if (!confirmed || busy) return;
    setBusy(true); setError('');
    try {
      const booking = await api.checkIn(checkInToken(token));
      setResult(booking); refresh();
      notify('Đã xác nhận khách đến sân. Host có thể thanh toán phần còn lại.');
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  if (resource.loading) return <Loading />;
  if (resource.error) return <ErrorState message={resource.error} retry={resource.reload} />;
  const booking = result || resource.data;
  if (!booking) return null;
  const done = booking.status === 'CHECKED_IN';
  const due = bookingAmounts(booking).due;
  return <div className="checkin-ticket">
    <h2>{booking.facilityName} · {booking.courtName}</h2>
    <p>{dateLabel(booking.playDate)} · {timeLabel(booking.startTime)}–{timeLabel(booking.endTime)}</p>
    <div className="receipt">
      <div><span>Mã vé</span><strong>{booking.bookingCode}</strong></div>
      <div><span>Host / Người đặt sân</span><strong>{booking.contactName}</strong></div>
      <div><span>Liên hệ</span><strong>{booking.contactPhone}</strong></div>
      <div><span>Đã thanh toán</span><strong>{money(bookingAmounts(booking).paid)}</strong></div>
      <div><span>Còn phải thanh toán</span><strong>{money(due)}</strong></div>
    </div>
    {done ? <div role="status">
      <p className="notice">Đã xác nhận khách đến sân. {due > 0 ? `Host nhận thông báo trong hệ thống để thanh toán ${money(due)} còn lại.` : 'Vé đã thanh toán đủ.'}</p>
      <div className="modal-actions"><Link className="button secondary" to="/quan-ly">Về quản lý sân</Link>
      <Link className="button primary" to="/check-in">Kiểm tra vé tiếp theo</Link></div>
    </div> : <form className="form-stack" onSubmit={submit}>
      <p className="notice">Sau xác nhận, hệ thống gửi thông báo cho host thanh toán phần tiền còn lại.</p>
      <label className="check-label"><input type="checkbox" required checked={confirmed} onChange={e => setConfirmed(e.target.checked)} /><span>Tôi đã kiểm tra vé và xác nhận khách đã đến đúng sân.</span></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button primary" disabled={!confirmed || busy}>{busy ? 'Đang xác nhận…' : 'Xác nhận khách đã đến sân'}</button>
    </form>}
  </div>;
}
