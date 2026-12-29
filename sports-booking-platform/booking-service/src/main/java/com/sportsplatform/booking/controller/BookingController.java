package com.sportsplatform.booking.controller;

import com.sportsplatform.booking.dto.*;
import com.sportsplatform.booking.entity.*;
import com.sportsplatform.booking.service.*;
import com.sportsplatform.common.dto.ApiResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import java.util.*;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class BookingController {
    private final BookingService bookingService;
    private final OwnerWalletService wallet;
    private final BankTransferService bank;
    @GetMapping("/payments/config")
    public ApiResponse<Map<String,Object>> paymentConfiguration() { return ApiResponse.success("Chế độ thanh toán", bank.configuration()); }

    @PostMapping("/bookings")
    public ResponseEntity<ApiResponse<Map<String, Object>>> createBooking(
            @RequestHeader("X-User-Id") UUID userId, @Valid @RequestBody CreateBookingRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success(
                "Đã gửi yêu cầu, chờ chủ sân liên hệ xác nhận", bookingService.createBooking(userId, request)));
    }

    @GetMapping("/bookings/mine")
    public ApiResponse<List<Booking>> myBookings(@RequestHeader("X-User-Id") UUID userId) {
        return ApiResponse.success("Lịch đặt sân của bạn", bookingService.getMyBookings(userId));
    }

    @GetMapping("/bookings/{id}")
    public ApiResponse<Booking> myBooking(@RequestHeader("X-User-Id") UUID userId, @PathVariable UUID id) {
        return ApiResponse.success("Thông tin đặt sân", bookingService.getMyBooking(userId, id));
    }

    @PostMapping("/bookings/{id}/confirm")
    public ApiResponse<Booking> confirm(@RequestHeader("X-User-Id") UUID userId,
            @RequestHeader("X-User-Role") String role, @PathVariable UUID id) {
        return ApiResponse.success("Đã xác nhận, khách có 5 phút để cọc 40.000đ", bookingService.confirmRequest(userId, role, id));
    }

    @PostMapping("/bookings/{id}/payment")
    public ApiResponse<Map<String, Object>> createPayment(@RequestHeader("X-User-Id") UUID userId, @PathVariable UUID id) {
        return ApiResponse.success("Thông tin chuyển khoản VietQR", bank.create(userId, id));
    }

    @GetMapping("/bookings/{id}/payment-status")
    public ApiResponse<Map<String,Object>> paymentStatus(@RequestHeader("X-User-Id") UUID userId, @PathVariable UUID id,
            @RequestParam(defaultValue = "DEPOSIT") String purpose) {
        return ApiResponse.success("Trạng thái đối soát", bank.current(userId, id, purpose));
    }

    @PostMapping("/payments/bank/{id}/report")
    public ApiResponse<Map<String,Object>> reportTransfer(@RequestHeader("X-User-Id") UUID userId, @PathVariable UUID id) {
        return ApiResponse.success("Đã báo chuyển khoản, chờ admin kiểm tra", bank.report(userId, id));
    }

    @GetMapping("/admin/bank-transfers")
    public ApiResponse<List<Map<String,Object>>> pendingTransfers(@RequestHeader("X-User-Role") String role,
            @RequestParam(required = false) String bookingCode) {
        if (bookingCode != null && !bookingCode.isBlank()) {
            return ApiResponse.success("Giao dịch theo mã vé", bank.lookup(role, bookingCode));
        }
        return ApiResponse.success("Chuyển khoản chờ duyệt", bank.pending(role));
    }

    @PostMapping("/admin/bank-transfers/{id}")
    public ApiResponse<Map<String,Object>> reviewTransfer(@RequestHeader("X-User-Id") UUID actor, @RequestHeader("X-User-Role") String role,
            @PathVariable UUID id, @Valid @RequestBody BankTransferReview request) {
        return ApiResponse.success("Đã đối soát chuyển khoản", bank.review(actor, role, id, request));
    }

    @GetMapping("/admin/bank-refunds")
    public ApiResponse<List<Map<String,Object>>> bankRefunds(@RequestHeader("X-User-Role") String role) {
        return ApiResponse.success("Các khoản cần hoàn chuyển khoản", bank.refunds(role));
    }

    public record ConfirmBankRefund(@jakarta.validation.constraints.NotBlank @jakarta.validation.constraints.Size(max=100) String transferReference) {}
    @PostMapping("/admin/bank-refunds/{id}")
    public ApiResponse<Void> confirmBankRefund(@RequestHeader("X-User-Id") UUID actor, @RequestHeader("X-User-Role") String role,
            @PathVariable UUID id, @Valid @RequestBody ConfirmBankRefund request) {
        bank.confirmRefund(actor, role, id, request.transferReference());
        return ApiResponse.success("Đã ghi nhận hoàn tiền qua ngân hàng", null);
    }

    @GetMapping("/owner-wallet")
    public ApiResponse<Map<String, Object>> ownerWallet(@RequestHeader("X-User-Id") UUID userId, @RequestHeader("X-User-Role") String role) {
        return ApiResponse.success("Số dư chủ sân", wallet.summary(userId, role));
    }

    @PostMapping("/owner-wallet/withdrawals")
    public ApiResponse<Withdrawal> withdraw(@RequestHeader("X-User-Id") UUID userId, @RequestHeader("X-User-Role") String role,
            @Valid @RequestBody WithdrawalRequest request) {
        return ApiResponse.success("Đã giữ số dư cho yêu cầu rút tiền", wallet.request(userId, role, request));
    }

    @GetMapping("/admin/withdrawals")
    public ApiResponse<List<Withdrawal>> pendingWithdrawals(@RequestHeader("X-User-Role") String role) {
        return ApiResponse.success("Yêu cầu rút tiền", wallet.pending(role));
    }

    public record ProcessWithdrawal(@jakarta.validation.constraints.NotBlank String status,
            @jakarta.validation.constraints.Size(max = 100) String transferReference) {}

    @PostMapping("/admin/withdrawals/{id}")
    public ApiResponse<Withdrawal> processWithdrawal(@RequestHeader("X-User-Id") UUID userId, @RequestHeader("X-User-Role") String role,
            @PathVariable UUID id, @Valid @RequestBody ProcessWithdrawal request) {
        return ApiResponse.success("Đã xử lý yêu cầu rút", wallet.process(userId, role, id, request.status(), request.transferReference()));
    }

    @PostMapping("/bookings/{id}/simulate-payment")
    public ApiResponse<Booking> simulatePayment(@RequestHeader("X-User-Id") UUID userId, @PathVariable UUID id) {
        return ApiResponse.success("Đã mô phỏng thanh toán, không thu tiền thật", bookingService.simulatePayment(userId, id));
    }

    @GetMapping("/bookings/{id}/cancel-preview")
    public ApiResponse<CancelPreviewResponse> previewCancel(@RequestHeader("X-User-Id") UUID userId,
            @RequestHeader("X-User-Role") String role, @PathVariable UUID id,
            @RequestParam(defaultValue = "USER_CANCEL") String reason) {
        return ApiResponse.success("Chính sách hủy sân", bookingService.previewCancellation(userId, role, id, reason));
    }

    @PostMapping("/bookings/{id}/cancel")
    public ApiResponse<Booking> cancelBooking(@RequestHeader("X-User-Id") UUID userId,
            @RequestHeader("X-User-Role") String role, @PathVariable UUID id,
            @Valid @RequestBody CancelBookingRequest request) {
        return ApiResponse.success("Đã hủy sân và ghi nhận yêu cầu hoàn cọc nếu có",
                bookingService.cancelBooking(userId, role, id, request));
    }

    @PutMapping("/bookings/{id}/reschedule")
    public ApiResponse<Booking> reschedule(@RequestHeader("X-User-Id") UUID userId,
            @PathVariable UUID id, @RequestParam UUID newSlotId) {
        return ApiResponse.success("Đã đổi lịch sân", bookingService.rescheduleBooking(userId, id, newSlotId));
    }

    public record TicketScan(@jakarta.validation.constraints.NotBlank @jakarta.validation.constraints.Size(max=100) String qrToken) {}

    @PostMapping("/bookings/check-in-preview")
    public ApiResponse<Booking> previewQr(@RequestHeader("X-User-Id") UUID userId,
            @RequestHeader("X-User-Role") String role, @Valid @RequestBody TicketScan scan) {
        return ApiResponse.success("Thông tin vé chờ xác nhận check-in", bookingService.previewQrCheckIn(userId, role, scan.qrToken()));
    }

    @PostMapping("/bookings/verify-qr")
    public ApiResponse<Booking> verifyQr(@RequestHeader("X-User-Id") UUID userId,
            @RequestHeader("X-User-Role") String role, @Valid @RequestBody TicketScan scan) {
        return ApiResponse.success("Check-in thành công", bookingService.verifyQrCheckIn(userId, role, scan.qrToken()));
    }

    @PostMapping("/bookings/{id}/complete")
    public ApiResponse<Booking> completeBooking(@RequestHeader("X-User-Id") UUID userId,
            @RequestHeader("X-User-Role") String role, @PathVariable UUID id) {
        return ApiResponse.success("Đã hoàn tất đơn", bookingService.completeBooking(userId, role, id));
    }

    @PostMapping("/bookings/{id}/no-show")
    public ApiResponse<Booking> noShow(@RequestHeader("X-User-Id") UUID userId,
            @RequestHeader("X-User-Role") String role, @PathVariable UUID id) {
        return ApiResponse.success("Đã ghi nhận vắng mặt", bookingService.markNoShow(userId, role, id));
    }

    @PostMapping("/vouchers")
    public ResponseEntity<ApiResponse<Voucher>> createVoucher(@RequestHeader("X-User-Id") UUID userId,
            @RequestHeader("X-User-Role") String role, @Valid @RequestBody CreateVoucherRequest request) {
        return ResponseEntity.status(201).body(ApiResponse.success("Đã tạo mã giảm giá",
                bookingService.createVoucher(userId, role, request)));
    }

    @GetMapping("/bookings/owner-revenue")
    public ApiResponse<Map<String, Object>> getRevenueReport(@RequestHeader("X-User-Id") UUID userId,
            @RequestHeader("X-User-Role") String role, @RequestParam UUID facilityId) {
        return ApiResponse.success("Báo cáo doanh thu", bookingService.getFacilityRevenueReport(userId, role, facilityId));
    }

    @GetMapping("/bookings/owner")
    public ApiResponse<List<Booking>> ownerBookings(@RequestHeader("X-User-Id") UUID userId,
            @RequestHeader("X-User-Role") String role, @RequestParam UUID facilityId) {
        return ApiResponse.success("Lịch đặt của cụm sân", bookingService.getOwnerBookings(userId, role, facilityId));
    }

    @GetMapping("/internal/bookings/{id}")
    public Booking getBookingInternal(@PathVariable UUID id) { return bookingService.getBookingById(id); }

    public record Preview(@jakarta.validation.constraints.NotNull UUID slotId,
                          @jakarta.validation.constraints.Size(max=30) String voucherCode) {}

    @PostMapping("/bookings/quote")
    public ApiResponse<Map<String, java.math.BigDecimal>> quote(@Valid @RequestBody Preview request) {
        return ApiResponse.success("Giá sau ưu đãi", bookingService.previewPrice(request.slotId(), request.voucherCode()));
    }

    @GetMapping("/vouchers")
    public ApiResponse<List<Voucher>> vouchers(@RequestHeader("X-User-Id") UUID actor,
            @RequestHeader("X-User-Role") String role, @RequestParam(required=false) UUID facilityId) {
        return ApiResponse.success("Danh sách mã", bookingService.vouchers(actor, role, facilityId));
    }

    @PutMapping("/vouchers/{id}/disable")
    public ApiResponse<Void> disableVoucher(@RequestHeader("X-User-Id") UUID actor,
            @RequestHeader("X-User-Role") String role, @PathVariable UUID id) {
        bookingService.disableVoucher(actor, role, id);
        return ApiResponse.success("Đã dừng mã", null);
    }

    @GetMapping("/admin/reports/bookings")
    public ApiResponse<List<BookingService.ReportRow>> report(@RequestHeader("X-User-Role") String role,
            @RequestParam java.time.LocalDate from, @RequestParam java.time.LocalDate to) {
        return ApiResponse.success("Báo cáo đặt sân", bookingService.report(role, from, to));
    }
}
