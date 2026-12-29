import { useState } from 'react';
import { api, isDemo } from '../api/client';
import { money } from '../api/domain';
import { useApp } from '../context';
import { useLoad, Modal, Loading, ErrorState } from './ui';

export default function BankReviewPanel() {
  const { version, refresh, notify } = useApp();
  const [query, setQuery] = useState('');
  const [code, setCode] = useState('');
  const queue = useLoad(() => isDemo ? [] : api.pendingBankTransfers(code), [version, code], { pollInterval: isDemo ? 0 : 10000 });
  const refunds = useLoad(() => isDemo ? [] : api.bankRefunds(), [version], { pollInterval: isDemo ? 0 : 10000 });
  const [selected, setSelected] = useState(null), [busy, setBusy] = useState(false), [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault(); const values = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true); setError('');
    try {
      if (selected.refund) await api.confirmBankRefund(selected.id, values.bankTransactionRef.trim());
      else await api.reviewBankTransfer(selected.id, { status: 'CONFIRMED', bankTransactionRef: values.bankTransactionRef.trim(), receivedAmount: Number(values.receivedAmount), note: values.note });
      refresh(); setSelected(null); notify(selected.refund ? 'Đã ghi nhận giao dịch hoàn tiền.' : 'Đã xác nhận tiền vào và cập nhật đơn.');
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  async function reject() {
    const note = document.getElementById('bank-review-note').value.trim();
    if (!note) { setError('Vui lòng ghi lý do chưa xác nhận tiền vào.'); return; }
    setBusy(true); setError('');
    try { await api.reviewBankTransfer(selected.orderId, { status: 'REJECTED', note }); refresh(); setSelected(null); notify('Đã gửi kết quả kiểm tra cho khách.'); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  return <>
    <section className="panel"><h2>Duyệt chuyển khoản VietQR</h2><p className="muted">Đối chiếu số tiền, nội dung và mã giao dịch trong tài khoản ngân hàng của admin trước khi xác nhận.</p>
      <form className="inline-actions" onSubmit={e => { e.preventDefault(); setCode(query.trim()); }}>
        <label>Tra cứu theo mã vé<input type="search" placeholder="BK-…" value={query} maxLength={60} onChange={e => setQuery(e.target.value)} /></label>
        <button className="button secondary compact">Tra cứu</button>
        {code && <button type="button" className="text-button" onClick={() => { setQuery(''); setCode(''); }}>Về danh sách chờ</button>}
      </form>
      <div className="booking-sync"><span>{queue.refreshError || 'Các yêu cầu mới tự cập nhật mỗi 10 giây.'}</span><button type="button" className="text-button" onClick={queue.reload}>Cập nhật</button></div>
      {queue.loading ? <Loading /> : queue.error ? <ErrorState message={queue.error} retry={queue.reload} /> : !queue.data.length ? <p>{code ? 'Không có giao dịch nào cho mã vé này.' : 'Chưa có khách báo chuyển khoản.'}</p> : queue.data.map(item => <div className="member-item" key={item.orderId}><div><strong>{item.bookingCode} · {item.purpose === 'DEPOSIT' ? 'Tiền cọc' : 'Phần còn lại'} · {money(item.amount)}</strong><small>{item.contactName} · {item.contactPhone}</small><small>Nội dung chuyển khoản {item.reference}</small>
        <small>{{PENDING:'Chưa báo chuyển', REPORTED:'Chờ đối soát', CONFIRMED:'Đã xác nhận tiền vào', REJECTED:'Chưa xác nhận'}[item.status]}</small>
        {item.status === 'REJECTED' && <small>{item.reviewNote}</small>}{item.status === 'REPORTED' && ['CANCELLED', 'EXPIRED', 'NO_SHOW'].includes(item.bookingStatus) && <small>Đơn đã đóng: tiền thực nhận sẽ được ghi nhận để hoàn, không đặt lại sân.</small>}</div>{item.status === 'REPORTED' && <button className="button primary compact" onClick={() => { setSelected({ ...item, id: item.orderId }); setError(''); }}>Kiểm tra và duyệt</button>}</div>)}
    </section>
    <section className="panel"><h2>Hoàn tiền cho khách</h2><p className="muted">Liên hệ khách để lấy tài khoản nhận hoàn. Sau khi chuyển khoản hoàn thực tế, nhập mã giao dịch để ghi nhận.</p>
      {refunds.refreshError && <p className="form-error">{refunds.refreshError}</p>}
      {refunds.loading ? <Loading /> : refunds.error ? <ErrorState message={refunds.error} retry={refunds.reload} /> : !refunds.data.length ? <p>Không có khoản hoàn đang chờ.</p> : refunds.data.map(item => <div className="member-item" key={item.id}><div><strong>{item.bookingCode} · {money(item.amount)}</strong><small>{item.contactName} · <a href={`tel:${item.contactPhone}`}>{item.contactPhone}</a></small></div><button className="button secondary compact" onClick={() => { setSelected({ ...item, refund: true }); setError(''); }}>Ghi nhận đã hoàn</button></div>)}
    </section>
    {selected && <Modal title={selected.refund ? 'Xác nhận đã hoàn tiền' : 'Đối soát chuyển khoản'} onClose={() => setSelected(null)}><form className="form-stack" onSubmit={submit}>
      <strong>{selected.bookingCode} · {money(selected.amount)}</strong>{selected.reference && <p>Nội dung cần khớp: <strong>{selected.reference}</strong></p>}
      {!selected.refund && <label>Số tiền thực nhận<input name="receivedAmount" type="number" min="1" step="1" defaultValue={selected.amount} required /></label>}
      <label>Mã giao dịch ngân hàng<input name="bankTransactionRef" pattern="[A-Za-z0-9_-]{3,100}" maxLength={100} required placeholder="Mã giao dịch trên sao kê" /></label>
      {!selected.refund && <label>Ghi chú / lý do chưa xác nhận<input id="bank-review-note" name="note" maxLength={250} /></label>}
      <label className="check-label"><input name="verifiedInBankApp" type="checkbox" required /> <span>Tôi đã đối chiếu giao dịch trong ứng dụng ngân hàng.</span></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button primary" disabled={busy}>{busy ? 'Đang xử lý…' : selected.refund ? 'Xác nhận đã hoàn tiền' : 'Xác nhận đã nhận đủ tiền'}</button>
      {!selected.refund && <button type="button" className="button secondary" disabled={busy} onClick={reject}>Chưa xác nhận nhận tiền</button>}
    </form></Modal>}
  </>;
}
