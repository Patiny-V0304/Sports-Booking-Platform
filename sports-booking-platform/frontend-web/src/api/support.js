import { addDays, dateLabel, DISTRICTS, filterFacilities, isDateString, money, normalizeText, SPORTS, timeLabel, today } from './domain.js';

const tickets = { to: '/lich-dat', label: 'Xem vé đặt sân' };
const catalog = { to: '/tim-san', label: 'Tìm sân' };

const guides = {
  HELLO: ['Chào bạn! Bạn muốn chơi môn gì, ở đâu và vào lúc nào? Mình cũng có thể giải thích cách đặt sân, cọc và ghép đội.', catalog],
  BOOK: ['Chọn sân, ngày và một ca trống. Đăng nhập, điền tên và số điện thoại rồi gửi yêu cầu miễn phí. Sân chỉ được giữ 5 phút sau khi chủ sân gọi xác nhận. Khi đó bạn mở Vé đặt sân để cọc 40.000đ.', catalog],
  DEPOSIT: ['Gửi yêu cầu không mất phí. Sau khi chủ sân gọi xác nhận, bạn có 5 phút để cọc 40.000đ. Mở Vé đặt sân, chọn Đặt cọc và làm theo hướng dẫn thanh toán trên vé.', tickets],
  PAYMENT: ['Mở đúng vé, quét VietQR và chuyển đúng số tiền, nội dung hiển thị. Bấm “Tôi đã chuyển khoản” rồi chờ quản trị viên đối soát. Nếu đã chuyển, hãy kiểm tra trạng thái trước khi trả thêm. Phần còn lại được thanh toán sau check-in.', tickets],
  CANCEL: ['Mở Vé đặt sân, chọn Hủy vé sân để xem số tiền dự kiến trước khi xác nhận. Nếu đã cọc, bạn được hoàn đủ khi hủy trước giờ chơi ít nhất 2 tiếng hoặc khi chủ sân hủy. Hủy muộn hoặc vắng mặt sẽ mất cọc. Khoản hoàn cần được đối soát.', tickets],
  RESCHEDULE: ['Với vé đã đặt, bạn có thể đổi miễn phí một lần, trước giờ chơi ít nhất 2 tiếng. Chọn Đổi khung giờ trên vé, sau đó chọn ca trống cùng cụm sân, môn và giá.', tickets],
  CHECKIN: ['Mở vé đã cọc và xuất trình mã QR để chủ sân quét, từ 30 phút trước giờ bắt đầu đến hết ca. Sau khi chủ sân xác nhận, mở vé để trả phần còn lại nếu có.', tickets],
  TEAM: ['Vào Ghép đội, chọn môn và phòng phù hợp, đăng nhập rồi gửi yêu cầu tham gia. Chủ phòng sẽ duyệt thành viên. Bạn cũng có thể mở phòng từ vé đủ điều kiện.', { to: '/dong-doi', label: 'Xem phòng ghép đội' }],
  ACCOUNT: ['Chọn Đăng nhập ở đầu trang, dùng email hoặc số điện thoại. Nếu chưa có tài khoản, chọn Đăng ký ngay và chọn vai trò Người chơi để đặt sân.', { to: '/tai-khoan', label: 'Mở tài khoản' }],
  SAVED: ['Bấm trái tim trên thẻ sân để lưu hoặc bỏ lưu. Mục Đã lưu hiển thị các sân bạn đánh dấu trên trình duyệt này.', { to: '/yeu-thich', label: 'Xem sân đã lưu' }],
  TICKETS: ['Đăng nhập và mở Vé đặt sân để xem trạng thái từng vé, QR check-in và lịch sử. Mình không thể xem hoặc thay đổi vé cá nhân trong chat.', tickets],
  OTHER: ['Mình có thể giúp tìm sân, giải thích cách đặt, cọc, đổi lịch hoặc ghép đội. Bạn thử hỏi “Tìm sân cầu lông ngày mai từ 18h” nhé.', catalog],
};

// Keep demo and offline guidance usable without sending a transcript to a provider.
const topics = [
  ['RESCHEDULE', /\b(doi (lich|gio|ca|ngay)|doi khung gio|doi sang|doi ve|doi hen|doi san|doi lai lich|lui lich)\b/],
  ['CANCEL', /\b(huy|hoan (tien|coc|lai)|mat coc|vang mat|bo keo)\b/],
  ['PAYMENT', /\b(viet ?qr|chuyen (khoan|tien)|da chuyen|thanh toan|doi soat|tra tien|phan con lai)\b/],
  ['CHECKIN', /\b(check ?in|quet (ma|qr)|ma qr|vao san)\b/],
  ['DEPOSIT', /\b(coc|giu cho|giu san|5 phut)\b/],
  ['TEAM', /\b(ghep|dong doi|tim doi|tim ban|tim nguoi|keo|phong|thieu nguoi)\b/],
  ['SAVED', /\b(yeu thich|da luu|luu san|trai tim)\b/],
  ['ACCOUNT', /\b(dang nhap|dang ky|tai khoan|mat khau)\b/],
  ['TICKETS', /\b(ve|don cua toi|lich su|lich dat|ma dat)\b/],
  ['BOOK', /\b(cach dat|huong dan dat|lam sao (de )?dat|dat san (the nao|nhu the nao|ra sao))\b/],
];

export function localIntent(message, day = today()) {
  const text = normalizeText(message);
  const topic = topics.find(([, pattern]) => pattern.test(text))?.[0];
  if (topic) return { topic };
  const sport = /\bcau long|badminton/.test(text) ? 'BADMINTON'
    : /pickle|pickel/.test(text) ? 'PICKLEBALL' : /bong ban|table tennis/.test(text) ? 'TABLE_TENNIS' : '';
  const area = DISTRICTS.find(d => text.replace(/\bq\s*(\d+)/g, 'quan $1').includes(normalizeText(d).replace(/^tp /, '')));
  const date = /\b(ngay kia|mot kia|ngay mot)\b/.test(text) ? addDays(day, 2)
    : /\bmai\b/.test(text) ? addDays(day, 1) : /\b(hom nay|toi nay|chieu nay|sang nay)\b/.test(text) ? day : '';
  const clock = message.toLowerCase().match(/\b([01]?\d|2[0-3])\s*(?:h|giờ|gio|:)\s*([0-5]\d)?/);
  const hour = clock && Number(clock[1]);
  const time = clock ? String(hour + (hour < 12 && /\b(chieu|buoi toi|toi nay|pm)\b/.test(text) ? 12 : 0)).padStart(2, '0') + ':' + (clock[2] || '00')
    : /\b(buoi toi|toi nay|toi mai)\b/.test(text) ? '17:00' : /\b(chieu|buoi trua)\b/.test(text) ? '12:00' : '';
  const priceText = normalizeText(message.replace(/(\d)[.,](?=\d{3}\b)/g, '$1'));
  const price = priceText.match(/\b(\d{1,4})\s*(k|nghin|ngan)\b/) || priceText.match(/\b(\d{5,8})\s*(?:d|vnd)?\b/);
  const maxPrice = price && Number(price[1]) * (price[2] ? 1000 : 1);
  if (sport || area || date || time || maxPrice || /\b(tim san|san trong|san nao|gia san|con san|khung gio)\b/.test(text)) {
    return { topic: 'SEARCH', sport, area, date, time, maxPrice };
  }
  return { topic: /\bdat san\b/.test(text) ? 'BOOK' : /^(xin chao|chao|hello|hi|cam on)\b/.test(text) ? 'HELLO' : 'OTHER' };
}

function searchFilters(intent, previous, day) {
  const filters = { date: day, ...previous };
  if (Object.hasOwn(SPORTS, intent.sport)) filters.sport = intent.sport;
  if (DISTRICTS.includes(intent.area)) filters.area = intent.area;
  if (isDateString(intent.date)) filters.date = intent.date;
  if (/^([01]\d|2[0-3]):[0-5]\d$/.test(intent.time)) filters.time = intent.time;
  if (Number.isInteger(intent.maxPrice) && intent.maxPrice > 0 && intent.maxPrice < 1e8) filters.maxPrice = intent.maxPrice;
  return filters;
}

async function search(intent, previous, facilities, signal) {
  const day = today();
  const filters = searchFilters(intent, previous, day);
  if (filters.date < day) return { text: 'Ngày này đã qua. Bạn muốn tìm hôm nay hay ngày mai?', action: catalog };
  const action = { to: '/tim-san?' + new URLSearchParams(filters), label: 'Xem và chỉnh bộ lọc' };
  const summary = [SPORTS[filters.sport] || 'Tất cả các môn', filters.area, dateLabel(filters.date),
    filters.time && 'từ ' + filters.time, filters.maxPrice && 'tối đa ' + money(filters.maxPrice) + '/ca'].filter(Boolean).join(' · ');
  try {
    const data = await facilities({ date: filters.date, signal });
    const matches = filterFacilities(data, filters).flatMap(f => {
      const [slot] = f.slots.filter(s => s.status === 'AVAILABLE')
        .sort((a, b) => a.startTime.localeCompare(b.startTime) || a.price - b.price);
      if (!slot) return [];
      return [{
        name: f.name,
        detail: [slot.courtName, timeLabel(slot.startTime) + '–' + timeLabel(slot.endTime), money(slot.price)].join(' · '),
        to: '/san/' + encodeURIComponent(f.id) + '?' + new URLSearchParams({ ngay: filters.date, ca: slot.slotId }),
      }];
    });
    const result = matches.length ? 'Có ' + matches.length + ' cụm sân còn chỗ. Chọn một ca để kiểm tra lại trước khi đặt.' : 'Chưa có ca trống phù hợp. Bạn có thể đổi ngày, giờ hoặc ngân sách.';
    return { text: summary + '\n' + result, matches: matches.slice(0, 3), action, filters };
  } catch {
    return { text: 'Mình chưa tải được lịch sân. Bạn có thể mở trang tìm sân để thử lại với bộ lọc này.', action, filters };
  }
}

export async function answerQuestion(message, previous, { interpret, facilities, signal, demo, simulation }) {
  if (/@|(?:\d[ .-]?){9,}|https?:\/\/|token=|(?:AQ\.|AIza|sk-)[a-z0-9_-]{15,}|\b(?:otp|password|mật khẩu|mat khau)\b/i.test(message)) {
    return { text: 'Để bảo vệ thông tin cá nhân, bạn hãy hỏi lại mà không kèm thông tin liên hệ, mật khẩu hoặc mã riêng tư.', mode: 'local' };
  }
  let intent;
  if (interpret) {
    try { intent = await interpret(message, previous?.topic, signal); }
    catch { /* Local guides remain available on timeout, quota or gateway failure. */ }
  }
  signal?.throwIfAborted();
  const ai = intent && (intent.topic === 'SEARCH' || Object.hasOwn(guides, intent.topic));
  if (!ai) intent = localIntent(message);
  const topic = intent.topic;
  const mode = ai ? 'ai' : 'local';
  if (topic === 'SEARCH') return { ...await search(intent, previous?.filters, facilities, signal), topic, mode };
  const [text, action] = guides[topic];
  if (simulation && ['PAYMENT', 'DEPOSIT'].includes(topic)) return { text: 'Đây là môi trường mô phỏng. Không chuyển tiền thật. Mở vé, báo đã chuyển và chờ quản trị viên duyệt giao dịch mẫu.', action, topic, mode };
  if (demo && topic === 'PAYMENT') return { text: 'Trong bản trải nghiệm, thanh toán được mô phỏng trên thiết bị. Bạn không cần chuyển tiền thật.', action, topic, mode };
  return { text, action, topic, mode };
}
