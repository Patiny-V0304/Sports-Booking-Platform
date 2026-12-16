import { useEffect, useState } from 'react';
import { Routes, Route, NavLink, Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Search,
  CalendarDays,
  UsersRound,
  Heart,
  LayoutDashboard,
  CircleHelp,
  MapPin,
  ChevronDown,
  Menu,
  LogIn,
  ShieldCheck,
  Check,
  X,
  LoaderCircle,
  Sparkles,
  Home,
  Ticket,
} from 'lucide-react';
import { AppContext, useApp } from './context';
import { Brand, Modal, SportIcon, useLoad } from './components/ui';
import { api, isDemo } from './api/client';
import { demoUser } from './api/demo';
import Explorer from './pages/Explorer';
import { FacilityPage, BookingsPage } from './pages/BookingPages';
import Community from './pages/Community';
import { PaymentModal } from './components/PaymentUI';
import PaymentReminders from './components/PaymentReminders';
import SupportChat from './components/SupportChat';
import CheckInPage from './pages/CheckInPage';
import { ProfilePage, ManagementPage } from './pages/AccountPages';

function initialSession() {
  try {
    const value = JSON.parse(sessionStorage.getItem('sannha-session'));
    if (value?.mode === (isDemo ? 'demo' : 'live')) return value;
  } catch {
    /* Start signed out if stored data is invalid. */
  }
  sessionStorage.removeItem('sannha-session');
  return null;
}

export default function App() {
  const paymentRuntime = useLoad(() => (isDemo ? null : api.paymentConfig()), []);
  const [user, setUser] = useState(initialSession);
  const [authOpen, setAuthOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const [payment, setPayment] = useState(null);
  const [version, setVersion] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const [favorites, setFavorites] = useState(() => {
    try {
      const v = JSON.parse(localStorage.getItem('sannha-favorites'));
      return Array.isArray(v) ? v : [];
    } catch {
      return [];
    }
  });
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const notify = (message, error = false) => setToast({ message, error });
  function login(session) {
    const value = { ...session, mode: isDemo ? 'demo' : 'live' };
    sessionStorage.setItem('sannha-session', JSON.stringify(value));
    setUser(value);
    setAuthOpen(false);
  }
  function logout() {
    sessionStorage.removeItem('sannha-session');
    setUser(null);
    setVersion(v => v + 1);
    notify('Bạn đã đăng xuất.');
    navigate('/');
  }
  function toggleFavorite(id) {
    setFavorites(old => {
      const next = old.includes(id) ? old.filter(x => x !== id) : [...old, id];
      localStorage.setItem('sannha-favorites', JSON.stringify(next));
      return next;
    });
  }

  useEffect(() => {
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [location.pathname]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const expire = () => {
      setUser(null);
      setAuthOpen(true);
      notify('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', true);
    };
    window.addEventListener('sannha-session-expired', expire);
    return () => window.removeEventListener('sannha-session-expired', expire);
  }, []);

  const value = {
    user,
    login,
    logout,
    notify,
    favorites,
    toggleFavorite,
    openAuth: () => setAuthOpen(true),
    openHelp: () => setHelpOpen(true),
    openPayment: setPayment,
    version,
    refresh: () => setVersion(v => v + 1),
  };

  const showPartnerNav = isDemo || user?.role === 'FACILITY_MANAGER' || user?.role === 'ADMIN';
  const navItems = [
    { to: '/', label: 'Sảnh chính', end: true, icon: Home },
    { to: '/tim-san', label: 'Tìm sân', icon: Search },
    { to: '/lich-dat', label: 'Vé đặt sân', icon: CalendarDays },
    { to: '/dong-doi', label: 'Ghép đội', icon: UsersRound },
    { to: '/yeu-thich', label: 'Đã lưu', icon: Heart, count: favorites.length },
  ];

  return (
    <AppContext.Provider value={value}>
      <div className="app-shell">
        <a className="skip-link" href="#main-content">Đến nội dung chính</a>

        {/* CLUBHOUSE WIRE STRIP */}
        <div className="club-wire" aria-label="Thông tin vận hành Sân Nhà">
          <div className="club-wire-inner">
            <div className="wire-items">
              <span><i className="wire-dot" aria-hidden="true" />TP. Hồ Chí Minh · Mở lịch trực tuyến</span>
              <span className="wire-tag">GIỮ CHỖ 05:00 · CỌC CỐ ĐỊNH 40.000Đ</span>
            </div>
            <button type="button" className="wire-link" onClick={() => setHelpOpen(true)}>
              <CircleHelp size={13} /> Quy chế cọc &amp; đổi lịch miễn phí
            </button>
          </div>
        </div>

        {/* EDITORIAL MASTHEAD */}
        <header className={`site-header ${scrolled ? 'scrolled' : ''}`}>
          <div className="header-inner">
            <div className="header-brand-group">
              <Brand />
              {(isDemo || paymentRuntime.data?.simulation) && (
                <span className="demo-pill">
                  <Sparkles size={12} /> {isDemo ? 'Bản trải nghiệm' : 'Đồ án · Thanh toán mô phỏng'}
                </span>
              )}
            </div>

            <nav className="pill-nav" aria-label="Điều hướng chính">
              {navItems.map(item => (
                <NavLink key={item.to} to={item.to} end={item.end}>
                  <span>{item.label}</span>
                  {item.count > 0 && <span className="nav-pill-count">{item.count}</span>}
                </NavLink>
              ))}
              {showPartnerNav && <NavLink to="/quan-ly">Chủ sân</NavLink>}
            </nav>

            <div className="nav-actions">
              {user && <PaymentReminders key={user.userId} />}
              <button
                type="button"
                className="header-subtle-btn"
                title="Quy chế đặt sân & hoàn cọc"
                aria-label="Quy chế đặt sân & hoàn cọc"
                onClick={() => setHelpOpen(true)}
              >
                <CircleHelp size={18} />
              </button>

              {user ? (
                <Link className="user-chip" to="/tai-khoan">
                  <span className="avatar">
                    {user.fullName.split(' ').slice(-2).map(n => n[0]).join('')}
                  </span>
                  <span className="user-chip-text">
                    {user.fullName}
                    <small>{user.role === 'ADMIN' ? 'Quản trị viên' : user.role === 'FACILITY_MANAGER' ? 'Đối tác sân' : 'Tay vợt CLB'}</small>
                  </span>
                  <ChevronDown size={14} />
                </Link>
              ) : (
                <button className="button secondary compact" type="button" onClick={() => setAuthOpen(true)}>
                  <LogIn size={15} />
                  <span>Đăng nhập</span>
                </button>
              )}

              <Link className="button primary nav-cta nav-cta-desktop" to="/tim-san">
                <Ticket size={15} /> Đặt sân
              </Link>

              <button
                className="mobile-menu-btn"
                type="button"
                aria-label="Mở menu điều hướng"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen(true)}
              >
                <Menu size={20} />
              </button>
            </div>
          </div>
        </header>

        {/* MOBILE DRAWER */}
        {menuOpen && (
          <>
            <button
              className="mobile-drawer-overlay"
              type="button"
              aria-label="Đóng menu"
              onClick={() => setMenuOpen(false)}
            />
            <aside className="mobile-drawer" aria-label="Menu di động">
              <div className="mobile-drawer-head">
                <Brand />
                <button className="icon-button" type="button" aria-label="Đóng" onClick={() => setMenuOpen(false)}>
                  <X size={20} />
                </button>
              </div>
              <nav>
                {navItems.map(({ to, label, end, icon: Icon, count }) => (
                  <NavLink key={to} to={to} end={end}>
                    <Icon size={18} />
                    <span>{label}</span>
                    {count > 0 && <span className="nav-pill-count" style={{ marginLeft: 'auto' }}>{count}</span>}
                  </NavLink>
                ))}
                {showPartnerNav && (
                  <NavLink to="/quan-ly">
                    <LayoutDashboard size={18} />
                    <span>Quản lý cụm sân (Đối tác)</span>
                  </NavLink>
                )}
              </nav>
              <div className="mobile-drawer-footer">
                <Link className="button primary full-width" to="/tim-san">
                  <Ticket size={16} /> Đặt sân ngay
                </Link>
                {!user && (
                  <button
                    className="button secondary full-width"
                    type="button"
                    onClick={() => { setMenuOpen(false); setAuthOpen(true); }}
                  >
                    <LogIn size={16} /> Đăng nhập / Đăng ký
                  </button>
                )}
              </div>
            </aside>
          </>
        )}

        {/* ROUTES */}
        <main id="main-content">
          <Routes>
            <Route path="/" element={<Explorer />} />
            <Route path="/tim-san" element={<Explorer catalogMode />} />
            <Route path="/yeu-thich" element={<Explorer savedOnly />} />
            <Route path="/san/:id" element={<FacilityPage key={location.pathname + location.search} />} />
            <Route path="/lich-dat" element={<BookingsPage />} />
            <Route path="/dong-doi" element={<Community />} />
            <Route path="/quan-ly" element={<ManagementPage />} />
            <Route path="/check-in" element={<CheckInPage />} />
            <Route path="/tai-khoan" element={<ProfilePage />} />
            <Route
              path="*"
              element={
                <div className="container page-body">
                  <div className="state-box">
                    <h1>Không tìm thấy trang</h1>
                    <p>Đường dẫn bạn tìm không tồn tại hoặc đã được thay đổi.</p>
                    <Link className="button primary" to="/">Về sảnh chính Sân Nhà</Link>
                  </div>
                </div>
              }
            />
          </Routes>
        </main>

        {/* CLUBHOUSE FOOTER */}
        <footer className="site-footer">
          <div className="container">
            <div className="footer-grid">
              <div className="footer-brand">
                <Brand />
                <p className="footer-desc">
                  Câu lạc bộ đặt lịch cầu lông, pickleball, bóng bàn và kết nối đồng đội phong trào. Gửi yêu cầu giữ sân 0đ, chủ sân gọi xác nhận và cọc cố định 40.000đ.
                </p>
              </div>

              <div className="footer-col">
                <h4>Sổ tay ra sân</h4>
                <div className="footer-links">
                  <Link to="/tim-san">Tra cứu cụm sân trống</Link>
                  <Link to="/lich-dat">Vé đặt sân &amp; QR check-in</Link>
                  <Link to="/dong-doi">Bảng kèo tìm đồng đội</Link>
                  <Link to="/yeu-thich">Danh sách sân quen</Link>
                </div>
              </div>

              <div className="footer-col">
                <h4>Đối tác &amp; Quy chế</h4>
                <div className="footer-links">
                  <Link to="/quan-ly">Bàn điều hành chủ sân</Link>
                  <button type="button" onClick={() => setHelpOpen(true)}>Chính sách cọc 40.000đ &amp; hoàn tiền</button>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, color: '#8f98ab' }}>
                    <MapPin size={14} /> Cụm sân đối tác tại TP. Hồ Chí Minh
                  </span>
                </div>
              </div>
            </div>

            <div className="footer-bottom">
              <span>© {new Date().getFullYear()} SÂN NHÀ CLUBHOUSE // HẸN NHAU RA SÂN</span>
              <span>CẦU LÔNG · PICKLEBALL · BÓNG BÀN</span>
            </div>
          </div>
        </footer>
      </div>

      <SupportChat key={user?.userId || 'guest'} simulation={paymentRuntime.data?.simulation} />
      {authOpen && <AuthModal onClose={() => setAuthOpen(false)} />}
      {helpOpen && (
        <Modal title="Quy chế đặt sân & hoàn cọc 40.000đ" onClose={() => setHelpOpen(false)}>
          <div className="help-steps">
            <div>
              <Search size={22} />
              <h3>1. Chọn mặt sân &amp; gửi yêu cầu 0đ</h3>
              <p>Chọn bộ môn, khu vực và khung giờ trống rồi để lại số điện thoại liên hệ mà không tốn phí trước.</p>
            </div>
            <div>
              <CalendarDays size={22} />
              <h3>2. Chủ sân gọi chốt &amp; giữ slot 5 phút</h3>
              <p>Chủ sân xác nhận qua điện thoại và mở khóa giữ chỗ độc quyền 5 phút để bạn cọc cố định 40.000đ. Phần còn lại thanh toán tại sân sau khi quét QR check-in.</p>
            </div>
            <div>
              <ShieldCheck size={22} />
              <h3>3. Đổi lịch 1 lần &amp; hoàn cọc minh bạch</h3>
              <p>Hủy trước ít nhất 2 tiếng được hoàn 100% cọc; hủy muộn hơn mất cọc. Chủ sân hủy hoàn 100% cọc. Hỗ trợ đổi lịch miễn phí 1 lần trước giờ chơi tối thiểu 2 tiếng.</p>
            </div>
          </div>
          {isDemo && (
            <p className="notice">
              Bạn đang xem chế độ trải nghiệm (dữ liệu mẫu). Đặt sân và thanh toán mô phỏng không phát sinh giao dịch thật.
            </p>
          )}
        </Modal>
      )}
      {payment && <PaymentModal booking={payment} onClose={() => setPayment(null)} />}
      {toast && (
        <div className={`toast ${toast.error ? 'toast-error' : ''}`} role={toast.error ? 'alert' : 'status'}>
          {toast.error ? <CircleHelp size={19} /> : <Check size={19} />}
          <span>{toast.message}</span>
          <button type="button" onClick={() => setToast(null)} aria-label="Đóng thông báo">
            <X size={16} />
          </button>
        </div>
      )}
    </AppContext.Provider>
  );
}

function AuthModal({ onClose }) {
  const { login, notify } = useApp();
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const data = Object.fromEntries(new FormData(event.currentTarget));
    try {
      login(await (register ? api.register(data) : api.login(data)));
      notify(register ? 'Chào mừng bạn gia nhập Sân Nhà!' : 'Đăng nhập thành công.');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={register ? 'Mở thẻ thành viên Sân Nhà' : 'Chào mừng quay lại sân'} onClose={onClose}>
      <p className="modal-description">Lưu sân quen, nhận vé QR check-in và tham gia bảng kèo ghép đội.</p>
      {isDemo ? (
        <>
          <div className="auth-illustration">
            <SportIcon size={52} />
            <span>Thẻ thành viên trải nghiệm Minh Anh</span>
          </div>
          <p className="notice">
            Bản trải nghiệm sử dụng tài khoản và dữ liệu mẫu ngay trên trình duyệt, không cần mật khẩu.
          </p>
          <button
            className="button primary full-width"
            type="button"
            onClick={() => {
              login(demoUser);
              notify('Đã mở thẻ trải nghiệm Minh Anh.');
            }}
          >
            Vào sân với tài khoản mẫu
          </button>
        </>
      ) : (
        <form onSubmit={submit} className="form-stack">
          {register && (
            <>
              <label>
                Họ và tên
                <input name="fullName" maxLength={100} required autoComplete="name" placeholder="Nguyễn Minh Anh" />
              </label>
              <div className="form-row">
                <label>
                  Số điện thoại
                  <input name="phone" maxLength={15} type="tel" required autoComplete="tel" placeholder="0901234567" />
                </label>
                <label>
                  Email
                  <input name="email" type="email" required autoComplete="email" placeholder="ban@example.com" />
                </label>
              </div>
            </>
          )}
          {!register && (
            <label>
              Email hoặc số điện thoại
              <input name="phoneOrEmail" required autoComplete="username" placeholder="Email hoặc số điện thoại của bạn" />
            </label>
          )}
          <label>
            Mật khẩu
            <input
              name="password"
              type="password"
              minLength={register ? 8 : undefined}
              maxLength={72}
              autoComplete={register ? 'new-password' : 'current-password'}
              required
              placeholder={register ? 'Tối thiểu 8 ký tự' : 'Nhập mật khẩu'}
            />
          </label>
          {register && (
            <label>
              Vai trò tài khoản
              <select name="role">
                <option value="PLAYER">Người chơi (Đặt sân &amp; ghép đội)</option>
                <option value="FACILITY_MANAGER">Đối tác chủ sân</option>
              </select>
            </label>
          )}
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button primary full-width" disabled={busy}>
            {busy ? <LoaderCircle className="spin" size={18} /> : null}
            {register ? 'Tạo thẻ thành viên' : 'Đăng nhập'}
          </button>
          <p className="auth-switch">
            {register ? 'Đã có thẻ thành viên?' : 'Chưa có tài khoản?'}{' '}
            <button type="button" onClick={() => { setRegister(!register); setError(''); }}>
              {register ? 'Đăng nhập' : 'Đăng ký ngay'}
            </button>
          </p>
        </form>
      )}
    </Modal>
  );
}
