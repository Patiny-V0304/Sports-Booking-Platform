import { useState } from 'react';
import { api } from '../api/client';
import { money, dateLabel, timeLabel } from '../api/domain';
import { useApp } from '../context';
import { Modal, useLoad, Loading, ErrorState } from './ui';

const titles = { confirm: 'Xác nhận đã liên hệ khách', cancel: 'Chủ sân hủy lịch đặt', 'no-show': 'Ghi nhận khách vắng mặt', complete: 'Hoàn tất lượt chơi' };
export default function OwnerBookingAction({ booking, type, onClose }) {
  const { refresh, notify } = useApp();
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const preview = useLoad(() => type === 'cancel' ? api.cancelPreview(booking.id, 'OWNER_CANCEL') : null, [booking.id, type]);
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const actions = { confirm: api.confirmBooking, cancel: api.ownerCancel, 'no-show': api.markNoShow, complete: api.completeBooking };
      const result = await actions[type](booking.id);
      refresh(); onClose();
      if (type === 'cancel') {
        notify(Number(result.refundAmount) > 0 ? 'Đã hủy sân và ghi nhận yêu cầu hoàn cọc.' : 'Đã hủy sân.');
      } else {
        notify(type === 'confirm' ? 'Đã giữ sân 5 phút. Khách có thể cọc 40.000đ trong lịch đặt.' : 'Đã cập nhật đơn và số dư chủ sân.');
      }
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  return <Modal title={titles[type]} onClose={onClose}>
    <p>{booking.bookingCode} · {booking.courtName} · {dateLabel(booking.playDate)} · {timeLabel(booking.startTime)}–{timeLabel(booking.endTime)}</p>
    <form className="form-stack" onSubmit={submit}>
      {type === 'confirm' && <><p><strong>{booking.contactName}</strong> · <a href={`tel:${booking.contactPhone}`}>{booking.contactPhone}</a></p>{booking.note && <p>{booking.note}</p>}<p className="notice">Xác nhận sẽ đóng các yêu cầu khác cùng ca và giữ sân 5 phút để khách cọc 40.000đ. Hết hạn chưa cọc, sân sẽ mở lại.</p><label className="check-label"><input name="confirmedCall" type="checkbox" required /> <span>Tôi đã liên hệ khách và thống nhất lịch chơi.</span></label></>}
      {type === 'cancel' && (preview.loading ? <Loading /> : preview.error ? <ErrorState message={preview.error} retry={preview.reload} /> : <div className="receipt"><div><span>Cọc đã nhận</span><strong>{money(booking.depositPaid)}</strong></div><div><span>Hoàn lại cho khách</span><strong>{money(preview.data.estimatedRefundAmount)}</strong></div><p className="muted">Khoản hoàn được xử lý sau khi hủy; kết quả sẽ cập nhật khi admin ghi nhận đã hoàn tiền.</p></div>)}
      {type === 'no-show' && <p className="notice">Xác nhận khách chưa check-in sau giờ bắt đầu ít nhất 15 phút. Cọc 40.000đ được chia: chủ sân 20.000đ, admin 20.000đ.</p>}
      {type === 'complete' && <p className="notice">Xác nhận lượt chơi đã kết thúc và hệ thống đã ghi nhận đủ tiền. Doanh thu chủ sân được quyết toán sau hoa hồng 10%.</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="modal-actions"><button type="button" className="button secondary" onClick={onClose}>Quay lại</button><button className="button primary" disabled={busy || (type === 'cancel' && (preview.loading || !!preview.error))}>{busy ? 'Đang xử lý…' : titles[type]}</button></div>
    </form>
  </Modal>;
}
