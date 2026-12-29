import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  UsersRound,
  ChevronRight,
  UserRoundCheck,
  CalendarDays,
  MapPin,
  Plus,
  LoaderCircle,

  Check,
  ExternalLink,

} from 'lucide-react';
import { api, isDemo, request } from '../api/client';
import { SPORTS, LEVELS, dateLabel, money, timeLabel } from '../api/domain';
import { useApp } from '../context';
import { useLoad, Loading, ErrorState, EmptyState, SportIcon, Modal } from '../components/ui';

export default function Community() {
  const { user, openAuth, notify, refresh, version } = useApp();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'mine' ? 'mine' : 'open';
  const setTab = value => setParams(value === 'mine' ? {tab:'mine'} : {});
  const [sport, setSport] = useState('');
  const [busy, setBusy] = useState('');
  const [creating, setCreating] = useState(false);
  const [managing, setManaging] = useState(null);


  const resource = useLoad(async () => {
    const [open, mine] = await Promise.all([api.lobbies(), user ? api.myLobbies() : []]);
    return { open, mine };
  }, [user?.userId, version], {pollInterval: isDemo ? 0 : 20000});

  const currentRoom = resource.data?.mine.find(l => l.id === managing?.id) || managing;
  const myRooms = new Map(resource.data?.mine.map(l => [l.id,l]) || []);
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
            <Link to="/">Trang chủ</Link>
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
                      <span className="tag-sport">{SPORTS[l.sportType]} · {roomStates[l.status]}</span>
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
                      <strong>{l.status === 'OPEN' ? 'Còn '+Math.max(0, l.maxRecruits-l.currentRecruits)+' suất' : roomStates[l.status]}</strong>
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
                      <span>{l.hostName ? `Chủ kèo: ${l.hostName}` : 'Chia chi phí với chủ kèo'}</span>
                    </div>
                    {user && myRooms.get(l.id)?.hostId === user.userId ? (
                      <button type="button" className="button secondary compact" onClick={() => setManaging(myRooms.get(l.id))}>
                        {l.status === 'COMPLETED' ? 'Đánh giá đội' : 'Quản lý đội'}
                      </button>
                    ) : myRooms.has(l.id) ? (
                      <button type="button" className="button secondary compact" onClick={() => setManaging(myRooms.get(l.id))}>
                        {l.status === 'COMPLETED' ? 'Xem đội và đánh giá' : 'Trạng thái tham gia'}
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
        {user && managing && <MembersModal lobby={currentRoom} onClose={() => setManaging(null)} />}

      </div>
    </div>
  );
}

function CreateLobby({ onClose }) {
  const { notify, refresh } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [qrDraft, setQrDraft] = useState(null);
  const profile = useLoad(() => isDemo ? null : api.profile(), []);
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
            <input value={qrDraft ?? profile.data?.vietqrImageUrl ?? ''} onChange={event => setQrDraft(event.target.value)} name="hostVietqrUrl" type="url" pattern="https://.*" required placeholder="https://..." />
            <small>Chỉ người đã được duyệt và còn cần chuyển khoản mới xem được liên kết này.</small>
            {profile.data?.vietqrImageUrl && qrDraft !== null && <button type="button" className="text-button"
              onClick={() => setQrDraft(null)}>Dùng lại VietQR đã lưu</button>}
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


const roomStates = { OPEN: 'Đang tuyển', FULL: 'Đủ người', CLOSED: 'Đã giải tán', CANCELLED: 'Đã hủy', COMPLETED: 'Đã kết thúc' };
const joins = { APPROVED:'Đã duyệt', PENDING_APPROVAL:'Chờ duyệt', LEFT:'Đã rời', KICKED:'Đã mời ra', REJECTED:'Đã từ chối' };
const payments = { UNPAID:'Chưa góp', REPORTED_PAID:'Chờ xác nhận chuyển khoản', PAID:'Đã góp', REFUND_SENT:'Chờ xác nhận nhận lại tiền', REFUNDED:'Đã hoàn tiền' };

function MembersModal({ lobby, onClose }) {
  const { user, refresh, notify, version } = useApp();
  const [busy, setBusy] = useState(false);
  const [absent, setAbsent] = useState({});
  const host = user.userId === lobby.hostId;
  const root = '/lobbies/' + lobby.id;
  const closed = ['CANCELLED','CLOSED'].includes(lobby.status);
  const active = ['OPEN','FULL'].includes(lobby.status) && Date.parse(lobby.playDate + 'T' + lobby.startTime + '+07:00') > Date.now();
  const state = useLoad(async () => {
    if (isDemo && host) return {roster:[]};
    const me = host ? null : await api.myMembership(lobby.id);
    const roster = !isDemo && (host || (me.joinStatus === 'APPROVED' && !closed)) ? await request(root + '/roster') : [me];
    return { me, roster };
  }, [lobby.id, lobby.status, lobby.myJoinStatus, version], {pollInterval: 20000});

  async function act(path, method = 'PUT', body, question) {
    if (busy || (question && !window.confirm(question))) return;
    setBusy(true);
    try {
      await request(path, {method, body: JSON.stringify(body)});
      notify(body ? 'Đã gửi đánh giá ẩn danh.' : 'Đã cập nhật kèo.');
      refresh();
      if (path.endsWith('/close') || (!host && path.endsWith('/leave'))) onClose();
    } catch (e) { notify(e.message, true); }
    finally { setBusy(false); }
  }
  const qr = state.data?.me?.hostVietqrUrl;
  return <Modal title={host ? 'Quản lý đội' : 'Đội của tôi'} onClose={onClose}>
    <div className="ops form-stack">
      <strong>{lobby.facilityName} · {roomStates[lobby.status]} · {money(lobby.shareAmountPerPerson)}/người</strong>
      {active && lobby.scheduleChanged && <p className="notice">Lịch mới lúc {timeLabel(lobby.startTime)} ngày {dateLabel(lobby.playDate)}.
        {!host && ' Nếu không thể tham gia, hãy rời kèo trước giờ chơi. Chủ kèo hoàn lại khoản đã thu.'}</p>}
      {closed && Number(lobby.shareAmountPerPerson) > 0 && <p className="notice">{host
        ? 'Hoàn tiền góp cho từng thành viên đã trả và chọn Đã chuyển hoàn.'
        : 'Chủ kèo hoàn tiền góp riêng với cọc sân. Chỉ xác nhận khi đã nhận đủ.'}</p>}
      {state.loading ? <Loading /> : state.error ? <ErrorState message={state.error} retry={state.reload}/> :
        state.data?.roster.map(m => {
          const self = m.userId === user.userId;
          const approved = m.joinStatus === 'APPROVED';
          const pending = m.joinStatus === 'PENDING_APPROVAL';
          const captain = m.roleInLobby === 'HOST';
          const refund = !captain && (closed || !approved);
          const base = root + '/members/' + m.userId + '/';
          const button = (label, path, question, method) => <button type="button" className="button compact secondary"
            disabled={busy} onClick={() => act(path, method, undefined, question)}>{label}</button>;
          return <div className="panel form-stack" key={m.userId}>
            <strong>{m.profile?.fullName || (self ? 'Bạn' : 'Thành viên')}{captain ? ' · Chủ kèo' : ' · ' + joins[m.joinStatus]}</strong>
            {m.profile && <small>{LEVELS[m.profile.skillLevel] || 'Chưa cập nhật trình độ'} · Uy tín {m.profile.reliabilityScore}/100</small>}
            {!captain && m.paymentStatus && Number(lobby.shareAmountPerPerson) > 0 &&
              (approved || m.paymentStatus !== 'UNPAID') && <span>{payments[m.paymentStatus]}{refund && m.paymentStatus === 'PAID' && ' · Cần hoàn tiền'}</span>}
            <div className="inline-actions">
              {host && active && pending && <>
                {lobby.status === 'OPEN' && button('Duyệt', base + 'approval?decision=APPROVED')}
                {button('Từ chối', base + 'approval?decision=REJECTED')}
              </>}
              {host && m.paymentStatus === 'REPORTED_PAID' && button('Đã nhận tiền', base + 'confirm-paid', 'Bạn đã kiểm tra và nhận đủ tiền góp?')}
              {active && self && approved && qr && /^https:\/\//i.test(qr) && <>
                <a className="button secondary compact" href={qr} target="_blank" rel="noopener noreferrer"><ExternalLink size={16}/> Mở VietQR</a>
                {button('Đã chuyển tiền', root + '/report-paid', 'Bạn đã chuyển khoản cho chủ kèo?', 'POST')}
              </>}
              {!captain && active && ((self && pending) || approved && (host || self)) &&
                button(self ? 'Rời kèo' : 'Mời ra', base + 'leave', 'Xác nhận rời đội? Tiền đã góp cần được hoàn trực tiếp.')}
              {refund && host && m.paymentStatus === 'PAID' && button('Đã chuyển hoàn', base + 'refund', 'Bạn đã chuyển trả đủ tiền cho người chơi qua ngân hàng?')}
              {refund && self && m.paymentStatus === 'REFUND_SENT' && button('Đã nhận lại tiền', base + 'received', 'Bạn đã nhận đủ khoản hoàn?')}
            </div>
            {lobby.status === 'COMPLETED' && approved && !self && (m.reviewed ? <small>Đã đánh giá</small> :
              <form className="form-stack" onSubmit={event => {
                event.preventDefault();
                const form = new FormData(event.currentTarget);
                const isNoShow = form.has('absent');
                act('/reviews/post-match', 'POST', { bookingId:lobby.bookingId, lobbyId:lobby.id,
                  anonymousPlayerReviews:[{targetUserId:m.userId, votedSkillLevel:isNoShow ? null : form.get('level'), isNoShow}] },
                  isNoShow ? 'Báo vắng sẽ ảnh hưởng đến điểm uy tín. Xác nhận người này đã vắng mặt?' : undefined);
              }}>
                {!absent[m.userId] && <label>Trình độ<select name="level" required defaultValue="">
                  <option value="" disabled>Chọn trình độ</option>
                  {Object.entries(LEVELS).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
                </select></label>}
                <span><input id={'absent-'+m.userId} type="checkbox" name="absent" checked={!!absent[m.userId]}
                  onChange={event => setAbsent({...absent,[m.userId]:event.target.checked})}/> <label style={{display:'inline'}} htmlFor={'absent-'+m.userId}>Vắng mặt</label></span>
                <button className="button compact primary" disabled={busy}>{absent[m.userId] ? 'Báo vắng ẩn danh' : 'Đánh giá ẩn danh'}</button>
              </form>)}
          </div>;
        })}
      {!isDemo && host && active && <button className="button secondary" disabled={busy} onClick={() => act(root + '/close', 'PUT', undefined,
        'Giải tán đội và giữ nguyên lịch đặt sân? Bạn phải hoàn lại tiền đã nhận cho từng người.')}>Giải tán đội, giữ lịch sân</button>}
      <small>Tiền góp và hoàn tiền do hai bên tự chuyển qua ngân hàng. Xác nhận tại đây chỉ ghi nhận trạng thái.</small>
    </div>
  </Modal>;
}
