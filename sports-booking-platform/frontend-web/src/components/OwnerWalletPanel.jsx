import { useState } from 'react';
import { api, isDemo } from '../api/client';
import { money } from '../api/domain';
import { useApp } from '../context';
import { useLoad, ErrorState, Loading } from './ui';

const labels = { PENDING: 'Chờ chuyển tiền', PAID: 'Đã chuyển tiền', REJECTED: 'Đã từ chối' };
export default function OwnerWalletPanel() {
  const { user, version, refresh, notify } = useApp();
  const [busy, setBusy] = useState(false), [reference, setReference] = useState({});
  const [withdrawalId, setWithdrawalId] = useState(() => crypto.randomUUID());
  const wallet = useLoad(() => user.role === 'ADMIN' || isDemo ? { available: 0, reserved: 0, pendingEarnings: 0, entries: [], withdrawals: [] } : api.ownerWallet(), [user.userId, version], { pollInterval: isDemo ? 0 : 10000 });
  const queue = useLoad(() => user.role === 'ADMIN' && !isDemo ? api.pendingWithdrawals() : [], [user.role, user.userId, version], { pollInterval: user.role === 'ADMIN' && !isDemo ? 10000 : 0 });
  async function withdraw(event) {
    event.preventDefault(); if (busy) return; const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form)); setBusy(true);
    try {
      await api.requestWithdrawal({ ...values, amount: Number(values.amount), requestId: withdrawalId });
      setWithdrawalId(crypto.randomUUID()); form.reset(); refresh(); notify('Đã gửi yêu cầu rút và giữ số tiền tương ứng.');
    } catch (e) { notify(e.message, true); } finally { setBusy(false); }
  }
  async function process(w, status) {
    if (busy) return;
    setBusy(true);
    try {
      await api.processWithdrawal(w.id, { status, transferReference: reference[w.id]?.trim() || null });
      refresh(); notify(status === 'PAID' ? 'Đã ghi nhận giao dịch chuyển tiền.' : 'Đã từ chối và trả lại số dư.');
    } catch (e) { notify(e.message, true); } finally { setBusy(false); }
  }
  return <>
    {user.role !== 'ADMIN' && <section className="panel">
      <h2>Số dư và rút tiền chủ sân</h2>
      <div className="booking-sync"><span>{wallet.refreshError || 'Số dư và yêu cầu rút được cập nhật từ hệ thống.'}</span><button type="button" className="text-button" onClick={() => { wallet.reload(); queue.reload(); }}>Cập nhật số dư</button></div>
      {isDemo && <p className="notice">Bản trải nghiệm không nhận hoặc chuyển tiền thật. Đăng nhập hệ thống thật để xem số dư.</p>}
      {wallet.loading ? <Loading /> : wallet.error ? <ErrorState message={wallet.error} retry={wallet.reload} /> : <>
        <div className="stat-grid"><div className="stat-card"><span>Có thể rút</span><strong>{money(wallet.data.available)}</strong></div><div className="stat-card"><span>Đang chờ rút</span><strong>{money(wallet.data.reserved)}</strong></div><div className="stat-card"><span>Chờ hoàn tất lượt chơi</span><strong>{money(wallet.data.pendingEarnings)}</strong></div></div>
        <p className="muted">Lượt chơi hoàn tất: chủ sân nhận 90%, admin 10%. Cọc mất do hủy muộn hoặc vắng mặt: mỗi bên nhận 20.000đ. Tiền thật do admin giữ và chuyển khi xử lý yêu cầu rút.</p>
        <form className="form-stack" onSubmit={withdraw}>
          <div className="form-row"><label>Số tiền rút<input name="amount" type="number" min="1000" max={Number(wallet.data.available)} step="1" required /></label><label>Ngân hàng<input name="bankName" maxLength={100} required /></label></div>
          <div className="form-row"><label>Số tài khoản<input name="accountNumber" inputMode="numeric" pattern="[0-9]{6,30}" required /></label><label>Tên chủ tài khoản<input name="accountName" maxLength={100} required /></label></div>
          <button className="button primary" disabled={busy || isDemo || Number(wallet.data.available) < 1000}>Yêu cầu rút tiền</button>
        </form>
        <h3>Lịch sử yêu cầu rút</h3>
        {!wallet.data.withdrawals.length && <p className="muted">Chưa có yêu cầu rút.</p>}
        {wallet.data.withdrawals.map(w => <div className="member-item" key={w.id}><div><strong>{money(w.amount)} · {labels[w.status]}</strong><small>{w.bankName} · {w.accountNumber} · {w.accountName}</small>{w.transferReference && <small>Mã chuyển tiền: {w.transferReference}</small>}</div></div>)}
        <h3>Lịch sử số dư</h3>
        {!wallet.data.entries.length && <p className="muted">Chưa có giao dịch số dư.</p>}
        {wallet.data.entries.map(e => <div className="member-item" key={e.id}><div><strong>{e.description}</strong><small>{e.createdAt?.replace('T', ' ')}</small></div><strong>{money(e.amount)}</strong></div>)}
      </>}
    </section>}
    {user.role === 'ADMIN' && <section className="panel"><h2>Yêu cầu rút tiền chờ admin xử lý</h2><p className="notice">Chuyển khoản thật đến tài khoản được yêu cầu, sau đó nhập mã giao dịch và xác nhận đã chuyển.</p>
      {queue.refreshError && <p className="form-error" role="status">{queue.refreshError}</p>}
      {queue.loading ? <Loading /> : queue.error ? <ErrorState message={queue.error} retry={queue.reload} /> : !queue.data.length ? <p>Không có yêu cầu chờ xử lý.</p> : queue.data.map(w => <form className="panel form-stack" key={w.id} onSubmit={e => { e.preventDefault(); process(w, 'PAID'); }}>
        <strong>{money(w.amount)} · {w.accountName}</strong><span>{w.bankName} · {w.accountNumber}</span>
        <label>Mã giao dịch chuyển tiền thực tế<input name="transferReference" required maxLength={100} value={reference[w.id] || ''} onChange={e => setReference({ ...reference, [w.id]: e.target.value })} /></label>
        <div className="inline-actions"><button className="button primary" disabled={busy}>Xác nhận đã chuyển tiền</button><button type="button" className="button secondary" disabled={busy} onClick={() => process(w, 'REJECTED')}>Từ chối và trả lại số dư</button></div>
      </form>)}
    </section>}
  </>;
}
