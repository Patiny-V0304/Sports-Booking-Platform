import { useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { request } from '../api/client';
import { buildCalendar } from '../api/calendar';
import { SPORTS, today, addDays } from '../api/domain';
import { useApp } from '../context';
import { Modal } from './ui';

export default function FacilityForm({ type, facilityId, onClose, current, court }) {
  const { refresh, notify } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const initial = type === 'edit' ? current : null;
  const titles = {
    edit: 'Cập nhật cụm sân',
    extend: 'Thêm lịch · ' + court?.courtName,
    facility: 'Đăng ký cụm sân đối tác mới',
    court: 'Mở thêm sân con & khung giờ',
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
              Đơn giá mỗi ca 60 phút (từ 40.000 đ)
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

        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button primary full-width" disabled={busy}>
          {busy && <LoaderCircle className="spin" size={17} />}
          {type === 'facility' ? 'Gửi hồ sơ đăng ký' : 'Lưu cấu hình'}
        </button>
      </form>
    </Modal>
  );
}
