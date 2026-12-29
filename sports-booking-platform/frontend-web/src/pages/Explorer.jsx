import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Search,
  SlidersHorizontal,
  LayoutGrid,
  Map,
  ChevronDown,
  Zap,
  UsersRound,
  Heart,
  X,
  ArrowRight,
  ChevronRight,
  MapPin,
  Clock3,
  CalendarDays,
  CheckCircle2,
} from 'lucide-react';
import { useApp } from '../context';
import { VenueMap } from '../components/VenueDetails';
import { findVenue } from '../api/venues';
import { venueUrl } from '../api/venue-url';
import { api } from '../api/client';
import { today, dateLabel, timeLabel, money, SPORTS, LEVELS, filterFacilities, isDateString, DISTRICTS as districts } from '../api/domain';
import { CourtCard, SportIcon, Modal, useLoad, Loading, ErrorState, EmptyState } from '../components/ui';

const budgets = ['100000', '150000', '200000'];

const searchTimes = ['07:00', '12:00', '17:00', '19:00'];

function CourtSearch() {
  const navigate = useNavigate();
  const [date, setDate] = useState(today);
  const day = today();

  function submit(event) {
    event.preventDefault();
    const params = new URLSearchParams();
    for (const [key, value] of new FormData(event.currentTarget)) {
      if (value) params.set(key, value);
    }
    navigate(`/tim-san?${params}`);
  }

  return (
    <section className="container home-search" aria-label="Tìm sân nhanh">
      <div className="home-cover">
        <img src="/images/pickleball-cover.jpg" alt="" fetchPriority="high" />
        <div className="cover-copy">
          <span className="cover-city"><MapPin size={16} /> TP.HCM · Dĩ An, Bình Dương</span>
          <h1>Đặt sân nhanh.<br /><em>Chơi hết mình.</em></h1>
          <p>Tìm sân trống và ghép đội theo lịch của bạn.</p>
        </div>
      </div>
      <form className="quick-search" onSubmit={submit} role="search" aria-label="Tìm sân">
        <label>
          <SportIcon type="BADMINTON" size={25} />
          <span>Bộ môn</span>
          <select name="sport" id="hero-sport">
            <option value="">Tất cả bộ môn</option>
            {Object.entries(SPORTS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
          <ChevronDown size={16} />
        </label>
        <label>
          <MapPin size={21} />
          <span>Khu vực</span>
          <select name="area" id="hero-area">
            <option value="">Tất cả khu vực</option>
            {districts.map(d => <option key={d}>{d}</option>)}
          </select>
          <ChevronDown size={16} />
        </label>
        <label className="search-day">
          <CalendarDays size={21} />
          <span>Ngày chơi</span>
          <input type="date" name="date" id="hero-date" required min={day} value={date}
            onChange={event => setDate(event.target.value)} />
          <span aria-hidden="true" className="date-text">
            {date === day ? `Hôm nay, ${date.slice(8)}/${date.slice(5, 7)}` : date ? dateLabel(date, { year: 'numeric' }) : 'Chọn ngày'}
          </span>
          <ChevronDown size={16} />
        </label>
        <label>
          <Clock3 size={21} />
          <span>Khung giờ</span>
          <select name="time" id="hero-time">
            <option value="">Mọi khung giờ</option>
            {searchTimes.map(time => <option key={time} value={time}>Từ {time}</option>)}
          </select>
          <ChevronDown size={16} />
        </label>
        <button className="button primary" type="submit"><Search size={20} /> Tìm sân</button>
      </form>
    </section>
  );
}

function filtersFromParams(searchParams) {
  const requestedDate = searchParams.get('date');
  return {
    sport: Object.hasOwn(SPORTS, searchParams.get('sport')) ? searchParams.get('sport') : '',
    area: districts.includes(searchParams.get('area')) ? searchParams.get('area') : '',
    date: isDateString(requestedDate) && requestedDate >= today() ? requestedDate : today(),
    time: /^([01]\d|2[0-3]):[0-5]\d$/.test(searchParams.get('time')) ? searchParams.get('time') : '',
    query: searchParams.get('q') || '',
    maxPrice: /^[1-9]\d{0,7}$/.test(searchParams.get('maxPrice')) ? searchParams.get('maxPrice') : '',
    indoor: searchParams.get('indoor') === '1',
    topRated: searchParams.get('topRated') === '1',
  };
}

export default function Explorer({ savedOnly = false, catalogMode = false }) {
  const { favorites, toggleFavorite, version, openHelp } = useApp();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [filters, setFilters] = useState(() => filtersFromParams(searchParams));
  const [sort, setSort] = useState('rating');
  const [view, setView] = useState('grid');
  const [mappedId, setMappedId] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);

  useEffect(() => {
    if (catalogMode) {
      setFilters(filtersFromParams(searchParams));
    }
  }, [catalogMode, searchParams]);

  const { data, loading, error, reload } = useLoad(
    () => api.facilities({ date: filters.date }),
    [filters.date, version]
  );
  const lobbiesRes = useLoad(
    () => (!catalogMode && !savedOnly ? api.lobbies() : []),
    [catalogMode, savedOnly, version]
  );

  const allFacilities = data || [];
  const base = savedOnly ? allFacilities.filter(f => favorites.includes(f.id)) : allFacilities;
  const results = filterFacilities(base, filters).sort((a, b) =>
    sort === 'price_asc'
      ? (a.price ?? Infinity) - (b.price ?? Infinity)
      : sort === 'price_desc'
      ? (b.price ?? -1) - (a.price ?? -1)
      : sort === 'name'
      ? a.name.localeCompare(b.name, 'vi')
      : Number(b.ratingAvg || 0) - Number(a.ratingAvg || 0)
  );

  const mapped = results.find(f => f.id === mappedId) || results[0];
  const advancedCount = [filters.indoor, filters.topRated].filter(Boolean).length;
  const visible = !catalogMode && !savedOnly && !filters.sport ? results.slice(0, 3) : results;

  function resetFilters() {
    const clean = { sport: '', area: '', date: today(), time: '', query: '', maxPrice: '', indoor: false, topRated: false };
    setFilters(clean);
    if (catalogMode) navigate('/tim-san', { replace: true });
  }

  const activeChipCount =
    [filters.sport, filters.area, filters.time, filters.query, filters.maxPrice, filters.indoor, filters.topRated].filter(Boolean).length;

  return (
    <div className="explorer-root">
      {!catalogMode && !savedOnly && <CourtSearch />}
      {(catalogMode || savedOnly) && (
        <section className="container catalog-intro">
          <div>
            <h1>{savedOnly ? 'Sân đã lưu' : 'Tìm sân'}</h1>
            <p aria-live="polite">
              {loading ? 'Đang tải lịch sân…' : !error && (
                savedOnly ? `${favorites.length} cụm sân đã lưu trên thiết bị này`
                  : `${results.length} / ${base.length} cụm sân · ${filters.area || 'TP.HCM và Dĩ An'} · ${dateLabel(filters.date, { year: 'numeric' })}`
              )}
            </p>
          </div>
          {savedOnly && <Link className="button secondary" to="/tim-san"><Search size={16} /> Tìm thêm sân</Link>}
        </section>
      )}

      <section className="section-band venue-list" id="danh-sach-san">
        <div className="container">
          {!catalogMode && !savedOnly && (
            <div className="featured-head">
              <h2>Sân nổi bật</h2>
              <div className="sport-strip" role="group" aria-label="Lọc nhanh theo bộ môn">
                {[['', 'Tất cả'], ...Object.entries(SPORTS)].map(([id, label]) => (
                  <button key={id} type="button" className="sport-chip" aria-pressed={filters.sport === id}
                    onClick={() => setFilters(f => ({ ...f, sport: id }))}>
                    {id && <SportIcon type={id} size={18} />}
                    {label}
                  </button>
                ))}
              </div>
              <Link to={filters.sport ? `/tim-san?sport=${filters.sport}` : '/tim-san'}>
                Xem tất cả <ArrowRight size={17} />
              </Link>
            </div>
          )}

          {/* 4-COLUMN FILTER BAR (/tim-san & /yeu-thich) */}
          {(catalogMode || savedOnly) && (
            <>
              <div className="filter-bar-card">
                <div className="filter-bar-grid">
                  <label className="micro-field" htmlFor="filter-sport">
                    <span className="micro-label">Bộ môn</span>
                    <select
                      id="filter-sport"
                      name="sport"
                      value={filters.sport}
                      onChange={e => setFilters(f => ({ ...f, sport: e.target.value }))}
                    >
                      <option value="">Tất cả bộ môn</option>
                      {Object.entries(SPORTS).map(([id, label]) => (
                        <option key={id} value={id}>{label}</option>
                      ))}
                    </select>
                  </label>

                  <label className="micro-field" htmlFor="filter-area">
                    <span className="micro-label">Khu vực</span>
                    <select
                      id="filter-area"
                      name="area"
                      value={filters.area}
                      onChange={e => setFilters(f => ({ ...f, area: e.target.value }))}
                    >
                      <option value="">Tất cả khu vực</option>
                      {districts.map(d => <option key={d} value={d}>{d}</option>)}
                    </select>
                  </label>

                  <label className="micro-field" htmlFor="filter-price">
                    <span className="micro-label">Ngân sách / ca</span>
                    <select
                      id="filter-price"
                      name="maxPrice"
                      value={filters.maxPrice}
                      onChange={e => setFilters(f => ({ ...f, maxPrice: e.target.value }))}
                    >
                      <option value="">Mọi mức giá</option>
                      <BudgetOptions value={filters.maxPrice} />
                    </select>
                  </label>

                  <label className="micro-field" htmlFor="filter-sort">
                    <span className="micro-label">Sắp xếp</span>
                    <select
                      id="filter-sort"
                      name="sort"
                      value={sort}
                      onChange={e => setSort(e.target.value)}
                    >
                      <option value="rating">Đánh giá cao nhất</option>
                      <option value="price_asc">Giá thấp → cao</option>
                      <option value="price_desc">Giá cao → thấp</option>
                      <option value="name">Tên A → Z</option>
                    </select>
                  </label>
                </div>

                <div className="filter-bar-secondary">
                  <div className="search-inline">
                    <Search size={16} />
                    <input
                      id="filter-query"
                      name="query"
                      type="search"
                      aria-label="Tìm theo tên sân hoặc địa chỉ"
                      placeholder="Tìm theo tên cụm sân, đường, quận…"
                      value={filters.query}
                      onChange={e => setFilters(f => ({ ...f, query: e.target.value }))}
                    />
                  </div>

                  <div className="toolbar-right">
                    <input
                      id="filter-date"
                      name="date"
                      aria-label="Ngày chơi"
                      type="date"
                      min={today()}
                      value={filters.date}
                      onChange={e => { if (e.target.value) setFilters(f => ({ ...f, date: e.target.value })); }}
                      style={{ width: 'auto', minHeight: 40, padding: '6px 10px', fontSize: '.84rem' }}
                    />

                    <select
                      id="filter-time"
                      name="time"
                      aria-label="Lọc khung giờ"
                      value={filters.time}
                      onChange={e => setFilters(f => ({ ...f, time: e.target.value }))}
                      style={{ width: 'auto', minHeight: 40, fontSize: '.84rem' }}
                    >
                      <option value="">Mọi giờ</option>
                      {filters.time && !searchTimes.includes(filters.time) &&
                        <option value={filters.time}>Từ {filters.time}</option>}
                      {searchTimes.map(time => <option key={time} value={time}>Từ {time}</option>)}
                    </select>

                    <button
                      type="button"
                      className="button secondary compact"
                      onClick={() => setFilterOpen(true)}
                    >
                      <SlidersHorizontal size={15} />
                      <span>Thêm lọc{advancedCount ? ` (${advancedCount})` : ''}</span>
                    </button>

                    <div className="view-switch" role="group" aria-label="Kiểu hiển thị">
                      <button
                        type="button"
                        className={view === 'grid' ? 'active' : ''}
                        aria-label="Dạng lưới"
                        aria-pressed={view === 'grid'}
                        onClick={() => setView('grid')}
                      >
                        <LayoutGrid size={16} />
                      </button>
                      <button
                        type="button"
                        className={view === 'map' ? 'active' : ''}
                        aria-label="Xem bản đồ"
                        aria-pressed={view === 'map'}
                        onClick={() => setView('map')}
                      >
                        <Map size={16} />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {activeChipCount > 0 && (
                <div className="active-chips">
                  {filters.sport && <span className="filter-chip">{SPORTS[filters.sport]}</span>}
                  {filters.area && <span className="filter-chip">{filters.area}</span>}
                  {filters.time && <span className="filter-chip">Từ {filters.time}</span>}
                  {filters.maxPrice && <span className="filter-chip">≤ {money(filters.maxPrice)}/ca</span>}
                  {filters.indoor && <span className="filter-chip">Trong nhà</span>}
                  {filters.topRated && <span className="filter-chip">Từ 4.5 ★</span>}
                  {filters.query && <span className="filter-chip">“{filters.query}”</span>}
                  <button type="button" className="filter-chip-clear" onClick={resetFilters}>
                    <X size={14} /> Xóa bộ lọc
                  </button>
                </div>
              )}
            </>
          )}

          {/* COURT GRID */}
          {loading ? (
            <Loading cards />
          ) : error ? (
            <ErrorState message={error} retry={reload} />
          ) : !results.length ? (
            <EmptyState
              icon={savedOnly ? Heart : Search}
              title={savedOnly && !favorites.length ? 'Chưa có sân nào trong sổ tay' : 'Chưa tìm thấy cụm sân phù hợp'}
              description={
                savedOnly && !favorites.length
                  ? 'Bấm biểu tượng trái tim trên mỗi thẻ sân để lưu lại những địa điểm quen thuộc.'
                  : 'Hãy thử đổi bộ môn, ngày thi đấu hoặc đặt lại bộ lọc tìm kiếm.'
              }
            >
              {savedOnly && !favorites.length ? (
                <Link className="button primary" to="/tim-san">Khám phá cụm sân</Link>
              ) : (
                <button type="button" className="button secondary" onClick={resetFilters}>Đặt lại bộ lọc</button>
              )}
            </EmptyState>
          ) : (
            <>
              {(catalogMode || savedOnly) && view === 'map' && (
                <section className="bk-card catalog-map">
                  <label>Chọn sân trên bản đồ
                    <select aria-label="Chọn sân trên bản đồ" value={mapped.id} onChange={event => setMappedId(event.target.value)}>
                      {results.map(f => <option value={f.id} key={f.id}>{f.name}</option>)}
                    </select>
                  </label>
                  <VenueMap facility={mapped} venue={findVenue(mapped.id)} />
                  <Link className="button secondary compact" to={venueUrl(mapped.id, { date: filters.date })}>Xem sơ đồ &amp; giờ trống</Link>
                </section>
              )}

              <div className="court-grid">
                {visible.map(f => (
                  <CourtCard
                    key={f.id}
                    facility={f}
                    date={filters.date}
                    favorite={favorites.includes(f.id)}
                    onFavorite={toggleFavorite}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      </section>

      {/* ================= LANDING SECONDARY SECTIONS ================= */}
      {!catalogMode && !savedOnly && (
        <>
          <section className="section-band alt">
            <div className="container">
              <div className="steps-head">
                <h2>Đặt sân trong 3 bước</h2>
                <button className="text-button" type="button" onClick={openHelp}>
                  Quy định đổi lịch và hoàn cọc <ChevronRight size={15} />
                </button>
              </div>
              <div className="timeline-grid">
                <article>
                  <Search size={22} />
                  <h3>1. Chọn sân và giờ chơi</h3>
                  <p>Chọn ca cách hiện tại ít nhất 30 phút và gửi yêu cầu miễn phí kèm số điện thoại.</p>
                </article>
                <article>
                  <Clock3 size={22} />
                  <h3>2. Xác nhận và đặt cọc</h3>
                  <p>Sau khi chủ sân gọi xác nhận, bạn có 5 phút để đặt cọc 40.000đ.</p>
                </article>
                <article>
                  <CheckCircle2 size={22} />
                  <h3>3. Đến sân và quét vé</h3>
                  <p>Xuất trình QR từ 30 phút trước giờ chơi đến trước phút thứ 15 của ca. Trả phần còn lại qua VietQR.</p>
                </article>
              </div>
            </div>
          </section>

          {/* MATCHMAKING PINBOARD SPOTLIGHT */}
          <section className="section-band">
            <div className="container">
              <div className="community-spotlight">
                <div>
                  <span className="section-kicker on-dark">GHÉP ĐỘI</span>
                  <h2>Bạn còn thiếu đồng đội?</h2>
                  <p>
                    Tìm người chơi cùng trình độ hoặc mở phòng từ lịch sân đã đặt.
                  </p>
                  <Link className="button volt" to="/dong-doi">
                    <UsersRound size={17} /> Tìm đồng đội <ArrowRight size={16} />
                  </Link>
                </div>

                <div className="community-preview-list">
                  {(lobbiesRes.data || []).slice(0, 3).map(l => (
                    <Link className="mini-lobby-row" key={l.id} to="/dong-doi">
                      <div>
                        <strong>{l.title || `Giao lưu ${SPORTS[l.sportType]?.toLowerCase()}`}</strong>
                        <small>
                          {l.facilityName || 'Cụm sân'} · {dateLabel(l.playDate)} · {timeLabel(l.startTime)}–{timeLabel(l.endTime)}
                        </small>
                      </div>
                      <span className="mini-lobby-badge">
                        {LEVELS[l.requiredSkillLevel] || l.requiredSkillLevel} · {l.currentRecruits}/{l.maxRecruits}
                      </span>
                    </Link>
                  ))}
                  {(!lobbiesRes.data || !lobbiesRes.data.length) && (
                    <div className="mini-lobby-row">
                      <div>
                        <strong>{lobbiesRes.loading ? 'Đang tải phòng…' : lobbiesRes.error ? 'Chưa tải được phòng ghép đội' : 'Chưa có phòng ghép đội'}</strong>
                        <small>Bạn có thể mở phòng sau khi đặt sân.</small>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>
        </>
      )}

      {!savedOnly && (
        <section className="section-band" style={{ paddingTop: 0 }}>
          <div className="container">
            <div className="partner-cta-banner">
              <div>
                <span className="section-kicker on-dark">DÀNH CHO CHỦ SÂN</span>
                <h2>Quản lý sân cùng Sân Nhà</h2>
                <p>
                  Cập nhật giờ trống, xác nhận lịch đặt và theo dõi doanh thu của từng cụm sân.
                </p>
              </div>
              <Link className="button volt" to="/quan-ly">
                <Zap size={17} /> Quản lý sân
              </Link>
            </div>
          </div>
        </section>
      )}

      {filterOpen && (
        <AdvancedFilters
          filters={filters}
          onClose={() => setFilterOpen(false)}
          onApply={next => {
            setFilters(f => ({ ...f, ...next }));
            setFilterOpen(false);
          }}
        />
      )}
    </div>
  );
}

function BudgetOptions({ value }) {
  const options = value && !budgets.includes(value) ? [...budgets, value] : budgets;
  return options.map(price => <option key={price} value={price}>Đến {money(price)}/ca</option>);
}

function AdvancedFilters({ filters, onClose, onApply }) {
  const [values, setValues] = useState({
    maxPrice: filters.maxPrice,
    indoor: filters.indoor,
    topRated: filters.topRated,
  });
  return (
    <Modal title="Bộ lọc mặt sân nâng cao" onClose={onClose}>
      <form
        className="form-stack"
        onSubmit={e => {
          e.preventDefault();
          onApply(values);
        }}
      >
        <label htmlFor="adv-max-price">
            Ngân sách tối đa mỗi ca
          <select
            id="adv-max-price"
            name="maxPrice"
            value={values.maxPrice}
            onChange={e => setValues(v => ({ ...v, maxPrice: e.target.value }))}
          >
            <option value="">Không giới hạn</option>
              <BudgetOptions value={values.maxPrice} />
          </select>
        </label>
        <label className="check-label">
          <input
            name="indoor"
            type="checkbox"
            checked={values.indoor}
            onChange={e => setValues(v => ({ ...v, indoor: e.target.checked }))}
          />
          <span>
            <strong>Chỉ hiển thị sân trong nhà / có mái che</strong>
            <small>Duy trì trận đấu ổn định bất kể nắng gắt hay mưa chiều.</small>
          </span>
        </label>
        <label className="check-label">
          <input
            name="topRated"
            type="checkbox"
            checked={values.topRated}
            onChange={e => setValues(v => ({ ...v, topRated: e.target.checked }))}
          />
          <span>
            <strong>Đánh giá từ 4.5 sao trở lên</strong>
            <small>Ưu tiên những cụm sân có mặt thảm và ánh sáng được khen ngợi.</small>
          </span>
        </label>
        <button className="button primary full-width">Áp dụng bộ lọc</button>
      </form>
    </Modal>
  );
}
