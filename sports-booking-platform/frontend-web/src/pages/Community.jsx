import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  UsersRound,
  CalendarDays,
  MapPin,
  Plus,
  LoaderCircle,
  UserRoundCheck,
  Check,
  ExternalLink,
  ChevronRight,
} from 'lucide-react';
import { api, isDemo, request } from '../api/client';
import { SPORTS, LEVELS, dateLabel, money, timeLabel } from '../api/domain';
import { useApp } from '../context';
import { useLoad, Loading, ErrorState, EmptyState, SportIcon, Modal } from '../components/ui';

export default function Community() {
  const { user, openAuth, notify, refresh, version } = useApp();
  const [tab, setTab] = useState('open');
  const [sport, setSport] = useState('');
  const [busy, setBusy] = useState('');
  const [creating, setCreating] = useState(false);
  const [managing, setManaging] = useState(null);
  const [sharing, setSharing] = useState(null);

  const resource = useLoad(async () => {
    const [open, mine] = await Promise.all([api.lobbies(), user ? api.myLobbies() : []]);
    return { open, mine };
  }, [user?.userId, version]);

  const mineIds = new Set(resource.data?.mine.map(l => l.id) || []);
  const lobbies = (resource.data?.[tab] || []).filter(l => !sport || l.sportType === sport);

  async function join(lobby) {
    if (!user) return openAuth();
    setBusy(lobby.id);
    try {
      await api.join(lobby.id);
      refresh();
      notify('Đã gửi yêu cầu nhập đội. Chủ phòng sẽ duyệt trước giờ ra sân.');
    } catch (e) {
      notify(e.message, true);
    } finally {
      setBusy('');
    }
  }

  return (
    <div>
      <section className="page-banner">
        <div className="container">
          <div className="breadcrumb-trail">
            <Link to="/">Sảnh chính</Link>
            <ChevronRight size={14} />
            <span>Ghép đội</span>
          </div>
          <div className="page-banner-inner">
            <div>
              <span className="section-kicker on-dark">BẢNG KÈO GIAO LƯU TRỰC TUYẾN</span>
              <h1>Đủ tay vợt, trận cầu mới nhiệt</h1>
              <p>
                Tìm đồng đội cùng trình độ cho buổi cầu lông, pickleball hoặc bóng bàn sắp tới. Chủ phòng duyệt quân và chia tiền sân minh bạch qua VietQR.
              </p>
            </div>
            <button
              type="button"
              className="button volt"
              onClick={() => (user ? setCreating(true) : openAuth())}
            >
              <Plus size={18} /> Ghim phòng tuyển đồng đội
            </button>
          </div>
        </div>
      </section>

      <div className="container page-body">
        <div className="community-toolbar">
          <div className="page-tabs" role="group" aria-label="Danh sách phòng ghép đội">
            <button type="button" className={tab === 'open' ? 'active' : ''} onClick={() => setTab('open')}>
              Kèo đang mở <span>{resource.data?.open.length || 0}</span>
            </button>
            <button type="button" className={tab === 'mine' ? 'active' : ''} onClick={() => setTab('mine')}>
              Kèo của tôi
            </button>
          </div>
          <select id="community-sport-filter" name="sportFilter" aria-label="Lọc phòng theo môn" value={sport} onChange={e => setSport(e.target.value)}>
            <option value="">Tất cả bộ môn</option>
            {Object.entries(SPORTS).map(([key, label]) => (
              <option key={key} value={key}>{label}</option>
            ))}
          </select>
        </div>

        {resource.loading ? (
          <Loading cards />
        ) : resource.error ? (
          <ErrorState message={resource.error} retry={resource.reload} />
        ) : tab === 'mine' && !user ? (
          <EmptyState
            icon={UsersRound}
            title="Đăng nhập để quản lý kèo ghép đội"
            description="Những phòng bạn mở hoặc đã gửi lời xin nhập đội sẽ hiển thị tại đây."
          >
            <button type="button" className="button primary" onClick={openAuth}>Đăng nhập</button>
          </EmptyState>
        ) : !lobbies.length ? (
          <EmptyState
            icon={UsersRound}
            title="Chưa có kèo ghép đội nào khớp bộ lọc"
            description="Thử chuyển sang bộ môn khác hoặc tạo phòng mới từ vé sân đã xác nhận của bạn."
          />
        ) : (
          <div className="lobby-grid">
            {lobbies.map(l => {
              const totalSlots = Math.max(1, Number(l.maxRecruits || 1));
              const filledSlots = Math.min(totalSlots, Number(l.currentRecruits || 0));
              const pipCount = Math.min(totalSlots, 8);
              return (
                <article className="lobby-card" key={l.id}>
                  <div className="lobby-top">
                    <span className={`lobby-sport sport-${l.sportType}`}>
                      <SportIcon type={l.sportType} size={24} />
                    </span>
                    <div>
                      <span className="tag-sport">{SPORTS[l.sportType]}</span>
                      <h2>{l.title || `Giao lưu ${SPORTS[l.sportType]?.toLowerCase()}`}</h2>
                    </div>
                    <span className="level-badge">{LEVELS[l.requiredSkillLevel]}</span>
                  </div>

                  <p className="lobby-info">
                    <MapPin size={15} /> {l.facilityName || 'Cụm sân đã đặt'}
                  </p>
                  <p className="lobby-info">
                    <CalendarDays size={15} /> {dateLabel(l.playDate, { weekday: 'short' })} <span>·</span>{' '}
                    <span className="mono">{timeLabel(l.startTime)}–{timeLabel(l.endTime)}</span>
                  </p>

                  <div className="roster-box">
                    <div className="lobby-capacity">
                      <span>
                        <UsersRound size={15} /> Đội hình: {l.currentRecruits}/{l.maxRecruits} tay vợt
                      </span>
                      <strong>Còn {Math.max(0, l.maxRecruits - l.currentRecruits)} suất</strong>
                    </div>

                    <div className="roster-pips" aria-hidden="true">
                      {Array.from({ length: pipCount }, (_, idx) => {
                        const isFilled = idx < filledSlots;
                        return (
                          <span key={idx} className={`roster-pip ${isFilled ? 'filled' : ''}`}>
                            {isFilled ? <Check size={12} /> : '+'}
                          </span>
                        );
                      })}
                      {totalSlots > 8 && <span className="roster-pip">+{totalSlots - 8}</span>}
                    </div>

                    <div className="capacity-track">
                      <span style={{ width: `${Math.min(100, (l.currentRecruits / totalSlots) * 100)}%` }} />
                    </div>
                  </div>

                  <div className="lobby-bottom">
                    <div>
                      <strong>{money(l.shareAmountPerPerson)}</strong>
                      <small> / người</small>
                      <span>{l.hostName ? `Chủ kèo: ${l.hostName}` : 'Chia đều chi phí tại sân'}</span>
                    </div>
                    {l.hostId === user?.userId ? (
                      <button type="button" className="button secondary compact" onClick={() => setManaging(l)}>
                        Duyệt thành viên
                      </button>
                    ) : mineIds.has(l.id) ? (
                      <button type="button" className="button secondary compact" onClick={() => setSharing(l)}>
                        Trạng thái tham gia
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="button primary compact"
                        disabled={busy === l.id || l.currentRecruits >= l.maxRecruits}
                        onClick={() => join(l)}
                      >
                        {busy === l.id && <LoaderCircle size={15} className="spin" />} Xin nhập đội
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <div className="booking-policy">
          <UserRoundCheck size={22} />
          <p>
            <strong>Văn hóa ghép kèo đẹp tại Sân Nhà</strong>
            Đến sân trước 10 phút để khởi động, tôn trọng trình độ đồng đội và chỉ chuyển khoản chia tiền sân sau khi chủ phòng đã duyệt yêu cầu tham gia.
          </p>
        </div>

        {creating && <CreateLobby onClose={() => setCreating(false)} />}
        {managing && <MembersModal lobby={managing} onClose={() => setManaging(null)} />}
        {sharing && <ShareModal lobby={sharing} onClose={() => setSharing(null)} />}
      </div>
    </div>
  );
}

function CreateLobby({ onClose }) {
  const { notify, refresh } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const resource = useLoad(() => api.bookings(), []);
  const eligible = (resource.data || []).filter(
    b => b.status === 'BOOKED' && b.hasMatchmaking && new Date(`${b.playDate}T${b.startTime}+07:00`) > new Date()
  );

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const values = Object.fromEntries(new FormData(e.currentTarget));
    const booking = eligible.find(b => b.id === values.bookingId);
    try {
      await api.createLobby({
        ...values,
        sportType: booking.sportType,
        maxRecruits: Number(values.maxRecruits),
        shareAmountPerPerson: Number(values.shareAmountPerPerson),
      });
      refresh();
      onClose();
      notify('Đã ghim kèo mới lên bảng ghép đội!');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Ghim phòng tìm đồng đội" onClose={onClose}>
      <p className="modal-description">Mở phòng từ vé sân đã xác nhận (BOOKED) và có bật chế độ tìm đồng đội.</p>
      {resource.loading ? (
        <Loading />
      ) : resource.error ? (
        <ErrorState message={resource.error} retry={resource.reload} />
      ) : !eligible.length ? (
        <EmptyState
          icon={CalendarDays}
          title="Chưa có vé sân đủ điều kiện mở phòng"
          description="Hãy đặt sân, tích chọn “Tôi muốn tìm đồng đội” và hoàn tất xác nhận cọc trước khi tạo phòng."
        >
          <Link className="button primary" to="/tim-san" onClick={onClose}>Đi tìm sân ngay</Link>
        </EmptyState>
      ) : (
        <form className="form-stack" onSubmit={submit}>
          <label>
            Chọn vé sân đã chốt
            <select name="bookingId" required>
              {eligible.map(b => (
                <option key={b.id} value={b.id}>
                  {b.facilityName} · {dateLabel(b.playDate)} · {timeLabel(b.startTime)}
                </option>
              ))}
            </select>
          </label>
          <div className="form-row">
            <label>
              Số tay vợt cần tuyển
              <input type="number" min="1" max="30" required name="maxRecruits" defaultValue="2" />
            </label>
            <label>
              Trình độ mong muốn
              <select name="requiredSkillLevel">
                {Object.entries(LEVELS).map(([key, label]) => (
                  <option key={key} value={key}>{label}</option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Chi phí chia sẻ mỗi người (đ)
            <input type="number" name="shareAmountPerPerson" min="0" required step="1000" defaultValue="50000" />
          </label>
          <label>
            Link ảnh VietQR nhận tiền chia sân
            <input name="hostVietqrUrl" type="url" pattern="https://.*" required placeholder="https://..." />
            <small>Chỉ dẫn link HTTPS tới mã VietQR nhận khoản chia sẻ; tuyệt đối không nhập số thẻ.</small>
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button primary full-width" disabled={busy}>
            {busy && <LoaderCircle className="spin" size={17} />} Đăng kèo lên sảnh
          </button>
        </form>
      )}
    </Modal>
  );
}

function MembersModal({ lobby, onClose }) {
  const { notify, refresh, version } = useApp();
  const [busy, setBusy] = useState('');
  const resource = useLoad(() => (isDemo ? [] : request(`/lobbies/${lobby.id}/members`)), [lobby.id, version]);

  async function action(member, decision) {
    setBusy(member.userId);
    try {
      await request(
        `/lobbies/${lobby.id}/members/${member.userId}/${decision === 'PAID' ? 'confirm-paid' : `approval?decision=${decision}`}`,
        { method: 'PUT' }
      );
      refresh();
      notify('Đã cập nhật danh sách đội hình.');
    } catch (e) {
      notify(e.message, true);
    } finally {
      setBusy('');
    }
  }

  return (
    <Modal title="Quản lý đội hình trong phòng" onClose={onClose}>
      <p className="modal-description">{lobby.facilityName} · {dateLabel(lobby.playDate)}</p>
      {resource.loading ? (
        <Loading />
      ) : resource.error ? (
        <ErrorState message={resource.error} retry={resource.reload} />
      ) : !resource.data.length ? (
        <EmptyState
          icon={UsersRound}
          title="Chưa có yêu cầu xin nhập đội"
          description="Khi có người chơi gửi yêu cầu tham gia, bạn có thể duyệt hoặc xác nhận chia tiền tại đây."
        />
      ) : (
        <div className="member-list">
          {resource.data.map(m => (
            <div className="member-item" key={m.id}>
              <div>
                <strong>{m.roleInLobby === 'HOST' ? 'Chủ phòng' : `Tay vợt ${m.userId.slice(0, 8)}`}</strong>
                <small>
                  {m.joinStatus === 'PENDING_APPROVAL' ? 'Chờ duyệt' : m.joinStatus === 'APPROVED' ? 'Đã duyệt' : 'Đã từ chối'} ·{' '}
                  {m.paymentStatus === 'PAID' ? 'Đã nhận tiền' : m.paymentStatus === 'REPORTED_PAID' ? 'Đã báo chuyển khoản' : 'Chưa thanh toán'}
                </small>
              </div>
              {m.joinStatus === 'PENDING_APPROVAL' && (
                <div className="inline-actions">
                  <button type="button" className="button secondary compact" disabled={!!busy} onClick={() => action(m, 'REJECTED')}>
                    Từ chối
                  </button>
                  <button type="button" className="button primary compact" disabled={!!busy} onClick={() => action(m, 'APPROVED')}>
                    Duyệt vào đội
                  </button>
                </div>
              )}
              {m.paymentStatus === 'REPORTED_PAID' && (
                <button type="button" className="button primary compact" disabled={!!busy} onClick={() => action(m, 'PAID')}>
                  Đã nhận tiền
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}

function ShareModal({ lobby, onClose }) {
  const { notify } = useApp();
  const [busy, setBusy] = useState(false);
  const member = useLoad(() => api.myMembership(lobby.id), [lobby.id]);
  const validQr = /^https:\/\//.test(lobby.hostVietqrUrl || '');

  async function report() {
    setBusy(true);
    try {
      await request(`/lobbies/${lobby.id}/report-paid`, { method: 'POST' });
      notify('Đã báo chuyển khoản chia tiền sân cho chủ phòng.');
      onClose();
    } catch (e) {
      notify(e.message, true);
    } finally {
      setBusy(false);
    }
  }

  const startsAt = Date.parse(`${lobby.playDate}T${lobby.startTime}+07:00`);
  let status;
  if (member.loading) status = <Loading />;
  else if (member.error) status = <ErrorState message={member.error} retry={member.reload} />;
  else if (member.data?.joinStatus === 'PENDING_APPROVAL') status = 'Yêu cầu của bạn đang chờ chủ phòng duyệt.';
  else if (member.data?.joinStatus !== 'APPROVED') status = 'Yêu cầu tham gia của bạn chưa được chấp nhận.';
  else if (member.data.paymentStatus === 'PAID') status = 'Chủ phòng đã xác nhận nhận tiền của bạn.';
  else if (member.data.paymentStatus === 'REPORTED_PAID') status = 'Bạn đã báo chuyển khoản. Đang chờ chủ phòng xác nhận.';
  else if (!['OPEN', 'FULL'].includes(lobby.status) || !(startsAt > Date.now())) status = 'Phòng đã đóng hoặc trận đã bắt đầu.';
  if (status) return <Modal title="Trạng thái tham gia" onClose={onClose}>{status}</Modal>;

  return (
    <Modal title="Chia sẻ phí sân cùng đồng đội" onClose={onClose}>
      <div className="receipt">
        <strong>{lobby.facilityName}</strong>
        <span>{dateLabel(lobby.playDate)} · {timeLabel(lobby.startTime)}–{timeLabel(lobby.endTime)}</span>
        <div>
          <span>Mức góp mỗi người</span>
          <strong style={{ color: 'var(--primary)' }}>{money(lobby.shareAmountPerPerson)}</strong>
        </div>
      </div>
      <p className="notice">
        Chỉ chuyển khoản khi yêu cầu tham gia đã được chủ phòng phê duyệt và kiểm tra đúng tên người nhận.
      </p>
      {validQr && (
        <a
          className="button secondary full-width"
          href={lobby.hostVietqrUrl}
          target="_blank"
          rel="noopener noreferrer"
          style={{ marginBottom: 10 }}
        >
          <ExternalLink size={16} /> Mở mã VietQR của chủ phòng
        </a>
      )}
      <button type="button" className="button primary full-width" disabled={busy} onClick={report}>
        {busy && <LoaderCircle className="spin" size={16} />} Tôi đã chuyển khoản phần của mình
      </button>
    </Modal>
  );
}
