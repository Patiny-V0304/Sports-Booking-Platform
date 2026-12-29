package com.sportsplatform.booking.service;

import com.sportsplatform.booking.client.FacilityClient;
import com.sportsplatform.booking.client.IdentityClient;
import com.sportsplatform.booking.dto.*;
import com.sportsplatform.booking.entity.*;
import com.sportsplatform.booking.repository.*;
import com.sportsplatform.common.dto.*;
import com.sportsplatform.common.enums.BookingStatus;
import com.sportsplatform.common.security.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.*;
import java.math.*;
import java.time.*;
import java.util.*;

@Slf4j
@Service
@RequiredArgsConstructor
public class BookingService {
    private final BookingRepository bookingRepository;
    private final SlotCoordinator slots;
    private final VoucherRepository voucherRepository;
    private final PaymentTransactionRepository paymentTransactionRepository;
    private final BankTransferOrderRepository bankOrders;
    private final OwnerWalletService wallet;
    private final FacilityClient facilityClient;
    private final IdentityClient identityClient;
    private final com.sportsplatform.booking.messaging.BookingEventPublisher eventPublisher;
    @Value("${app.payment.simulation-enabled:false}") private boolean simulationEnabled;
    private static final BigDecimal FEE_RATE = new BigDecimal("0.10");

    private static void requireLeadTime(SlotLockResponse slot, int minutes) {
        if (LocalDateTime.of(slot.playDate(), slot.startTime()).isBefore(now().plusMinutes(minutes))) {
            throw new IllegalStateException("Vui lòng chọn ca bắt đầu sau ít nhất " + minutes + " phút.");
        }
    }

    @Transactional
    public Map<String, Object> createBooking(UUID bookerId, CreateBookingRequest req) {
        slots.lock(req.slotId());
        SlotLockResponse slot = facilityClient.getSlot(req.slotId());
        if (bookingRepository.existsBySlotIdAndBookerIdAndStatusAndCreatedAtAfter(
                req.slotId(), bookerId, BookingStatus.REQUESTED, now().minusMinutes(Booking.REQUEST_MINUTES))) {
            throw new IllegalStateException("Bạn đã gửi yêu cầu cho ca này. Hãy xem trong Lịch đặt.");
        }
        Quote quote = calculate(slot, req.voucherCode());
        if (req.expectedTotal() != null && req.expectedTotal().compareTo(quote.deposit().add(quote.remaining())) != 0) {
            throw new IllegalStateException("Giá đã thay đổi. Hãy kiểm tra lại tổng tiền trước khi đặt sân.");
        }
        BigDecimal price = slot.price();
        Booking booking = Booking.builder()
                .bookingCode("BK-" + UUID.randomUUID().toString().replace("-", "").toUpperCase(Locale.ROOT))
                .bookerId(bookerId).facilityId(slot.facilityId()).courtId(slot.courtId()).slotId(req.slotId())
                .contactName(req.contactName()).contactPhone(req.contactPhone()).note(req.note())
                .facilityName(slot.facilityName()).courtName(slot.courtName())
                .sportType(slot.sportType()).voucher(quote.voucher()).playDate(slot.playDate())
                .startTime(slot.startTime()).endTime(slot.endTime()).hasMatchmaking(req.hasMatchmaking())
                .courtPrice(price).facilityDiscount(quote.facilityDiscount()).platformDiscount(quote.platformDiscount())
                .depositAmount(quote.deposit()).remainingAmount(quote.remaining()).platformFee(quote.fee())
                .netOwnerDepositRev(BigDecimal.ZERO).qrCheckinToken("QR-" + UUID.randomUUID())
                .rescheduleCount(0).status(BookingStatus.REQUESTED).build();
        bookingRepository.saveAndFlush(booking);
        return Map.of("booking", booking, "paymentMode", "AWAITING_OWNER");
    }

    @Transactional
    public Booking confirmRequest(UUID actorId, String role, UUID bookingId) {
        // Take the slot lock before any request row. Concurrent confirmations lock in the same order.
        UUID slotId = bookingRepository.requestedSlot(bookingId)
                .orElseThrow(() -> new IllegalStateException("Đơn không còn chờ xác nhận"));
        slots.lock(slotId);
        Booking booking = locked(bookingId);
        FacilityInfo owner = requireFacilityManager(actorId, role, booking.getFacilityId());
        if (booking.getStatus() != BookingStatus.REQUESTED) throw new IllegalStateException("Đơn không còn chờ xác nhận");
        if (!booking.getRequestDeadline().isAfter(now())) throw new IllegalStateException("Yêu cầu đặt sân đã hết hạn.");
        UUID reservationId = UUID.randomUUID();
        SlotLockResponse slot = facilityClient.lockSlot(booking.getSlotId(), booking.getBookerId(), reservationId);
        releaseOnRollback(booking.getSlotId(), bookingId, reservationId);
        if (slot.price().compareTo(booking.getCourtPrice()) != 0) throw new IllegalStateException("Giá sân đã thay đổi. Vui lòng tạo yêu cầu mới.");
        if (booking.getVoucher() != null) {
            Voucher voucher = voucherRepository.findByCodeIgnoreCase(booking.getVoucher().getCode()).orElseThrow();
            if (voucher.getUsedCount() >= voucher.getUsageLimit() || !voucher.getValidTo().isAfter(now())
                    || voucher.getValidFrom().isAfter(now())) throw new IllegalStateException("Mã ưu đãi đã hết hạn hoặc hết lượt");
            voucher.setUsedCount(voucher.getUsedCount() + 1); booking.setVoucherReserved(true);
        }
        booking.setOwnerId(owner.managerId()); booking.setReservationId(reservationId);
        booking.setConfirmedAt(now()); booking.setDepositDeadline(now().plusMinutes(5));
        booking.setStatus(BookingStatus.PENDING);
        // Owner confirmed the slot by phone. Keep it reserved while payment awaits manual review.
        facilityClient.updateSlotStatus(booking.getSlotId(), "LOCKED", booking.getId(), reservationId);
        bookingRepository.closeCompetingRequests(slotId, now().minusMinutes(Booking.REQUEST_MINUTES));
        return booking;
    }

    @Transactional
    public Booking handlePaymentWebhook(PaymentWebhookRequest req) {
        if (!simulationEnabled) throw new AccessDeniedException("Webhook mô phỏng đã bị tắt");
        Booking booking = bookingRepository.findLockedByBookingCode(req.bookingCode())
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy đơn đặt sân"));
        if (req.amount() == null || req.amount().compareTo(booking.getDepositAmount()) != 0) {
            throw new IllegalArgumentException("Số tiền thanh toán không khớp tiền cọc");
        }
        boolean success = "00".equals(req.responseCode());
        var previous = paymentTransactionRepository.findByGatewayTxnRef(req.gatewayTxnRef());
        if (previous.isPresent()) {
            PaymentTransaction txn = previous.get();
            if (txn.getBooking().getId().equals(booking.getId()) && txn.getAmount().compareTo(req.amount()) == 0
                    && txn.getStatus().equals(success ? "SUCCESS" : "FAILED")) return booking;
            throw new IllegalStateException("Mã giao dịch đã được sử dụng cho giao dịch khác");
        }
        if (booking.getStatus() != BookingStatus.PENDING) throw new IllegalStateException("Đơn đã được xử lý");
        if (booking.getDepositDeadline() == null || !booking.getDepositDeadline().isAfter(now())) {
            throw new IllegalStateException("Đã hết thời gian giữ chỗ");
        }
        if (success) {
            facilityClient.updateSlotStatus(booking.getSlotId(), "BOOKED", booking.getId(), booking.getReservationId());
            booking.setStatus(BookingStatus.BOOKED);
            booking.setDepositPaid(req.amount());
            publish("confirmed", "BOOKING_CONFIRMED", booking, BigDecimal.ZERO, "Đặt sân thành công");
        } else {
            release(booking);
            releaseVoucher(booking);
            booking.setStatus(BookingStatus.CANCELLED);
            booking.setCancelReason("PAYMENT_FAILED");
        }
        paymentTransactionRepository.save(PaymentTransaction.builder().booking(booking)
                .transactionType("DEPOSIT_PAYMENT").gatewayName("SIMULATION").gatewayTxnRef(req.gatewayTxnRef())
                .amount(req.amount()).applied(success).status(success ? "SUCCESS" : "FAILED").build());
        return bookingRepository.save(booking);
    }

    @Transactional
    public Booking simulatePayment(UUID actorId, UUID bookingId) {
        if (!simulationEnabled) throw new AccessDeniedException("Thanh toán mô phỏng đã bị tắt");
        Booking booking = locked(bookingId);
        AccessPolicy.requireOwner(actorId, booking.getBookerId());
        if (booking.getStatus() == BookingStatus.CHECKED_IN) {
            if (booking.getBalancePaid().compareTo(booking.getRemainingAmount()) == 0) return booking;
            booking.setBalancePaid(booking.getRemainingAmount());
            paymentTransactionRepository.save(PaymentTransaction.builder().booking(booking).transactionType("BALANCE_PAYMENT")
                    .gatewayName("SIMULATION").gatewayTxnRef("SIM-BAL-" + bookingId)
                    .amount(booking.getRemainingAmount()).applied(true).status("SUCCESS").build());
            return booking;
        }
        return handlePaymentWebhook(new PaymentWebhookRequest(booking.getDepositAmount(),
                booking.getBookingCode(), "SIM-" + booking.getId(), "00"));
    }

    @Transactional(readOnly = true)
    public List<Booking> getMyBookings(UUID bookerId) {
        return withPaymentStatus(bookingRepository.findByBookerIdOrderByCreatedAtDesc(bookerId));
    }

    @Transactional(readOnly = true)
    public List<Booking> getOwnerBookings(UUID actorId, String role, UUID facilityId) {
        requireFacilityManager(actorId, role, facilityId);
        return withPaymentStatus(bookingRepository.findByFacilityIdOrderByCreatedAtDesc(facilityId));
    }

    @Transactional(readOnly = true)
    public Booking getMyBooking(UUID actorId, UUID bookingId) {
        Booking booking = getBookingById(bookingId);
        AccessPolicy.requireOwner(actorId, booking.getBookerId());
        withPaymentStatus(List.of(booking));
        return booking;
    }

    @Transactional(readOnly = true)
    public CancelPreviewResponse previewCancellation(UUID actorId, String role, UUID bookingId, String reason) {
        Booking booking = getBookingById(bookingId);
        validateCancellationActor(actorId, role, booking, reason);
        return cancellationPreview(booking, reason);
    }

    private CancelPreviewResponse cancellationPreview(Booking booking, String reason) {
        if (!Set.of(BookingStatus.REQUESTED, BookingStatus.PENDING, BookingStatus.BOOKED).contains(booking.getStatus())) {
            throw new IllegalStateException("Đơn không còn có thể hủy");
        }
        LocalDateTime now = now();
        double hours = Duration.between(now, LocalDateTime.of(booking.getPlayDate(), booking.getStartTime())).toNanos() / 3_600_000_000_000.0;
        int percent;
        String rule;
        if (booking.getDepositPaid().signum() == 0) { percent = 0; rule = "UNPAID_BOOKING"; }
        else if (Set.of("OWNER_CANCEL", "WEATHER_CANCEL").contains(reason)) { percent = 100; rule = "OWNER_CANCEL_FULL_REFUND"; }
        else if (hours >= 2) { percent = 100; rule = "CANCEL_AT_LEAST_TWO_HOURS_FULL_REFUND"; }
        else { percent = 0; rule = "LATE_CANCEL_UNDER_2_HOURS_NO_REFUND"; }
        BigDecimal refund = booking.getDepositPaid().multiply(BigDecimal.valueOf(percent))
                .divide(new BigDecimal("100"), 2, RoundingMode.HALF_UP);
        return new CancelPreviewResponse(booking.getId(), booking.getBookingCode(), Math.round(hours * 10) / 10.0,
                rule, percent, booking.getDepositAmount(), refund,
                booking.getStatus() == BookingStatus.BOOKED && booking.getRescheduleCount() == 0 && hours >= 2);
    }

    private void validateCancellationActor(UUID actorId, String role, Booking booking, String reason) {
        if ("USER_CANCEL".equals(reason)) AccessPolicy.requireOwner(actorId, booking.getBookerId());
        else if ("OWNER_CANCEL".equals(reason) || "WEATHER_CANCEL".equals(reason)) {
            FacilityInfo facility = requireFacilityManager(actorId, role, booking.getFacilityId());
        } else throw new IllegalArgumentException("Lý do hủy không hợp lệ");
    }

    @Transactional
    public Booking cancelBooking(UUID actorId, String role, UUID bookingId, CancelBookingRequest req) {
        Booking booking = locked(bookingId);
        validateCancellationActor(actorId, role, booking, req.cancelReason());
        CancelPreviewResponse preview = cancellationPreview(booking, req.cancelReason());
        if (req.expectedRefund() != null && req.expectedRefund().compareTo(preview.estimatedRefundAmount()) != 0) {
            throw new IllegalStateException("Tiền hoàn đã thay đổi. Vui lòng kiểm tra lại trước khi hủy.");
        }
        releaseVoucher(booking);
        release(booking);
        booking.setStatus(BookingStatus.CANCELLED);
        booking.setCancelReason(req.cancelReason());
        booking.setRefundAmount(Objects.requireNonNullElse(booking.getRefundAmount(), BigDecimal.ZERO).add(preview.estimatedRefundAmount()));
        if (preview.estimatedRefundAmount().signum() > 0) {
            requestDepositRefund(booking);
        } else if (booking.getDepositPaid().signum() > 0) {
            wallet.settleForfeitedDeposit(booking);
        }
        publish("cancelled", "BOOKING_CANCELLED", booking, preview.estimatedRefundAmount(), "Đơn đặt sân đã hủy");
        return bookingRepository.save(booking);
    }

    @Transactional
    public Booking rescheduleBooking(UUID bookerId, UUID bookingId, UUID newSlotId) {
        Booking booking = locked(bookingId);
        AccessPolicy.requireOwner(bookerId, booking.getBookerId());
        if (booking.getStatus() != BookingStatus.BOOKED || booking.getRescheduleCount() >= 1
                || Duration.between(now(), LocalDateTime.of(booking.getPlayDate(), booking.getStartTime())).toMinutes() < 120) {
            throw new IllegalStateException("Chỉ được đổi lịch một lần và trước giờ chơi ít nhất hai tiếng");
        }
        slots.lock(newSlotId);
        UUID reservation = UUID.randomUUID();
        SlotLockResponse slot = facilityClient.lockSlot(newSlotId, bookerId, reservation);
        releaseOnRollback(newSlotId, bookingId, reservation);
        requireLeadTime(slot, 120);
        if (!slot.facilityId().equals(booking.getFacilityId()) || slot.sportType() != booking.getSportType()
                || slot.price().compareTo(booking.getCourtPrice()) != 0) {
            throw new IllegalArgumentException("Lịch mới phải cùng cụm sân, môn thể thao và mệnh giá");
        }
        facilityClient.updateSlotStatus(newSlotId, "BOOKED", bookingId, reservation);
        bookingRepository.closeCompetingRequests(newSlotId, now().minusMinutes(Booking.REQUEST_MINUTES));
        release(booking);
        booking.setSlotId(newSlotId); booking.setCourtId(slot.courtId()); booking.setCourtName(slot.courtName());
        booking.setReservationId(reservation); booking.setPlayDate(slot.playDate());
        booking.setStartTime(slot.startTime()); booking.setEndTime(slot.endTime());
        booking.setRescheduleCount(booking.getRescheduleCount() + 1);
        publish("rescheduled", "BOOKING_RESCHEDULED", booking, BigDecimal.ZERO, "Lịch sân đã thay đổi");
        return bookingRepository.save(booking);
    }

    @Transactional(readOnly = true)
    public Booking previewQrCheckIn(UUID actorId, String role, String qrToken) {
        Booking booking = bookingRepository.findByQrCheckinToken(checkInToken(qrToken))
                .orElseThrow(() -> new IllegalArgumentException("Mã check-in không hợp lệ"));
        requireFacilityManager(actorId, role, booking.getFacilityId());
        validateCheckIn(booking);
        return booking;
    }

    private String checkInToken(String qrToken) {
        if (qrToken == null || qrToken.isBlank() || qrToken.length() > 100)
            throw new IllegalArgumentException("Mã check-in không hợp lệ");
        return qrToken.trim();
    }

    private void validateCheckIn(Booking booking) {
        // A retry after confirmation must not send another payment reminder.
        if (booking.getStatus() == BookingStatus.CHECKED_IN) return;
        LocalDateTime now = now();
        var start = LocalDateTime.of(booking.getPlayDate(), booking.getStartTime());
        if (booking.getStatus() != BookingStatus.BOOKED || now.isBefore(start.minusMinutes(30))
                || !now.isBefore(start.plusMinutes(15))
                || !now.isBefore(LocalDateTime.of(booking.getPlayDate(), booking.getEndTime()))) {
            throw new IllegalStateException("Vé đã cọc chỉ được check-in từ 30 phút trước giờ chơi đến trước phút thứ 15 của ca.");
        }
    }

    @Transactional
    public Booking verifyQrCheckIn(UUID actorId, String role, String qrToken) {
        Booking booking = bookingRepository.findLockedByQrCheckinToken(checkInToken(qrToken))
                .orElseThrow(() -> new IllegalArgumentException("Mã check-in không hợp lệ"));
        requireFacilityManager(actorId, role, booking.getFacilityId());
        validateCheckIn(booking);
        if (booking.getStatus() == BookingStatus.CHECKED_IN) return booking;
        booking.setStatus(BookingStatus.CHECKED_IN); booking.setCheckedInAt(now());
        publish("checked-in", "BOOKING_CHECKED_IN", booking, BigDecimal.ZERO,
                "Chủ sân đã xác nhận bạn đến sân. Vui lòng thanh toán phần tiền còn lại.");
        return bookingRepository.save(booking);
    }

    @Transactional
    public Booking completeBooking(UUID actorId, String role, UUID bookingId) {
        Booking booking = locked(bookingId);
        requireFacilityManager(actorId, role, booking.getFacilityId());
        if (booking.getStatus() != BookingStatus.CHECKED_IN) throw new IllegalStateException("Khách phải check-in trước");
        if (booking.getBalancePaid().compareTo(booking.getRemainingAmount()) != 0)
            throw new IllegalStateException("Chưa xác minh thanh toán đủ phần tiền còn lại");
        if (now().isBefore(LocalDateTime.of(booking.getPlayDate(), booking.getEndTime())))
            throw new IllegalStateException("Chỉ hoàn tất sau khi hết giờ chơi");
        booking.setStatus(BookingStatus.COMPLETED); booking.setCompletedAt(now());
        wallet.settle(booking, booking.getDepositPaid().add(booking.getBalancePaid()));
        identityClient.adjustReliability(booking.getBookerId(), 2, "COMPLETED", bookingId);
        publish("completed", "BOOKING_COMPLETED", booking, BigDecimal.ZERO, "Trận đấu đã hoàn tất");
        return bookingRepository.save(booking);
    }

    @Transactional
    public Booking markNoShow(UUID actorId, String role, UUID bookingId) {
        Booking booking = locked(bookingId);
        requireFacilityManager(actorId, role, booking.getFacilityId());
        if (booking.getStatus() != BookingStatus.BOOKED || now().isBefore(
                LocalDateTime.of(booking.getPlayDate(), booking.getStartTime()).plusMinutes(15))) {
            throw new IllegalStateException("Chỉ ghi nhận vắng mặt sau giờ bắt đầu ít nhất 15 phút");
        }
        booking.setStatus(BookingStatus.NO_SHOW);
        wallet.settleForfeitedDeposit(booking);
        identityClient.adjustReliability(booking.getBookerId(), -20, "NO_SHOW", bookingId);
        publish("no-show", "BOOKING_NO_SHOW", booking, BigDecimal.ZERO, "Người đặt vắng mặt");
        return bookingRepository.save(booking);
    }

    @Transactional
    public Voucher createVoucher(UUID actorId, String role, CreateVoucherRequest req) {
        AccessPolicy.requireManager(role);
        if ("PLATFORM".equals(req.issuerType())) {
            if (!"ADMIN".equals(role)) throw new AccessDeniedException("Chỉ quản trị viên được tạo mã toàn sàn");
        } else if ("FACILITY".equals(req.issuerType())) {
            if (req.facilityId() == null) throw new IllegalArgumentException("Thiếu mã cụm sân");
            requireFacilityManager(actorId, role, req.facilityId());
        } else throw new IllegalArgumentException("Loại mã giảm giá không hợp lệ");
        String code = req.code().trim().toUpperCase(Locale.ROOT);
        if (code.length() > 30 || voucherRepository.findByCodeIgnoreCase(code).isPresent()) {
            throw new IllegalArgumentException("Mã giảm giá quá dài hoặc đã tồn tại");
        }
        return voucherRepository.save(Voucher.builder().code(code).issuerType(req.issuerType())
                .facilityId("FACILITY".equals(req.issuerType()) ? req.facilityId() : null)
                .discountPercent(req.discountPercent()).maxDiscountAmount(req.maxDiscountAmount())
                .validFrom(now()).validTo(req.validTo()).usageLimit(req.usageLimit()).usedCount(0).build());
    }

    @Transactional(readOnly = true)
    public Booking getBookingById(UUID id) {
        return bookingRepository.findById(id).orElseThrow(() -> new IllegalArgumentException("Không tìm thấy đơn đặt sân"));
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getFacilityRevenueReport(UUID actorId, String role, UUID facilityId) {
        requireFacilityManager(actorId, role, facilityId);
        List<Booking> completed = bookingRepository.findByFacilityIdAndStatus(facilityId, BookingStatus.COMPLETED);
        BigDecimal gross = completed.stream().map(Booking::getCourtPrice).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal deposit = completed.stream().map(Booking::getNetOwnerDepositRev).reduce(BigDecimal.ZERO, BigDecimal::add);
        return Map.of("facilityId", facilityId, "completedBookingsCount", completed.size(),
                "totalGrossRevenue", gross, "totalNetRevenue", deposit, "totalNetDepositFromSystem", deposit,
                "totalCollectedAtCourt", BigDecimal.ZERO);
    }

    @Transactional
    public void expirePendingBooking(UUID id) {
        Booking booking = locked(id);
        if (booking.getStatus() == BookingStatus.PENDING && booking.getDepositDeadline() != null && !booking.getDepositDeadline().isAfter(now())) {
            release(booking); releaseVoucher(booking);
            booking.setStatus(BookingStatus.EXPIRED); booking.setCancelReason("PAYMENT_TIMEOUT");
            bookingRepository.save(booking);
        }
    }

    private Booking locked(UUID id) {
        return bookingRepository.findLockedById(id).orElseThrow(() -> new IllegalArgumentException("Không tìm thấy đơn đặt sân"));
    }

    private FacilityInfo requireFacilityManager(UUID actorId, String role, UUID facilityId) {
        AccessPolicy.requireManager(role);
        FacilityInfo facility = facilityClient.getFacility(facilityId);
        if (!"ADMIN".equals(role)) AccessPolicy.requireOwner(actorId, facility.managerId());
        return facility;
    }

    private void release(Booking booking) {
        slots.releaseAfterCommit(booking);
    }

    private void releaseVoucher(Booking booking) {
        if (booking.getVoucher() == null || !booking.isVoucherReserved()) return;
        Voucher voucher = voucherRepository.findByCodeIgnoreCase(booking.getVoucher().getCode()).orElseThrow();
        voucher.setUsedCount(Math.max(0, voucher.getUsedCount() - 1));
        voucherRepository.save(voucher);
        booking.setVoucherReserved(false);
    }

    private void requestDepositRefund(Booking booking) {
        for (var payment : paymentTransactionRepository.findByBookingIdAndTransactionTypeAndStatus(booking.getId(), "DEPOSIT_PAYMENT", "SUCCESS")) {
            if (!payment.isApplied()) continue;
            paymentTransactionRepository.save(PaymentTransaction.builder().booking(booking).transactionType("REFUND")
                    .gatewayName(payment.getGatewayName()).gatewayTxnRef("RF-" + UUID.randomUUID()).sourcePaymentId(payment.getId())
                    .amount(payment.getAmount()).status("PENDING").build());
        }
    }

    private static LocalDateTime now() { return LocalDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh")); }

    private List<Booking> withPaymentStatus(List<Booking> bookings) {
        if (bookings.isEmpty()) return bookings;
        Map<UUID, Booking> byId = new HashMap<>();
        bookings.forEach(b -> byId.put(b.getId(), b));
        for (var refund : paymentTransactionRepository.findByBookingIdInAndTransactionType(byId.keySet(), "REFUND")) {
            var booking = byId.get(refund.getBooking().getId());
            if (!"PENDING".equals(booking.getRefundStatus())) {
                booking.setRefundStatus("SUCCESS".equals(refund.getStatus()) ? "SUCCESS" : "PENDING");
            }
        }
        for (var order : bankOrders.findByBookingIdInOrderByCreatedAtAsc(byId.keySet())) {
            var booking = byId.get(order.getBookingId());
            String purpose = booking.getStatus() == BookingStatus.CHECKED_IN ? "BALANCE" : "DEPOSIT";
            if (!purpose.equals(order.getPurpose())) continue;
            booking.setTransferStatus(order.getStatus());
            booking.setTransferReviewNote("REJECTED".equals(order.getStatus()) ? order.getReviewNote() : null);
        }
        return bookings;
    }

    private void releaseOnRollback(UUID slotId, UUID bookingId, UUID reservationId) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) return;
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override public void afterCompletion(int status) {
                if (status == STATUS_ROLLED_BACK) {
                    try { facilityClient.updateSlotStatus(slotId, "AVAILABLE", bookingId, reservationId); }
                    catch (RuntimeException ex) {
                        log.warn("Retrying release of slot {} for booking {} after rollback", slotId, bookingId, ex);
                        slots.queueFailedRollback(slotId, bookingId, reservationId);
                    }
                }
            }
        });
    }

    private void publish(String key, String type, Booking booking, BigDecimal amount, String message) {
        eventPublisher.publishBookingEvent(key, new BookingEventPayload(type, booking.getId(), booking.getBookingCode(),
                booking.getBookerId(), amount, message));
    }

    private record Quote(Voucher voucher, BigDecimal facilityDiscount, BigDecimal platformDiscount,
                         BigDecimal deposit, BigDecimal remaining, BigDecimal fee) {}

    private Quote calculate(SlotLockResponse slot, String code) {
        requireLeadTime(slot, 30);
        BigDecimal price = slot.price();
        BigDecimal facilityDiscount = BigDecimal.ZERO, platformDiscount = BigDecimal.ZERO;
        Voucher voucher = null;
        if (code != null && !code.isBlank()) {
            voucher = voucherRepository.findByCodeIgnoreCase(code.trim())
                    .orElseThrow(() -> new IllegalArgumentException("Mã giảm giá không tồn tại"));
            LocalDateTime now = now();
            if (voucher.getValidFrom().isAfter(now) || !voucher.getValidTo().isAfter(now)
                    || voucher.getUsedCount() >= voucher.getUsageLimit()) {
                throw new IllegalArgumentException("Mã giảm giá chưa có hiệu lực, đã hết hạn hoặc hết lượt");
            }
            if ("FACILITY".equals(voucher.getIssuerType()) && !slot.facilityId().equals(voucher.getFacilityId())) {
                throw new IllegalArgumentException("Mã giảm giá không áp dụng cho cụm sân này");
            }
            BigDecimal discount = price.multiply(BigDecimal.valueOf(voucher.getDiscountPercent()))
                    .divide(new BigDecimal("100"), 2, RoundingMode.HALF_UP).min(voucher.getMaxDiscountAmount()).min(price);
            if ("FACILITY".equals(voucher.getIssuerType())) facilityDiscount = discount;
            else platformDiscount = discount.min(price.multiply(FEE_RATE).setScale(2, RoundingMode.HALF_UP));
        }
        BigDecimal finalPrice = price.subtract(facilityDiscount).subtract(platformDiscount).max(BigDecimal.ZERO).setScale(0, RoundingMode.HALF_UP);
        BigDecimal deposit = new BigDecimal("40000");
        if (finalPrice.compareTo(deposit) < 0) throw new IllegalArgumentException("Giá sân sau ưu đãi phải từ 40.000đ để áp dụng cọc cố định");
        BigDecimal fee = price.subtract(facilityDiscount).multiply(FEE_RATE).setScale(2, RoundingMode.HALF_UP)
                .subtract(platformDiscount).max(BigDecimal.ZERO);
        return new Quote(voucher, facilityDiscount, platformDiscount, deposit, finalPrice.subtract(deposit), fee);
    }

    @Transactional
    public Map<String, BigDecimal> previewPrice(UUID slotId, String code) {
        var slot = facilityClient.getSlot(slotId);
        Quote quote = calculate(slot, code);
        var total = quote.deposit().add(quote.remaining());
        return Map.of("courtPrice", slot.price(), "discount", slot.price().subtract(total),
                "total", total, "depositAmount", quote.deposit(), "remainingAmount", quote.remaining());
    }

    @Transactional(readOnly = true)
    public List<Voucher> vouchers(UUID actor, String role, UUID facilityId) {
        AccessPolicy.requireManager(role);
        if (facilityId == null) {
            if (!"ADMIN".equals(role)) throw new AccessDeniedException("Hãy chọn cụm sân");
            return voucherRepository.findByIssuerTypeOrderByValidToDesc("PLATFORM");
        }
        requireFacilityManager(actor, role, facilityId);
        return voucherRepository.findByFacilityIdOrderByValidToDesc(facilityId);
    }

    @Transactional
    public void disableVoucher(UUID actor, String role, UUID id) {
        AccessPolicy.requireManager(role);
        var voucher = voucherRepository.findLockedById(id)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy mã"));
        if ("FACILITY".equals(voucher.getIssuerType())) requireFacilityManager(actor, role, voucher.getFacilityId());
        else if (!"ADMIN".equals(role)) throw new AccessDeniedException("Chỉ quản trị viên được dừng mã toàn sàn");
        if (voucher.getValidTo().isAfter(now())) voucher.setValidTo(now());
    }

    public record ReportRow(LocalDate playDate, UUID facilityId, String facilityName, UUID courtId, String courtName, String sportType,
            String status, boolean revenueSettled, BigDecimal netOwnerDepositRev, BigDecimal platformFee) {}

    @Transactional(readOnly = true)
    public List<ReportRow> report(String role, LocalDate from, LocalDate to) {
        if (!"ADMIN".equals(role)) throw new com.sportsplatform.common.security.AccessDeniedException("Chỉ quản trị viên được phép");
        if (to.isBefore(from) || to.isAfter(from.plusDays(365))) throw new IllegalArgumentException("Chọn tối đa 366 ngày");
        return bookingRepository.findByPlayDateBetween(from, to).stream()
                .map(b -> new ReportRow(b.getPlayDate(), b.getFacilityId(), b.getFacilityName(), b.getCourtId(), b.getCourtName(),
                        String.valueOf(b.getSportType()), b.getStatus().name(), b.isRevenueSettled(),
                        b.getNetOwnerDepositRev(), b.getPlatformFee())).toList();
    }
}
