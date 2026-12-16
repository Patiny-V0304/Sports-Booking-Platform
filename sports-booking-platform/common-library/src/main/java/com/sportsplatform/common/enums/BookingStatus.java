package com.sportsplatform.common.enums;

public enum BookingStatus {
    EXPIRED,
    REQUESTED,    // Yêu cầu miễn phí, chờ chủ sân gọi điện và xác nhận
    PENDING,      // Chủ sân đã xác nhận, giữ sân 5 phút chờ cọc 40.000đ
    BOOKED,       // Đã nhận đủ cọc
    CHECKED_IN,   // Chủ sân đã quét mã QR tại sân
    COMPLETED,    // Đã chơi xong và đã xác minh thanh toán đủ qua MoMo
    CANCELLED,    // Đơn đã hủy (Người chơi hủy hoặc Chủ sân hủy do thời tiết)
    NO_SHOW       // Khách vắng mặt không đến nhận sân
}

