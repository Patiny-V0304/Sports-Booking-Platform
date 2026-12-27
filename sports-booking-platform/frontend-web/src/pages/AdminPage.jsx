import { useState } from 'react';
import { Link, Navigate, NavLink, useParams } from 'react-router-dom';
import {
  LayoutDashboard, UsersRound, Building2, TicketPercent, Landmark, Wallet, ChartColumn,
  ArrowUpRight, ChevronRight, LogOut, RefreshCw, CalendarDays, BadgeCheck, ClipboardList, Coins
} from 'lucide-react';
import { api, isDemo, request } from '../api/client';
import { addDays, today, dateLabel, money } from '../api/domain';
import { summarize } from '../api/reports';
import { useApp } from '../context';
import { Brand, Loading, ErrorState, useLoad } from '../components/ui';
import Accounts from '../components/Accounts';
import FacilityApprovals from '../components/FacilityApprovals';
import BankReviewPanel from '../components/BankReviewPanel';
import WithdrawalQueue from '../components/WithdrawalQueue';
import { Reports } from '../components/Reports';
import Vouchers from '../components/Vouchers';
import VoucherForm from '../components/VoucherForm';

const sections = [
  ['', 'Tổng quan', LayoutDashboard],
  ['tai-khoan', 'Tài khoản', UsersRound],
  ['cum-san', 'Duyệt cụm sân', Building2],
  ['uu-dai', 'Ưu đãi toàn sàn', TicketPercent],
  ['doi-soat', 'Đối soát VietQR', Landmark],
  ['rut-tien', 'Duyệt rút tiền', Wallet],
  ['bao-cao', 'Báo cáo doanh thu', ChartColumn],
];
const url = key => '/admin' + (key ? '/'+key : '');

export default function AdminPage() {
  const {user, logout, refresh} = useApp();
  const tab = useParams()['*'] || '';
  const active = sections.find(([key]) => key === tab);
  const [voucher,setVoucher] = useState(false);
  if (!active) return <Navigate to="/admin" replace/>;
  return <div className="admin-desk desk">
    <aside className="admin-side">
      <div className="admin-brand"><Brand /><span>Quản trị</span></div>
      <nav aria-label="Quản trị hệ thống">
        {sections.map(([key,name,Icon],i) => <div key={key}>
          {i===0 && <small>ĐIỀU HÀNH</small>}{i===4 && <small>TÀI CHÍNH</small>}
          <NavLink end to={url(key)}><Icon size={18}/>{name}</NavLink>
        </div>)}
      </nav>
      <div className="admin-exit">
        <Link to="/">Về trang đặt sân <ArrowUpRight size={17}/></Link>
        <button onClick={logout}><LogOut size={17}/> Đăng xuất</button>
      </div>
    </aside>
    <div className="admin-body">
      <header className="admin-top">
        <span><BadgeCheck size={19}/> Quản trị hệ thống</span>
        <Link to="/tai-khoan" className="desk-person"><i>{user.fullName?.trim().charAt(0)}</i>{user.fullName}</Link>
        <button className="admin-mobile-exit" aria-label="Đăng xuất" onClick={logout}><LogOut size={18}/></button>
      </header>
      <div className="admin-content" key={tab}>
        <div className="desk-title">
          <div><span className="desk-eyebrow">SÂN NHÀ / QUẢN TRỊ</span>
            <h1>{tab ? active[1] : 'Tổng quan hệ thống'}</h1>
          </div>
          <button className="button secondary compact" onClick={refresh}><RefreshCw size={15}/> Làm mới</button>
        </div>
        {isDemo ? <p className="notice">Kết nối hệ thống thật để sử dụng chức năng quản trị.</p> : <>
          {!tab && <AdminOverview/>}
          {tab === 'tai-khoan' && <Accounts/>}
          {tab === 'cum-san' && <FacilityApprovals/>}
          {tab === 'doi-soat' && <BankReviewPanel/>}
          {tab === 'rut-tien' && <WithdrawalQueue/>}
          {tab === 'uu-dai' && <>
            <Vouchers onCreate={() => setVoucher(true)}/>
            {voucher && <VoucherForm onClose={() => setVoucher(false)}/>}
          </>}
          {tab === 'bao-cao' && <Reports admin/>}
        </>}
      </div>
    </div>
  </div>;
}

const queues = [
  ['cum-san','Hồ sơ cụm sân',Building2,() => request('/admin/facilities?status=PENDING_APPROVAL')],
  ['doi-soat','Giao dịch VietQR',Landmark,api.pendingBankTransfers],
  ['doi-soat','Hoàn tiền khách',Coins,api.bankRefunds],
  ['rut-tien','Rút tiền chủ sân',Wallet,api.pendingWithdrawals],
];

function PendingRow({item}) {
  const [key,name,Icon,load] = item;
  const {version} = useApp();
  const state = useLoad(load,[version],{pollInterval:30000});
  return <Link to={url(key)} className="desk-row">
    <i><Icon size={18}/></i><span>{name}</span>
    <b className={state.data?.length ? 'attention' : ''} title={state.error || state.refreshError}>
      {state.error || state.refreshError ? 'Lỗi tải' : state.data?.length ?? '…'}
    </b>
    <ChevronRight size={16}/>
  </Link>;
}

function AdminOverview() {
  const {version} = useApp();
  const end = today();
  const start = addDays(end,-6);
  const [metric,setMetric] = useState('bookings');
  const accounts = useLoad(() => request('/admin/users?page=0'),[version]);
  const report = useLoad(() => request('/admin/reports/bookings?from='+start+'&to='+end),[start,end,version]);
  const stats = summarize(report.data || [], start, end, 'day', true);
  const days = Array.from({length:7}, (_,i) => {
    const date = addDays(start,i);
    const item = stats.groups.find(g => g.key === date);
    return {date, value:item?.[metric] || 0};
  });
  const max = Math.max(1,...days.map(d => d.value));
  const value = v => metric === 'bookings' ? v : money(v);
  const compact = new Intl.NumberFormat('vi-VN',{notation:'compact',maximumFractionDigits:1});
  return <>
    <div className="desk-stats">
      {[
        ['tai-khoan', UsersRound, 'Tài khoản', accounts.data?.total, 'Toàn hệ thống'],
        ['bao-cao', ClipboardList, 'Đơn đặt sân', report.data && stats.count, 'Theo ngày chơi · 7 ngày'],
        ['bao-cao', Coins, 'Phí nền tảng', report.data && money(stats.fee), 'Đã quyết toán · 7 ngày'],
      ].map(([key,Icon,label,amount,note],idx) =>
        <Link className="desk-stat" to={url(key)} key={label}>
          <i><Icon size={21}/></i><span>{label}</span><ArrowUpRight size={17}/>
          <strong>{amount ?? ((idx ? report : accounts).error ? '—' : '…')}</strong><small>{note}</small>
        </Link>)}
    </div>
    {accounts.error && <ErrorState message={accounts.error} retry={accounts.reload}/>}
    <div className="admin-overview">
      <section className="panel">
        <div className="desk-section-title">
          <h2>Hoạt động 7 ngày</h2>
          <div className="desk-options">
            {['bookings','value'].map(m => <button key={m} aria-pressed={m===metric} onClick={() => setMetric(m)}>
              {m === 'bookings' ? 'Số đơn' : 'Phí'}
            </button>)}
          </div>
        </div>
        <small className="desk-period"><CalendarDays size={15}/>{metric === 'value' && 'VNĐ · '}{dateLabel(start)} – {dateLabel(end,{year:'numeric'})}</small>
        {report.loading ? <Loading/> : report.error ? <ErrorState message={report.error} retry={report.reload}/> :
          <div className="week-chart" aria-label={metric==='bookings' ? 'Đơn theo ngày chơi' : 'Phí nền tảng theo ngày chơi'}>
            {days.map(d => <div key={d.date} title={dateLabel(d.date)+' · '+value(d.value)}>
              <div><strong aria-label={String(value(d.value))}>{metric === 'bookings' ? d.value : compact.format(d.value)}</strong><i style={{height:(d.value/max*72)+'%'}}/></div>
              <small>{dateLabel(d.date)}</small>
            </div>)}
          </div>}
        <Link className="desk-more" to={url('bao-cao')}>Báo cáo chi tiết <ArrowUpRight size={16}/></Link>
      </section>
      <section className="panel">
        <div className="desk-section-title"><h2>Chờ xử lý</h2><small>30 giây / lần</small></div>
        {queues.map(item => <PendingRow key={item[1]} item={item}/>)}
      </section>
    </div>
  </>;
}
