import { useState } from 'react';
import { useApp } from '../context';
import { request } from '../api/client';
import { useLoad, Loading, ErrorState } from './ui';

const roles = { PLAYER:'Người chơi', FACILITY_MANAGER:'Chủ sân', ADMIN:'Quản trị viên' };
export default function Accounts() {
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
