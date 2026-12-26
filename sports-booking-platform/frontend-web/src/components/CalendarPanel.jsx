import { useState } from 'react';
import { request, api } from '../api/client';
import { today, dateLabel, addDays, timeLabel, money, createdAtMillis } from '../api/domain';
import { useApp } from '../context';
import { useLoad, Modal, Loading, ErrorState } from './ui';
import './Operations.css';

export function CalendarPanel({ facilityId, onExtend }) {
  const { notify, refresh } = useApp();
  const [period, setPeriod] = useState(false);
  const [chosen, setChosen] = useState('');
  const [day, setDay] = useState(today);
  const [edit, setEdit] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const base = '/facilities/' + facilityId + '/courts';
  const courts = useLoad(() => request(base), [base]);
  const court = courts.data?.find(c => c.id === chosen) || courts.data?.[0];
  const week = Array.from({ length: 7 }, (_, i) => addDays(day, i));
  const cal = useLoad(() => Promise.all(week.map(date => api.slots(facilityId, date))), [facilityId, day]);
  const rows = cal.data?.map(rows => rows.filter(s => s.courtId === court?.id)) || [];
  const all = rows.flat();
  const hours = [...new Set(all.map(s => s.startTime))].sort();
  const bookable = all.filter(s => s.status !== 'MAINTENANCE' && s.status !== 'UNAVAILABLE');
  const booked = bookable.filter(s => s.status === 'BOOKED').length;
  async function save(e) {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.currentTarget));
    const rate = !!edit.slotId;
    setBusy(true);
    try {
      await request(base + '/' + court.id + (rate ? '/slots/' + edit.slotId : ''), {
        method:'PUT', body: JSON.stringify(rate ? { price: Number(v.price), maintenance:v.maintenance === 'on' } : { name:v.name.trim() })
      });
      setEdit(null); cal.reload(); courts.reload(); refresh(); notify('Đã lưu thay đổi.');
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  async function applyMaintenance(e) {
    e.preventDefault();
    const {from, to, mode} = Object.fromEntries(new FormData(e.currentTarget));
    if (from > to) return setError('Ngày kết thúc phải từ ngày bắt đầu.');
    const maintenance = mode === 'stop';
    const action = maintenance ? 'Chuyển sang bảo trì' : 'Mở lại';
    if (!window.confirm(action+' tất cả ca phù hợp của '+court.courtName+' từ '+dateLabel(from)+' đến '+dateLabel(to)+'?')) return;
    setError('');
    setBusy(true);
    try {
      const count = await request(base+'/'+court.id+'/maintenance', {
        method:'PUT', body:JSON.stringify({from,to,maintenance})
      });
      setPeriod(false);
      if (count) { setDay(from); cal.reload(); refresh(); }
      notify(count ? 'Đã cập nhật '+count+' ca của '+court.courtName+'.' : 'Không có ca phù hợp cần thay đổi.');
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  function open(item) { setError(''); setEdit(item); }
  const labels = { MAINTENANCE:'Bảo trì', BOOKED:'Đã đặt', LOCKED:'Giữ chỗ', UNAVAILABLE:'Đã qua' };
  return <section className="panel ops">
    <div className="ops-title"><h2>Lịch và bảng giá</h2>
      {court && <div className="inline-actions">
        <button className="button secondary compact" onClick={() => open(court)}>Đổi tên sân</button>
        <button className="button secondary compact" onClick={() => {setError(''); setPeriod(true);}}>Bảo trì theo ngày</button>
        <button className="button primary compact" onClick={() => onExtend(court)}>Thêm lịch</button>
      </div>}
    </div>
    {courts.error ? <ErrorState message={courts.error} retry={courts.reload}/> : courts.loading ? <Loading/> :
      !court ? <p>Chọn “Mở sân con & khung giờ” để tạo lịch đầu tiên.</p> : <>
        <div className="ops-title">
          <label>Sân con<select value={court.id} onChange={e => setChosen(e.target.value)}>
            {courts.data.map(c => <option key={c.id} value={c.id}>{c.courtName}</option>)}
          </select></label>
          <div className="inline-actions">
            <button className="text-button" onClick={() => setDay(addDays(day,-7))}>← Tuần trước</button>
            <input aria-label="Ngày đầu tuần" type="date" value={day} onChange={e => e.target.value && setDay(e.target.value)}/>
            <button className="text-button" onClick={() => setDay(addDays(day,7))}>Tuần sau →</button>
          </div>
        </div>
        {cal.error ? <ErrorState message={cal.error} retry={cal.reload}/> : cal.loading ? <Loading/> : <>
          <p className="muted">{bookable.length ? booked + '/' + bookable.length + ' ca đã đặt trong các ca còn theo dõi. ' : ''}Chọn ca trống để đổi giá hoặc bảo trì.</p>
          {hours.length ? <div className="ops-scroll"><table className="week-grid">
            <thead><tr><th>Bắt đầu</th>{week.map(d => <th key={d}>{dateLabel(d, {weekday:'short'})}</th>)}</tr></thead>
            <tbody>{hours.map(h => <tr key={h}><th>{timeLabel(h)}</th>{week.map((d,i) => {
              const s = rows[i]?.find(s => s.startTime === h);
              const editable = s && ['AVAILABLE','MAINTENANCE'].includes(s.status) && createdAtMillis(d+'T'+h)>Date.now();
              return <td key={d}>{s ? <button disabled={!editable} data-state={s.status} onClick={() => open(s)}
                title={timeLabel(h)+' – '+timeLabel(s.endTime)}>{labels[s.status] || money(s.price)}</button> : '—'}</td>;
            })}</tr>)}</tbody>
          </table></div> : <p>Tuần này chưa có ca. Chọn Thêm lịch để mở sân.</p>}
        </>}
      </>}
    {period && court && <Modal title={'Lịch bảo trì · '+court.courtName} onClose={() => setPeriod(false)}>
      <form className="form-stack" onSubmit={applyMaintenance}>
        <label>Thao tác<select name="mode">
          <option value="stop">Tạm khóa các ca trống</option>
          <option value="open">Mở lại các ca đang bảo trì</option>
        </select></label>
        <div className="form-row">
          <label>Từ ngày<input type="date" name="from" min={today()} defaultValue={day < today() ? today() : day} required/></label>
          <label>Đến hết ngày<input type="date" name="to" min={today()} defaultValue={day < today() ? today() : day} required/></label>
        </div>
        <p className="notice">Áp dụng cho các ca đã tạo và chưa bắt đầu. Nếu có ca đang giữ chỗ hoặc đã đặt, hệ thống sẽ dừng việc tạm khóa cả đợt. Mở lại sẽ giữ nguyên giá từng ca.</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button primary" disabled={busy}>Áp dụng cho sân này</button>
      </form>
    </Modal>}
    {edit && <Modal title={edit.slotId ? dateLabel(edit.playDate)+' · '+timeLabel(edit.startTime)+' – '+timeLabel(edit.endTime) : 'Đổi tên sân'} onClose={() => setEdit(null)}>
      <form className="form-stack" onSubmit={save}>
        {edit.slotId ? <>
          <label>Giá ca (đ)<input name="price" type="number" required min="40000" defaultValue={edit.price}/></label>
          <label className="check-label"><input type="checkbox" name="maintenance" defaultChecked={edit.status === 'MAINTENANCE'}/> Tạm khóa ca để bảo trì</label>
          <p className="muted">Khi giá thay đổi, khách có yêu cầu chưa được xác nhận cần gửi lại yêu cầu.</p>
        </> : <label>Tên sân con<input required name="name" maxLength={50} defaultValue={edit.courtName}/></label>}
        {error && <p role="alert" className="form-error">{error}</p>}
        <button disabled={busy} className="button primary">Lưu thay đổi</button>
      </form>
    </Modal>}
  </section>;
}

export function Vouchers({ facilityId, onCreate }) {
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
