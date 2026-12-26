import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCalendar } from './calendar.js';
const values = { playDate: '2027-01-01', days: 3, startTime: '16:30', endTime: '18:30',
  price: 80000, weekendPrice: 120000, peakFrom: '17:00', peakTo: '19:00', peakPrice: 150000 };
test('peak hours override weekend prices and respect half-hour starts', () => {
  const slots = buildCalendar(values);
  assert.deepEqual(slots.map(s => s.price), [80000,150000,120000,150000,120000,150000]);
  assert.equal(slots.at(-1).endTime, '18:30');
  assert.equal(buildCalendar({ ...values, repeat: 'weekend' }).length, 4);
  assert.equal(buildCalendar({ ...values, repeat: 'weekday' }).length, 2);
});
test('invalid intervals, empty selections and prices below deposit fail before submission', () => {
  for (const change of [{price: 39000}, {endTime:'17:00'}, {peakTo:'12:00'}, {days:1,repeat:'weekend'}])
    assert.throws(() => buildCalendar({ ...values, ...change }));
});
