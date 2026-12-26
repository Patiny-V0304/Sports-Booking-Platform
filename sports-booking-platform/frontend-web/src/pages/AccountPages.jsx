import { Reports, Accounts } from '../components/Reports';
import { buildCalendar } from '../api/calendar';
import { CalendarPanel, Vouchers } from '../components/CalendarPanel';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  UserRound,
  ShieldCheck,
  CalendarDays,
  Building2,
  Plus,
  LogOut,
  LoaderCircle,
  Banknote,
  TicketPercent,
  Check,
  ChevronRight,
  QrCode,
} from 'lucide-react';
import OwnerWalletPanel from '../components/OwnerWalletPanel';
import BankReviewPanel from '../components/BankReviewPanel';
import OwnerBookingAction from '../components/OwnerBookingAction';
import { bookingAmounts, ownerActionAvailable } from '../api/payment-state.js';
import { api, isDemo, request } from '../api/client';
import { venueUrl } from '../api/venue-url';
import { demoUser, demoFacilities } from '../api/demo';
import { SPORTS, LEVELS, STATUS, today, addDays, dateLabel, money, timeLabel, bookingStatus, bookingNotice } from '../api/domain';
import { useApp } from '../context';
import { useLoad, Loading, ErrorState, EmptyState, Modal, SportIcon } from '../components/ui';

export function ProfilePage() {
  const { user, openAuth, logout, login, notify } = useApp();
  const resource = useLoad(() => (user ? api.profile() : null), [user?.userId]);
  const [busy, setBusy] = useState(false);
  const [savedSports, setSavedSports] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('sannha-demo-sports')) || {};
    } catch {
      return {};
    }
  });

  async function saveSport(e) {
    e.preventDefault();
    setBusy(true);
    const values = Object.fromEntries(new FormData(e.currentTarget));
    try {
      if (isDemo) {
        const next = { ...savedSports, [values.sportType]: values.skillLevel };
        setSavedSports(next);
        localStorage.setItem('sannha-demo-sports', JSON.stringify(next));
      } else {
        await request('/profiles/sports', { method: 'PUT', body: JSON.stringify(values) });
      }
      resource.reload();
      notify('Đã cập nhật thẻ trình độ thể thao.');
    } catch (e) {
      notify(e.message, true);
    } finally {
      setBusy(false);
    }
  }

  if (!user) {
    return (
      <div>
        <section className="page-banner">
          <div className="container">
            <div className="breadcrumb-trail">
              <Link to="/">Trang chủ</Link>
              <ChevronRight size={14} />
              <span>Thẻ thành viên</span>
            </div>
            <h1>Thẻ thành viên CLB</h1>
            <p>Quản lý hồ sơ tay vợt, bậc kỹ năng từng môn và chỉ số uy tín khi ghép đội.</p>
          </div>
        </section>
        <div className="container page-body">
          <EmptyState
            icon={UserRound}
            title="Chưa mở thẻ thành viên"
            description="Đăng nhập để cập nhật trình độ cầu lông, pickleball, bóng bàn và theo dõi điểm uy tín cá nhân."
          >
            <button type="button" className="button primary" onClick={openAuth}>Đăng nhập</button>
          </EmptyState>
        </div>
      </div>
    );
  }

  const profile = resource.data;
  return (
    <div>
      <section className="page-banner">
        <div className="container">
          <div className="breadcrumb-trail">
            <Link to="/">Trang chủ</Link>
            <ChevronRight size={14} />
            <span>Thẻ thành viên</span>
          </div>
          <div className="page-banner-inner">
            <div>
              <span className="section-kicker on-dark">THẺ VẬN ĐỘNG VIÊN SÂN NHÀ</span>
              <h1>Chào {user.fullName.split(' ').slice(-1)[0]}, sẵn sàng ra sân!</h1>
              <p>Cập nhật bậc trình độ thực tế để ghép kèo cân sức và giữ lịch sân nhanh hơn.</p>
            </div>
            <button type="button" className="button ghost-dark" onClick={logout}>
              <LogOut size={17} /> Đăng xuất
            </button>
          </div>
        </div>
      </section>

      <div className="container page-body">
        {resource.loading ? (
          <Loading />
        ) : resource.error ? (
          <ErrorState message={resource.error} retry={resource.reload} />
        ) : (
          <div className="profile-layout">
            <section className="panel profile-card">
              <span className="avatar large-avatar">
                {user.fullName.split(' ').slice(-2).map(n => n[0]).join('')}
              </span>
              <h2>{user.fullName}</h2>
              <span className="status-badge status-booked">
                {user.role === 'ADMIN' ? 'QUẢN TRỊ VIÊN' : user.role === 'FACILITY_MANAGER' ? 'ĐỐI TÁC CHỦ SÂN' : 'TAY VỢT CLB'}
              </span>
              <div className="profile-details">
                <span>Email liên hệ<strong>{profile?.email || 'Chưa cập nhật'}</strong></span>
                <span>Số điện thoại<strong>{profile?.phone || 'Chưa cập nhật'}</strong></span>
              </div>
              <div className="reliability">
                <ShieldCheck size={24} />
                <div>
                  <strong className="mono">{profile?.reliabilityScore ?? user.reliabilityScore}/100 ĐIỂM UY TÍN</strong>
                  <small>Đúng giờ &amp; giữ cam kết giúp tăng uy tín ghép đội.</small>
                </div>
              </div>
            </section>

            <div>
              <section className="panel">
                <h2>Hồ sơ trình độ bộ môn</h2>
                <p className="muted">Hiển thị kèm theo lời xin nhập đội để chủ phòng dễ sắp xếp cặp đấu cân bằng.</p>
                <div className="profile-sports">
                  {(isDemo
                    ? Object.entries(savedSports).map(([sportType, skillLevel]) => ({ sportType, skillLevel }))
                    : profile?.sportProfiles || []
                  ).map(s => (
                    <span key={s.sportType}>
                      <SportIcon type={s.sportType} size={18} />
                      {SPORTS[s.sportType]}
                      <small>{LEVELS[s.skillLevel]}</small>
                    </span>
                  ))}
                </div>

                <form className="form-stack" onSubmit={saveSport}>
                  <div className="form-row">
                    <label>
                      Bộ môn thi đấu
                      <select name="sportType">
                        {Object.entries(SPORTS).map(([id, label]) => (
                          <option key={id} value={id}>{label}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Bậc trình độ hiện tại
                      <select name="skillLevel">
                        {Object.entries(LEVELS).map(([id, label]) => (
                          <option key={id} value={id}>{label}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <button className="button primary" disabled={busy} style={{ alignSelf: 'flex-start' }}>
                    {busy && <LoaderCircle size={17} className="spin" />} Lưu bậc trình độ
                  </button>
                </form>
              </section>

              {!isDemo && profile && <PaymentProfile profile={profile} reload={resource.reload} />}
              {isDemo && (
                <section className="panel">
                  <h3>Chuyển nhanh sang góc nhìn Chủ sân</h3>
                  <p className="muted">
                    Trong chế độ trải nghiệm, bạn có thể đổi vai trò tức thì để xem bàn điều hành lịch sân và ví doanh thu đối tác.
                  </p>
                  <div className="inline-actions">
                    <button
                      type="button"
                      className="button secondary"
                      onClick={() => {
                        login({ ...demoUser, role: user.role === 'PLAYER' ? 'FACILITY_MANAGER' : 'PLAYER' });
                        notify('Đã chuyển vai trò trải nghiệm.');
                      }}
                    >
                      {user.role === 'PLAYER' ? 'Bật vai trò Chủ sân mẫu' : 'Quay lại vai trò Tay vợt'}
                    </button>
                    <Link className="button primary" to="/quan-ly">Mở bàn điều hành sân</Link>
                  </div>
                </section>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function ManagementPage() {
  const { user, openAuth, login, version, refresh, notify } = useApp();
  const [selected, setSelected] = useState('');
  const [extension, setExtension] = useState(null);
  const [modal, setModal] = useState('');
  const [busy, setBusy] = useState('');
  const [bookingAction, setBookingAction] = useState(null);

  const admin = user?.role === 'ADMIN';
  const allowed = user && ['FACILITY_MANAGER', 'ADMIN'].includes(user.role);
  const facilities = useLoad(
    () => (!allowed || admin ? [] : isDemo ? demoFacilities.map(f => ({ ...f, status: 'ACTIVE' })) : api.ownerFacilities()),
    [allowed, admin, user?.userId, version]
  );
  const defaultFacility = facilities.data?.find(f => f.status === 'ACTIVE' && f.name !== 'San mo phong thanh toan');
  const facilityId = (facilities.data || []).some(f => f.id === selected) ? selected : defaultFacility?.id ?? facilities.data?.[0]?.id;
  const current = facilities.data?.find(f => f.id === facilityId);
  const bookings = useLoad(
    () =>
      !allowed || !facilityId
        ? []
        : isDemo
        ? api.bookings().then(list => list.filter(b => b.facilityId === facilityId))
        : api.ownerBookings(facilityId),
    [allowed, facilityId, version],
    { pollInterval: allowed && facilityId ? 10000 : 0 }
  );
  const pending = useLoad(
    () => (user?.role === 'ADMIN' && !isDemo ? request('/admin/facilities?status=PENDING_APPROVAL') : []),
    [user?.role, version]
  );

  function action(booking, type) {
    setBookingAction({ booking, type });
  }

  async function approval(id, status) {
    setBusy(id);
    try {
      await request(`/admin/facilities/${id}/approval?status=${status}`, { method: 'PUT' });
      refresh();
      notify('Đã cập nhật trạng thái hồ sơ cụm sân.');
    } catch (e) {
      notify(e.message, true);
    } finally {
      setBusy('');
    }
  }

  if (!allowed) {
    return (
      <div>
        <section className="page-banner">
          <div className="container">
            <div className="breadcrumb-trail">
              <Link to="/">Trang chủ</Link>
              <ChevronRight size={14} />
              <span>Chủ sân</span>
            </div>
            <span className="section-kicker on-dark">BÀN ĐIỀU HÀNH ĐỐI TÁC</span>
            <h1>Quản trị lịch sân &amp; đối soát</h1>
            <p>Dành cho chủ cụm sân và quản trị viên kiểm soát khung giờ, gọi chốt cọc 40.000đ và theo dõi doanh thu.</p>
          </div>
        </section>
        <div className="container page-body">
          <EmptyState
            icon={Building2}
            title="Khu vực dành riêng cho Đối tác Chủ sân"
            description="Đăng nhập bằng tài khoản Chủ sân hoặc Quản trị viên để duyệt lịch đặt, check-in khách và rút doanh thu."
          >
            {!user ? (
              <button type="button" className="button primary" onClick={openAuth}>Đăng nhập tài khoản chủ sân</button>
            ) : isDemo ? (
              <button
                type="button"
                className="button primary"
                onClick={() => login({ ...demoUser, role: 'FACILITY_MANAGER' })}
              >
                Trải nghiệm với vai trò Chủ sân mẫu
              </button>
            ) : (
              <Link className="button secondary" to="/tai-khoan">Xem thẻ thành viên của tôi</Link>
            )}
          </EmptyState>
        </div>
      </div>
    );
  }

  const list = (bookings.data || []).map(b => ({ ...b, status: bookingStatus(b) }));
  const waiting = new Map();
  for (const b of list) {
    if (b.status === 'REQUESTED') waiting.set(b.slotId, (waiting.get(b.slotId) || 0) + 1);
  }
  const completed = list.filter(b => b.status === 'COMPLETED');

  return (
    <div>
      <section className="page-banner">
        <div className="container">
          <div className="breadcrumb-trail">
            <Link to="/">Trang chủ</Link>
            <ChevronRight size={14} />
            <span>{admin ? 'Quản trị' : 'Bàn điều hành sân'}</span>
          </div>
          <div className="page-banner-inner">
            <div>
              {admin ? <>
                <span className="section-kicker on-dark">QUẢN TRỊ HỆ THỐNG</span>
                <h1>Quản trị Sân Nhà</h1>
                <p>Theo dõi phí nền tảng, quản lý tài khoản, duyệt sân và đối soát thanh toán.</p>
              </> : <>
              <span className="section-kicker on-dark">ĐIỀU HÀNH CỤM SÂN &amp; SỔ CÁI</span>
              <h1>Bàn điều hành đối tác chủ sân</h1>
              <p>Gọi xác nhận yêu cầu đặt sân, quét mã QR check-in và quyết toán doanh thu minh bạch.</p>
              </>}
            </div>
            {!admin && <button
              type="button"
              className="button volt"
              onClick={() => setModal('facility')}
              disabled={isDemo}
            >
              <Plus size={17} /> Đăng ký cụm sân mới
            </button>}
          </div>
        </div>
      </section>

      <div className="container page-body">
        {isDemo && (
          <p className="notice" style={{ marginTop: 0 }}>
            Bàn điều hành mẫu hiển thị các vé đặt thử trên trình duyệt này. Kết nối hệ thống backend thật để mở đầy đủ tính năng tạo sân con, phát hành voucher và đối soát ngân hàng.
          </p>
        )}

        {admin ? (!isDemo && <><Reports admin/><Accounts/></>) : facilities.loading ? (
          <Loading />
        ) : facilities.error ? (
          <ErrorState message={facilities.error} retry={facilities.reload} />
        ) : (
          <>
            <div className="management-toolbar">
              <label htmlFor="owner-facility-select">
                <span className="micro-label">Cụm sân đang điều hành</span>
                <select id="owner-facility-select" name="facilitySelect" value={facilityId || ''} onChange={e => setSelected(e.target.value)}>
                  {!facilities.data.length && <option value="">Chưa có cụm sân</option>}
                  {facilities.data.map(f => (
                    <option value={f.id} key={f.id}>
                      {f.name} {f.status !== 'ACTIVE' ? '(Chờ duyệt / tạm ngưng)' : ''}
                    </option>
                  ))}
                </select>
              </label>

              <div className="inline-actions">
                {current?.status === 'ACTIVE' && <Link className="button secondary compact" to={venueUrl(facilityId)}>Sơ đồ, giá &amp; vị trí</Link>}
                <button
                  type="button"
                  className="button secondary compact"
                  disabled={!facilityId || current?.status !== 'ACTIVE' || isDemo}
                  onClick={() => setModal('court')}
                >
                  <CalendarDays size={16} /> Mở sân con &amp; khung giờ
                </button>
                <button
                  type="button"
                  className="button secondary compact"
                  disabled={!facilityId || isDemo}
                  onClick={() => setModal('voucher')}
                >
                  <TicketPercent size={16} /> Tạo mã ưu đãi
                </button>
                <Link className="button primary compact" to="/check-in">
                  <QrCode size={16} /> Check-in khách
                </Link>
              </div>
            </div>

            {!isDemo && current && <button className="text-button" onClick={() => setModal('edit')}>Sửa thông tin cụm sân</button>}
            {!isDemo && current?.status === 'ACTIVE' && <CalendarPanel key={facilityId} facilityId={facilityId}
              onExtend={court => { setExtension(court); setModal('extend'); }}/>}
            {!isDemo && facilityId && !bookings.error ? (bookings.loading ? <Loading/> : <Reports bookings={list} facilityId={facilityId}/>) : <div className="stat-grid">
              <div className="stat-card">
                <span><CalendarDays size={18} /> Tổng vé đặt sân</span>
                <strong>{list.length}</strong>
                <small>Ghi nhận tại cụm sân đang chọn</small>
              </div>
              <div className="stat-card">
                <span><Check size={18} /> Ca hoàn tất</span>
                <strong>{completed.length}</strong>
                <small>Đã thu đủ tiền &amp; kết thúc ca</small>
              </div>
              <div className="stat-card">
                <span><Banknote size={18} /> Doanh thu thực nhận</span>
                <strong>
                  {money(completed.reduce((sum, b) => sum + Number(b.netOwnerDepositRev || 0), 0))}
                </strong>
                <small>Sau chiết khấu 10% vận hành nền tảng</small>
              </div>
            </div>}

            <section className="panel">
              <h2>Sổ theo dõi vé đặt tại sân</h2>
              <p className="muted">{current?.address || 'Đăng ký cụm sân để bắt đầu mở bán khung giờ.'}</p>
              <div className="booking-sync">
                <span>{bookings.refreshError || 'Danh sách yêu cầu mới và trạng thái cọc tự cập nhật mỗi 10 giây.'}</span>
                <button type="button" className="text-button" onClick={bookings.reload}>Cập nhật ngay</button>
              </div>

              {bookings.loading ? (
                <Loading />
              ) : bookings.error ? (
                <ErrorState message={bookings.error} retry={bookings.reload} />
              ) : !list.length ? (
                <EmptyState
                  icon={CalendarDays}
                  title="Chưa phát sinh vé đặt sân"
                  description="Các yêu cầu giữ sân của người chơi sẽ xuất hiện trực tiếp tại bảng này."
                />
              ) : (
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Mã vé / Khách liên hệ</th>
                        <th>Ngày &amp; khung giờ</th>
                        <th>Trạng thái</th>
                        <th>Còn phải thu</th>
                        <th>Thao tác điều hành</th>
                      </tr>
                    </thead>
                    <tbody>
                      {list.map(b => (
                        <tr key={b.id}>
                          <td>
                            <strong className="mono">{b.bookingCode}</strong>
                            <small>{b.courtName}</small>
                            <small>
                              {b.contactName} · <a href={`tel:${b.contactPhone}`}>{b.contactPhone}</a>
                            </small>
                            {b.note && <small>{b.note}</small>}
                          </td>
                          <td>
                            {dateLabel(b.playDate)}
                            <small className="mono">{timeLabel(b.startTime)}–{timeLabel(b.endTime)}</small>
                          </td>
                          <td>
                            <span className={`status-badge status-${b.status.toLowerCase()}`}>
                              {STATUS[b.status]}
                            </span>
                            {bookingNotice(b) && <small>{bookingNotice(b)}</small>}
                            {b.status === 'REQUESTED' && waiting.get(b.slotId) > 1 && (
                              <small>{waiting.get(b.slotId)} yêu cầu cùng ca</small>
                            )}
                          </td>
                          <td>
                            <strong className="mono">
                              {['CANCELLED', 'EXPIRED', 'NO_SHOW'].includes(b.status) ? '—' : money(bookingAmounts(b).due)}
                            </strong>
                            <small>Đã trả {money(bookingAmounts(b).paid)}</small>
                          </td>
                          <td>
                            <div className="inline-actions">
                              {b.status === 'REQUESTED' ? (
                                <button
                                  type="button"
                                  className="button primary compact"
                                  disabled={!ownerActionAvailable(b, 'confirm')}
                                  onClick={() => action(b, 'confirm')}
                                >
                                  Gọi khách &amp; giữ sân
                                </button>
                              ) : b.status === 'CHECKED_IN' ? (
                                <button
                                  type="button"
                                  className="button secondary compact"
                                  disabled={!ownerActionAvailable(b, 'complete')}
                                  title="Chỉ hoàn tất sau giờ chơi và khi đã nhận đủ tiền"
                                  onClick={() => action(b, 'complete')}
                                >
                                  Hoàn tất ca chơi
                                </button>
                              ) : b.status === 'BOOKED' ? (
                                <button
                                  type="button"
                                  className="text-button danger-text"
                                  disabled={isDemo || !ownerActionAvailable(b, 'no-show')}
                                  title="Chỉ ghi vắng mặt sau giờ bắt đầu ít nhất 15 phút"
                                  onClick={() => action(b, 'no-show')}
                                >
                                  Ghi vắng mặt
                                </button>
                              ) : (
                                <span>—</span>
                              )}
                              {ownerActionAvailable(b, 'cancel') && (
                                <button
                                  type="button"
                                  className="text-button danger-text"
                                  onClick={() => action(b, 'cancel')}
                                >
                                  Chủ sân hủy · hoàn cọc
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}

        {!isDemo && facilityId && <Vouchers facilityId={facilityId} onCreate={() => setModal('voucher')}/>}
        {!isDemo && user.role === 'ADMIN' && <Vouchers onCreate={() => setModal('platform')}/>}
        <OwnerWalletPanel />
        {user.role === 'ADMIN' && <BankReviewPanel />}

        {user.role === 'ADMIN' && (
          <section className="panel">
            <h2>Hồ sơ cụm sân chờ quản trị viên phê duyệt</h2>
            {pending.loading ? (
              <Loading />
            ) : pending.error ? (
              <ErrorState message={pending.error} retry={pending.reload} />
            ) : !pending.data.length ? (
              <p className="muted" style={{ marginBottom: 0 }}>Hiện không có hồ sơ cụm sân nào chờ duyệt.</p>
            ) : (
              pending.data.map(f => (
                <div className="member-item" key={f.id}>
                  <div>
                    <strong>{f.name}</strong>
                    <small>{f.address}</small>
                    {/^https:\/\//.test(f.businessLicenseUrl) && (
                      <a href={f.businessLicenseUrl} target="_blank" rel="noopener noreferrer">
                        Xem giấy phép kinh doanh
                      </a>
                    )}
                  </div>
                  <div className="inline-actions">
                    <button
                      type="button"
                      className="button secondary compact"
                      disabled={!!busy}
                      onClick={() => approval(f.id, 'REJECTED')}
                    >
                      Từ chối
                    </button>
                    <button
                      type="button"
                      className="button primary compact"
                      disabled={!!busy}
                      onClick={() => approval(f.id, 'ACTIVE')}
                    >
                      Phê duyệt mở sân
                    </button>
                  </div>
                </div>
              ))
            )}
          </section>
        )}

        {modal && <OwnerForm type={modal} facilityId={facilityId} current={current} court={extension} onClose={() => setModal('')} />}
        {bookingAction && <OwnerBookingAction {...bookingAction} onClose={() => setBookingAction(null)} />}
      </div>
    </div>
  );
}

function OwnerForm({ type, facilityId, onClose, current, court }) {
  const { refresh, notify } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const initial = type === 'edit' ? current : null;
  const titles = {
    edit: 'Cập nhật cụm sân',
    extend: 'Thêm lịch · ' + court?.courtName,
    platform: 'Phát hành mã toàn sàn',
    facility: 'Đăng ký cụm sân đối tác mới',
    court: 'Mở thêm sân con & khung giờ',
    voucher: 'Phát hành mã ưu đãi cụm sân',
  };

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const v = Object.fromEntries(new FormData(e.currentTarget));
    try {
      if (type === 'facility' || initial) {
        await request(initial ? '/facilities/'+facilityId : '/facilities/register', {
          method: initial ? 'PUT' : 'POST',
          body: JSON.stringify({
            ...v,
            latitude: Number(v.latitude),
            longitude: Number(v.longitude),
            isOutdoor: v.isOutdoor === 'on',
          }),
        });
      }
      if (type === 'voucher' || type === 'platform') {
        await request('/vouchers', {
          method: 'POST',
          body: JSON.stringify({
            ...v,
            issuerType: type === 'platform' ? 'PLATFORM' : 'FACILITY',
            facilityId: type === 'platform' ? null : facilityId,
            discountPercent: Number(v.discountPercent),
            maxDiscountAmount: Number(v.maxDiscountAmount),
            usageLimit: Number(v.usageLimit),
          }),
        });
      }
      if (type === 'court' || type === 'extend') {
        const slots = buildCalendar(v);
        const append = type === 'extend';
        await request('/facilities/'+facilityId+'/courts'+(append ? '/'+court.id+'/slots' : ''), {
          method: 'POST',
          body: JSON.stringify(append ? { slots } : { courtName: v.courtName, sportType: v.sportType, slots }),
        });
      }
      refresh();
      onClose();
      notify(type === 'facility' ? 'Đã gửi hồ sơ cụm sân chờ quản trị viên duyệt.' : 'Đã lưu cập nhật thành công.');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={titles[type]} onClose={onClose}>
      <form className="form-stack" onSubmit={submit}>
        {(type === 'facility' || initial) && (
          <>
            <label>
              Tên cụm sân
              <input name="name" defaultValue={initial?.name} required maxLength={150} placeholder="Ví dụ: CLB Cầu Lông & Pickleball Phú Thọ" />
            </label>
            <label>
              Địa chỉ chi tiết
              <input name="address" defaultValue={initial?.address} required placeholder="Số nhà, tên đường, phường/xã, tỉnh/thành phố" />
            </label>
            <div className="form-row">
              <label>
                Vĩ độ
                <input type="number" name="latitude" min="-90" max="90" step="any" required defaultValue={initial?.latitude ?? 10.8018} />
              </label>
              <label>
                Kinh độ
                <input type="number" name="longitude" min="-180" max="180" step="any" required defaultValue={initial?.longitude ?? 106.7144} />
              </label>
            </div>
            <label>
              Link giấy phép kinh doanh (HTTPS)
              <input type="url" name="businessLicenseUrl" defaultValue={initial?.businessLicenseUrl} readOnly={initial?.status === "ACTIVE"} required pattern="https://.*" placeholder="https://..." />
            </label>
            <label className="check-label">
              <input name="isOutdoor" defaultChecked={initial?.isOutdoor} type="checkbox" />
              <span><strong>Cụm sân ngoài trời</strong></span>
            </label>
            <p className="notice">Cụm sân sẽ mở nhận lịch sau khi quản trị viên xác thực hồ sơ.</p>
          </>
        )}

        {type === 'court' && (
          <>
            <label>
              Tên sân con
              <input name="courtName" required maxLength={50} placeholder="Ví dụ: Sân A1" />
            </label>
            <label>
              Bộ môn
              <select name="sportType">
                {Object.entries(SPORTS).map(([id, label]) => (
                  <option key={id} value={id}>{label}</option>
                ))}
              </select>
            </label>
          </>
        )}
        {(type === 'court' || type === 'extend') && (
          <>
            <div className="form-row">
              <label>
                Ngày bắt đầu mở lịch
                <input name="playDate" type="date" min={today()} defaultValue={addDays(today(), 1)} required />
              </label>
              <label>
                Số ngày tạo liên tiếp
                <input name="days" type="number" min="1" max="31" required defaultValue="7" />
              </label>
            </div>
            <div className="form-row">
              <label>
                Giờ mở cửa
                <input name="startTime" type="time" required defaultValue="07:00" />
              </label>
              <label>
                Giờ đóng cửa
                <input name="endTime" type="time" required defaultValue="22:00" />
              </label>
            </div>
            <label>
              Đơn giá mỗi ca 60 phút (đ)
              <input name="price" type="number" min="40000" step="1000" required defaultValue="120000" />
            </label>
            <div className="form-row">
              <label>Lặp lịch<select name="repeat"><option value="all">Mỗi ngày</option><option value="weekday">Thứ hai đến thứ sáu</option><option value="weekend">Cuối tuần</option></select></label>
              <label>Giá cuối tuần (đ)<input name="weekendPrice" type="number" min="40000" placeholder="Theo giá thường"/></label>
            </div>
            <label>Giá cao điểm (đ)<input name="peakPrice" type="number" min="40000" placeholder="Theo giá của ngày"/></label>
            <div className="form-row">
              <label>Cao điểm từ<input type="time" name="peakFrom" defaultValue="17:00"/></label>
              <label>Đến trước<input type="time" name="peakTo" defaultValue="21:00"/></label>
            </div>
            <p className="muted small">Giá cao điểm ưu tiên theo giờ bắt đầu ca, kể cả cuối tuần. Nếu một ca trùng lịch, cả đợt sẽ không được lưu.</p>
          </>
        )}

        {(type === 'voucher' || type === 'platform') && (
          <>
            <label>
              Mã ưu đãi
              <input name="code" maxLength={30} required placeholder="Ví dụ: CLBSANG15" />
            </label>
            <div className="form-row">
              <label>
                Mức giảm (%)
                <input name="discountPercent" type="number" min="1" max={type === "platform" ? 10 : 100} defaultValue="10" required />
              </label>
              <label>
                Giảm tối đa (đ)
                <input name="maxDiscountAmount" type="number" min="1000" step="1000" defaultValue="20000" required />
              </label>
            </div>
            <label>
              Thời hạn áp dụng
              <input name="validTo" type="datetime-local" min={`${today()}T00:00`} required />
            </label>
            <label>
              Giới hạn lượt dùng
              <input name="usageLimit" type="number" min="1" required defaultValue="100" />
            </label>
          </>
        )}

        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button primary full-width" disabled={busy}>
          {busy && <LoaderCircle className="spin" size={17} />}
          {type === 'facility' ? 'Gửi hồ sơ đăng ký' : 'Lưu cấu hình'}
        </button>
      </form>
    </Modal>
  );
}

function PaymentProfile({profile, reload}) {
  const {notify} = useApp();
  const [busy, setBusy] = useState(false);
  const reasons = {TEAM_NO_SHOW:'Vắng mặt khi ghép đội', NO_SHOW:'Không đến sân', LATE_CANCEL:'Hủy muộn', COMPLETED:'Hoàn thành trận'};
  async function save(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    try {
      await request('/users/me/vietqr', {method:'PUT', body:JSON.stringify(values)});
      notify('Đã lưu thông tin nhận tiền cho kèo mới.');
      reload();
    } catch(e) { notify(e.message,true); }
    finally { setBusy(false); }
  }
  return <>
    <section className="panel ops">
      <h2>Nhận tiền góp khi mở kèo</h2>
      <form className="form-stack" onSubmit={save}>
        <div className="form-row">
          <label>Ngân hàng<input required maxLength={50} name="bankName" defaultValue={profile.bankName || ''}/></label>
          <label>Số tài khoản<input required inputMode="numeric" pattern="[0-9]{5,30}" name="bankAccountNo" defaultValue={profile.bankAccountNo || ''}/></label>
        </div>
        <label>Đường dẫn ảnh VietQR<input type="url" pattern="https://.*" required maxLength={500} name="vietqrImageUrl" defaultValue={profile.vietqrImageUrl || ''}/></label>
        <button className="button secondary" disabled={busy}>Lưu VietQR</button>
      </form>
    </section>
    <section className="panel ops">
      <h2>Lịch sử điểm uy tín</h2>
      {!profile.history?.length ? <p className="muted">Chưa ghi nhận thay đổi.</p> :
        <div className="ops-scroll">{profile.history.map((entry,i) => <div className="member-item" key={i}>
          <span>{new Date(entry.date).toLocaleDateString('vi-VN')} · {reasons[entry.reason] || entry.reason}</span>
          <strong>{entry.delta > 0 ? '+' : ''}{entry.delta}</strong>
        </div>)}</div>}
    </section>
  </>;
}
