import test from 'node:test';
import assert from 'node:assert/strict';
import { venues } from './venues.js';
import { venueUrl, readVenueUrl } from './venue-url.js';

const today = '2026-12-16';
const date = '2026-12-18';
const live = venues[0].liveId;
const other = '91b2860d-5dfa-41f9-8cff-28cdd8f7057e';
const read = (path, demo = false) => {
  const url = new URL(path, 'https://sannha.test');
  return readVenueUrl(url.pathname.split('/').at(-1), url.search, demo, today);
};

test('catalog URLs use the same slug in live and demo but resolve to the proper API ID', () => {
  for (const v of venues) {
    const path = '/san/' + v.slug;
    assert.equal(venueUrl(v.liveId, { date: today }, today), path);
    assert.equal(venueUrl(v.id), path);
    assert.equal(read(path).id, v.liveId);
    assert.equal(read(path, true).id, v.id);
    assert.equal(read('/san/' + v.liveId + '?ngay=' + today).url, path);
    assert.equal(read('/san/' + v.id).url, path);
  }
});

test('date links reopen on the selected date and discard expired slot suggestions', () => {
  const path = venueUrl(live, { date }, today);
  assert.equal(path, '/san/ky-hoa?ngay=2026-12-18');
  assert.equal(read(path).date, date);
  for (const invalid of ['2026-12-15', '2027-02-29', 'abc']) {
    const parsed = read('/san/' + live + '?ngay=' + invalid + '&ca=' + other);
    assert.equal(parsed.date, today);
    assert.equal(parsed.slotId, null);
    assert.equal(parsed.url, '/san/ky-hoa');
  }
});

test('new venues, rescheduling and suggestions preserve full UUIDs while shortening public links', () => {
  const path = venueUrl(other);
  assert.equal(path.length, '/san/'.length + 22);
  assert.equal(read(path).id, other);
  assert.equal(read('/san/' + other).url, path);
  const old = read('/san/' + live + '?doi-lich=' + other);
  assert.equal(read(old.url).rescheduleId, other);
  const next = read(venueUrl(old.id, { date, rescheduleId: old.rescheduleId }, today));
  assert.equal(next.rescheduleId, other);
  assert.equal(next.date, date);
  const suggestion = read(venueUrl(live, { date: today, slotId: other }, today));
  assert.equal(suggestion.slotId, other);
  assert.equal(read(suggestion.url).url, suggestion.url);
  assert.equal(read('/san/missing'), null);
  assert.equal(read('/san/ky-hoa?doi-lich=invalid'), null);
});
