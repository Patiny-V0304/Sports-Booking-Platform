import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Search,
  MapPin,
  SlidersHorizontal,
  LayoutGrid,
  Map,
  ShieldCheck,
  Zap,
  UsersRound,
  Heart,
  X,
  ArrowRight,
  ChevronRight,
  Building2,
  Clock3,
  CalendarDays,
  CheckCircle2,
} from 'lucide-react';
import { useApp } from '../context';
import { api } from '../api/client';
import { today, dateLabel, timeLabel, money, SPORTS, LEVELS, filterFacilities, isDateString, DISTRICTS as districts } from '../api/domain';
import { CourtCard, SportIcon, Modal, useLoad, Loading, ErrorState, EmptyState } from '../components/ui';

const budgets = ['100000', '150000', '200000'];

const SURFACE_SHOWCASE = [
  {
    sport: 'BADMINTON',
    title: 'Cầu lông · Thảm PVC tiêu chuẩn',
    subtitle: 'Trần cao thoáng, đèn chống chói mắt',
    image: '/images/badminton.jpg',
    tag: '06:00 – 22:00 · Sân trong nhà',
  },
  {
    sport: 'PICKLEBALL',
    title: 'Pickleball · Mặt Acrylic nảy chuẩn',
    subtitle: 'Vạch kitchen rõ nét, khu nghỉ rộng rãi',
    image: '/images/pickleball.jpg',
    tag: 'Mái che & Ngoài trời · Ghép kèo sôi động',
  },
  {
    sport: 'TABLE_TENNIS',
    title: 'Bóng bàn · Phòng kín gió tiêu chuẩn',
    subtitle: 'Bàn mặt mịn, ánh sáng tập trung chuẩn giải',
    image: '/images/hero-court.jpg',
    tag: 'Không ngại mưa nắng · Giữ nhịp phản xạ',
  },
];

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
  const { favorites, toggleFavorite, version } = useApp();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [filters, setFilters] = useState(() => filtersFromParams(searchParams));
  const [heroDraft, setHeroDraft] = useState(() => ({
    sport: '',
    area: '',
    date: today(),
    time: '',
  }));
  const [showcaseSport, setShowcaseSport] = useState('BADMINTON');
  const [sort, setSort] = useState('rating');
  const [view, setView] = useState('grid');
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

  const rated = allFacilities.filter(f => Number(f.ratingAvg) > 0);
  const avgRating = rated.length && (rated.reduce((sum, f) => sum + Number(f.ratingAvg), 0) / rated.length).toFixed(1);
  const advancedCount = [filters.indoor, filters.topRated].filter(Boolean).length;
  const visible = !catalogMode && !savedOnly && !filters.sport ? results.slice(0, 3) : results;
  const activeSurface = SURFACE_SHOWCASE.find(s => s.sport === showcaseSport) || SURFACE_SHOWCASE[0];

  function resetFilters() {
    const clean = { sport: '', area: '', date: today(), time: '', query: '', maxPrice: '', indoor: false, topRated: false };
    setFilters(clean);
    if (catalogMode) navigate('/tim-san', { replace: true });
  }

  function submitHeroSearch(e) {
    e.preventDefault();
    const qs = new URLSearchParams();
    if (heroDraft.sport) qs.set('sport', heroDraft.sport);
    if (heroDraft.area) qs.set('area', heroDraft.area);
    if (heroDraft.date) qs.set('date', heroDraft.date);
    if (heroDraft.time) qs.set('time', heroDraft.time);
    navigate(`/tim-san${qs.toString() ? `?${qs.toString()}` : ''}`);
  }

  const activeChipCount =
    [filters.sport, filters.area, filters.time, filters.query, filters.maxPrice, filters.indoor, filters.topRated].filter(Boolean).length;

  return (
    <div className="explorer-root">
      {/* ================= MODE 1: EDITORIAL BENTO STAGE + PERFORATED COURT PASS ================= */}
      {!catalogMode && !savedOnly && (
        <section className="hero-shell" aria-label="Sảnh đặt sân và ghép đội Sân Nhà">
          <div className="container">
            <div className="bento-hero-grid">
              {/* Left: Editorial Magazine Stage */}
              <div className="editorial-stage">
                <div>
                  <div className="stage-top-meta">
                    <span className="section-kicker" style={{ marginBottom: 0 }}>
                      CẦU LÔNG · PICKLEBALL · BÓNG BÀN
                    </span>
                    <span className="issue-stamp">
                      SỔ LỊCH SÀI GÒN{data && ` // ${data.length} CỤM SÂN`}{avgRating ? ` · ${avgRating} ★` : ''}
                    </span>
                  </div>

                  <h1>
                    Chốt sân <span className="accent-clay">gọn ghẽ.</span><br />
                    Ghép cạ <span className="accent-cobalt">đúng tầm.</span>
                  </h1>
                  <p className="hero-lead">
                    Dò bảng giờ trống thực tế theo từng sân con, gửi yêu cầu giữ lịch 0đ để chủ sân gọi xác nhận, cọc cố định 40.000đ và rủ thêm tay vợt hợp trình ngay trên một tấm vé.
                  </p>
                </div>

                {/* Interactive Court Surface Switcher */}
                <div className="surface-showcase">
                  <div className="surface-photo-frame">
                    <img
                      src={activeSurface.image}
                      alt={activeSurface.title}
                      onError={e => { e.currentTarget.src = '/images/table-tennis.svg'; }}
                    />
                    <div className="surface-photo-overlay">
                      <div>
                        <strong>{activeSurface.title}</strong>
                        <small>{activeSurface.tag}</small>
                      </div>
                      <Link className="button volt compact" to={`/tim-san?sport=${activeSurface.sport}`}>
                        Xem sân
                      </Link>
                    </div>
                  </div>

                  <div className="surface-tabs-stack" role="group" aria-label="Khám phá mặt sân theo bộ môn">
                    {SURFACE_SHOWCASE.map(item => {
                      const isCurrent = showcaseSport === item.sport;
                      return (
                        <button
                          key={item.sport}
                          type="button"
                          className={`surface-tab-btn ${isCurrent ? 'active' : ''}`}
                          aria-pressed={isCurrent}
                          onClick={() => {
                            setShowcaseSport(item.sport);
                            setHeroDraft(d => ({ ...d, sport: item.sport }));
                          }}
                        >
                          <span className="surface-tab-icon">
                            <SportIcon type={item.sport} size={19} />
                          </span>
                          <span>
                            <strong>{SPORTS[item.sport]}</strong>
                            <small>{item.subtitle}</small>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Right: Perforated Court Boarding Pass Console */}
              <form className="hero-pass-card" onSubmit={submitHeroSearch}>
                <div className="pass-header">
                  <h2>Vé tìm sân nhanh</h2>
                  <span className="pass-serial">SN-PASS // HCM</span>
                </div>

                <div className="pass-body">
                  <div className="micro-field">
                    <span className="micro-label">Chọn bộ môn</span>
                    <div className="sport-tile-picker" role="group" aria-label="Chọn bộ môn tìm nhanh">
                      {[['', 'Tất cả'], ...Object.entries(SPORTS)].map(([id, label]) => {
                        const selected = heroDraft.sport === id;
                        return (
                          <button
                            key={id || 'ALL'}
                            type="button"
                            className={`sport-tile-option ${selected ? 'active' : ''}`}
                            aria-pressed={selected}
                            onClick={() => {
                              setHeroDraft(d => ({ ...d, sport: id }));
                              if (id) setShowcaseSport(id);
                            }}
                          >
                            <SportIcon type={id || 'ALL'} size={18} />
                            <span>{label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <label className="micro-field" htmlFor="hero-area">
                    <span className="micro-label">Khu vực thi đấu</span>
                    <select
                      id="hero-area"
                      name="area"
                      value={heroDraft.area}
                      onChange={e => setHeroDraft(d => ({ ...d, area: e.target.value }))}
                    >
                      <option value="">TP. Hồ Chí Minh (Tất cả quận)</option>
                      {districts.map(d => <option key={d} value={d}>{d}</option>)}
                    </select>
                  </label>

                  <div className="hero-search-row">
                    <label className="micro-field" htmlFor="hero-date">
                      <span className="micro-label">Ngày ra sân</span>
                      <input
                        id="hero-date"
                        name="date"
                        type="date"
                        min={today()}
                        required
                        value={heroDraft.date}
                        onChange={e => setHeroDraft(d => ({ ...d, date: e.target.value }))}
                      />
                    </label>

                    <label className="micro-field" htmlFor="hero-time">
                      <span className="micro-label">Khung giờ</span>
                      <select
                        id="hero-time"
                        name="time"
                        value={heroDraft.time}
                        onChange={e => setHeroDraft(d => ({ ...d, time: e.target.value }))}
                      >
                        <option value="">Mọi giờ</option>
                        <option value="07:00">Từ 07:00</option>
                        <option value="12:00">Từ 12:00</option>
                        <option value="17:00">Từ 17:00</option>
                        <option value="19:00">Từ 19:00</option>
                      </select>
                    </label>
                  </div>
                </div>

                <div className="pass-perforation" aria-hidden="true" />

                <div className="pass-stub">
                  <div className="pass-stub-meta">
                    <span>Gửi yêu cầu 0đ · Cọc giữ sân</span>
                    <strong>40.000 ₫</strong>
                  </div>
                  <button className="button primary full-width" type="submit">
                    <Search size={17} /> Dò khung giờ trống <ArrowRight size={16} />
                  </button>
                  <Link className="button secondary compact full-width" to="/dong-doi">
                    <UsersRound size={15} /> Vào sảnh ghép đội hôm nay
                  </Link>
                </div>
              </form>
            </div>

            {/* Bottom Bento Strip */}
            <div className="hero-bento-strip">
              <div className="bento-pill-card">
                <span className="bento-pill-num">40K</span>
                <div>
                  <strong>Cọc cố định 40.000đ sau xác nhận</strong>
                  <span>Gửi yêu cầu miễn phí, chủ sân gọi chốt rồi giữ chỗ 5 phút.</span>
                </div>
              </div>
              <div className="bento-pill-card cobalt">
                <span className="bento-pill-num">05P</span>
                <div>
                  <strong>Khóa slot độc quyền chống trùng lịch</strong>
                  <span>Không lo hai đội đặt chồng cùng một mặt sân giờ cao điểm.</span>
                </div>
              </div>
              <div className="bento-pill-card amber">
                <span className="bento-pill-num">2H+</span>
                <div>
                  <strong>Đổi lịch miễn phí &amp; hoàn 100% cọc</strong>
                  <span>Linh hoạt báo trước tối thiểu 2 tiếng trước giờ bóng lăn.</span>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ================= MODE 2 & 3: SUB-PAGE BANNER (/tim-san & /yeu-thich) ================= */}
      {(catalogMode || savedOnly) && (
        <section className="page-banner">
          <div className="container">
            <div className="breadcrumb-trail">
              <Link to="/">Sảnh chính</Link>
              <ChevronRight size={14} />
              <span>{savedOnly ? 'Sân đã lưu' : 'Tìm sân'}</span>
            </div>
            <div className="page-banner-inner">
              <div>
                <span className="section-kicker on-dark">
                  {savedOnly ? 'SỔ TAY SÂN QUEN' : `${Object.keys(SPORTS).length} BỘ MÔN · ${allFacilities.length || 0} CỤM SÂN`}
                </span>
                <h1>{savedOnly ? 'Danh sách sân quen đã lưu' : 'Tra cứu cụm sân & bảng giờ'}</h1>
                <p>
                  {savedOnly
                    ? 'Những địa điểm bạn đã đánh dấu trên thiết bị này để chốt giờ nhanh cho trận tới.'
                    : 'Lọc theo bộ môn, quận, ngân sách và khung giờ để chọn đúng mặt sân chuẩn gu.'}
                </p>
              </div>
              {savedOnly && (
                <Link className="button volt" to="/tim-san">
                  <Search size={16} /> Khám phá thêm sân
                </Link>
              )}
            </div>
          </div>
        </section>
      )}

      {/* ================= COURTS SECTION (HOME + CATALOG + FAVORITES) ================= */}
      <section className="section-band" id="danh-sach-san" style={{ paddingTop: 42 }}>
        <div className="container">
          {!catalogMode && !savedOnly ? (
            <div className="section-header-split">
              <div>
                <span className="section-kicker cobalt">BẢNG SÂN ĐỀ XUẤT</span>
                <h2>
                  {filters.sport ? `Cụm sân ${SPORTS[filters.sport]} đang mở lịch` : 'Cụm sân nổi bật hôm nay'}
                </h2>
                <p>Chạm vào bộ môn để lọc nhanh mặt sân và kiểm tra số khung giờ còn trống.</p>
              </div>

              <div className="sport-strip" role="group" aria-label="Lọc nhanh theo bộ môn">
                {[['', 'Tất cả'], ...Object.entries(SPORTS)].map(([id, label]) => {
                  const count = allFacilities.filter(f => !id || f.sports.includes(id)).length;
                  const active = filters.sport === id;
                  return (
                    <button
                      key={id || 'all'}
                      type="button"
                      className={`sport-chip ${active ? 'active' : ''}`}
                      aria-pressed={active}
                      onClick={() => setFilters(f => ({ ...f, sport: id }))}
                    >
                      <span className="sport-chip-icon">
                        <SportIcon type={id || 'ALL'} size={16} />
                      </span>
                      <span>{label}</span>
                      <small>{count}</small>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="section-header-split" style={{ marginBottom: 20 }}>
              <div>
                <h2 style={{ marginBottom: 4 }}>
                  {savedOnly ? 'Bộ sưu tập sân đã lưu' : 'Tất cả cụm sân thể thao'}
                </h2>
                <p>
                  {catalogMode
                    ? `Hiển thị ${results.length} / ${base.length} cụm sân cho ngày ${dateLabel(filters.date)}`
                    : `${favorites.length} cụm sân được đánh dấu`}
                </p>
              </div>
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
                      {filters.time && !['07:00', '12:00', '17:00', '19:00'].includes(filters.time) &&
                        <option value={filters.time}>Từ {filters.time}</option>}
                      <option value="07:00">Từ 07:00</option>
                      <option value="12:00">Từ 12:00</option>
                      <option value="17:00">Từ 17:00</option>
                      <option value="19:00">Từ 19:00</option>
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
                <div className="map-panel">
                  <iframe
                    title="Bản đồ vị trí các cụm sân thể thao"
                    loading="lazy"
                    src={`https://www.openstreetmap.org/export/embed.html?bbox=106.63%2C10.75%2C106.75%2C10.83&layer=mapnik&marker=${results[0].latitude}%2C${results[0].longitude}`}
                  />
                  <div className="map-panel-bar">
                    <span>
                      <MapPin size={17} />
                      Tâm bản đồ: <strong>{results[0].name}</strong> — {results[0].address}
                    </span>
                    <a
                      className="text-button"
                      href={`https://www.google.com/maps/search/?api=1&query=${results[0].latitude},${results[0].longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Mở Google Maps
                    </a>
                  </div>
                </div>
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

              {!catalogMode && !savedOnly && (
                <div className="center-cta-row">
                  <Link className="button secondary" to={filters.sport ? `/tim-san?sport=${filters.sport}` : '/tim-san'}>
                    Xem toàn bộ danh sách cụm sân <ArrowRight size={16} />
                  </Link>
                </div>
              )}
            </>
          )}
        </div>
      </section>

      {/* ================= LANDING SECONDARY SECTIONS ================= */}
      {!catalogMode && !savedOnly && (
        <>
          {/* 3-STEP TICKET WORKFLOW */}
          <section className="section-band alt">
            <div className="container">
              <div className="section-header-split">
                <div>
                  <span className="section-kicker">QUY TRÌNH 3 BƯỚC</span>
                  <h2>Từ lúc chọn sân đến khi phát cầu</h2>
                  <p>Không rườm rà gọi hỏi từng nơi — trạng thái giờ sân, cọc giữ chỗ và vé QR đều nằm gọn một chỗ.</p>
                </div>
              </div>
              <div className="timeline-grid">
                <article className="timeline-item">
                  <div className="timeline-top">
                    <span className="timeline-icon"><Search size={20} /></span>
                    <span className="timeline-index">BƯỚC 01</span>
                  </div>
                  <h3>Chọn sân con &amp; gửi yêu cầu 0đ</h3>
                  <p>Dò sơ đồ giờ trống theo ngày của từng sân con và gửi thông tin liên hệ hoàn toàn miễn phí.</p>
                </article>
                <article className="timeline-item">
                  <div className="timeline-top">
                    <span className="timeline-icon"><CalendarDays size={20} /></span>
                    <span className="timeline-index">BƯỚC 02</span>
                  </div>
                  <h3>Chủ sân gọi chốt &amp; giữ slot 5 phút</h3>
                  <p>Chủ sân liên hệ xác nhận lịch, mở khóa giữ chỗ 5 phút để bạn chuyển khoản cọc cố định 40.000đ.</p>
                </article>
                <article className="timeline-item">
                  <div className="timeline-top">
                    <span className="timeline-icon"><CheckCircle2 size={20} /></span>
                    <span className="timeline-index">BƯỚC 03</span>
                  </div>
                  <h3>Quét QR check-in &amp; vào trận</h3>
                  <p>Xuất trình vé QR tại quầy. Sau khi chủ sân xác nhận check-in, thanh toán phần còn lại qua VietQR và báo đã chuyển để quản trị viên đối soát.</p>
                </article>
              </div>
            </div>
          </section>

          {/* MATCHMAKING PINBOARD SPOTLIGHT */}
          <section className="section-band">
            <div className="container">
              <div className="community-spotlight">
                <div>
                  <span className="section-kicker on-dark">BẢNG KÈO GHÉP ĐỘI</span>
                  <h2>Sân đã chốt mà thiếu tay vợt?<br />Ghim kèo tìm đồng đội ngay.</h2>
                  <p>
                    Mở phòng tuyển thành viên trực tiếp từ vé sân đã đặt, lọc đúng bậc trình độ phong trào và chia tiền sân sòng phẳng qua VietQR.
                  </p>
                  <Link className="button primary" to="/dong-doi">
                    <UsersRound size={17} /> Mở bảng kèo đồng đội <ArrowRight size={16} />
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
                        <strong>Bảng kèo giao lưu luôn rộng cửa</strong>
                        <small>Bật tùy chọn tìm đồng đội khi đặt sân để tạo phòng tuyển quân nhanh.</small>
                      </div>
                      <span className="mini-lobby-badge">SẢNH MỞ</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* 4-CARD CLUBHOUSE GUARANTEES */}
          <section className="section-band alt">
            <div className="container">
              <div className="section-header-center">
                <span className="section-kicker cobalt">TIÊU CHUẨN SÂN NHÀ</span>
                <h2>Thiết kế cho người chơi thật &amp; chủ sân thật</h2>
                <p>Mọi quy tắc đặt cọc, đổi giờ và điểm uy tín đều rõ ràng trước khi bạn bấm xác nhận.</p>
              </div>
              <div className="features-grid">
                <article className="feature-card">
                  <span className="feature-icon"><Clock3 size={21} /></span>
                  <h3>Giữ chỗ 5 phút chống trùng</h3>
                  <p>Khung giờ được khóa riêng 5 phút ngay khi chủ sân xác nhận để bạn thảnh thơi hoàn tất cọc 40.000đ.</p>
                </article>
                <article className="feature-card">
                  <span className="feature-icon"><ShieldCheck size={21} /></span>
                  <h3>Hoàn cọc &amp; đổi giờ rõ mốc</h3>
                  <p>Hủy hoặc đổi lịch miễn phí 1 lần khi báo trước tối thiểu 2 tiếng trước giờ bắt đầu khung chơi.</p>
                </article>
                <article className="feature-card">
                  <span className="feature-icon"><UsersRound size={21} /></span>
                  <h3>Thẻ trình độ &amp; điểm uy tín</h3>
                  <p>Hồ sơ bậc kỹ năng và chỉ số đúng hẹn giúp mỗi kèo ghép đội luôn cân sức, vui vẻ.</p>
                </article>
                <article className="feature-card">
                  <span className="feature-icon"><Building2 size={21} /></span>
                  <h3>Sổ cái minh bạch cho chủ sân</h3>
                  <p>Quản lý sân con, gọi xác nhận khách, quét QR check-in và rút doanh thu đối soát rõ ràng.</p>
                </article>
              </div>
            </div>
          </section>
        </>
      )}

      {/* COBALT PARTNER BANNER */}
      {!savedOnly && (
        <section className="section-band" style={{ paddingTop: catalogMode ? 12 : 52 }}>
          <div className="container">
            <div className="partner-cta-banner">
              <div>
                <span className="section-kicker on-dark">DÀNH CHO ĐỐI TÁC CỤM SÂN</span>
                <h2>Lấp đầy khung giờ trống &amp; giảm khách bỏ kèo</h2>
                <p>
                  Đưa cụm sân lên Sân Nhà để quản lý lịch trực quan, xác nhận khách qua điện thoại kết hợp cọc 40.000đ và theo dõi ví doanh thu theo thời gian thực.
                </p>
              </div>
              <Link className="button volt" to="/quan-ly">
                <Zap size={17} /> Mở bàn điều hành chủ sân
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
