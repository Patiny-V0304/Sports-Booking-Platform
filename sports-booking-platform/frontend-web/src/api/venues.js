import catalog from './venues.json' with { type: 'json' };

export const { hours, venues } = catalog;
export const findVenue = id => venues.find(v => v.id === id || v.liveId === id);
export const dayType = date => [0, 6].includes(new Date(date + 'T12:00:00').getDay()) ? 'weekend' : 'weekday';
export const courtNames = venue => Array.from({ length: venue.count }, (_, i) =>
  (venue.sports[0] === 'TABLE_TENNIS' ? 'Bàn ' : 'Sân ') + 'A' + (i + 1));

export function priceAt(venue, day, hour) {
  if (hour < hours[0] || hour >= hours.at(-1)) return null;
  const period = hours.findIndex(boundary => hour < boundary) - 1;
  return venue[dayType(day)][period];
}

// Both the downloadable plan and the interactive hit areas use the same coordinates.
export function layout(venue) {
  const columns = venue.count / 2;
  const step = 680 / columns;
  const boxes = courtNames(venue).map((name, i) => ({
    name, x: 31 + (i % columns) * step, y: i < columns ? 442 : 141,
    w: step - 14, h: 218,
  }));
  return { width: 960, height: 700, boxes };
}

export function mapLinks(facility) {
  const point = [facility.latitude, facility.longitude].join(',');
  const pin = encodeURIComponent(point);
  return {
    embed: 'https://www.google.com/maps?q=' + pin + '&z=17&hl=vi&output=embed',
    search: 'https://www.google.com/maps/search/?api=1&query=' + pin,
    directions: 'https://www.google.com/maps/dir/?api=1&destination=' + pin,
  };
}
