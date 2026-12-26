import { useState } from 'react';
import { useApp } from '../context';
import { request } from '../api/client';
import { SPORTS, money, today, addDays } from '../api/domain';
import { summarize } from '../api/reports';
import { useLoad, Loading, ErrorState } from './ui';
import './Operations.css';

export function Reports({facilityId, bookings, admin=false}) {
  const {version,refresh} = useApp();
  const [from,setFrom] = useState(() => today().slice(0,7)+'-01');
  const [to,setTo] = useState(today);
  const [group,setGroup] = useState('day');
  const valid = from && to && from <= to && to <= addDays(from,365);
  const resource = useLoad(() => valid ? request((admin ? '/admin/reports/bookings' :
    '/facilities/'+facilityId+'/courts/capacity')+'?'+new URLSearchParams({from,to})) : null,
    [facilityId, admin, from, to, version]);
  const stats = summarize((admin ? resource.data : bookings) || [],from,to,group,admin);
  const max = Math.max(1,...stats.groups.map(g => g.value));
  return <section className="panel ops">
    <div className="ops-title">
      <h2>{admin ? 'Doanh thu toàn hệ thống' : 'Hiệu quả khai thác sân'}</h2>
      <button className="text-button" onClick={refresh}>Cập nhật</button>
    </div>
    <div className="inline-actions">
      <label>Từ ngày<input type="date" value={from} onChange={e => setFrom(e.target.value)}/></label>
      <label>Đến ngày<input type="date" value={to} onChange={e => setTo(e.target.value)}/></label>
      <label>Phân nhóm<select value={group} onChange={e => setGroup(e.target.value)}>
        <option value="day">Theo ngày</option><option value="month">Theo tháng</option>
        <option value="sportType">Theo bộ môn</option>
        {admin && <option value="facilityName">Theo cụm sân</option>}
        <option value="courtName">Theo sân con</option>
      </select></label>
    </div>
    {!valid ? <p className="form-error">Chọn khoảng thời gian hợp lệ, tối đa 366 ngày.</p> :
      resource.loading ? <Loading/> : resource.error ? <ErrorState message={resource.error} retry={resource.reload}/> : <>
        <div className="stat-grid">
          <div className="stat-card"><span>Đơn theo ngày chơi</span><strong>{stats.count}</strong><small>{stats.completed} ca hoàn tất</small></div>
          <div className="stat-card"><span>Chủ sân nhận</span><strong>{money(stats.owner)}</strong><small>Đã trừ phí hệ thống</small></div>
          <div className="stat-card"><span>Phí nền tảng</span><strong>{money(stats.fee)}</strong><small>Tổng quyết toán {money(stats.owner+stats.fee)}</small></div>
        </div>
        {!admin && <p>{resource.data ? 'Tỷ lệ lấp đầy ' + (100*stats.used/resource.data).toFixed(1)+'% · '+stats.used+'/'+resource.data+' ca kinh doanh' : 'Chưa có ca kinh doanh trong kỳ.'}</p>}
        <h3>{admin ? 'Phí nền tảng' : 'Thực nhận của chủ sân'}</h3>
        <p className="muted">Tính theo ngày chơi, gồm tiền cọc bị giữ đã quyết toán. Số đơn bao gồm cả đơn hủy và hết hạn.</p>
        {!stats.count ? <p>Chưa có đơn trong kỳ.</p> : <div className="ops-scroll">
          {stats.groups.map(g => <div key={g.key} className="report-row">
            <span>{g.label || SPORTS[g.key] || g.key}<small> · {g.bookings} đơn</small></span>
            <meter min={0} max={max} value={g.value} aria-label={g.label || SPORTS[g.key] || g.key}/>
            <strong>{money(g.value)}</strong>
          </div>)}
        </div>}
      </>}
  </section>;
}

const roles = { PLAYER:'Người chơi', FACILITY_MANAGER:'Chủ sân', ADMIN:'Quản trị viên' };
export function Accounts() {
  const {notify} = useApp();
  const [q,setQ] = useState('');
  const [page,setPage] = useState(0);
  const [busy,setBusy] = useState(false);
  const list = useLoad(() => request('/admin/users?'+new URLSearchParams({q,page})),[q,page]);
  async function change(u) {
    const ban = u.status === 'ACTIVE';
    if (!window.confirm((ban ? 'Khóa và kết thúc tất cả phiên của ' : 'Mở khóa tài khoản của ')+u.fullName+'?')) return;
    setBusy(true);
    try {
      await request('/admin/users/'+u.id+'/status?status='+(ban ? 'BANNED' : 'ACTIVE'), {method:'PUT'});
      list.reload();
      notify(ban ? 'Đã khóa tài khoản.' : 'Đã mở khóa tài khoản.');
    } catch(e) { notify(e.message,true); }
    finally { setBusy(false); }
  }
  return <section className="panel ops">
    <div className="ops-title"><h2>Tài khoản {list.data && '· '+list.data.total}</h2>
      <form className="inline-actions" onSubmit={event => {
        event.preventDefault();
        setQ(new FormData(event.currentTarget).get('q').trim());
        setPage(0);
      }}>
        <input name="q" type="search" aria-label="Tìm tài khoản" maxLength={100} placeholder="Tên, email, điện thoại"/>
        <button className="button secondary compact">Tìm kiếm</button>
      </form>
    </div>
    {list.loading ? <Loading/> : list.error ? <ErrorState message={list.error} retry={list.reload}/> :
      !list.data?.items.length ? <p>Không có tài khoản phù hợp.</p> : <>
        <div className="ops-scroll">
          {list.data.items.map(u => <div key={u.id} className="member-item">
            <div><strong>{u.fullName} · {roles[u.role]}</strong><small>{u.email} · {u.phone}</small></div>
            <div className="inline-actions">{u.status === 'ACTIVE' ? 'Hoạt động' : 'Đã khóa'}
              {u.role !== 'ADMIN' && <button className="button secondary compact" disabled={busy} onClick={() => change(u)}>
                {u.status === 'ACTIVE' ? 'Khóa' : 'Mở khóa'}
              </button>}
            </div>
          </div>)}
        </div>
        {list.data.pages > 1 && <div className="ops-title">
          <button className="button secondary compact" disabled={!page} onClick={() => setPage(page-1)}>Trước</button>
          Trang {page+1}/{list.data.pages}
          <button className="button secondary compact" disabled={page+1>=list.data.pages} onClick={() => setPage(page+1)}>Sau</button>
        </div>}
      </>}
  </section>;
}
