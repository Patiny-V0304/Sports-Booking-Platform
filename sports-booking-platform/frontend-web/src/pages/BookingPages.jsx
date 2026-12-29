import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  MapPin,
  Heart,
  CalendarDays,
  Clock3,
  ShieldCheck,
  Check,
  Copy,
  LoaderCircle,
  ChevronLeft,
  ChevronRight,
  Info,
  Share2,
  Sun,
  MoonStar,
  Star,
  ReceiptText,
  Trophy,
  ArrowLeft,
  ArrowRight,
  ExternalLink,
} from 'lucide-react';
import { demoUser } from '../api/demo';
import { OWNER } from '../api/management';
import { QrImage } from '../components/PaymentUI';
import { FacilityReviews, ReviewModal, Stars } from '../components/FacilityReviews';
import { findVenue, mapLinks } from '../api/venues';
import { readVenueUrl, venueUrl } from '../api/venue-url';
import { VenueMap, VenuePlan, VenueRates } from '../components/VenueDetails';
import { bookingAmounts } from '../api/payment-state.js';
import { checkInUrl } from '../api/check-in.js';
import { api, enrichFacility, isAndroid, isDemo, request } from '../api/client';
import {
  SPORTS,
  ticketLabel, bookableSlots,
  today,
  addDays,
  dateLabel,
  money,
  timeLabel,
  bookingStatus,
  bookingNotice,
  cancelPreview,
  isDateString,
} from '../api/domain';
import { useApp } from '../context';
import { useLoad, Loading, ErrorState, EmptyState, Modal, SportIcon } from '../components/ui';

function dayOfWeekInfo(dayStr) {
  const d = new Date(`${dayStr}T12:00:00`);
  const dow = d.getDay();
  const labels = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  return {
    short: labels[dow],
    isSat: dow === 6,
    isSun: dow === 0,
    num: dayStr.slice(8),
    month: dayStr.slice(5, 7),
  };
}

function summarizePricing(slots, sports = []) {
  if (!slots || !slots.length) return [];
  const groups = new Map();
  for (const s of slots) {
    const sport = s.sportType || sports[0] || 'BADMINTON';
    const hour = Number((s.startTime || '07:00').slice(0, 2));
    const isPeak = hour >= 17;
    const key = `${sport}|${isPeak ? 'peak' : 'day'}`;
    if (!groups.has(key)) {
      groups.set(key, {
        sport,
        isPeak,
        start: s.startTime,
        end: s.endTime,
        prices: new Set(),
      });
    }
    const entry = groups.get(key);
    if (s.startTime < entry.start) entry.start = s.startTime;
    if (s.endTime > entry.end) entry.end = s.endTime;
    entry.prices.add(Number(s.price));
  }
  return Array.from(groups.values()).map(g => {
    const arr = [...g.prices].sort((a, b) => a - b);
    return {
      sport: g.sport,
      isPeak: g.isPeak,
      window: `${timeLabel(g.start)} – ${timeLabel(g.end)}`,
      priceLabel: arr.length > 1 ? `${money(arr[0])} – ${money(arr[arr.length - 1])}` : money(arr[0]),
    };
  });
}

function calendarWeek(date) {
  return Math.max(0, Math.floor((Date.parse(date) - Date.parse(today())) / (7 * 86400000)));
}

export function FacilityPage() {
  const { id: key } = useParams();
  const location = useLocation();
  const route = readVenueUrl(key, location.search, isDemo);
  if (!route) {
    return <div className="container page-body">
      <EmptyState title="Đường dẫn sân không hợp lệ" description="Hãy chọn lại cụm sân trong danh sách.">
        <Link className="button primary" to="/tim-san">Tìm sân</Link>
      </EmptyState>
    </div>;
  }
  if (location.pathname + location.search !== route.url) return <Navigate replace to={route.url} />;
  return <VenueBooking key={route.id + (route.rescheduleId || '')} {...route} />;
}

function VenueBooking({ id, date, rescheduleId, slotId: suggestedSlot }) {
  const navigate = useNavigate();
  const location = useLocation();
  const slotId = suggestedSlot || location.state?.slotId;
  const [weekOffset, setWeekOffset] = useState(() => calendarWeek(date));
  useEffect(() => setWeekOffset(calendarWeek(date)), [date]);
  const [tab, setTab] = useState(location.state?.tab === 'reviews' ? 'reviews' : 'booking');
  const [court, setCourt] = useState('');
  const [contactName, setContactName] = useState(null);
  const [contactPhone, setContactPhone] = useState('');
  const [note, setNote] = useState('');
  const [voucher, setVoucher] = useState('');
  const [matchmaking, setMatchmaking] = useState(false);
  const [busy, setBusy] = useState(false);

  const { user, openAuth, favorites, toggleFavorite, notify, refresh, version } = useApp();

  const facility = useLoad(() => api.facility(id), [id, version]);
  const schedule = useLoad(async () => ({ date, slots: await api.slots(id, date) }),
    [id, date, version], { pollInterval: 10000 });
  // Never show or submit slots from the last day while the new request starts.
  const slots = schedule.data?.date === date ? bookableSlots(schedule.data.slots, rescheduleId ? 120 : 30) : [];
  const loadingSlots = schedule.loading || schedule.data?.date !== date;

  function chooseDate(day) {
    if (!isDateString(day) || day < today() || day === date) return;
    navigate(venueUrl(id, { date: day, rescheduleId }));
  }

  function setSlotId(nextId) {
    // A manual selection replaces any chat suggestion without exposing the slot in the URL.
    navigate(venueUrl(id, { date, rescheduleId }), { replace: true, state: { slotId: nextId } });
  }

  const selected = slots.find(s => s.slotId === slotId && s.status === 'AVAILABLE');
  const [offer, setOffer] = useState(null);
  const code = voucher.trim();
  const quoteKey = JSON.stringify([selected?.slotId, selected?.price, code, user?.userId]);
  const quote = offer?.key === quoteKey ? offer : null;
  const checkingRequired = !rescheduleId && !!code && !quote;
  const [quoteError,setQuoteError] = useState('');
  async function preview() {
    if (!user) return openAuth();
    setBusy(true);
    try {
      const price = await request('/bookings/quote', { method:'POST', body:JSON.stringify({ slotId:selected.slotId, voucherCode:code }) });
      if (Number(price.courtPrice) !== Number(selected.price)) {
        schedule.reload();
        throw new Error('Giá ca đã thay đổi. Vui lòng kiểm tra lại mã.');
      }
      setQuoteError('');
      setOffer({ ...price, key:quoteKey });
    } catch (err) { setOffer(null); setQuoteError(err.message); notify(err.message,true); } finally { setBusy(false); }
  }
  const courts = [...new Set(slots.map(s => s.courtName))].sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }));
  const activeCourt = selected?.courtName || (courts.includes(court) ? court : courts[0] || '');
  const courtSlots = slots.filter(s => !activeCourt || s.courtName === activeCourt);

  async function shareLink() {
    if (isAndroid) {
      const text = [f.name, f.address, dateLabel(date, {year:'numeric'}), mapLinks(f).search].join('\n');
      window.location.href = 'sannha://share?' + new URLSearchParams({text});
      return;
    }
    try {
      await navigator.clipboard.writeText(new URL(venueUrl(id, { date }), window.location.origin).href);
      notify('Đã sao chép đường dẫn cụm sân.');
    } catch {
      notify('Không thể tự sao chép đường dẫn trên trình duyệt này.', true);
    }
  }

  async function book() {
    if (!user) return openAuth();
    if (!selected || schedule.refreshError || busy) return;
    if (!rescheduleId && code && !quote) return notify('Kiểm tra mã ưu đãi trước khi gửi yêu cầu.',true);
    setBusy(true);
    try {
      if (rescheduleId) {
        await api.reschedule(rescheduleId, selected.slotId, f, date);
        refresh();
        notify('Đã đổi sang khung giờ mới thành công!');
        navigate('/lich-dat');
      } else {
        await api.createBooking(
          {
            slotId: selected.slotId,
            hasMatchmaking: matchmaking,
            voucherCode: code || null,
            expectedTotal: quote?.total ?? selected.price,
            contactName: (contactName ?? user.fullName).trim(),
            contactPhone: contactPhone.trim(),
            note: note.trim(),
          },
          user,
          f,
          date
        );
        refresh();
        notify('Đã gửi yêu cầu. Sân chỉ được giữ khi chủ sân xác nhận.');
        navigate('/lich-dat');
      }
    } catch (e) {
      notify(e.message, true);
      schedule.reload();
      setOffer(null);
    } finally {
      setBusy(false);
    }
  }

  if (facility.loading) {
    return <div className="container page-body"><Loading /></div>;
  }
  if (facility.error) {
    return <div className="container page-body"><ErrorState message={facility.error} retry={facility.reload} /></div>;
  }

  const f = isDemo ? facility.data : enrichFacility(facility.data, slots);
  const venue = findVenue(f.id);
  const availablePrices = slots.filter(s => s.status === 'AVAILABLE').map(s => Number(s.price));
  const pricingRows = summarizePricing(slots, f.sports);
  const stripStart = addDays(today(), weekOffset * 7);
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(stripStart, i));

  return (
    <div className="detail-wrap">
      {/* 3-STEP TICKET PROGRESS */}
      <div className="bk-progress-wrap">
        <div className="bk-progress" aria-label="Tiến trình đặt sân">
          <div className="bk-step done">
            <span className="bk-step-circle"><Check size={14} /></span>
            <span>Chọn cụm sân</span>
          </div>
          <div className="bk-step-line done" />
          <div className={`bk-step ${selected ? 'done' : 'active'}`}>
            <span className="bk-step-circle">{selected ? <Check size={14} /> : '02'}</span>
            <span>Chốt khung giờ</span>
          </div>
          <div className={`bk-step-line ${selected ? 'done' : ''}`} />
          <div className={`bk-step ${selected ? 'active' : ''}`}>
            <span className="bk-step-circle">03</span>
            <span>{rescheduleId ? 'Xác nhận đổi giờ' : 'Gửi vé yêu cầu'}</span>
          </div>
        </div>
      </div>

      <div className="container-narrow">
        {/* BREADCRUMB */}
        <div className="breadcrumb-trail light-bg">
          <Link to="/">Trang chủ</Link>
          <ChevronRight size={14} />
          <Link to="/tim-san">Tìm sân</Link>
          <ChevronRight size={14} />
          <strong>{f.name}</strong>
        </div>

        {/* HERO COVER PHOTO */}
        <div className="detail-cover-box">
          <img
            src={f.image || '/images/hero-court.jpg'}
            alt={`Không gian minh họa ${f.name}`}
            onError={e => { e.currentTarget.src = '/images/table-tennis.svg'; }}
          />
          <span className="detail-cover-label">Ảnh minh họa · {f.isOutdoor ? 'Ngoài trời' : 'Trong nhà'}</span>
          <button
            type="button"
            className={`field-fav ${favorites.includes(id) ? 'saved' : ''}`}
            style={{ top: 16, right: 16, width: 42, height: 42 }}
            aria-label={favorites.includes(id) ? 'Bỏ lưu sân' : 'Lưu sân'}
            onClick={() => toggleFavorite(id)}
          >
            <Heart size={20} fill={favorites.includes(id) ? 'currentColor' : 'none'} />
          </button>
        </div>

        {/* VENUE INFO BAR */}
        <div className="detail-head">
          <div className="detail-head-main">
            <span className="detail-sport-badge">
              <SportIcon type={f.sports?.[0]} size={25} />
            </span>
            <div>
              <h1>{f.name}</h1>
              <div className="detail-meta-row">
                <button type="button" className="text-button venue-score" onClick={() => setTab('reviews')}>
                  <Star size={16} fill="currentColor" className="star-icon" />
                  {Number(f.ratingAvg) > 0 ? Number(f.ratingAvg).toFixed(1) + ' / 5' : 'Chưa có đánh giá'}
                </button>
                <span>
                  <MapPin size={15} className="pin-icon" />
                  <a className="venue-pin" href={mapLinks(f).search} target="_blank" rel="noopener noreferrer">{f.address} <ExternalLink size={13} /></a>
                </span>
                <span>
                  {f.sports?.map(s => SPORTS[s]).join(' · ') || 'Cụm sân thể thao'} · {f.isOutdoor ? 'Ngoài trời' : 'Mái che'}
                </span>
              </div>
            </div>
          </div>

          <button type="button" className="button secondary compact" onClick={shareLink}>
            <Share2 size={15} /> Chia sẻ sân
          </button>
        </div>

        {venue && <p className="venue-disclaimer">Địa điểm có thật · Sơ đồ, giá và lịch đặt được mô phỏng. Vé thử không có giá trị tại sân.</p>}
        {rescheduleId && (
          <div className="notice" style={{ marginTop: 0 }}>
            <Info size={18} />
            <span>Bạn đang đổi lịch cho vé cũ. Ca mới phải cách hiện tại ít nhất 2 tiếng. Chọn khung giờ trống <strong>cùng cụm sân, cùng bộ môn và cùng mức giá</strong>.</span>
          </div>
        )}

        {/* BLUEPRINT TABS */}
        <div className="detail-tabs" role="tablist" aria-label="Thông tin cụm sân">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'booking'}
            className={tab === 'booking' ? 'active' : ''}
            onClick={() => setTab('booking')}
          >
            <CalendarDays size={16} /> Sơ đồ &amp; đặt sân
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'pricing'}
            className={tab === 'pricing' ? 'active' : ''}
            onClick={() => setTab('pricing')}
          >
            <ReceiptText size={16} /> Biểu phí khung giờ
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'info'}
            className={tab === 'info' ? 'active' : ''}
            onClick={() => setTab('info')}
          >
            <MapPin size={16} /> Google Maps
          </button>
          <button type="button" role="tab" aria-selected={tab === 'reviews'}
            className={tab === 'reviews' ? 'active' : ''} onClick={() => setTab('reviews')}>
            <Star size={16} /> Đánh giá
          </button>
        </div>

        {/* 2-COLUMN BOOKING WORKSPACE */}
        <div className="bk-grid">
          <div>
            {tab === 'booking' && (
              <section className="bk-card">
                <h2 className="bk-card-title">Sơ đồ sân con &amp; khung giờ</h2>
                <p className="bk-card-sub">{venue ? 'Chạm vào sơ đồ để chọn vị trí, sau đó chọn ngày và ca trống.' : 'Chọn sân con, ngày và ca trống.'}</p>
                {venue && <VenuePlan venue={venue} activeCourt={activeCourt} slots={slots}
                  onPick={name => { setCourt(name); setSlotId(null); }} />}

                {/* Sub-court Number Plates */}
                {schedule.refreshError && <p className="notice" role="alert">Chưa cập nhật được lịch. <button type="button" className="text-button" onClick={schedule.reload}>Tải lại</button></p>}
                {!loadingSlots && slotId && !selected && <p className="notice" role="status">Ca đã chọn không còn trống. Bạn chọn ca khác nhé.</p>}
                {courts.length > 0 && (
                  <div className="subcourt-group" role="group" aria-label="Chọn sân con">
                    {courts.map((c, idx) => {
                      const isActive = activeCourt === c;
                      return (
                        <button
                          key={c}
                          type="button"
                          aria-pressed={isActive}
                          className={`subcourt-pill ${isActive ? 'active' : ''}`}
                          onClick={() => { setCourt(c); setSlotId(null); }}
                        >
                          {isActive ? <Check size={14} /> : <span className="mono">{String(idx + 1).padStart(2, '0')}</span>}
                          <span>{c}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* 7-Day Date Strip */}
                <div className="date-strip-bar">
                  <button
                    type="button"
                    className="date-nav-btn"
                    aria-label="Tuần trước"
                    disabled={weekOffset === 0}
                    onClick={() => setWeekOffset(w => Math.max(0, w - 1))}
                  >
                    <ChevronLeft size={17} />
                  </button>
                  <div className="date-strip">
                    {weekDays.map(day => {
                      const info = dayOfWeekInfo(day);
                      const isActive = day === date;
                      return (
                        <button
                          key={day}
                          aria-label={dateLabel(day, { weekday: 'long', year: 'numeric' })}
                          aria-current={day === today() ? 'date' : undefined}
                          aria-pressed={isActive}
                          type="button"
                          className={`date-card ${info.isSat ? 'sat' : ''} ${info.isSun ? 'sun' : ''} ${isActive ? 'active' : ''}`}
                          onClick={() => chooseDate(day)}
                        >
                          <span>{info.short}</span>
                          <strong>{info.num}<b className="date-month">/{info.month}</b></strong>
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    className="date-nav-btn"
                    aria-label="Tuần sau"
                    onClick={() => setWeekOffset(w => w + 1)}
                  >
                    <ChevronRight size={17} />
                  </button>
                </div>

                {/* Selected Date Heading + Native Date Picker */}
                <div className="date-heading-bar">
                  <span className="date-heading-title">
                    <CalendarDays size={18} />
                    {dateLabel(date, { weekday: 'long', year: 'numeric' })}
                  </span>
                  <label className="date-picker-inline" htmlFor="detail-date-input">
                    <input
                      id="detail-date-input"
                      name="playDate"
                      aria-label="Chọn ngày khác"
                      type="date"
                      min={today()}
                      value={date}
                      onChange={e => chooseDate(e.target.value)}
                    />
                  </label>
                </div>

                {/* Time-Slot Matrix */}
                {schedule.error ? (
                  <ErrorState message={schedule.error} retry={schedule.reload} />
                ) : loadingSlots ? (
                  <Loading />
                ) : !courtSlots.length ? (
                  <EmptyState
                    title="Ngày này chưa mở khung giờ"
                    description="Hãy chọn một ngày khác trên dải lịch phía trên hoặc thử lại sau."
                  />
                ) : (
                  <>
                    <div className="slot-grid">
                      {courtSlots.map(s => {
                        const isSelected = selected?.slotId === s.slotId;
                        const isLocked = s.status === 'LOCKED';
                        const isAvailable = s.status === 'AVAILABLE';
                        return (
                          <button
                            key={s.slotId}
                            type="button"
                            className={`slot-btn ${isSelected ? 'selected' : ''} ${isLocked ? 'locked' : ''}`}
                            disabled={!isAvailable}
                            aria-pressed={isSelected}
                            onClick={() => { setCourt(s.courtName); setSlotId(s.slotId); }}
                          >
                            <strong>{timeLabel(s.startTime)}–{timeLabel(s.endTime)}</strong>
                            <span>
                              {isSelected
                                ? 'ĐANG CHỌN'
                                : isLocked
                                ? 'Đang giữ chỗ'
                                : s.status === 'BOOKED'
                                ? 'Đã kín'
                                : s.status === 'MAINTENANCE' ? 'Bảo trì'
                                : s.status === 'TOO_SOON' ? 'Quá sát giờ'
                                : s.status === 'UNAVAILABLE'
                                ? 'Đã qua giờ'
                                : money(s.price)}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="slot-legend" aria-label="Chú thích trạng thái khung giờ">
                      <span><i className="legend-swatch avail" /> Còn trống</span>
                      <span><i className="legend-swatch busy" /> Đã đặt / đã qua</span>
                      <span><i className="legend-swatch locked" /> Đang giữ chỗ</span>
                      <span><i className="legend-swatch selected" /> Đang chọn</span>
                    </div>

                    <div className="info-callout">
                      <Info size={18} />
                      {selected ? (
                        <span>
                          Đã chọn <strong>{selected.courtName}</strong> · Khung{' '}
                          <strong className="mono">{timeLabel(selected.startTime)} – {timeLabel(selected.endTime)}</strong> — Phí sân:{' '}
                          <strong>{checkingRequired ? 'Chờ kiểm tra mã' : money(quote?.total ?? selected.price)}</strong> (Cọc sau xác nhận {money(quote?.depositAmount ?? 40000)})
                        </span>
                      ) : (
                        <span>
                          Đang xem bảng giờ của <strong>{activeCourt || f.name}</strong>. Chạm vào một ô còn trống bên trên để lên vé.
                        </span>
                      )}
                    </div>
                  </>
                )}
              </section>
            )}

            {tab === 'reviews' && <FacilityReviews facilityId={id} />}
            {tab === 'pricing' && (
              <section className="bk-card">
                <h2 className="bk-card-title">Biểu phí theo khung giờ</h2>
                <p className="bk-card-sub">
                  Ngày chơi {dateLabel(date)}. Cọc cố định 40.000đ sau khi chủ sân gọi điện xác nhận.
                </p>
                {venue ? <VenueRates venue={venue} date={date} /> : pricingRows.length ? (
                  <div className="pricing-table-wrap">
                    <table className="pricing-table">
                      <thead>
                        <tr>
                          <th>Bộ môn</th>
                          <th>Khung hoạt động</th>
                          <th style={{ textAlign: 'right' }}>Đơn giá / ca</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pricingRows.map((row, idx) => (
                          <tr key={idx}>
                            <td>
                              <span className="tag-sport">{SPORTS[row.sport] || row.sport}</span>
                            </td>
                            <td>
                              <span className={`period-badge ${row.isPeak ? 'night' : 'day'}`}>
                                {row.isPeak ? <MoonStar size={16} /> : <Sun size={16} />}
                                {row.isPeak ? 'Khung cao điểm chiều tối' : 'Khung ban ngày'} ({row.window})
                              </span>
                            </td>
                            <td className="price-col">{row.priceLabel}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <EmptyState
                    icon={ReceiptText}
                    title="Chưa có biểu phí cho ngày này"
                    description="Chuyển về tab Sơ đồ giờ sân để chọn ngày đang mở lịch."
                  />
                )}
                <div style={{ marginTop: 20 }}>
                  <button type="button" className="button primary compact" onClick={() => setTab('booking')}>
                    Quay lại chọn khung giờ
                  </button>
                </div>
              </section>
            )}

            {tab === 'info' && (
              <section className="bk-card">
                <h2 className="bk-card-title">Vị trí trên Google Maps</h2>
                <VenueMap facility={f} venue={venue} />
              </section>
            )}
          </div>

          {/* STICKY PERFORATED RECEIPT SIDEBAR */}
          <aside className="bk-sidebar" aria-label="Cuống vé đặt sân">
            <h2 className="bk-sidebar-title">
              <ReceiptText size={20} />
              <span>{rescheduleId ? 'Phiếu đổi khung giờ' : 'Cuống vé giữ sân'}</span>
            </h2>

            <div className="summary-kv">
              <div className="summary-kv-row">
                <span><MapPin size={15} /> Cụm sân</span>
                <strong>{f.name}</strong>
              </div>
              <div className="summary-kv-row">
                <span><Trophy size={15} /> Bộ môn</span>
                <strong>{SPORTS[selected?.sportType || f.sports?.[0]] || 'Thể thao'}</strong>
              </div>
              <div className="summary-kv-row">
                <span><SportIcon type={selected?.sportType || f.sports?.[0]} size={15} /> Sân con</span>
                <strong>{selected?.courtName || activeCourt || '—'}</strong>
              </div>
              <div className="summary-kv-row">
                <span><CalendarDays size={15} /> Ngày chơi</span>
                <strong>{dateLabel(date, { year: 'numeric' })}</strong>
              </div>
              <div className="summary-kv-row">
                <span><Clock3 size={15} /> Khung giờ</span>
                <strong className={selected ? 'highlight-val' : ''}>
                  {selected ? `${timeLabel(selected.startTime)} – ${timeLabel(selected.endTime)}` : 'Chưa chọn ô giờ'}
                </strong>
              </div>
              <div className="summary-kv-row">
                <span>{code ? 'Giá trước ưu đãi' : 'Tổng phí sân'}</span>
                <strong className="highlight-val">
                  {selected ? money(selected.price) : availablePrices.length ? `từ ${money(Math.min(...availablePrices))}/ca` : '—'}
                </strong>
              </div>
              {selected && !rescheduleId && (
                <>
                  {quote && <>
                    <div className="summary-kv-row"><span>Ưu đãi</span><strong>−{money(quote.discount)}</strong></div>
                    <div className="summary-kv-row"><span>Sau giảm</span><strong>{money(quote.total)}</strong></div>
                  </>}
                  <div className="summary-kv-row">
                    <span>Cọc sau xác nhận</span>
                    <strong className="mono" style={{ color: 'var(--cobalt)' }}>{money(quote?.depositAmount ?? 40000)}</strong>
                  </div>
                  <div className="summary-kv-row">
                    <span>Trả tại sân (VietQR)</span>
                    <strong className="mono">{checkingRequired ? 'Chờ kiểm tra mã' : money(quote?.remainingAmount ?? Math.max(0, selected.price - 40000))}</strong>
                  </div>
                </>
              )}
            </div>

            {!rescheduleId && (
              <form id="booking-request" className="sidebar-form-extras" onSubmit={e => { e.preventDefault(); book(); }}>
                <label className="micro-field">
                  <span className="micro-label">Tên người liên hệ</span>
                  <input
                    name="contactName"
                    required={!!user}
                    maxLength={100}
                    value={contactName ?? user?.fullName ?? ''}
                    onChange={e => setContactName(e.target.value)}
                    autoComplete="name"
                    placeholder="Nguyễn Minh Anh"
                  />
                </label>
                <label className="micro-field">
                  <span className="micro-label">SĐT chủ sân gọi xác nhận</span>
                  <input
                    name="contactPhone"
                    type="tel"
                    required={!!user}
                    pattern="[+]?[0-9]{9,15}"
                    maxLength={16}
                    value={contactPhone}
                    onChange={e => setContactPhone(e.target.value)}
                    autoComplete="tel"
                    placeholder="0901234567"
                  />
                </label>
                <label className="micro-field">
                  <span className="micro-label">Ghi chú cho sân (tùy chọn)</span>
                  <input
                    name="note"
                    maxLength={500}
                    value={note}
                    onChange={e => setNote(e.target.value)}
                    placeholder="Ví dụ: Thuê thêm vợt / bóng..."
                  />
                </label>
                {!isDemo && <><label className="micro-field" htmlFor="booking-voucher">
                  <span className="micro-label">Mã ưu đãi (nếu có)</span>
                  <input
                    id="booking-voucher"
                    name="voucherCode"
                    value={voucher}
                    disabled={busy}
                    onChange={e => { setVoucher(e.target.value); setOffer(null); setQuoteError(''); }}
                    onKeyDown={e => {
                      if (e.key === 'Enter' && code && selected && !busy) { e.preventDefault(); preview(); }
                    }}
                    maxLength={30}
                    placeholder="Nhập mã giảm giá..."
                  />
                </label>

                {code && <button type="button" className="button secondary compact" onClick={preview} disabled={!selected || busy}>
                  {quote ? 'Đã giảm ' + money(quote.discount) + ' · Kiểm tra lại' : 'Kiểm tra mã ưu đãi'}
                </button>}
                {code && quoteError && <small className="form-error" role="alert">{quoteError}</small>}
                {quote && <small role="status" className="notice">
                  Tổng {money(quote.total)} · Cọc {money(quote.depositAmount)} · Còn lại {money(quote.remainingAmount)}
                </small>}</>}
                <label className="check-label matchmaking-box">
                  <input
                    name="hasMatchmaking"
                    type="checkbox"
                    checked={matchmaking}
                    onChange={e => setMatchmaking(e.target.checked)}
                  />
                  <span>
                    <strong>Bật tìm đồng đội cho ca này</strong>
                    <small>Cho phép ghim phòng lên bảng kèo sau khi chốt sân.</small>
                  </span>
                </label>
              </form>
            )}

            <div className="sidebar-actions">
              <Link className="button secondary back-btn" to="/tim-san">
                <ArrowLeft size={16} /> Lùi lại
              </Link>
              <button
                type={rescheduleId ? 'button' : 'submit'}
                form={rescheduleId ? undefined : 'booking-request'}
                className="button primary next-btn"
                onClick={rescheduleId ? book : undefined}
                disabled={!selected || busy || loadingSlots || !!schedule.refreshError || (!!user && checkingRequired)}
              >
                {busy && <LoaderCircle className="spin" size={16} />}
                <span>{!user ? 'Đăng nhập để đặt' : rescheduleId ? 'Xác nhận đổi giờ' : 'Gửi yêu cầu 0đ'}</span>
                {!busy && <ArrowRight size={16} />}
              </button>
            </div>

            <p className="sidebar-trust">
              <ShieldCheck size={15} />
              <span>{isDemo ? 'Vé trải nghiệm · Không thu tiền thật' : rescheduleId ? 'Chỉ đổi lịch một lần' : 'Đặt trước ít nhất 30 phút. Chủ sân có tối đa 30 phút để xác nhận, chậm nhất 20 phút trước giờ chơi.'}</span>
            </p>
            {voucher && (
              <p className="small muted" style={{ textAlign: 'center', marginTop: 6, marginBottom: 0 }}>
                Mã được kiểm tra lại khi chủ sân xác nhận.
              </p>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}

export function BookingsPage() {
  const { user, openAuth, openPayment, version, notify, login } = useApp();
  const resource = useLoad(() => (user ? api.bookings() : []), [user?.userId, version], { pollInterval: user ? 10000 : 0 });
  const location = useLocation();
  const [tab, setTab] = useState(location.state?.tab === 'past' ? 'past' : 'upcoming');
  const [reviewing, setReviewing] = useState(null);
  const completed = resource.data?.some(b => b.status === 'COMPLETED');
  const reviews = useLoad(() => (user && completed ? api.myReviews() : []), [user?.userId, completed, version]);
  const byBooking = new Map(reviews.data?.map(r => [r.bookingId, r]));
  const [cancelling, setCancelling] = useState(null);
  const waiting = useRef(new Set());

  useEffect(() => {
    if (!resource.data) return;
    const closed = resource.data.find(b => waiting.current.has(b.id) && bookingStatus(b) === 'EXPIRED');
    waiting.current = new Set(resource.data.filter(b => ['REQUESTED', 'PENDING'].includes(bookingStatus(b))).map(b => b.id));
    if (closed) notify(bookingNotice(closed) + ' Xem lại trong Lịch sử & đã hủy.', true);
  }, [resource.data, notify]);

  const all = (resource.data || []).map(b => ({ ...b, status: bookingStatus(b) }));
  const upcoming = b => ['REQUESTED', 'PENDING', 'BOOKED', 'CHECKED_IN'].includes(b.status) && b.playDate >= today();
  const filtered = all.filter(b => tab === 'all' || (tab === 'upcoming' ? upcoming(b) : !upcoming(b)));

  async function copy(code) {
    try {
      await navigator.clipboard.writeText(code);
      notify('Đã sao chép mã check-in vào bộ nhớ tạm.');
    } catch {
      notify('Chưa sao chép được. Bạn có thể bôi đen mã để chép thủ công.', true);
    }
  }

  return (
    <div>
      <section className="page-banner">
        <div className="container">
          <div className="breadcrumb-trail">
            <Link to="/">Trang chủ</Link>
            <ChevronRight size={14} />
            <span>Vé đặt sân</span>
          </div>
          <div className="page-banner-inner">
            <div>
              <span className="section-kicker on-dark">SỔ VÉ &amp; CHECK-IN</span>
              <h1>Vé đặt sân của tôi</h1>
              <p>Theo dõi cuộc gọi xác nhận từ chủ sân, thanh toán cọc 40.000đ, lấy mã QR check-in hoặc đổi khung giờ.</p>
            </div>
            <Link className="button volt" to="/tim-san">
              <CalendarDays size={17} /> Đặt thêm ca mới
            </Link>
          </div>
        </div>
      </section>

      <div className="container page-body">
        {user && (
          <div className="booking-sync">
            <span>{resource.refreshError || 'Trạng thái vé tự động cập nhật mỗi 10 giây.'}</span>
            <button type="button" className="text-button" onClick={resource.reload}>Làm mới ngay</button>
          </div>
        )}

        <div className="page-tabs" role="group" aria-label="Lọc danh sách vé đặt sân">
          {[
            ['upcoming', 'Ca sắp tới'],
            ['past', 'Lịch sử & đã hủy'],
            ['all', 'Tất cả vé'],
          ].map(([key, label]) => (
            <button key={key} type="button" className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>
              {label}
              {key === 'upcoming' && <span>{all.filter(upcoming).length}</span>}
            </button>
          ))}
        </div>

        {!user ? (
          <EmptyState
            icon={CalendarDays}
            title="Sổ vé đặt sân cá nhân"
            description="Đăng nhập để xem trạng thái xác nhận, tiếp tục cọc 40.000đ hoặc xuất trình mã QR tại sân."
          >
            <button type="button" className="button primary" onClick={openAuth}>Đăng nhập ngay</button>
          </EmptyState>
        ) : resource.loading ? (
          <Loading />
        ) : resource.error ? (
          <ErrorState message={resource.error} retry={resource.reload} />
        ) : !filtered.length ? (
          <EmptyState
            icon={CalendarDays}
            title="Chưa có vé đặt sân trong mục này"
            description="Chọn một cụm sân gần bạn và gửi yêu cầu giữ khung giờ cho trận cầu tiếp theo."
          >
            <Link className="button primary" to="/tim-san">Dò sân trống ngay</Link>
          </EmptyState>
        ) : (
          <div className="booking-list">
            {filtered.map(b => (
              <article className="booking-row" key={b.id}>
                <div className="booking-date">
                  <span>{dateLabel(b.playDate, { month: 'long' }).split(' ').slice(1).join(' ')}</span>
                  <strong>{b.playDate.slice(-2)}</strong>
                  <small>{dateLabel(b.playDate, { weekday: 'short' }).split(',')[0]}</small>
                </div>

                <div className="booking-row-content">
                  <div className="booking-row-heading">
                    <span className="tag-sport">{SPORTS[b.sportType] || 'Thể thao'}</span>
                    <span className={`status-badge status-${b.status.toLowerCase()}`}>{ticketLabel(b)}</span>
                  </div>
                  <h2>{b.facilityName || 'Cụm sân đã chọn'}</h2>
                  {b.status === 'COMPLETED' && byBooking.has(b.id) && (
                    <div className="ticket-review">
                      <Stars value={byBooking.get(b.id).starRating} />
                      {byBooking.get(b.id).comment && <p>{byBooking.get(b.id).comment}</p>}
                    </div>
                  )}
                  <p>
                    <Clock3 size={15} /> <span className="mono">{timeLabel(b.startTime)}–{timeLabel(b.endTime)}</span> <span>·</span>{' '}
                    {b.courtName || 'Sân tiêu chuẩn'}
                  </p>
                  <small className="muted mono">Mã vé: {b.bookingCode}</small>
                  {['BOOKED', 'CHECKED_IN'].includes(b.status) && (
                    <div className="checkin-code">
                      <QrImage value={isAndroid && !import.meta.env.VITE_PUBLIC_WEB_URL ? b.qrCheckinToken : checkInUrl(b.qrCheckinToken, import.meta.env.VITE_PUBLIC_WEB_URL || window.location.origin)} label="Mã QR check-in, xuất trình cho chủ sân" />
                      <small>{isAndroid ? 'Xuất trình mã này để chủ sân kiểm tra vé.' : 'Chủ sân quét bằng camera điện thoại để mở trang xác nhận.'}</small>
                      {isAndroid && <a className="button secondary compact" href={'sannha://calendar?' + new URLSearchParams({
                        title: [isDemo ? '[Mẫu]' : '', b.facilityName, b.courtName].filter(Boolean).join(' '),
                        start: Date.parse(b.playDate + 'T' + b.startTime + '+07:00'),
                        end: Date.parse(b.playDate + 'T' + b.endTime + '+07:00'),
                      })}><CalendarDays size={16}/> Thêm vào lịch máy</a>}
                      <span>Mã check-in: <code>{b.qrCheckinToken}</code></span>
                      <button
                        type="button"
                        className="icon-button"
                        aria-label="Sao chép mã check-in"
                        onClick={() => copy(b.qrCheckinToken)}
                      >
                        <Copy size={16} />
                      </button>
                    </div>
                  )}
                </div>

                <div className="booking-row-actions">
                  <strong>{money(bookingAmounts(b).total)}</strong>
                  <small>Mức cọc: {money(b.depositAmount)}</small>
                  <small>Đã trả: {money(bookingAmounts(b).paid)}</small>
                  {['PENDING', 'BOOKED', 'CHECKED_IN'].includes(b.status) && (
                    <small>Còn lại: {money(bookingAmounts(b).due)}</small>
                  )}
                  {b.status === 'REQUESTED' && (
                    <small>Chủ sân sẽ gọi {b.contactPhone}. Yêu cầu này chưa giữ sân.</small>
                  )}
                  {['REQUESTED', 'PENDING', 'EXPIRED'].includes(b.status) && (
                    <small>{bookingNotice(b)}</small>
                  )}
                  {b.status === 'EXPIRED' && b.facilityId && (
                    <Link className="button secondary compact" to={venueUrl(b.facilityId, { date: b.playDate >= today() ? b.playDate : today() })}>
                      Chọn lại ca
                    </Link>
                  )}
                  {['PENDING', 'CHECKED_IN'].includes(b.status) && ['REPORTED', 'REJECTED'].includes(b.transferStatus) && (
                    <>
                      <small role="status">{b.transferStatus === 'REPORTED' ? 'Đã báo chuyển khoản. Bạn không cần chuyển thêm.' : b.transferReviewNote}</small>
                      <button type="button" className="button secondary compact" onClick={() => openPayment(b)}>Xem giao dịch</button>
                    </>
                  )}
                  {b.status === 'CHECKED_IN' && !['REPORTED', 'REJECTED'].includes(b.transferStatus) && (
                    Number(b.balancePaid || 0) < Number(b.remainingAmount) ? (
                      <>
                      <small role="status">Chủ sân đã xác nhận bạn đến sân. Vui lòng thanh toán phần còn lại.</small>
                      <button type="button" className="button primary compact" onClick={() => openPayment(b)}>
                        Trả phần còn lại qua VietQR
                      </button>
                      </>
                    ) : (
                      <small>Đã thanh toán đủ</small>
                    )
                  )}
                  {b.status === 'COMPLETED' && (reviews.loading ? <small>Đang tải đánh giá…</small>
                    : reviews.error ? <button type="button" className="text-button" onClick={reviews.reload}>Tải lại đánh giá</button>
                    : byBooking.has(b.id) ? (
                      <Link className="text-button" to={venueUrl(b.facilityId)} state={{ tab: 'reviews' }}>Xem đánh giá sân</Link>
                    ) : (
                      <button type="button" className="button secondary compact" onClick={() => setReviewing(b)}>
                        <Star size={16} /> Đánh giá sân
                      </button>
                    ))}
                  {isAndroid && isDemo && b.status === 'REQUESTED' && (
                    <Link className="button secondary compact"
                      to={'/chu-san/dat-san?' + new URLSearchParams({san:b.facilityId, ngay:b.playDate})}
                      onClick={() => login({...demoUser, role:OWNER})}>Xử lý với vai trò chủ sân mẫu</Link>
                  )}
                  {b.status === 'PENDING' && !['REPORTED', 'REJECTED'].includes(b.transferStatus) && (
                    <button type="button" className="button primary compact" onClick={() => openPayment(b)}>
                      Đặt cọc 40.000đ
                    </button>
                  )}
                  {b.status === 'BOOKED' && cancelPreview(b).canRescheduleInstead && (
                    <Link className="button secondary compact" to={venueUrl(b.facilityId, { rescheduleId: b.id })}>
                      Đổi khung giờ
                    </Link>
                  )}
                  {['REQUESTED', 'BOOKED', 'PENDING'].includes(b.status) && (
                    <button
                      type="button"
                      className="text-button danger-text"
                      onClick={() => setCancelling(b)}
                    >
                      Hủy vé sân
                    </button>
                  )}
                  {Number(b.refundAmount) > 0 && (
                    <small>
                      {b.refundStatus === 'SUCCESS' ? 'Đã hoàn qua ngân hàng' : 'Đang xử lý hoàn'}: {money(b.refundAmount)}
                    </small>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}

        <div className="booking-policy">
          <ShieldCheck size={22} />
          <p>
            <strong>Quy chế hoàn cọc &amp; đổi giờ rõ ràng</strong>
            Hệ thống tính trước tỷ lệ hoàn cọc ngay trước khi bạn bấm hủy. Báo hủy trước tối thiểu 2 tiếng được hoàn 100% cọc; báo muộn hơn mất cọc. Chủ sân hủy hoàn 100% cọc. Đổi một lần khi cả ca cũ và ca mới đều còn ít nhất 2 tiếng.
          </p>
        </div>

        {cancelling && <CancelModal booking={cancelling} onClose={() => setCancelling(null)} />}
        {reviewing && <ReviewModal booking={reviewing} onClose={() => { setReviewing(null); reviews.reload(); }} />}
      </div>
    </div>
  );
}

function CancelModal({ booking, onClose }) {
  const resource = useLoad(() => api.cancelPreview(booking.id), [booking.id]);
  const { refresh, notify } = useApp();
  const [busy, setBusy] = useState(false);

  async function cancel() {
    setBusy(true);
    try {
      await api.cancel(booking.id, resource.data.estimatedRefundAmount);
      refresh();
      onClose();
      notify('Đã hủy vé sân. Khoản hoàn cọc (nếu có) đã được chuyển sang hàng đợi xử lý.');
    } catch (e) {
      resource.reload();
      notify(e.message, true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Xác nhận hủy vé đặt sân?" onClose={onClose}>
      <p className="modal-description">
        {booking.facilityName} · {dateLabel(booking.playDate)} · {timeLabel(booking.startTime)}
      </p>
      {resource.loading ? (
        <Loading />
      ) : resource.error ? (
        <ErrorState message={resource.error} retry={resource.reload} />
      ) : (
        <>
          <div className="receipt">
            <div>
              <span>Tiền cọc đã ghi nhận</span>
              <strong>{money(booking.depositPaid || 0)}</strong>
            </div>
            <div>
              <span>Tỷ lệ hoàn theo mốc giờ</span>
              <strong>{resource.data.refundPercentage}%</strong>
            </div>
            <div>
              <span>Dự kiến hoàn lại</span>
              <strong style={{ color: 'var(--primary)' }}>{money(resource.data.estimatedRefundAmount)}</strong>
            </div>
          </div>
          <p className="notice">
            Khung giờ sẽ mở lại cho người chơi khác ngay sau khi hủy. Số tiền trên là yêu cầu hoàn cọc chờ đối soát chuyển khoản.
          </p>
          <div className="modal-actions">
            <button type="button" className="button secondary" onClick={onClose}>Giữ lại vé</button>
            <button type="button" className="button danger" disabled={busy} onClick={cancel}>
              {busy && <LoaderCircle className="spin" size={16} />} Xác nhận hủy vé
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}
