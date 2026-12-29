import { useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { isDemo } from '../api/client';
import { bookingAmounts, ownerActionAvailable } from '../api/payment-state.js';
import { STATUS, ticketLabel, bookingNotice, dateLabel, timeLabel, money, normalizeText } from '../api/domain';
import { ErrorState, EmptyState, Loading } from './ui';
import OwnerBookingAction from './OwnerBookingAction';

export default function BookingLedger({bookings, rows, initialDay = '', initialStatus = ''}) {
  const [bookingAction,setBookingAction] = useState(null);
  const [query,setQuery] = useState('');
  const [day,setDay] = useState(initialDay);
  const [status,setStatus] = useState(initialStatus);
  const list = rows.filter(b => (!status || b.status === status) && (!day || day === b.playDate) &&
    normalizeText([b.bookingCode,b.courtName,b.contactName,b.contactPhone].join(' ')).includes(normalizeText(query.trim())));
  const waiting = new Map();
  for (const b of rows) {
    if (b.status === 'REQUESTED') waiting.set(b.slotId, (waiting.get(b.slotId) || 0) + 1);
  }
  function action(booking,type) { setBookingAction({booking,type}); }
  return <>
    <section className="panel ops">
      <h2>Danh sách đặt sân</h2>
      <div className="ledger-filters">
        <label>Tìm vé<input type="search" value={query} placeholder="Mã vé, sân, khách, điện thoại" onChange={e => setQuery(e.target.value)}/></label>
        <label>Ngày chơi<input type="date" value={day} onChange={e => setDay(e.target.value)}/></label>
        <label>Trạng thái<select value={status} onChange={e => setStatus(e.target.value)}>
          <option value="">Tất cả trạng thái</option>
          {Object.entries(STATUS).map(([value,label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <button className="text-button" onClick={() => {setQuery('');setDay('');setStatus('');}}>Xóa lọc</button>
      </div>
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
          title={rows.length ? 'Không có vé phù hợp' : 'Chưa phát sinh vé đặt sân'}
          description={rows.length ? 'Hãy thử thay đổi bộ lọc.' : 'Yêu cầu của người chơi sẽ xuất hiện tại đây.'}
        />
      ) : (
        <div className="table-scroll booking-ledger">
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
                      {ticketLabel(b)}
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
    {bookingAction && <OwnerBookingAction {...bookingAction} onClose={() => setBookingAction(null)} />}
  </>;
}
