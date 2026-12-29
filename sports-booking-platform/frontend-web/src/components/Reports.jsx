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
