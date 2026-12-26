import test from 'node:test';
import assert from 'node:assert/strict';
import {alertsFor} from './alerts.js';
test('shows new time only on active bookings and distinguishes refund states', () => {
  const b = {id:1,rescheduleCount:1,status:'BOOKED'};
  assert.equal(alertsFor([b],[],'me')[0].id,'b-1-move-1');
  assert.deepEqual(alertsFor([{...b,status:'CANCELLED',refundStatus:'SUCCESS'}],[],'me').map(a => a.id),['b-1-cancel','b-1-refunded']);
});
test('host and applicant get distinct alerts and can see refunds on closed teams', () => {
  const l = {id:2,hostId:'host',myJoinStatus:'APPROVED',pendingApplicants:2};
  assert.equal(alertsFor([],[l],'host')[0].id,'l-2-pending-2');
  assert.equal(alertsFor([],[l],'guest')[0].id,'l-2-APPROVED');
  assert.deepEqual(alertsFor([],[{...l,status:'CLOSED',myPaymentStatus:'REFUND_SENT'}],'guest').map(a=>a.id),['l-2-end','l-2-refund']);
});

test('a changed schedule notifies team members without duplicating the host booking alert', () => {
  const l = {id:1,hostId:'host',myJoinStatus:'APPROVED',scheduleChanged:true,status:'OPEN',playDate:'2030-02-01',startTime:'19:00'};
  const moved = (row,user) => alertsFor([],[row],user).some(a => a.id.includes('-move-'));
  assert.equal(moved(l,'guest'),true);
  assert.equal(moved(l,'host'),false);
  assert.equal(moved({...l,myJoinStatus:'LEFT'},'guest'),false);
  assert.equal(moved({...l,status:'CANCELLED'},'guest'),false);
});
