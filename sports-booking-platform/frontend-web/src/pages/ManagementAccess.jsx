import { Link, Navigate } from 'react-router-dom';
import { ShieldCheck, Building2 } from 'lucide-react';
import { useApp } from '../context';
import { isDemo } from '../api/client';
import { demoUser } from '../api/demo';
import { ADMIN, OWNER, managementHome } from '../api/management';
import { EmptyState } from '../components/ui';
import './Management.css';

export default function ManagementAccess({role, children}) {
  const {user, login, openAuth} = useApp();
  const home = managementHome(user?.role);
  if (!role && home) return <Navigate to={home} replace/>;
  if (role && role === user?.role) return children;
  const admin = role === ADMIN;
  return <div className="container page-body">
    <EmptyState icon={admin ? ShieldCheck : Building2}
      title={admin ? 'Khu vực quản trị hệ thống' : role ? 'Khu vực chủ sân' : 'Điều hành Sân Nhà'}
      description={user ? 'Tài khoản hiện tại không có quyền truy cập khu vực này.' :
        'Đăng nhập bằng tài khoản '+(admin ? 'quản trị viên' : role ? 'chủ sân' : 'chủ sân hoặc quản trị viên')+' để tiếp tục.'}>
      {!user ? <button className="button primary" onClick={openAuth}>Đăng nhập</button> :
        home ? <Link className="button primary" to={home}>Về trang điều hành của tôi</Link> :
        isDemo && !admin ? <button className="button primary" onClick={() => login({...demoUser,role:OWNER})}>Trải nghiệm với vai trò Chủ sân mẫu</button> :
        <Link className="button secondary" to="/tai-khoan">Xem tài khoản</Link>}
    </EmptyState>
  </div>;
}
