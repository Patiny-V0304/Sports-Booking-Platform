import test from 'node:test';
import assert from 'node:assert/strict';
import { managementHome, managementArea } from './management.js';

test('each management link points to the area for the authenticated role', () => {
  assert.equal(managementHome('ADMIN'),'/admin');
  assert.equal(managementHome('FACILITY_MANAGER'),'/chu-san');
  assert.equal(managementHome('PLAYER'),null);
  assert.equal(managementHome(undefined),null);
});
test('recognizes nested management screens without capturing unrelated paths', () => {
  assert.equal(managementArea('/admin/doi-soat'),'ADMIN');
  assert.equal(managementArea('/chu-san/lich-san'),'FACILITY_MANAGER');
  assert.equal(managementArea('/admin-demo'),null);
  assert.equal(managementArea('/check-in'),null);
});
