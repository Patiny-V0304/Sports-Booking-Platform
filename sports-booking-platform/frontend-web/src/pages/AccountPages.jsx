import { useState } from 'react';
import { Link } from 'react-router-dom';
import { UserRound, ShieldCheck, LogOut, LoaderCircle, ChevronRight } from 'lucide-react';
import { api, isDemo, request } from '../api/client';
import { managementHome } from '../api/management';
import { demoUser } from '../api/demo';
import { SPORTS, LEVELS } from '../api/domain';
import { useApp } from '../context';
import { useLoad, Loading, ErrorState, EmptyState, SportIcon } from '../components/ui';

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

              {!isDemo && user.sessionId && <section className="panel">
                <h2>Phiên đăng nhập</h2>
                <p className="muted">Nếu bạn quên đăng xuất trên thiết bị khác, hãy kết thúc tất cả phiên hiện tại.</p>
                <button className="button secondary" onClick={() => logout(true)}>Đăng xuất trên tất cả thiết bị</button>
              </section>}
              {!isDemo && managementHome(user.role) && <Link className="button primary" to={managementHome(user.role)}>
                {user.role === 'ADMIN' ? 'Mở khu vực quản trị' : 'Mở khu vực chủ sân'}
              </Link>}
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
