import { useState } from 'react';
import { request } from '../api/client';
import { useApp } from '../context';
import { useLoad, Loading, ErrorState } from './ui';

export default function FacilityApprovals() {
  const {notify,refresh,version} = useApp();
  const [busy,setBusy] = useState('');
  const pending = useLoad(() => request('/admin/facilities?status=PENDING_APPROVAL'), [version], {pollInterval:30000});
  async function approval(id, status) {
    if (status === 'REJECTED' && !window.confirm('Từ chối hồ sơ đăng ký cụm sân này?')) return;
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
  return <section className="panel">
  <h2>Hồ sơ cụm sân chờ duyệt</h2>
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
</section>;
}
