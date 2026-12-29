import test from 'node:test';
import assert from 'node:assert/strict';
import {summarize} from './reports.js';

const paid = {playDate:'2026-08-02', slotId:'a', status:'COMPLETED', revenueSettled:true, netOwnerDepositRev:90000, platformFee:10000};
const rows = [paid,{...paid, slotId:'b', status:'NO_SHOW', netOwnerDepositRev:20000, platformFee:20000},
  {...paid, status:'REQUESTED', revenueSettled:false}, {...paid, playDate:'2026-07-31'}];
test('reports use settled revenue including forfeits and exclude provisional fees', () => {
  const report = summarize(rows,'2026-08-01','2026-08-02','month');
  assert.deepEqual([report.count,report.completed,report.owner,report.fee,report.used], [3,1,110000,30000,2]);
  assert.deepEqual(report.groups,[{key:'2026-08',bookings:3,value:110000}]);
});
test('admin chart displays platform fees, empty period has zero revenue', () => {
  assert.equal(summarize(rows,'2026-08-02','2026-08-02','day',true).groups[0].value,30000);
  assert.equal(summarize(rows,'2026-09-01','2026-10-01','day').owner,0);
});

test('court and facility reports separate identical names and keep renamed courts together', () => {
  const a = {...paid,facilityName:'Sân Nhà',facilityId:'f1',courtName:'Sân 1',courtId:'a'};
  const b = {...a,courtId:'b',facilityId:'f2'};
  const afterRename = {...a,courtName:'Sân mới',playDate:'2026-08-04'};
  const data = [a,b,afterRename];
  const courts = summarize(data,'2026-08-01','2026-08-31','courtName',true);
  assert.equal(courts.groups.length,2);
  assert.equal(courts.groups[0].value,20000);
  assert.equal(courts.groups[0].label,'Sân Nhà · Sân mới');
  assert.equal(summarize(data,'2026-08-01','2026-08-31','facilityName',true).groups.length,2);
});
