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

test('a reported transfer replaces the deposit reminder and a rejection explains why', () => {
  const b = {id:2, status:'PENDING', transferStatus:'REPORTED'};
  assert.deepEqual(alertsFor([b], [], 'me').map(a=>a.id), ['b-2-review-PENDING']);
  assert.match(alertsFor([{...b,transferStatus:'REJECTED',transferReviewNote:'Sai nội dung'}], [], 'me')[0].title, /Sai nội dung/);
});

test('a paid member can follow refunds after leaving or cancellation, separately from the host', () => {
  const lobby = {id:3, hostId:'host', myPaymentStatus:'PAID', status:'CANCELLED', myJoinStatus:'APPROVED'};
  const due = (l, user) => alertsFor([], [l], user).some(a=>a.id==='l-3-due');
  assert.equal(due(lobby,'guest'), true);
  assert.equal(due(lobby,'host'), false);
  assert.equal(due({...lobby,status:'OPEN',myJoinStatus:'LEFT'},'guest'), true);
  assert.equal(due({...lobby,myPaymentStatus:'REFUNDED'},'guest'), false);
});
