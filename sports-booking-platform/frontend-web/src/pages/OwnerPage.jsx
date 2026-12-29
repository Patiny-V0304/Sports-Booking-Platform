import { useState } from 'react';
import { Link, NavLink, Navigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowRight, Building2, CalendarDays, ChartColumn, ChevronRight, ClipboardList, Clock3,
  LayoutDashboard, LogOut, MapPin, Pencil, Plus, QrCode, TicketPercent, Wallet, UsersRound
} from 'lucide-react';
import { api, isAndroid, isDemo } from '../api/client';
import { demoFacilities, demoUser } from '../api/demo';
import { bookingStatus, dateLabel, timeLabel, today, ticketLabel, STATUS } from '../api/domain';
import { venueUrl } from '../api/venue-url';
import { useApp } from '../context';
import { Brand, useLoad, Loading, ErrorState, EmptyState } from '../components/ui';
import BookingLedger from '../components/BookingLedger';
import { CalendarPanel } from '../components/CalendarPanel';
import { Reports } from '../components/Reports';
import OwnerWalletPanel from '../components/OwnerWalletPanel';
import FacilityForm from '../components/FacilityForm';
import Vouchers from '../components/Vouchers';
import VoucherForm from '../components/VoucherForm';

const tabs = [
  ['', 'Tổng quan', LayoutDashboard],
  ['dat-san', 'Vé đặt sân', ClipboardList],
  ['lich-san', 'Lịch và giá', CalendarDays],
  ['uu-dai', 'Ưu đãi', TicketPercent],
  ['doanh-thu', 'Doanh thu', ChartColumn],
  ['vi', 'Ví chủ sân', Wallet],
];
const facilityStatus = {ACTIVE:'Đang hoạt động',PENDING_APPROVAL:'Chờ phê duyệt',REJECTED:'Hồ sơ bị từ chối'};
const base = tab => '/chu-san'+(tab ? '/'+tab : '');

export default function OwnerPage() {
  const {user,version,logout,login} = useApp();
  const tab = useParams()['*'] || '';
  const [query,setQuery] = useSearchParams();
  const [dialog,setDialog] = useState(null);
  const facilities = useLoad(() => isDemo ? demoFacilities.map(f => ({...f,status:'ACTIVE'})) : api.ownerFacilities(),
    [user.userId,version]);
  const all = facilities.data || [];
  const current = all.find(f => f.id === query.get('san')) || all.find(f => f.status === 'ACTIVE') || all[0];
  const facilityId = current?.id;
  const active = current?.status === 'ACTIVE';
  const needsBookings = !!facilityId && ['', 'dat-san','doanh-thu'].includes(tab);
  const bookings = useLoad(() => !needsBookings ? [] : isDemo ?
    api.bookings().then(list => list.filter(b => b.facilityId === facilityId)) : api.ownerBookings(facilityId),
    [needsBookings,facilityId,version],{pollInterval:needsBookings ? 10000 : 0});
  const rows = (bookings.data || []).filter(b => b.facilityId === facilityId).map(b => ({...b,status:bookingStatus(b)}));
  const url = (key,status,day) => {
    const params = new URLSearchParams();
    if (facilityId) params.set('san',facilityId);
    if (day) params.set('ngay',day);
    if (status) params.set('trang-thai',status);
    return base(key)+(params.size ? '?'+params : '');
  };
  const status = Object.hasOwn(STATUS,query.get('trang-thai')) ? query.get('trang-thai') : '';
  const open = (type,court) => setDialog({type,court,facility:current});
  if (!tabs.some(([key]) => key === tab)) return <Navigate to="/chu-san" replace/>;
  return <div className="desk owner-desk">
    <header className="owner-top"><div className="owner-width">
      <Brand/><span className="owner-label">Chủ sân</span>
      <Link className="desk-person" to="/tai-khoan"><i>{user.fullName?.trim().charAt(0)}</i>{user.fullName}</Link>
      <button className="text-button" aria-label="Đăng xuất" onClick={logout}><LogOut size={18}/></button>
    </div></header>
    <div className="owner-width owner-main">
      <section className="owner-hero">
        <svg aria-hidden="true" viewBox="0 0 460 240" className="court-art" fill="none">
          <g transform="rotate(-21 230 120)" stroke="currentColor" strokeWidth="2">
            <rect x="20" y="18" width="420" height="204" rx="3"/>
            <path d="M20 36H440M20 204H440M46 18V222M414 18V222M168 18V222M292 18V222M20 120H168M292 120H440"/>
            <path d="M230 5V235" strokeWidth="5"/>
          </g>
        </svg>
        <div className="owner-identity">
          <span className="desk-eyebrow">ĐIỀU HÀNH CỤM SÂN</span>
          <h1>{current?.name || (facilities.loading ? 'Đang tải cụm sân…' : 'Khu vực chủ sân')}</h1>
          {current && <p><MapPin size={16}/> {current.address || facilityStatus[current.status]}</p>}
        </div>
        <div className="owner-primary">
          <Link className="button volt" to="/check-in"><QrCode size={19}/> Check-in khách</Link>
          {!isDemo && <button className="owner-add" onClick={() => open('facility')}><Plus size={17}/> Đăng ký cụm sân</button>}
        </div>
      </section>
      <nav className="owner-nav" aria-label="Điều hành sân">
        {tabs.filter(([key]) => !isAndroid || !isDemo || ['', 'dat-san', 'doanh-thu'].includes(key)).map(([key,title,Icon]) => <NavLink end key={key} to={url(key)}><Icon size={17}/>{title}</NavLink>)}
      </nav>

      {isAndroid && isDemo && <Link className="button secondary full-width" to="/lich-dat" onClick={() => login(demoUser)}>
        <CalendarDays size={17}/> Về vé của người chơi mẫu
      </Link>}
      {isDemo && <p className="notice">Chế độ trải nghiệm sử dụng vé mẫu. Kết nối hệ thống thật để quản lý sân, ưu đãi và quyết toán.</p>}
      {tab === 'vi' ? <OwnerWalletPanel/> : facilities.loading ? <Loading/> : facilities.error ?
        <ErrorState message={facilities.error} retry={facilities.reload}/> : !current ?
        <EmptyState icon={Building2} title="Chưa có cụm sân" description="Đăng ký cụm sân đầu tiên để bắt đầu nhận lịch đặt."/> : <>
        <div className="facility-picker ops">
          <label><Building2 size={18}/> Cụm sân
            <select disabled={!!dialog} value={facilityId} onChange={e => setQuery({san:e.target.value})}>
              {all.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </label>
          <small className={active ? 'facility-live' : ''}>{facilityStatus[current.status] || current.status}</small>
          <div className="inline-actions">
            {active && <Link className="text-button" to={venueUrl(facilityId)}>Xem trang sân <ArrowRight size={15}/></Link>}
            {!isDemo && <button className="button secondary compact" onClick={() => open('edit')}><Pencil size={15}/> Sửa thông tin</button>}
          </div>
        </div>
        {!active && <p className="notice">{current.status === 'REJECTED' ? 'Cập nhật thông tin và gửi lại hồ sơ để được duyệt.' : 'Sau khi hồ sơ được duyệt, bạn có thể mở lịch và nhận khách.'}</p>}
        {needsBookings && bookings.loading ? <Loading/> : needsBookings && bookings.error ?
          <ErrorState message={bookings.error} retry={bookings.reload}/> : <>
          {!tab && <OwnerOverview rows={rows} url={url} error={bookings.refreshError}/>}
          {tab === 'dat-san' && <BookingLedger key={facilityId+query.toString()} initialStatus={status} initialDay={query.get('ngay') || ''} bookings={bookings} rows={rows}/>}
          {tab === 'doanh-thu' && (isDemo ? <OwnerOverview rows={rows} url={url}/> : <Reports key={facilityId} bookings={rows} facilityId={facilityId}/>)}
        </>}
        {tab === 'lich-san' && active && !isDemo && <>
          <div className="desk-section-title">
            <h2>Quản lý sân con</h2>
            <button className="button primary compact" onClick={() => open('court')}><Plus size={16}/> Thêm sân con</button>
          </div>
          <CalendarPanel key={facilityId} facilityId={facilityId} onExtend={court => open('extend',court)}/>
        </>}
        {tab === 'uu-dai' && !isDemo && active && <Vouchers key={facilityId} facilityId={facilityId} onCreate={() => open('voucher')}/>}
      </>}
      {dialog && (dialog.type === 'voucher' ?
        <VoucherForm facilityId={dialog.facility.id} onClose={() => setDialog(null)}/> :
        <FacilityForm type={dialog.type} court={dialog.court} current={dialog.facility}
          facilityId={dialog.facility?.id} onClose={() => setDialog(null)}/>)}
    </div>
  </div>;
}

function OwnerOverview({rows,url,error}) {
  const day = today();
  const daily = rows.filter(b => b.playDate === day && ['BOOKED','CHECKED_IN','COMPLETED','NO_SHOW'].includes(b.status))
    .sort((a,b) => a.startTime.localeCompare(b.startTime));
  const count = state => rows.filter(b => b.status === state).length;
  const requests = rows.filter(b => b.status === 'REQUESTED').slice(0,4);
  return <>
    {error && <p role="alert" className="form-error">{error}</p>}
    <div className="desk-stats">
      {[
        ['REQUESTED',Clock3,'Chờ xác nhận',count('REQUESTED'),'Tất cả ngày chơi'],
        ['PENDING',ClipboardList,'Chờ cọc hoặc đối soát',count('PENDING'),'Đã giữ chỗ cho khách'],
        ['',CalendarDays,'Lịch hôm nay',daily.length, dateLabel(day,{weekday:'long',year:'numeric'})],
        ['CHECKED_IN',UsersRound,'Đã check-in',count('CHECKED_IN'),'Chưa hoàn tất ca'],
      ].map(([key,Icon,label,number,detail]) =>
        <Link key={key} className="desk-stat" to={url('dat-san',key,key ? null : day)}>
          <i><Icon size={20}/></i><span>{label}</span><ChevronRight size={17}/><strong>{number}</strong><small>{detail}</small>
        </Link>)}
    </div>
    <div className="owner-overview">
      <section className="panel">
        <div className="desk-section-title"><h2>Lịch chơi hôm nay</h2><small>{dateLabel(day,{year:'numeric'})}</small></div>
        {daily.length ? daily.map(b => <div className="desk-row" key={b.id}>
          <strong>{timeLabel(b.startTime)} – {timeLabel(b.endTime)}</strong>
          <span>{b.courtName}<small>{b.contactName || b.bookingCode}</small></span>
          <b className={'status-badge status-'+b.status.toLowerCase()}>{ticketLabel(b)}</b>
        </div>) : <div className="desk-empty"><CalendarDays size={26}/>Chưa có ca đã đặt hôm nay.</div>}
        <Link className="desk-more" to={url('lich-san')}>Quản lý lịch và giá <ArrowRight size={16}/></Link>
      </section>
      <section className="panel">
        <div className="desk-section-title"><h2>Yêu cầu mới</h2><small>Chờ gọi khách</small></div>
        {requests.length ? requests.map(b => <Link key={b.id} className="desk-row" to={url('dat-san','REQUESTED')}>
          <i><Clock3 size={17}/></i>
          <span>{b.contactName || b.bookingCode}<small>{b.courtName} · {dateLabel(b.playDate)} · {timeLabel(b.startTime)}</small></span>
          <ChevronRight size={16}/>
        </Link>) : <div className="desk-empty"><ClipboardList size={26}/>Không có yêu cầu đang chờ.</div>}
        <Link className="desk-more" to={url('dat-san')}>Xem tất cả vé <ArrowRight size={16}/></Link>
      </section>
    </div>
  </>;
}
