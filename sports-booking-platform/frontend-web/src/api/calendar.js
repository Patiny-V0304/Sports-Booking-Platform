import { addDays } from './domain.js';

const minutes = value => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
const clock = m => [Math.floor(m / 60), m % 60].map(v => String(v).padStart(2, '0')).join(':');

export function buildCalendar(values) {
  const start = minutes(values.startTime), end = minutes(values.endTime);
  if (end <= start || (end - start) % 60) throw new Error('Khoảng mở sân phải gồm các ca trọn 60 phút.');
  if (values.peakPrice && (!values.peakFrom || !values.peakTo || values.peakFrom >= values.peakTo)) {
    throw new Error('Hãy kiểm tra giờ bắt đầu và kết thúc cao điểm.');
  }
  const slots = [];
  for (let d = 0; d < Number(values.days); d++) {
    const playDate = addDays(values.playDate, d);
    const weekend = [6, 0].includes(new Date(playDate + 'T12:00:00').getDay());
    if ((values.repeat === 'weekend' && !weekend) || (values.repeat === 'weekday' && weekend)) continue;
    for (let m = start; m < end; m += 60) {
      const startTime = clock(m);
      const peak = values.peakPrice && startTime >= values.peakFrom && startTime < values.peakTo;
      const price = Number(peak ? values.peakPrice : (weekend && values.weekendPrice) || values.price);
      if (!Number.isInteger(price) || price < 40000) throw new Error('Giá mỗi ca phải từ 40.000 đồng.');
      slots.push({ playDate, startTime, endTime: clock(m + 60), price });
    }
  }
  if (!slots.length) throw new Error('Không có ngày phù hợp trong khoảng đã chọn.');
  return slots;
}
