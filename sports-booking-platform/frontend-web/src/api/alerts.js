export function alertsFor(bookings, lobbies, userId) {
  const alerts = [];
  for (const b of bookings) {
    const add = (kind, title) => alerts.push({id:'b-'+b.id+'-'+kind, title, item:b, link:'/lich-dat'});
    if (b.status === 'CANCELLED') add('cancel','Đơn đặt sân đã hủy');
    if (['PENDING', 'CHECKED_IN'].includes(b.status) && b.transferStatus === 'REPORTED')
      add('review-' + b.status, 'Đã báo chuyển khoản, đang chờ đối soát. Bạn không cần chuyển thêm.');
    else if (['PENDING', 'CHECKED_IN'].includes(b.status) && b.transferStatus === 'REJECTED')
      add('rejected-' + b.status, 'Chưa xác nhận giao dịch. ' + (b.transferReviewNote || 'Xem chi tiết trên vé.'));
    else if (b.status === 'PENDING') add('deposit','Chủ sân đã duyệt, hãy đặt cọc đúng hạn');
    if (b.rescheduleCount && ['PENDING','BOOKED'].includes(b.status)) add('move-'+b.rescheduleCount,'Lịch sân đã thay đổi');
    if (b.refundStatus === 'SUCCESS') add('refunded','Đã xác nhận hoàn tiền đặt sân');
    if (b.refundStatus === 'PENDING') add('refund','Đang chờ hoàn tiền đặt sân');
  }
  for (const l of lobbies) {
    const add = (kind,title) => alerts.push({id:'l-'+l.id+'-'+kind, title, item:l, link:'/dong-doi?tab=mine'});
    if (l.scheduleChanged && ['OPEN','FULL'].includes(l.status) && userId !== l.hostId &&
        ['PENDING_APPROVAL','APPROVED'].includes(l.myJoinStatus)) {
      add('move-'+l.playDate+'-'+l.startTime, 'Chủ kèo đổi lịch sang ' + l.startTime.slice(0,5) + ' ngày ' + l.playDate.split('-').reverse().join('/') + '. Bạn có thể rời kèo trước giờ chơi.');
    }
    if (['CANCELLED','CLOSED'].includes(l.status)) add('end','Kèo đã hủy hoặc giải tán');
    else if (l.myJoinStatus === 'APPROVED' && l.status === 'COMPLETED') add('review','Trận đã kết thúc, bạn có thể đánh giá đồng đội');
    else if (userId === l.hostId && l.pendingApplicants > 0) add('pending-'+l.pendingApplicants,l.pendingApplicants+' yêu cầu tham gia chờ duyệt');
    else if (userId !== l.hostId) {
      const title = {APPROVED:'Bạn đã được duyệt vào đội', REJECTED:'Yêu cầu vào đội bị từ chối', KICKED:'Bạn đã được mời ra khỏi đội'}[l.myJoinStatus];
      if (title) add(l.myJoinStatus,title);
    }
    if (userId !== l.hostId && l.myPaymentStatus === 'PAID' &&
        (['CANCELLED','CLOSED'].includes(l.status) || ['LEFT','KICKED'].includes(l.myJoinStatus)))
      add('due','Chờ chủ kèo hoàn tiền góp. Hãy xác nhận sau khi nhận đủ.');
    if (l.myPaymentStatus === 'REFUND_SENT') add('refund','Chủ kèo đã báo hoàn tiền, hãy kiểm tra tài khoản');
    if (l.myPaymentStatus === 'REFUNDED') add('received','Đã xác nhận nhận lại tiền góp');
  }
  return alerts.sort((a,b) => String(b.item.playDate).localeCompare(String(a.item.playDate)));
}
