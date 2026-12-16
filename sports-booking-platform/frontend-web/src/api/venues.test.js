import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { courtNames, findVenue, layout, mapLinks, priceAt, venues } from './venues.js';
import { demoSlots } from './demo.js';
import { filterFacilities } from './domain.js';

test('each manager, real location and downloadable plan has a unique matching venue', () => {
  for (const key of ['owner', 'slug', 'liveId', 'id']) {
    assert.equal(new Set(venues.map(v => v[key])).size, venues.length);
  }
  for (const v of venues) {
    assert.equal(findVenue(v.liveId), findVenue(v.id));
    const svg = readFileSync(new URL('../../public/images/plans/' + v.slug + '.svg', import.meta.url), 'utf8');
    assert.ok(svg.includes(v.address) && svg.includes(v.name));
    const names = courtNames(v);
    assert.deepEqual([...new Set(demoSlots(v.id, '2027-02-06').map(s => s.courtName))], names);
    const { boxes, width, height } = layout(v);
    for (const { name, x, y, w, h } of boxes) {
      assert.ok(svg.includes('>' + name + '</text>'));
      assert.ok(x >= 0 && y >= 0 && x + w <= width && y + h <= height);
    }
    const links = mapLinks(v);
    for (const [type, url] of Object.entries(links)) {
      const link = new URL(url);
      assert.equal(link.origin, 'https://www.google.com');
      const param = { embed: 'q', directions: 'destination', search: 'query' }[type];
      assert.equal(link.searchParams.get(param), [v.latitude, v.longitude].join(','));
    }
  }
});

test('weekday, weekend and exact rate boundaries match hourly inventory', () => {
  const venue = findVenue('demo-2');
  assert.equal(priceAt(venue, '2026-12-18', 17), 250000);
  assert.equal(priceAt(venue, '2026-12-19', 17), 300000);
  assert.equal(priceAt(venue, '2026-12-20', 18), 300000);
  assert.equal(priceAt(venue, '2026-12-20', 19), 250000);
  assert.equal(priceAt(venue, '2026-12-20', 22), null);
  assert.equal(priceAt(findVenue('demo-1'), '2026-12-19', 18), 250000);
  for (const v of venues) {
    for (const day of ['2026-12-18', '2026-12-19']) {
      const slots = demoSlots(v.id, day);
      assert.equal(slots.length, v.count * 15);
      for (const slot of slots) assert.equal(slot.price, priceAt(v, day, Number(slot.startTime.slice(0, 2))));
    }
  }
});

test('district 1 does not also match districts 10 and 11', () => {
  assert.deepEqual(filterFacilities(venues, { area: 'Quận 1' }).map(v => v.slug), ['hoa-lu']);
});

test('Dĩ An has six distinct managers and can be found without accents', () => {
  const local = filterFacilities(venues, { area: 'Dĩ An' });
  assert.deepEqual(local.map(v => v.owner).sort(), ['owner07', 'owner08', 'owner09', 'owner10', 'owner11', 'owner12']);
  assert.deepEqual(filterFacilities(venues, { query: 'di an binh duong' }), local);
  assert.equal(filterFacilities(local, { sport: 'PICKLEBALL' }).length, 4);
  assert.equal(filterFacilities(local, { sport: 'BADMINTON' }).length, 2);
});
