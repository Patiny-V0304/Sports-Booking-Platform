import { demo } from './demo';
import { createRequest } from './transport.js';
import { createBookingApi } from './booking-api.js';
export const isDemo = import.meta.env.VITE_DATA_MODE === 'demo';
const BASE = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '');
export const request = createRequest({ base: BASE });
const post = (path, body) => request(path, { method: 'POST', body: JSON.stringify(body) });
const params = data => new URLSearchParams(data).toString();
export function enrichFacility(f, slots) {
  const prices = slots.map(s => Number(s.price));
  const sports = [...new Set(slots.map(s => s.sportType))];
  const image = sports.includes('BADMINTON') ? '/images/badminton.jpg' : sports.includes('PICKLEBALL') ? '/images/pickleball.jpg' : '/images/table-tennis.svg';
  return { ...f, sports, slots, price: prices.length ? Math.min(...prices) : null, image, amenities: [] };
}
const live = {
  ...createBookingApi(request),
  facilities: async ({ date, lat = 10.8018, lng = 106.7144, radiusKm = 10 }) => {
    const facilities = await request(`/facilities/nearby?${params({ lat, lng, radiusKm })}`);
    return Promise.all(facilities.map(async f => enrichFacility(f, await request(`/facilities/${f.id}/slots?playDate=${date}`))));
  },
  facility: async id => request(`/facilities/${id}`),
  slots: (id, day) => request(`/facilities/${id}/slots?playDate=${day}`),
  login: body => post('/auth/login', body), register: body => post('/auth/register', body),
  profile: () => request('/users/me'),
  lobbies: () => request('/lobbies'), myLobbies: () => request('/lobbies/mine'),
  myMembership: id => request(`/lobbies/${id}/members/me`),
  join: id => post(`/lobbies/${id}/join`, {}), createLobby: body => post('/lobbies', body),
};
export const api = isDemo ? demo : live;
