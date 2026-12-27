import { useState } from 'react';
import { request } from '../api/client';
import { money, createdAtMillis } from '../api/domain';
import { useApp } from '../context';
import { useLoad, Loading, ErrorState } from './ui';

export default function Vouchers({ facilityId, onCreate }) {
  const { version, notify } = useApp();
  const [busy, setBusy] = useState(false);
  const codes = useLoad(() => request('/vouchers'+(facilityId ? '?facilityId='+facilityId : '')), [facilityId,version]);
  async function disable(v) {
    if (!window.confirm('Dừng mã '+v.code+' ngay? Mã sẽ không thể sử dụng lại.')) return;
    setBusy(true);
    try { await request('/vouchers/'+v.id+'/disable', { method:'PUT' }); codes.reload(); }
    catch (e) { notify(e.message,true); } finally { setBusy(false); }
  }
  return <section className="panel ops">
    <div className="ops-title"><h2>{facilityId ? 'Ưu đãi của sân' : 'Ưu đãi toàn sàn'}</h2>
      <button className="button secondary compact" onClick={onCreate}>Tạo mã ưu đãi</button></div>
    {codes.error ? <ErrorState message={codes.error} retry={codes.reload}/> : codes.loading ? <Loading/> :
      !codes.data.length ? <p className="muted">Chưa phát hành mã ưu đãi.</p> : codes.data.map(v =>
      <div className="member-item" key={v.id}>
        <div><strong>{v.code} · Giảm {v.issuerType === 'PLATFORM' ? Math.min(10,v.discountPercent) : v.discountPercent}% đến {money(v.maxDiscountAmount)}</strong>
        <small>{v.usedCount}/{v.usageLimit} lượt · Hạn {new Date(createdAtMillis(v.validTo)).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}</small></div>
        {createdAtMillis(v.validTo)<=Date.now() ? 'Đã kết thúc' : v.usedCount>=v.usageLimit ? 'Hết lượt' :
          <button className="text-button" disabled={busy} onClick={() => disable(v)}>Dừng mã</button>}
      </div>)}
  </section>;
}
