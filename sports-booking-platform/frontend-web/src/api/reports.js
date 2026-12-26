export function summarize(rows, from, to, group, platform = false) {
  const groups = new Map();
  let owner = 0, fee = 0, completed = 0, count = 0;
  const used = new Set();
  for (const row of rows) {
    if (!row.playDate || row.playDate < from || row.playDate > to) continue;
    count++;
    if (row.status === 'COMPLETED') completed++;
    if (row.slotId && ['BOOKED','CHECKED_IN','COMPLETED','NO_SHOW'].includes(row.status)) used.add(row.slotId);
    const key = group === 'month' ? row.playDate.slice(0,7)
      : group === 'day' ? row.playDate : row[group] || 'Chưa phân loại';
    const item = groups.get(key) || { key, bookings:0, value:0 };
    item.bookings++;
    if (row.revenueSettled) {
      const net = Number(row.netOwnerDepositRev || 0);
      const charge = Number(row.platformFee || 0);
      owner += net;
      fee += charge;
      item.value += platform ? charge : net;
    }
    groups.set(key,item);
  }
  const byTime = group === 'day' || group === 'month';
  return { count, completed, owner, fee, used:used.size,
    groups:[...groups.values()].sort((a,b) => byTime ? a.key.localeCompare(b.key) : b.value-a.value) };
}
