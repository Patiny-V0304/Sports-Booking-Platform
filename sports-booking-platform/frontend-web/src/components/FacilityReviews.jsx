import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BadgeCheck, ChevronLeft, ChevronRight, Star } from 'lucide-react';
import { api } from '../api/client';
import { createdAtMillis, dateLabel, timeLabel } from '../api/domain';
import { useApp } from '../context';
import { useLoad, Loading, ErrorState, Modal } from './ui';
import './FacilityReviews.css';

const labels = ['Chọn số sao', 'Rất tệ', 'Chưa tốt', 'Bình thường', 'Tốt', 'Rất tốt'];
const levels = [1, 2, 3, 4, 5];
const reviewDate = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'medium' });

export function Stars({ value }) {
  return (
    <span className="review-stars" role="img" aria-label={`${value} trên 5 sao`}>
      {levels.map(n => <Star key={n} size={17} aria-hidden="true" fill="currentColor" className={n <= value ? 'lit' : ''} />)}
    </span>
  );
}

export function ReviewModal({ booking, onClose }) {
  const { notify } = useApp();
  const [score, setScore] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    if (!score || busy) return;
    setBusy(true);
    setError('');
    try {
      await api.reviewFacility(booking.id, score, comment);
      onClose();
      notify('Cảm ơn bạn đã đánh giá sân!');
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }
  return (
    <Modal title="Đánh giá sân" onClose={() => !busy && onClose()}>
      <form className="form-stack review-form" onSubmit={submit}>
        <div>
          <strong>{booking.facilityName}</strong>
          <div className="muted">{booking.courtName} · {dateLabel(booking.playDate)} · {timeLabel(booking.startTime)}–{timeLabel(booking.endTime)}</div>
        </div>
        <fieldset disabled={busy}>
          <legend>Bạn thấy sân thế nào?</legend>
          <div className="score-picker" onMouseLeave={() => setHover(0)}>
            {levels.map(n => (
              <label key={n} className={n <= (hover || score) ? 'lit' : ''} onMouseEnter={() => setHover(n)}>
                <input type="radio" name="stars" value={n} checked={score === n} onChange={() => setScore(n)}
                  aria-label={`${n} sao, ${labels[n]}`} required />
                <Star size={34} fill="currentColor" aria-hidden="true" />
              </label>
            ))}
          </div>
          <strong aria-live="polite">{labels[hover || score]}</strong>
        </fieldset>
        <label>Nhận xét (tùy chọn)
          <textarea rows={4} maxLength={500} placeholder="Mặt sân, ánh sáng, cách phục vụ…" value={comment}
            disabled={busy} onChange={event => setComment(event.target.value)} />
          <small>{comment.length}/500 ký tự · Nhận xét sẽ hiển thị công khai, không kèm tên bạn.</small>
        </label>
        {error && <p role="alert" className="danger-text">{error}</p>}
        <div className="modal-actions">
          <button className="button secondary" type="button" disabled={busy} onClick={onClose}>Để sau</button>
          <button className="button primary" disabled={!score || busy}>{busy ? 'Đang gửi…' : 'Gửi đánh giá'}</button>
        </div>
      </form>
    </Modal>
  );
}

export function FacilityReviews({ facilityId }) {
  const [stars, setStars] = useState(0);
  const [page, setPage] = useState(0);
  const { data, loading, error, reload } = useLoad(() => api.facilityReviews(facilityId, page, stars), [facilityId, page, stars]);
  if (loading) return <Loading />;
  if (error) return <ErrorState message={error} retry={reload} />;
  if (!data.total) return (
    <section className="panel reviews-empty">
      <Star size={32} className="star-icon" />
      <h2>Chưa có đánh giá</h2>
      <p>Bạn đã chơi ở đây? Mở vé đã hoàn thành trong Lịch đặt để chia sẻ trải nghiệm.</p>
      <Link className="button secondary compact" to="/lich-dat" state={{ tab: 'past' }}>Xem lịch sử đặt sân</Link>
    </section>
  );
  const count = stars ? data.counts[stars - 1] : data.total;
  const pages = Math.ceil(count / data.pageSize);
  function filter(value) { setStars(value === stars ? 0 : value); setPage(0); }
  return (
    <section className="panel venue-reviews" aria-label="Đánh giá sân">
      <div className="reviews-summary">
        <div className="reviews-mean">
          <div><strong>{Number(data.ratingAvg).toFixed(1)}</strong> / 5</div>
          <Stars value={Math.round(data.ratingAvg)} />
          <button type="button" className="text-button" onClick={() => filter(0)} aria-pressed={!stars}>
            Tất cả ({data.total})
          </button>
        </div>
        <div className="reviews-bars" role="group" aria-label="Lọc theo số sao">
          {[5, 4, 3, 2, 1].map(n => (
            <button type="button" key={n} aria-pressed={stars === n} disabled={!data.counts[n - 1]}
              aria-label={`${n} sao, ${data.counts[n - 1]} đánh giá`} onClick={() => filter(n)}>
              {n}<Star size={14} fill="currentColor" className="star-icon" />
              <span><i style={{ width: `${100 * data.counts[n - 1] / data.total}%` }} /></span>
              {data.counts[n - 1]}
            </button>
          ))}
        </div>
      </div>
      <div className="reviews-heading">
        <h2>{stars ? `Đánh giá ${stars} sao` : 'Đánh giá mới nhất'} ({count})</h2>
        {!stars && <Link className="text-button" to="/lich-dat" state={{ tab: 'past' }}>Đánh giá từ vé đã chơi</Link>}
        {stars > 0 && <button className="text-button" onClick={() => filter(0)}>Bỏ lọc</button>}
      </div>
      {data.items.map(item => (
        <article key={item.id} className="venue-review">
          <div>
            <Stars value={item.starRating} />
            <small><BadgeCheck size={15} /> Đã chơi tại sân</small>
            <time dateTime={item.createdAt}>{reviewDate.format(createdAtMillis(item.createdAt))}</time>
          </div>
          {item.comment && <p>{item.comment}</p>}
        </article>
      ))}
      {pages > 1 && <nav className="review-pages" aria-label="Trang đánh giá">
        <button type="button" className="icon-button" aria-label="Trang trước" disabled={!page} onClick={() => setPage(page - 1)}><ChevronLeft /></button>
        <span>Trang {page + 1} / {pages}</span>
        <button type="button" className="icon-button" aria-label="Trang sau" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}><ChevronRight /></button>
      </nav>}
    </section>
  );
}
