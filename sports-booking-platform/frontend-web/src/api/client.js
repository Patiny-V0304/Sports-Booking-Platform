import { findVenue } from './venues';
import { demo } from './demo';
import { createRequest } from './transport.js';
import { createBookingApi } from './booking-api.js';
export const isAndroid = import.meta.env.MODE === 'android';
// The APK assigns each mode a separate origin, including cookies and local storage.
export const isDemo = isAndroid ? location.origin === 'https://demo.sannha.invalid' : import.meta.env.VITE_DATA_MODE === 'demo';
const BASE = isAndroid ? '/api/v1' : (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '');
export const request = createRequest({ base: BASE });
export async function interpretQuestion(message, previousTopic, signal) {
  const response = await fetch(`${BASE}/support/chat`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    credentials: 'omit', referrerPolicy: 'no-referrer',
    body: JSON.stringify({ message, previousTopic }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
  });
  return response.ok ? (await response.json()).data : null;
}
const post = (path, body) => request(path, { method: 'POST', body: JSON.stringify(body) });
const params = data => new URLSearchParams(data).toString();
const sportImages = {
  BADMINTON: '/images/badminton-1.jpg',
  PICKLEBALL: '/images/pickleball-1.jpg',
  TABLE_TENNIS: '/images/ping-pong-1.jpg',
};
export function enrichFacility(f, slots) {
  const prices = slots.map(s => Number(s.price));
  const sports = [...new Set(slots.map(s => s.sportType))];
  const image = findVenue(f.id)?.image ?? sportImages[sports[0]];
  return { ...f, sports, slots, price: prices.length ? Math.min(...prices) : null, image, amenities: [] };
}
const live = {
  ...createBookingApi(request),
  facilities: async ({ date, lat = 10.8018, lng = 106.7144, radiusKm = 20, signal }) => {
    const facilities = await request(`/facilities/nearby?${params({ lat, lng, radiusKm })}`, { signal });
    // The isolated checkout fixture is a technical test record with no physical address.
    const publicVenues = facilities.filter(f => !(f.name === 'San mo phong thanh toan' && f.address === 'Du lieu thu nghiem - TP. Ho Chi Minh'));
    return Promise.all(publicVenues.map(async f => enrichFacility(f, await request(`/facilities/${f.id}/slots?playDate=${date}`, { signal }))));
  },
  facility: async id => request(`/facilities/${id}`),
  slots: (id, day) => request(`/facilities/${id}/slots?playDate=${day}`),
  logout: all => post('/auth/logout'+(all ? '?all=true' : ''), {}),
  login: body => post('/auth/login', body), register: body => post('/auth/register', body),
  profile: () => request('/users/me'),
  lobbies: () => request('/lobbies'), myLobbies: () => request('/lobbies/mine'),
  myMembership: id => request(`/lobbies/${id}/members/me`),
  join: id => post(`/lobbies/${id}/join`, {}), createLobby: body => post('/lobbies', body),
};
export const api = isDemo ? demo : live;
