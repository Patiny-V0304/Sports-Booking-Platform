import test from 'node:test';
import assert from 'node:assert/strict';
import { answerQuestion, localIntent } from './support.js';
import { addDays, today } from './domain.js';
import { demo } from './demo.js';

test('Vietnamese visitor questions work with accents, abbreviations and date rollover', () => {
  assert.deepEqual(localIntent('Cau long Q.10 ngay mai tu 18h30 duoi 150.000đ', '2026-12-31'), {
    topic: 'SEARCH', sport: 'BADMINTON', area: 'Quận 10', date: '2027-01-01', time: '18:30', maxPrice: 150000,
  });
  assert.equal(localIntent('pickleball thu duc 120k').area, 'TP. Thủ Đức');
  assert.equal(localIntent('Bóng bàn chiều mai').sport, 'TABLE_TENNIS');
  assert.equal(localIntent('Cách đặt sân?').topic, 'BOOK');
  assert.equal(localIntent('huy ve co duoc hoan coc?').topic, 'CANCEL');
  assert.equal(localIntent('Check-in lúc nào?').topic, 'CHECKIN');
  assert.equal(localIntent('Cách ghép đội?').topic, 'TEAM');
});

test('follow-up requests keep the date and sport, apply time and budget, and link to an available slot', async () => {
  const options = { facilities: demo.facilities };
  const first = await answerQuestion('Tìm sân cầu lông ngày mai', null, options);
  const next = await answerQuestion('Quận 11 từ 18h dưới 125k', first, options);
  assert.equal(next.matches.length, 1);
  assert.match(next.matches[0].name, /Phú Thọ/);
  const link = new URL(next.matches[0].to, 'https://sannha.test');
  assert.equal(link.searchParams.get('ngay'), addDays(today(), 1));
  const slots = await demo.slots('demo-4', next.filters.date);
  const slot = slots.find(s => s.slotId === link.searchParams.get('ca'));
  assert.equal(slot.status, 'AVAILABLE');
  assert.equal(slot.startTime, '18:00:00');
  assert.equal(slot.price, 120000);
  assert.match(next.action.to, /sport=BADMINTON/);
  const none = await answerQuestion('100k', next, options);
  assert.deepEqual(none.matches, []);
});

test('AI selects a guide but cannot override policy, links or invent inventory', async () => {
  const answer = await answerQuestion('Tôi bận đột xuất', null, {
    interpret: async () => ({ topic: 'RESCHEDULE', text: 'Miễn phí mãi mãi', to: 'https://invalid.test' }),
  });
  assert.equal(answer.mode, 'ai');
  assert.match(answer.text, /một lần/);
  assert.equal(answer.action.to, '/lich-dat');
  const search = await answerQuestion('Tìm sân', null, {
    interpret: async () => ({ topic: 'SEARCH', sport: 'TABLE_TENNIS', date: addDays(today(), 1), maxPrice: 70000 }),
    facilities: demo.facilities,
  });
  assert.equal(search.matches.length, 1);
  assert.match(search.matches[0].name, /Botanica Premier/);
});

test('provider failures fall back locally and inventory errors are distinct from no availability', async () => {
  const offline = async () => { throw new Error('offline'); };
  const guidance = await answerQuestion('Cọc bao nhiêu?', null, { interpret: offline });
  assert.match(guidance.text, /40.000đ/);
  assert.equal(guidance.mode, 'local');
  const result = await answerQuestion('Tìm sân hôm nay', null, { interpret: offline, facilities: offline });
  assert.match(result.text, /chưa tải được/);
  assert.equal(result.matches, undefined);
  assert.match(result.action.to, /^\/tim-san/);
});

test('private input is not forwarded and simulated payments are labelled', async () => {
  let calls = 0;
  for (const question of ['SĐT 090 123 4567', 'user@example.test', 'check-in?token=secret', 'OTP 123456', 'AQ.' + 'x'.repeat(45)]) {
    const response = await answerQuestion(question, null, { interpret: async () => { calls++; } });
    assert.match(response.text, /thông tin cá nhân/);
  }
  assert.equal(calls, 0);
  const result = await answerQuestion('Thanh toán thế nào?', null, { simulation: true });
  assert.match(result.text, /Không chuyển tiền thật/);
});
