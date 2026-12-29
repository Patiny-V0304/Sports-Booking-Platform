package com.sportsplatform.booking.service;
import com.sportsplatform.booking.dto.BankTransferReview;
import com.sportsplatform.booking.entity.*;
import com.sportsplatform.booking.repository.*;
import com.sportsplatform.common.dto.BookingEventPayload;
import com.sportsplatform.common.enums.BookingStatus;
import com.sportsplatform.common.security.*;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;

@Service @RequiredArgsConstructor
public class BankTransferService {
    private final BookingRepository bookings;
    private final BankTransferOrderRepository orders;
    private final PaymentTransactionRepository payments;
    private final com.sportsplatform.booking.client.FacilityClient facility;
    private final com.sportsplatform.booking.messaging.BookingEventPublisher events;
    @Value("${app.payment.bank.bin:}") private String bankBin;
    @Value("${app.payment.bank.name:}") private String bankName;
    @Value("${app.payment.bank.account-number:}") private String accountNumber;
    @Value("${app.payment.bank.account-name:}") private String accountName;
    @Value("${app.payment.demo-environment:${app.payment.simulation-enabled:false}}") private boolean simulation;
    private static LocalDateTime now() { return LocalDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh")); }
    private static void admin(String role) { if (!"ADMIN".equals(role)) throw new AccessDeniedException("Chỉ admin được đối soát chuyển khoản"); }
    private Booking locked(UUID id) { return bookings.findLockedById(id).orElseThrow(() -> new IllegalArgumentException("Không tìm thấy đơn đặt sân")); }
    public Map<String,Object> configuration() {
        return Map.of("provider", "VIETQR_MANUAL", "simulation", simulation, "configured", !bankName.isBlank() && !accountName.isBlank() && bankBin.matches("[0-9]{6}") && accountNumber.matches("[0-9]{6,19}"));
    }
    @Transactional
    public Map<String,Object> create(UUID actor, UUID bookingId) {
        Booking b = locked(bookingId); AccessPolicy.requireOwner(actor, b.getBookerId());
        String purpose = purpose(b);
        BankTransferOrder order = orders.findFirstByBookingIdAndPurposeOrderByCreatedAtDesc(bookingId, purpose).orElse(null);
        if (order == null) {
            if (bankName.isBlank() || accountName.isBlank()) throw new IllegalStateException("Admin chưa cấu hình tài khoản ngân hàng nhận tiền");
            String reference = "SN" + UUID.randomUUID().toString().replace("-", "").substring(0, 20).toUpperCase(Locale.ROOT);
            BigDecimal amount = purpose.equals("DEPOSIT") ? b.getDepositAmount() : b.getRemainingAmount();
            VietQrEncoder.encode(bankBin, accountNumber, amount, reference);
            order = orders.save(BankTransferOrder.builder().bookingId(bookingId).purpose(purpose).reference(reference).amount(amount)
                    .status("PENDING").bankBin(bankBin).bankName(bankName).accountNumber(accountNumber).accountName(accountName).createdAt(now()).build());
        }
        return view(order, b);
    }
    private String purpose(Booking b) {
        if (b.getStatus() == BookingStatus.PENDING && b.getDepositDeadline() != null && b.getDepositDeadline().isAfter(now())) return "DEPOSIT";
        if (b.getStatus() == BookingStatus.CHECKED_IN && b.getBalancePaid().compareTo(b.getRemainingAmount()) < 0) return "BALANCE";
        throw new IllegalStateException("Đơn chưa sẵn sàng thanh toán, đã trả đủ hoặc đã hết hạn");
    }
    @Transactional(readOnly = true)
    public Map<String,Object> current(UUID actor, UUID bookingId, String purpose) {
        Booking b = bookings.findById(bookingId).orElseThrow(() -> new IllegalArgumentException("Không tìm thấy đơn"));
        AccessPolicy.requireOwner(actor, b.getBookerId());
        if (!Set.of("DEPOSIT", "BALANCE").contains(purpose)) throw new IllegalArgumentException("Loại thanh toán không hợp lệ");
        return orders.findFirstByBookingIdAndPurposeOrderByCreatedAtDesc(bookingId, purpose).map(o -> view(o,b)).orElse(null);
    }
    @Transactional
    public Map<String,Object> report(UUID actor, UUID orderId) {
        Booking b = lockBookingForOrder(orderId);
        AccessPolicy.requireOwner(actor, b.getBookerId());
        BankTransferOrder o = orders.lock(orderId).orElseThrow();
        if (Set.of("REPORTED", "CONFIRMED").contains(o.getStatus())) return view(o,b);
        if (!Set.of("PENDING", "REJECTED").contains(o.getStatus()) || !o.getPurpose().equals(purpose(b))) throw new IllegalStateException("Yêu cầu không còn có thể báo chuyển khoản");
        boolean firstReport = o.getReportedAt() == null;
        o.setStatus("REPORTED"); if (firstReport) o.setReportedAt(now());
        // Hold at most 15 further minutes for manual review, once per order.
        if (firstReport && o.getPurpose().equals("DEPOSIT")) b.setDepositDeadline(now().plusMinutes(15));
        return view(o,b);
    }
    @Transactional(readOnly = true)
    public List<Map<String,Object>> lookup(String role, String bookingCode) {
        admin(role);
        var booking = bookings.findByBookingCode(bookingCode.trim().toUpperCase(Locale.ROOT));
        if (booking.isEmpty()) return List.of();
        var b = booking.get();
        return orders.findByBookingIdInOrderByCreatedAtAsc(List.of(b.getId())).stream()
                .map(o -> view(o, b)).toList();
    }

    @Transactional(readOnly = true)
    public List<Map<String,Object>> pending(String role) {
        admin(role);
        return orders.findByStatusOrderByReportedAtAsc("REPORTED").stream().map(o -> view(o, bookings.findById(o.getBookingId()).orElseThrow())).toList();
    }
    @Transactional
    public Map<String,Object> review(UUID actor, String role, UUID id, BankTransferReview request) {
        admin(role);
        Booking b = lockBookingForOrder(id);
        BankTransferOrder o = orders.lock(id).orElseThrow();
        if (Set.of("CONFIRMED", "REJECTED").contains(o.getStatus())) {
            if (request.status().equals(o.getStatus()) && (!"CONFIRMED".equals(o.getStatus()) || Objects.equals(o.getBankTransactionRef(), request.bankTransactionRef())
                    && o.getAmount().compareTo(Objects.requireNonNullElse(request.receivedAmount(), BigDecimal.ZERO)) == 0)) return view(o,b);
            throw new IllegalStateException("Yêu cầu đã được xử lý");
        }
        if (!"REPORTED".equals(o.getStatus())) throw new IllegalStateException("Khách chưa báo đã chuyển khoản");
        if ("REJECTED".equals(request.status())) {
            if (request.note() == null || request.note().isBlank()) throw new IllegalArgumentException("Cần ghi lý do chưa xác nhận nhận tiền");
            o.setStatus("REJECTED");
        } else if ("CONFIRMED".equals(request.status())) {
            if (request.bankTransactionRef() == null || !request.bankTransactionRef().matches("[A-Za-z0-9_-]{3,100}")
                    || request.receivedAmount() == null || request.receivedAmount().compareTo(o.getAmount()) != 0)
                throw new IllegalArgumentException("Cần mã giao dịch ngân hàng và số tiền thực nhận khớp yêu cầu");
            o.setBankTransactionRef(request.bankTransactionRef()); o.setStatus("CONFIRMED");
            boolean deposit = o.getPurpose().equals("DEPOSIT");
            boolean applicable = deposit ? b.getStatus() == BookingStatus.PENDING && b.getDepositPaid().signum() == 0
                    && b.getDepositDeadline() != null && b.getDepositDeadline().isAfter(now())
                    : b.getStatus() == BookingStatus.CHECKED_IN && b.getBalancePaid().signum() == 0;
            PaymentTransaction receipt = payments.saveAndFlush(PaymentTransaction.builder().booking(b).transactionType(deposit ? "DEPOSIT_PAYMENT" : "BALANCE_PAYMENT")
                    .gatewayName("VIETQR").gatewayTxnRef("BANK-" + request.bankTransactionRef()).amount(o.getAmount()).applied(applicable).status("SUCCESS").build());
            if (applicable) {
                if (deposit) {
                    facility.updateSlotStatus(b.getSlotId(), "BOOKED", b.getId(), b.getReservationId());
                    b.setDepositPaid(o.getAmount()); b.setStatus(BookingStatus.BOOKED);
                    events.publishBookingEvent("confirmed", new BookingEventPayload("BOOKING_CONFIRMED", b.getId(), b.getBookingCode(), b.getBookerId(), BigDecimal.ZERO, "Admin đã xác nhận tiền cọc"));
                } else b.setBalancePaid(o.getAmount());
            } else {
                payments.save(PaymentTransaction.builder().booking(b).transactionType("REFUND").gatewayName("VIETQR").gatewayTxnRef("RF-" + UUID.randomUUID())
                        .sourcePaymentId(receipt.getId()).amount(o.getAmount()).status("PENDING").build());
                b.setRefundAmount(Objects.requireNonNullElse(b.getRefundAmount(), BigDecimal.ZERO).add(o.getAmount()));
            }
        } else throw new IllegalArgumentException("Kết quả duyệt không hợp lệ");
        o.setReviewedBy(actor); o.setReviewedAt(now()); o.setReviewNote(request.note());
        return view(o,b);
    }
    @Transactional(readOnly = true)
    public List<Map<String,Object>> refunds(String role) {
        admin(role);
        return payments.findByTransactionTypeAndGatewayNameAndStatus("REFUND", "VIETQR", "PENDING").stream().map(p -> Map.<String,Object>of(
                "id",p.getId(), "amount",p.getAmount(), "bookingCode",p.getBooking().getBookingCode(), "contactName",Objects.toString(p.getBooking().getContactName(),""),
                "contactPhone",Objects.toString(p.getBooking().getContactPhone(),""))).toList();
    }
    @Transactional
    public void confirmRefund(UUID actor, String role, UUID id, String reference) {
        admin(role);
        if (reference == null || !reference.matches("[A-Za-z0-9_-]{3,100}")) throw new IllegalArgumentException("Cần mã giao dịch hoàn tiền ngân hàng");
        if (payments.findByGatewayTxnRef("BANK-" + reference).isPresent()) throw new IllegalArgumentException("Mã giao dịch đã dùng cho khoản thu");
        PaymentTransaction refund = payments.lock(id).orElseThrow(() -> new IllegalArgumentException("Không tìm thấy khoản hoàn"));
        if (!"REFUND".equals(refund.getTransactionType()) || !"VIETQR".equals(refund.getGatewayName())) throw new IllegalArgumentException("Khoản hoàn không thuộc chuyển khoản ngân hàng");
        if ("SUCCESS".equals(refund.getStatus())) {
            if (reference.equals(refund.getSettlementReference())) return;
            throw new IllegalStateException("Khoản hoàn đã xử lý");
        }
        refund.setSettlementReference(reference); refund.setStatus("SUCCESS");
    }
    private Booking lockBookingForOrder(UUID orderId) {
        UUID bookingId = orders.findBookingId(orderId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy yêu cầu chuyển khoản"));
        return locked(bookingId);
    }
    private Map<String,Object> view(BankTransferOrder o, Booking b) {
        Map<String,Object> result = new LinkedHashMap<>();
        result.put("paymentMode","VIETQR_MANUAL"); result.put("orderId",o.getId()); result.put("purpose",o.getPurpose()); result.put("amount",o.getAmount());
        result.put("simulation",simulation);
        result.put("reference",o.getReference()); result.put("status",o.getStatus()); result.put("bankName",o.getBankName());
        result.put("accountNumber",o.getAccountNumber()); result.put("accountName",o.getAccountName());
        result.put("qrCodeUrl",VietQrEncoder.encode(o.getBankBin(),o.getAccountNumber(),o.getAmount(),o.getReference()));
        result.put("bookingCode",b.getBookingCode()); result.put("bookingStatus",b.getStatus()); result.put("contactName",b.getContactName());
        result.put("contactPhone",b.getContactPhone()); result.put("facilityName",b.getFacilityName()); result.put("reviewNote",o.getReviewNote());
        result.put("reportedAt",o.getReportedAt()); result.put("depositDeadline",b.getDepositDeadline());
        return result;
    }
}
