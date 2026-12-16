import { useEffect, useId, useRef, useState } from 'react';
import { X, Search, LoaderCircle, AlertCircle, MapPin, Star, Heart, CircleCheck, Clock3, ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { addDays, money, SPORTS, today } from '../api/domain';
import { mapLinks } from '../api/venues';
import { venueUrl } from '../api/venue-url';

export function SportIcon({ type = 'PICKLEBALL', size = 22, ...props }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      {type === 'BADMINTON' ? (
        <><ellipse cx="19" cy="11" rx="7" ry="9" transform="rotate(35 19 11)" /><path d="m14 18-8 11m7-8-3-2m6-15 10 7M12 9l10 7m-5-12-3 13m8-11-3 13" /></>
      ) : type === 'TABLE_TENNIS' ? (
        <><path d="M21 21c6-5 6-13 1-17S10 3 6 8s-3 11 3 14l3 3 5-4 4 0Z" /><path d="m12 25 1 4 3 1 3-3-2-6M7 8l17 10" /><circle cx="26" cy="27" r="3" /></>
      ) : type === 'ALL' ? (
        <><rect x="4" y="4" width="9" height="9" rx="2" /><rect x="19" y="4" width="9" height="9" rx="2" /><rect x="4" y="19" width="9" height="9" rx="2" /><rect x="19" y="19" width="9" height="9" rx="2" /></>
      ) : (
        <><path d="M11 4c4-3 12 0 15 5s1 11-3 13l-5 2-6-6-3-6c-1-3-1-6 2-8Z" /><path d="m13 20-7 7 3 3 8-7M13 6l9 13M17 5l7 10" /><circle cx="5" cy="9" r="3" /></>
      )}
    </svg>
  );
}

export function Brand({ className = '' }) {
  return (
    <Link className={`brand ${className}`} to="/" aria-label="Sân Nhà - Trang chủ">
      <img className="brand-mark" src="/favicon.svg" alt="" width="44" height="40" />
      <span className="brand-title">Sân Nhà</span>
    </Link>
  );
}

export function Modal({ title, children, onClose, wide = false }) {
  const ref = useRef(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={`modal ${wide ? 'wide' : ''}`}
      aria-labelledby={id}
      onCancel={e => { e.preventDefault(); onClose(); }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="modal-inner">
        <button type="button" className="icon-button modal-close" aria-label="Đóng" onClick={onClose}>
          <X size={20} />
        </button>
        <h2 id={id}>{title}</h2>
        {children}
      </div>
    </dialog>
  );
}

export function useLoad(loader, dependencies = [], { pollInterval = 0 } = {}) {
  const [state, setState] = useState({ data: null, loading: true, error: '', refreshError: '' });
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true, pending = false;
    setState({ data: null, loading: true, error: '', refreshError: '' });
    async function load() {
      if (pending) return;
      pending = true;
      try {
        const data = await loader();
        if (active) setState({ data, loading: false, error: '', refreshError: '' });
      } catch (error) {
        if (active) setState(previous => previous.data === null
          ? { data: null, loading: false, error: error.message, refreshError: '' }
          : { ...previous, refreshError: error.message });
      } finally { pending = false; }
    }
    load();
    const onFocus = () => { if (document.visibilityState !== 'hidden') load(); };
    const timer = pollInterval > 0 ? setInterval(onFocus, pollInterval) : null;
    if (pollInterval > 0) window.addEventListener('focus', onFocus);
    return () => { active = false; if (timer) clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [...dependencies, retry, pollInterval]);
  return { ...state, reload: () => setRetry(x => x + 1) };
}

export function Loading({ cards = false }) {
  return cards ? (
    <div className="court-grid" aria-label="Đang tải danh sách sân" aria-busy="true">
      {[1, 2, 3].map(n => <div className="skeleton-card" key={n}><div /><span /><span /></div>)}
    </div>
  ) : (
    <div className="loading" role="status"><LoaderCircle className="spin" size={24} /> Đang tải dữ liệu…</div>
  );
}

export function ErrorState({ message, retry }) {
  return (
    <div className="state-box error-state" role="alert">
      <AlertCircle size={32} />
      <h3>Chưa tải được dữ liệu</h3>
      <p>{message}</p>
      {retry && <button type="button" className="button secondary" onClick={retry}>Thử lại</button>}
    </div>
  );
}

export function EmptyState({ title, description, children, icon: Icon = Search }) {
  return (
    <div className="state-box">
      <span className="empty-icon"><Icon size={28} /></span>
      <h3>{title}</h3>
      <p>{description}</p>
      {children}
    </div>
  );
}

export function CourtCard({ facility: f, favorite, onFavorite, date }) {
  const slots = f.slots || [];
  const available = slots.filter(s => s.status === 'AVAILABLE').length;
  const sports = f.sports || [];
  const suggestTomorrow = !available && date === today();

  return (
    <article className="court-card">
      <div className="court-thumb">
        <Link to={venueUrl(f.id, { date })} aria-label={`Xem chi tiết ${f.name}`}>
          <img
            src={f.image || '/images/hero-court.jpg'}
            alt={`Ảnh minh họa ${f.name}`}
            loading="lazy"
            onError={e => { e.currentTarget.src = '/images/table-tennis.svg'; }}
          />
        </Link>
        {sports.length > 0 && (
          <span className="field-badge">
            <SportIcon type={sports[0]} size={17} />
            {sports.map(s => SPORTS[s] || s).join(' · ')}
          </span>
        )}
        <button
          type="button"
          className={`field-fav ${favorite ? 'saved' : ''}`}
          onClick={() => onFavorite(f.id)}
          aria-label={`${favorite ? 'Bỏ lưu' : 'Lưu'} ${f.name}`}
          aria-pressed={favorite}
        >
          <Heart size={17} fill={favorite ? 'currentColor' : 'none'} />
        </button>
      </div>

      <div className="field-body">
        <div className="field-top-row">
          <h3 className="field-name">
            <Link to={venueUrl(f.id, { date })}>{f.name}</Link>
          </h3>
          {Number(f.ratingAvg) > 0 && <span className="rating-pill">
            <Star size={12} fill="currentColor" />
            {Number(f.ratingAvg).toFixed(1)}
          </span>}
        </div>

        <p className="field-loc">
          <MapPin size={14} />
          <a href={mapLinks(f).search} target="_blank" rel="noopener noreferrer"
            aria-label={`Xem ${f.name} trên Google Maps`}>{f.address.replace(', TP. Hồ Chí Minh', '')}</a>
        </p>

        <div className="field-tags">
          {f.label && <span className="tag-meta">{f.label}</span>}
          <span className="tag-meta">{f.isOutdoor ? 'Ngoài trời' : 'Trong nhà'}</span>
          {f.distance != null && <span className="tag-meta">{f.distance} km</span>}
        </div>

        <div className="field-foot">
          <div>
            {available > 0 && f.price != null && (
              <div className="field-price"><small>Từ </small>{money(f.price)}<small> / ca</small></div>
            )}
            <div className={`field-avail ${!available ? 'none' : ''}`}>
              {available ? (
                <><CircleCheck size={12} /> {available} khung trống</>
              ) : (
                <><Clock3 size={12} /> {slots.length ? 'Hết giờ trống' : 'Chưa mở lịch'}{suggestTomorrow && ' hôm nay'}</>
              )}
            </div>
          </div>
          <Link className="button primary field-cta" to={venueUrl(f.id, { date: suggestTomorrow ? addDays(date, 1) : date })}>
            {suggestTomorrow ? 'Lịch ngày mai' : 'Xem lịch'} <ArrowUpRight size={15} />
          </Link>
        </div>
      </div>
    </article>
  );
}
