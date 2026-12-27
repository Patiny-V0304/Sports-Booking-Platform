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
  Mail,
  Phone,
  Facebook,
  Youtube,
  ChevronDown,
  Menu,
  LogIn,
  ShieldCheck,
  Check,
  X,
  LoaderCircle,
  UserRound,
  Home,
  Ticket,
  Cable,
} from 'lucide-react';
import { AppContext, useApp } from './context';
import { Brand, Modal, SportIcon, useLoad } from './components/ui';
import { api, isAndroid, isDemo } from './api/client';
import { demoUser } from './api/demo';
import Explorer from './pages/Explorer';
import { FacilityPage, BookingsPage } from './pages/BookingPages';
import Community from './pages/Community';
import { PaymentModal } from './components/PaymentUI';
import Recovery from './components/Recovery';
import PaymentReminders from './components/PaymentReminders';
import SupportChat from './components/SupportChat';
import CheckInPage from './pages/CheckInPage';
import { ProfilePage } from './pages/AccountPages';
import { ADMIN, OWNER, managementHome, managementArea } from './api/management';
import ManagementAccess from './pages/ManagementAccess';
import AdminPage from './pages/AdminPage';
import OwnerPage from './pages/OwnerPage';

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
  const [authMode, setAuthMode] = useState(null);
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
    setAuthMode(null);
  }
  async function logout(all = false) {
    const everyDevice = all === true;
    if (everyDevice && !window.confirm('Đăng xuất trên tất cả thiết bị, bao gồm thiết bị này?')) return;
    let warning = '';
    if (!isDemo && user?.sessionId) {
      try { await api.logout(everyDevice); }
      catch { warning = 'Đã đăng xuất trên trình duyệt này. Chưa xác nhận được việc thu hồi phiên trên máy chủ.'; }
    }
    const current = initialSession();
    if (current && current.sessionId !== user?.sessionId) return;
    sessionStorage.removeItem('sannha-session');
    setUser(null);
    setAuthMode(null);
    setVersion(v => v + 1);
    notify(warning || (everyDevice ? 'Đã đăng xuất trên tất cả thiết bị.' : 'Bạn đã đăng xuất.'), !!warning);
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
    const timer = setTimeout(() => setToast(null), isAndroid && !toast.error ? 2700 : 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const expire = () => {
      setUser(null);
      setAuthMode('login');
      notify('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', true);
    };
    window.addEventListener('sannha-session-expired', expire);
    return () => window.removeEventListener('sannha-session-expired', expire);
  }, []);

  useEffect(() => {
    if (!isAndroid) return;
    // Android dispatches Back to the top layer before leaving the current screen.
    function back(event) {
      const dialog = Array.from(document.querySelectorAll('dialog[open]')).at(-1);
      if (dialog) dialog.dispatchEvent(new Event('cancel', {cancelable: true}));
      else if (menuOpen) setMenuOpen(false);
      else if (window.history.state?.idx > 0) navigate(-1);
      else if (location.pathname !== '/') navigate('/', {replace: true});
      else return;
      event.preventDefault();
    }
    window.addEventListener('sannha-back', back);
    return () => window.removeEventListener('sannha-back', back);
  }, [menuOpen, navigate, location.pathname]);

  const value = {
    user,
    login,
    logout,
    notify,
    favorites,
    toggleFavorite,
    openAuth: () => setAuthMode('login'),
    openHelp: () => setHelpOpen(true),
    openPayment: setPayment,
    version,
    refresh: () => setVersion(v => v + 1),
  };

  const partnerHome = managementHome(user?.role);
  const showPartnerNav = isDemo || partnerHome;
  const workspace = !!partnerHome && managementArea(location.pathname) === user.role;
  const support = !workspace && <SupportChat key={user?.userId || 'guest'} simulation={paymentRuntime.data?.simulation}
    role={user?.role} onRegisterOwner={() => setAuthMode('registerOwner')} />;
  const navItems = [
    { to: '/', label: 'Trang chủ', end: true, icon: Home },
    { to: '/tim-san', label: 'Tìm sân', icon: Search },
    { to: '/lich-dat', label: 'Lịch đặt', icon: CalendarDays },
    { to: '/dong-doi', label: 'Ghép đội', icon: UsersRound },
    { to: '/yeu-thich', label: 'Đã lưu', icon: Heart, count: favorites.length },
  ];

  return (
    <AppContext.Provider value={value}>
      <div className={isAndroid ? 'app-shell phone-app' : 'app-shell'}>
        <a className="skip-link" href="#main-content">Đến nội dung chính</a>

        {!workspace && <>
        <header className={`site-header ${scrolled ? 'scrolled' : ''}`}>
          <div className="header-inner">
            <div className="header-brand-group">
              <Brand />
              <span className="brand-tagline">
                {isAndroid ? (isDemo ? 'Dữ liệu mẫu' : 'Máy chủ USB') : isDemo ? 'Bản trải nghiệm' : 'Đặt sân, vào trận!'}
              </span>
            </div>

            <nav className="main-nav" aria-label="Điều hướng chính">
              {navItems.map(item => (
                <NavLink key={item.to} to={item.to} end={item.end}>
                  <span>{item.label}</span>
                  {item.count > 0 && <span className="nav-pill-count">{item.count}</span>}
                </NavLink>
              ))}
              {showPartnerNav && <NavLink to={partnerHome || '/quan-ly'}>{user?.role === 'ADMIN' ? 'Quản trị' : 'Chủ sân'}</NavLink>}
            </nav>

            <div className="nav-actions">
              {isAndroid && support}
              {user && <PaymentReminders key={user.userId} />}
              <button
                type="button"
                className="header-subtle-btn"
                title="Quy chế đặt sân & hoàn cọc"
                aria-label="Quy chế đặt sân & hoàn cọc"
                onClick={() => setHelpOpen(true)}
              >
                <CircleHelp size={21} />
              </button>

              {user ? !isAndroid && (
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
                <button className="button primary login-btn" type="button" onClick={() => setAuthMode('login')}>
                  <UserRound size={17} />
                  <span>Đăng nhập</span>
                </button>
              )}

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
              {isAndroid && <a className="phone-connection" href="sannha://connection">
                <Cable size={22}/><span><strong>{isDemo ? 'Dữ liệu mẫu trên máy' : 'Máy chủ qua USB'}</strong>
                <small>Chuyển chế độ kết nối</small></span>
              </a>}
              <nav>
                {navItems.map(({ to, label, end, icon: Icon, count }) => (
                  <NavLink key={to} to={to} end={end}>
                    <Icon size={18} />
                    <span>{label}</span>
                    {count > 0 && <span className="nav-pill-count" style={{ marginLeft: 'auto' }}>{count}</span>}
                  </NavLink>
                ))}
                {showPartnerNav && (
                  <NavLink to={partnerHome || '/quan-ly'}>
                    <LayoutDashboard size={18} />
                    <span>{user?.role === 'ADMIN' ? 'Quản trị hệ thống' : 'Quản lý cụm sân (Đối tác)'}</span>
                  </NavLink>
                )}
              </nav>
              <div className="mobile-drawer-footer">
                {isAndroid && <button type="button" className="text-button" onClick={() => { setMenuOpen(false); setHelpOpen(true); }}>
                  <CircleHelp size={17}/> Đặt cọc và hoàn tiền
                </button>}
                <Link className="button primary full-width" to="/tim-san">
                  <Ticket size={16} /> Đặt sân ngay
                </Link>
                {!user && (
                  <button
                    className="button secondary full-width"
                    type="button"
                    onClick={() => { setMenuOpen(false); setAuthMode('login'); }}
                  >
                    <LogIn size={16} /> Đăng nhập / Đăng ký
                  </button>
                )}
              </div>
            </aside>
          </>
        )}

        </>}
        {/* ROUTES */}
        <main id="main-content">
          <Routes>
            <Route path="/" element={<Explorer />} />
            <Route path="/tim-san" element={<Explorer catalogMode />} />
            <Route path="/yeu-thich" element={<Explorer savedOnly />} />
            <Route path="/san/:id" element={<FacilityPage />} />
            <Route path="/lich-dat" element={<BookingsPage />} />
            <Route path="/dong-doi" element={<Community />} />
            <Route path="/quan-ly" element={<ManagementAccess />} />
            <Route path="/admin/*" element={<ManagementAccess role={ADMIN}><AdminPage /></ManagementAccess>} />
            <Route path="/chu-san/*" element={<ManagementAccess role={OWNER}><OwnerPage /></ManagementAccess>} />
            <Route path="/check-in" element={<CheckInPage />} />
            <Route path="/tai-khoan" element={<ProfilePage />} />
            <Route
              path="*"
              element={
                <div className="container page-body">
                  <div className="state-box">
                    <h1>Không tìm thấy trang</h1>
                    <p>Đường dẫn bạn tìm không tồn tại hoặc đã được thay đổi.</p>
                    <Link className="button primary" to="/">Về trang chủ</Link>
                  </div>
                </div>
              }
            />
          </Routes>
        </main>

        {isAndroid && !workspace && (
          <nav className="phone-tabs" aria-label="Điều hướng ứng dụng">
            {[...navItems.slice(0, 4), {to:'/tai-khoan', label:'Cá nhân', icon:UserRound}].map(({to, label, icon:Icon}) => (
              <NavLink key={to} to={to} end replace={location.pathname === to}
                className={({isActive}) => isActive || (to === '/tim-san' && location.pathname.startsWith('/san/')) ? 'current' : ''}>
                <span><Icon size={21} /></span>{label}
              </NavLink>
            ))}
          </nav>
        )}
        {!isAndroid && !workspace && <footer className="site-footer">
          <div className="container">
            <div className="footer-grid">
              <div className="footer-brand">
                <Brand />
                <p className="footer-desc">
                  Tìm sân cầu lông, pickleball, bóng bàn và kết nối với người chơi tại TP.HCM và Dĩ An, Bình Dương.
                </p>
                <nav className="footer-social" aria-label="Mạng xã hội">
                  <a href="https://facebook.com/" target="_blank" rel="noopener noreferrer" aria-label="Facebook">
                    <Facebook size={19} aria-hidden="true" />
                  </a>
                  <a href="https://youtube.com/" target="_blank" rel="noopener noreferrer" aria-label="YouTube">
                    <Youtube size={21} aria-hidden="true" />
                  </a>
                  <a href="https://x.com/" target="_blank" rel="noopener noreferrer" aria-label="X">
                    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
                      <path fillRule="evenodd" d="M2 2h6.6l5.1 7.1L20 2h2l-7.4 8.4L23 22h-6.6l-5.5-7.6L4.2 22H2l8-9L2 2Zm3.1 1.6 12.1 16.8h2.7L7.8 3.6H5.1Z" />
                    </svg>
                  </a>
                </nav>
              </div>

              <div className="footer-col">
                <h2>Khám phá</h2>
                <div className="footer-links">
                  <Link to="/tim-san">Tìm sân</Link>
                  <Link to="/lich-dat">Lịch đặt</Link>
                  <Link to="/dong-doi">Ghép đội</Link>
                  <Link to="/yeu-thich">Sân đã lưu</Link>
                </div>
              </div>

              <div className="footer-col">
                <h2>Đối tác &amp; hỗ trợ</h2>
                <div className="footer-links">
                  <Link to={partnerHome || '/quan-ly'}>{user?.role === ADMIN ? 'Quản trị' : 'Quản lý sân'}</Link>
                  <button type="button" onClick={() => setHelpOpen(true)}>Đặt cọc &amp; hoàn tiền</button>
                </div>
              </div>

              <div className="footer-col footer-contact">
                <h2>Liên hệ</h2>
                <address className="footer-links">
                  <a href="tel:0908765617"><Phone size={17} aria-hidden="true" />0908765617</a>
                  <a href="mailto:vyphan.patiny@gmail.com"><Mail size={17} aria-hidden="true" />vyphan.patiny@gmail.com</a>
                  <a href="https://www.google.com/maps/search/?api=1&amp;query=Đông+Hoà%2C+TP+HCM" target="_blank" rel="noopener noreferrer">
                    <MapPin size={17} aria-hidden="true" />Đông Hoà, TP HCM
                  </a>
                </address>
              </div>
            </div>

            <div className="footer-bottom">
              <span>© {new Date().getFullYear()} Sân Nhà</span>
              <span>Cầu lông · Pickleball · Bóng bàn</span>
            </div>
          </div>
        </footer>}
      </div>

      {!isAndroid && support}
      {authMode && <AuthModal registerOwner={authMode === 'registerOwner'} onClose={() => setAuthMode(null)} />}
      {helpOpen && (
        <Modal title="Quy chế đặt sân & hoàn cọc 40.000đ" onClose={() => setHelpOpen(false)}>
          <div className="help-steps">
            <div>
              <Search size={22} />
              <h3>1. Gửi yêu cầu miễn phí</h3>
              <p>Chọn bộ môn, khu vực và khung giờ trống rồi để lại số điện thoại liên hệ mà không tốn phí trước.</p>
            </div>
            <div>
              <CalendarDays size={22} />
              <h3>2. Xác nhận và giữ sân trong 5 phút</h3>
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

export function AuthModal({ onClose, registerOwner = false }) {
  const { login, notify } = useApp();
  const [recover, setRecover] = useState(false);
  const [register, setRegister] = useState(registerOwner);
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

  if (recover) return <Recovery onClose={onClose} back={() => setRecover(false)}/>;
  return (
    <Modal title={register ? 'Tạo tài khoản Sân Nhà' : 'Đăng nhập Sân Nhà'} onClose={onClose}>
      <p className="modal-description">{registerOwner
        ? 'Với vai trò Đối tác chủ sân, bạn có thể đăng ký cụm sân và quản lý lịch đặt.'
        : 'Lưu sân quen, nhận vé QR check-in và tham gia bảng kèo ghép đội.'}</p>
      {isDemo ? (
        <>
          <div className="auth-illustration">
            <SportIcon size={52} />
            <span>Thẻ thành viên trải nghiệm Minh Anh</span>
          </div>
          <p className="notice">
            Bản trải nghiệm sử dụng tài khoản và dữ liệu mẫu ngay trên thiết bị, không cần mật khẩu.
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
              <select name="role" defaultValue={registerOwner ? 'FACILITY_MANAGER' : 'PLAYER'}>
                <option value="PLAYER">Người chơi (Đặt sân &amp; ghép đội)</option>
                <option value="FACILITY_MANAGER">Đối tác chủ sân</option>
              </select>
            </label>
          )}
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button primary full-width" disabled={busy}>
            {busy ? <LoaderCircle className="spin" size={18} /> : null}
            {register ? 'Tạo tài khoản' : 'Đăng nhập'}
          </button>
          {!register && <button type="button" disabled={busy} className="text-button" onClick={() => {setError(''); setRecover(true);}}>Quên mật khẩu?</button>}
          <p className="auth-switch">
            {register ? 'Đã có tài khoản?' : 'Chưa có tài khoản?'}{' '}
            <button type="button" onClick={() => { setRegister(!register); setError(''); }}>
              {register ? 'Đăng nhập' : 'Đăng ký ngay'}
            </button>
          </p>
        </form>
      )}
    </Modal>
  );
}
