import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { api, isDemo } from '../api/client';
import { money, createdAtMillis } from '../api/domain';
import { paymentState } from '../api/payment-state.js';
import { useApp } from '../context';
import { Modal } from './ui';

export function QrImage({ value, label = 'Mã QR' }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let active = true; setSrc('');
    if (value) QRCode.toDataURL(value, { width: 240, margin: 2 }).then(url => { if (active) setSrc(url); }).catch(() => {});
    return () => { active = false; };
  }, [value]);
  return src ? <img className="payment-qr" src={src} width="240" height="240" alt={label} /> : null;
}

export function PaymentModal({ booking, onClose }) {
  const { notify, refresh } = useApp();
  const [current, setCurrent] = useState(booking), [payment, setPayment] = useState(null);
  const [busy, setBusy] = useState(false), [checking, setChecking] = useState(true), [error, setError] = useState('');
  const [syncError, setSyncError] = useState('');
  const [now, setNow] = useState(Date.now());
  const purpose = useRef(booking.status === 'CHECKED_IN' ? 'BALANCE' : 'DEPOSIT').current;
  const balance = purpose === 'BALANCE';
  const state = paymentState(current, purpose, now);
  const seconds = Math.max(0, Math.ceil((createdAtMillis(current.depositDeadline) - now) / 1000)) || 0;
  const amount = payment?.amount ?? (balance ? Math.max(0, Number(current.remainingAmount) - Number(current.balancePaid || 0)) : current.depositAmount);
  const completed = useRef(false), mounted = useRef(false), inFlight = useRef(false);
  const callbacks = useRef({ refresh, notify, onClose }); callbacks.current = { refresh, notify, onClose };
  async function check() {
    if (inFlight.current || completed.current) return;
    inFlight.current = true;
    try {
      const [value, transfer] = await Promise.all([api.booking(booking.id), api.paymentStatus(booking.id, purpose)]);
      if (!mounted.current) return;
      setCurrent(value); setSyncError('');
      if (transfer) setPayment(transfer);
      if (paymentState(value, purpose) === 'PAID') {
        completed.current = true;
        callbacks.current.refresh(); callbacks.current.onClose();
        callbacks.current.notify(balance ? 'Đã xác nhận thanh toán đủ.' : 'Đã nhận cọc. Sân của bạn đã được đặt.');
      }
    } catch (e) { if (mounted.current) setSyncError(e.message); }
    finally { inFlight.current = false; if (mounted.current) setChecking(false); }
  }
  useEffect(() => {
    mounted.current = true; check();
    const clock = setInterval(() => setNow(Date.now()), 1000);
    const timer = setInterval(() => { if (document.visibilityState !== 'hidden') check(); }, 3000);
    const onFocus = () => check(); window.addEventListener('focus', onFocus);
    return () => { mounted.current = false; clearInterval(clock); clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [booking.id, purpose]);
  async function start() {
    if (busy || state !== 'READY') return;
    setBusy(true); setError('');
    try { const value = await api.createPayment(booking.id); if (mounted.current) setPayment(value); }
    catch (e) { if (mounted.current) setError(e.message); }
    finally { if (mounted.current) setBusy(false); }
  }
  async function simulate() {
    if (busy || state !== 'READY') return;
    setBusy(true); setError('');
    try { await api.pay(booking.id); await check(); }
    catch (e) { if (mounted.current) setError(e.message); }
    finally { if (mounted.current) setBusy(false); }
  }
  async function reportTransfer() {
    if (busy || !payment || state !== 'READY') return;
    setBusy(true); setError('');
    try {
      const value = await api.reportBankTransfer(payment.orderId);
      if (mounted.current) {
        setPayment(value);
        if (value.depositDeadline) setCurrent(previous => ({ ...previous, depositDeadline: value.depositDeadline }));
        refresh();
        notify('Đã báo chuyển khoản. Admin sẽ kiểm tra tiền vào trước khi xác nhận.');
      }
    } catch (e) { if (mounted.current) setError(e.message); }
    finally { if (mounted.current) setBusy(false); }
  }
  const showPayment = payment && state === 'READY';
  return <Modal title={payment?.status === 'REPORTED' ? 'Đang đối soát' : balance ? 'Thanh toán phần còn lại' : 'Đặt cọc 40.000đ giữ sân'} onClose={onClose}>
    <p>{current.facilityName} · {current.courtName} · {current.playDate} · {current.startTime.slice(0, 5)}</p>
    <small className="muted">Mã đơn: {current.bookingCode}</small>
    {!balance && <p className="payment-timer">{state === 'READY' ? `Còn ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} ${payment?.status === 'REPORTED' ? 'giữ sân chờ admin duyệt' : 'để cọc'}` : state === 'CLOSED' ? 'Đơn đã đóng hoặc hết thời gian cọc' : 'Đang kiểm tra trạng thái đặt sân'}</p>}
    <div className="receipt"><div><span>{payment?.status === 'REPORTED' ? 'Đã báo chuyển' : 'Cần thanh toán'}</span><strong>{money(amount)}</strong></div>
      {!balance && <div><span>Còn lại tại sân qua VietQR</span><span>{money(current.remainingAmount)}</span></div>}</div>
    {state === 'CLOSED' && <p className="notice" role="status">Đơn đã hủy hoặc hết hạn. Nếu đã chuyển tiền, liên hệ admin để đối soát và hoàn tiền. Xem kết quả trong lịch đặt.</p>}
    {state === 'WAITING' && !checking && <p className="notice">Đơn chưa sẵn sàng thanh toán. Vui lòng chờ chủ sân xác nhận hoặc check-in tại sân.</p>}
    {!payment && state === 'READY' && <button className="button primary full-width" disabled={busy || checking} onClick={start}>{busy ? 'Đang xử lý…' : isDemo ? 'Tiếp tục với giao dịch mẫu' : 'Hiển thị QR chuyển khoản'}</button>}
    {showPayment && (payment.paymentMode === 'VIETQR_MANUAL' ? <>
      {payment.simulation && <p className="notice">Môi trường đồ án: không cần chuyển tiền thật. Đăng nhập admin để duyệt giao dịch demo.</p>}
      {payment.status !== 'REPORTED' && <QrImage value={payment.qrCodeUrl} label="VietQR chuyển khoản đúng số tiền và nội dung" />}
      <div className="receipt"><div><span>Ngân hàng</span><strong>{payment.bankName}</strong></div><div><span>Số tài khoản</span><strong>{payment.accountNumber}</strong></div><div><span>Chủ tài khoản</span><strong>{payment.accountName}</strong></div><div><span>Nội dung chuyển khoản</span><strong>{payment.reference}</strong></div></div>
      {payment.status === 'REPORTED' ? <p className="notice" role="status">Đã báo chuyển khoản, chờ admin đối chiếu tiền vào. Bạn không cần chuyển thêm. Trang sẽ tự cập nhật khi được duyệt.</p> : <>
        {payment.status === 'REJECTED' && <p className="form-error">Admin chưa xác nhận: {payment.reviewNote}. Nếu đã chuyển tiền, yêu cầu kiểm tra lại; không chuyển thêm lần nữa.</p>}
        <p className="notice">Quét bằng ứng dụng ngân hàng và kiểm tra tên người nhận. Sau khi chuyển đúng số tiền và nội dung trên, bấm nút bên dưới để admin kiểm tra.</p>
        <button className="button primary full-width" disabled={busy} onClick={reportTransfer}>{busy ? 'Đang gửi…' : payment.status === 'REJECTED' ? 'Yêu cầu kiểm tra lại' : 'Tôi đã chuyển khoản'}</button>
      </>}
    </> : payment.paymentMode === 'SIMULATION' ? <><p className="notice">Chế độ mô phỏng, không phát sinh tiền thật.</p><button className="button primary full-width" disabled={busy} onClick={simulate}>Mô phỏng thanh toán</button></> : <>
      <p className="form-error">Phương thức thanh toán chưa được hỗ trợ. Vui lòng cập nhật trang hoặc liên hệ admin.</p>
    </>)}
    {error && <p className="form-error" role="alert">{error}</p>}
    {syncError && <p className="form-error" role="status">{syncError}</p>}
    <button className="button secondary full-width" style={{ marginTop: 12 }} disabled={checking} onClick={() => { setChecking(true); check(); }}>Kiểm tra kết quả thanh toán</button>
  </Modal>;
}
