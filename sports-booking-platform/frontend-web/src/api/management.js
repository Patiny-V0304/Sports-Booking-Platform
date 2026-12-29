export const ADMIN = 'ADMIN';
export const OWNER = 'FACILITY_MANAGER';

export function managementHome(role) {
  return role === ADMIN ? '/admin' : role === OWNER ? '/chu-san' : null;
}

export function managementArea(pathname) {
  if (/^\/admin(?:\/|$)/i.test(pathname)) return ADMIN;
  if (/^\/chu-san(?:\/|$)/i.test(pathname)) return OWNER;
  return null;
}
