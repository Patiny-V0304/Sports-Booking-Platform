package com.sportsplatform.booking.service;

import com.sportsplatform.booking.dto.MomoNotification;
import com.sportsplatform.booking.entity.*;
import com.sportsplatform.booking.repository.*;
import com.sportsplatform.common.enums.BookingStatus;
import com.sportsplatform.common.security.AccessPolicy;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import java.util.function.Supplier;

@Service @RequiredArgsConstructor
public class MomoPaymentService {
    private final MomoOrderRepository orders;
    private final BookingRepository bookings;
    private final PaymentTransactionRepository payments;
    private final com.sportsplatform.booking.client.FacilityClient facility;
    private final com.sportsplatform.booking.messaging.BookingEventPublisher events;
    private final MomoGateway gateway;
    private final PlatformTransactionManager transactionManager;
    @Value("${app.payment.simulation-enabled:false}") private boolean simulation;
    private static LocalDateTime now() { return LocalDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh")); }
    private <T> T tx(Supplier<T> work) { return new TransactionTemplate(transactionManager).execute(status -> work.get()); }

    public Map<String, Object> create(UUID actor, UUID bookingId) {
        if (simulation) {
            Booking booking = bookings.findById(bookingId).orElseThrow(); AccessPolicy.requireOwner(actor, booking.getBookerId());
            String purpose = purpose(booking);
            return Map.of("paymentMode", "SIMULATION", "purpose", purpose,
                    "amount", purpose.equals("DEPOSIT") ? booking.getDepositAmount() : booking.getRemainingAmount());
        }
        gateway.requireConfigured();
        // Persist order identifiers before contacting MoMo. A timeout must retry the same identifiers.
        MomoOrder order = tx(() -> {
            Booking b = bookings.findLockedById(bookingId).orElseThrow(() -> new IllegalArgumentException("Không tìm thấy đơn"));
            AccessPolicy.requireOwner(actor, b.getBookerId());
            String purpose = purpose(b);
            return orders.findFirstByBookingIdAndPurposeAndStatusInOrderByCreatedAtDesc(bookingId, purpose, List.of("CREATED", "PENDING"))
                    .orElseGet(() -> orders.save(MomoOrder.builder().id("SN-" + UUID.randomUUID()).requestId(UUID.randomUUID().toString())
                            .bookingId(bookingId).purpose(purpose).amount(purpose.equals("DEPOSIT") ? b.getDepositAmount() : b.getRemainingAmount())
                            .status("CREATED").createdAt(now()).build()));
        });
        if (order.getPayUrl() == null) {
            var response = gateway.create(order);
            if (response.path("resultCode").asInt(-1) != 0) {
                // Leave identifiers intact: duplicate-request and ambiguous provider errors need reconciliation.
                throw new IllegalStateException("MoMo chưa tạo được thanh toán (mã " + response.path("resultCode").asInt() + "). Vui lòng thử lại hoặc liên hệ hỗ trợ.");
            }
            if (response.path("amount").asLong(-1) != order.getAmount().longValueExact()) throw new IllegalStateException("MoMo trả sai số tiền");
            String payUrl = response.path("payUrl").asText();
            java.net.URI uri = java.net.URI.create(payUrl);
            if (!"https".equals(uri.getScheme()) || !Set.of("test-payment.momo.vn", "payment.momo.vn").contains(uri.getHost()))
                throw new IllegalStateException("Đường dẫn thanh toán MoMo không hợp lệ");
            order = tx(() -> {
                var saved = orders.lock(response.path("orderId").asText()).orElseThrow();
                saved.setPayUrl(payUrl); saved.setQrCodeUrl(response.path("qrCodeUrl").asText(""));
                if (saved.getStatus().equals("CREATED")) saved.setStatus("PENDING");
                return saved;
            });
        }
        return Map.of("paymentMode", gateway.mode(), "orderId", order.getId(), "amount", order.getAmount(),
                "purpose", order.getPurpose(), "payUrl", order.getPayUrl(), "qrCodeUrl", Objects.toString(order.getQrCodeUrl(), ""));
    }
    private String purpose(Booking booking) {
        if (booking.getStatus() == BookingStatus.PENDING && booking.getDepositDeadline() != null && booking.getDepositDeadline().isAfter(now())) return "DEPOSIT";
        if (booking.getStatus() == BookingStatus.CHECKED_IN && booking.getBalancePaid().compareTo(booking.getRemainingAmount()) < 0) return "BALANCE";
        throw new IllegalStateException("Đơn chưa sẵn sàng thanh toán, đã trả đủ hoặc đã hết hạn");
    }

    public void notify(MomoNotification n) {
        gateway.verify(n);
        tx(() -> {
            UUID bookingId = orders.findBookingId(n.orderId()).orElseThrow(() -> new IllegalArgumentException("Không tìm thấy lệnh thanh toán"));
            Booking b = bookings.findLockedById(bookingId).orElseThrow();
            MomoOrder o = orders.lock(n.orderId()).orElseThrow();
            if (!o.getRequestId().equals(n.requestId()) || o.getAmount().compareTo(BigDecimal.valueOf(n.amount())) != 0
                    || !("San Nha " + o.getId()).equals(n.orderInfo())) throw new IllegalArgumentException("Thông báo không khớp lệnh thanh toán");
            if ("SUCCESS".equals(o.getStatus())) {
                if (n.resultCode() == 0 && !Objects.equals(o.getTransId(), n.transId())) throw new IllegalArgumentException("Mã giao dịch không khớp");
                return null;
            }
            if (n.resultCode() != 0) {
                if (n.resultCode() == 1006) o.setStatus("FAILED"); // User explicitly declined; a new attempt may be created.
                return null;
            }
            if (n.transId() <= 0) throw new IllegalArgumentException("Mã giao dịch MoMo không hợp lệ");
            if (payments.findByGatewayTxnRef("MOMO-" + n.transId()).isPresent()) throw new IllegalArgumentException("Giao dịch MoMo đã dùng cho lệnh khác");
            o.setStatus("SUCCESS"); o.setTransId(n.transId());
            String type = "DEPOSIT".equals(o.getPurpose()) ? "DEPOSIT_PAYMENT" : "BALANCE_PAYMENT";
            PaymentTransaction receipt = payments.save(PaymentTransaction.builder().booking(b).transactionType(type).gatewayName("MOMO")
                    .gatewayTxnRef("MOMO-" + n.transId()).originalTransId(n.transId()).amount(o.getAmount()).status("SUCCESS").build());
            boolean applicable;
            if ("DEPOSIT".equals(o.getPurpose())) {
                applicable = b.getStatus() == BookingStatus.PENDING && b.getDepositDeadline() != null
                        && b.getDepositDeadline().isAfter(now()) && b.getDepositPaid().signum() == 0;
                if (applicable) {
                    facility.updateSlotStatus(b.getSlotId(), "BOOKED", b.getId(), b.getReservationId());
                    b.setDepositPaid(o.getAmount()); b.setStatus(BookingStatus.BOOKED);
                    events.publishBookingEvent("confirmed", new com.sportsplatform.common.dto.BookingEventPayload("BOOKING_CONFIRMED",
                            b.getId(), b.getBookingCode(), b.getBookerId(), BigDecimal.ZERO, "Đã nhận cọc MoMo"));
                }
            } else {
                applicable = b.getStatus() == BookingStatus.CHECKED_IN && b.getBalancePaid().signum() == 0;
                if (applicable) b.setBalancePaid(o.getAmount());
            }
            // Late or duplicate payments are real receipts, but must not revive a cancelled/expired booking.
            receipt.setApplied(applicable);
            if (!applicable) {
                payments.save(PaymentTransaction.builder().booking(b).transactionType("REFUND").gatewayName("MOMO")
                        .gatewayTxnRef("RF-" + UUID.randomUUID()).sourcePaymentId(receipt.getId()).originalTransId(n.transId()).amount(o.getAmount()).status("PENDING").build());
                b.setRefundAmount(Objects.requireNonNullElse(b.getRefundAmount(), BigDecimal.ZERO).add(o.getAmount()));
            }
            return null;
        });
    }
    public void processRefund(UUID id) {
        PaymentTransaction refund = tx(() -> {
            var p = payments.lock(id).orElseThrow();
            if (!"MOMO".equals(p.getGatewayName()) || !List.of("PENDING", "PROCESSING").contains(p.getStatus())) return null;
            p.setStatus("PROCESSING");
            return p;
        });
        if (refund == null) return;
        // Replaying the same requestId/orderId also recovers a crash before the first network call.
        var result = gateway.refund(refund.getGatewayTxnRef(), refund.getAmount().longValueExact(), refund.getOriginalTransId());
        boolean success = result.path("resultCode").asInt(-1) == 0 && result.path("amount").asLong(-1) == refund.getAmount().longValueExact();
        if (!success) {
            var query = gateway.queryRefund(refund.getGatewayTxnRef());
            success = java.util.stream.StreamSupport.stream(query.path("refundTrans").spliterator(), false)
                    .anyMatch(r -> refund.getGatewayTxnRef().equals(r.path("orderId").asText()) && r.path("resultCode").asInt(-1) == 0
                            && r.path("amount").asLong(-1) == refund.getAmount().longValueExact());
        }
        if (success) tx(() -> { payments.lock(id).orElseThrow().setStatus("SUCCESS"); return null; });
        // Unknown/pending results stay PROCESSING and are queried; never claim money was returned early.
    }
}
