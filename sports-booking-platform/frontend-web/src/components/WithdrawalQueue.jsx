import { useState } from 'react';
import { api, isDemo } from '../api/client';
import { money } from '../api/domain';
import { useApp } from '../context';
import { useLoad, ErrorState, Loading } from './ui';

export default function WithdrawalQueue() {
  const { version, refresh, notify } = useApp();
  const [busy, setBusy] = useState(false), [reference, setReference] = useState({});
  const queue = useLoad(() => isDemo ? [] : api.pendingWithdrawals(), [version], {pollInterval:isDemo ? 0 : 10000});
  async function process(w, status) {
    if (busy) return;
    setBusy(true);
    try {
      await api.processWithdrawal(w.id, { status, transferReference: reference[w.id]?.trim() || null });
      refresh(); notify(status === 'PAID' ? 'Đã ghi nhận giao dịch chuyển tiền.' : 'Đã từ chối và trả lại số dư.');
    } catch (e) { notify(e.message, true); } finally { setBusy(false); }
  }
  return <section className="panel"><h2>Yêu cầu rút tiền đang chờ</h2><p className="notice">Chuyển khoản thật đến tài khoản được yêu cầu, sau đó nhập mã giao dịch và xác nhận đã chuyển.</p>
      {queue.refreshError && <p className="form-error" role="status">{queue.refreshError}</p>}
      {queue.loading ? <Loading /> : queue.error ? <ErrorState message={queue.error} retry={queue.reload} /> : !queue.data.length ? <p>Không có yêu cầu chờ xử lý.</p> : queue.data.map(w => <form className="panel form-stack" key={w.id} onSubmit={e => { e.preventDefault(); process(w, 'PAID'); }}>
        <strong>{money(w.amount)} · {w.accountName}</strong><span>{w.bankName} · {w.accountNumber}</span>
        <label>Mã giao dịch chuyển tiền thực tế<input name="transferReference" required maxLength={100} value={reference[w.id] || ''} onChange={e => setReference({ ...reference, [w.id]: e.target.value })} /></label>
        <div className="inline-actions"><button className="button primary" disabled={busy}>Xác nhận đã chuyển tiền</button><button type="button" className="button secondary" disabled={busy} onClick={() => process(w, 'REJECTED')}>Từ chối và trả lại số dư</button></div>
      </form>)}
    </section>;
}
