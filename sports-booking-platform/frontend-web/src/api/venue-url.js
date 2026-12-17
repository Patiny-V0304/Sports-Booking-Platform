import { isDateString, today } from './domain.js';
import { findVenue, venues } from './venues.js';

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

// Keep all 128 bits for venues outside the catalog and for booking/slot links.
function shortId(id) {
  if (!uuid.test(id)) return id;
  const bytes = id.replaceAll('-', '').match(/../g).map(hex => parseInt(hex, 16));
  return btoa(String.fromCharCode(...bytes)).slice(0, 22).replaceAll('+', '-').replaceAll('/', '_');
}

function fullId(value) {
  if (!/^[A-Za-z0-9_-]{21}[AQgw]$/.test(value)) return value;
  const bytes = atob(value.replaceAll('-', '+').replaceAll('_', '/') + '==');
  const hex = Array.from(bytes, byte => byte.charCodeAt(0).toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}

export function venueUrl(id, { date, slotId, rescheduleId } = {}, day = today()) {
  const path = '/san/' + encodeURIComponent(findVenue(id)?.slug ?? shortId(id));
  const query = new URLSearchParams();
  if (date && (date !== day || slotId)) query.set('ngay', date);
  if (rescheduleId) query.set('doi-lich', shortId(rescheduleId));
  else if (slotId) query.set('ca', shortId(slotId));
  return query.size ? path + '?' + query : path;
}

export function readVenueUrl(key, search, demo, day = today()) {
  const decoded = fullId(key);
  const venue = venues.find(v => v.slug === key) ?? findVenue(decoded);
  const id = venue ? (demo ? venue.id : venue.liveId) : decoded;
  if (!venue && (demo || !uuid.test(id))) return null;

  const query = new URLSearchParams(search);
  const requested = query.get('ngay');
  const date = isDateString(requested) && requested >= day ? requested : day;
  const rescheduleId = fullId(query.get('doi-lich'));
  if (query.has('doi-lich') && !uuid.test(rescheduleId)) return null;
  const slotId = !rescheduleId && requested === date ? fullId(query.get('ca')) : null;
  const route = { id, date, slotId, rescheduleId };
  return { ...route, url: venueUrl(id, route, day) };
}
