package com.sportsplatform.booking.service;
import com.sportsplatform.booking.dto.WithdrawalRequest;
import com.sportsplatform.booking.entity.*;
import com.sportsplatform.booking.repository.*;
import com.sportsplatform.common.security.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.math.*;
import java.time.*;
import java.util.*;

@Service @RequiredArgsConstructor
public class OwnerWalletService {
    private final OwnerAccountRepository accounts;
    private final OwnerWalletEntryRepository entries;
    private final WithdrawalRepository withdrawals;
    private final OwnerAccountProvisioner provisioner;
    private final BookingRepository bookings;
    private static LocalDateTime now() { return LocalDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh")); }
    private OwnerAccount lockedAccount(UUID ownerId) {
        try { provisioner.ensure(ownerId); } catch (org.springframework.dao.DataIntegrityViolationException ignored) { /* concurrent first account */ }
        return accounts.lock(ownerId).orElseThrow();
    }
    @Transactional
    public Map<String, Object> summary(UUID actor, String role) {
        AccessPolicy.requireManager(role);
        OwnerAccount account = lockedAccount(actor);
        BigDecimal pending = bookings.findByOwnerIdAndRevenueSettledFalse(actor).stream()
                .filter(b -> Set.of(com.sportsplatform.common.enums.BookingStatus.BOOKED, com.sportsplatform.common.enums.BookingStatus.CHECKED_IN).contains(b.getStatus()))
                .map(b -> b.getDepositPaid().add(b.getBalancePaid()).multiply(new BigDecimal("0.90")).setScale(0, RoundingMode.HALF_UP))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        return Map.of("available", account.getAvailable(), "reserved", account.getReserved(),
                "pendingEarnings", pending,
                "entries", entries.findByOwnerIdOrderByCreatedAtDesc(actor), "withdrawals", withdrawals.findByOwnerIdOrderByCreatedAtDesc(actor));
    }
    @Transactional
    public void settle(Booking booking, BigDecimal collected) {
        settle(booking, collected, false);
    }
    @Transactional
    public void settleForfeitedDeposit(Booking booking) {
        settle(booking, booking.getDepositPaid(), true);
    }
    private void settle(Booking booking, BigDecimal collected, boolean forfeited) {
        if (booking.isRevenueSettled() || collected.signum() <= 0) return;
        if (booking.getOwnerId() == null) throw new IllegalStateException("Đơn chưa có chủ sân nhận doanh thu");
        OwnerAccount account = lockedAccount(booking.getOwnerId());
        String reference = "BOOKING-" + booking.getId();
        if (entries.existsByReference(reference)) throw new IllegalStateException("Doanh thu đã được ghi nhận");
        BigDecimal fee = collected.multiply(new BigDecimal(forfeited ? "0.50" : "0.10")).setScale(0, RoundingMode.HALF_UP);
        BigDecimal net = collected.subtract(fee);
        booking.setPlatformFee(fee); booking.setNetOwnerDepositRev(net); booking.setRevenueSettled(true);
        account.setAvailable(account.getAvailable().add(net));
        entries.save(OwnerWalletEntry.builder().ownerId(booking.getOwnerId()).reference(reference).amount(net)
                .description((forfeited ? "Chia đôi cọc mất " : "Doanh thu sau hoa hồng 10% ") + booking.getBookingCode()).createdAt(now()).build());
    }
    @Transactional
    public Withdrawal request(UUID actor, String role, WithdrawalRequest request) {
        AccessPolicy.requireManager(role);
        OwnerAccount account = lockedAccount(actor);
        var previous = withdrawals.findByRequestId(request.requestId());
        if (previous.isPresent()) {
            var w = previous.get();
            if (!actor.equals(w.getOwnerId()) || w.getAmount().compareTo(request.amount()) != 0
                    || !w.getBankName().equals(request.bankName()) || !w.getAccountNumber().equals(request.accountNumber())
                    || !w.getAccountName().equals(request.accountName())) throw new IllegalArgumentException("Mã yêu cầu rút tiền đã được sử dụng");
            return w;
        }
        if (request.amount().signum() <= 0 || request.amount().compareTo(account.getAvailable()) > 0)
            throw new IllegalStateException("Số dư khả dụng không đủ");
        account.setAvailable(account.getAvailable().subtract(request.amount()));
        account.setReserved(account.getReserved().add(request.amount()));
        Withdrawal withdrawal = withdrawals.save(Withdrawal.builder().ownerId(actor).requestId(request.requestId()).amount(request.amount())
                .bankName(request.bankName()).accountNumber(request.accountNumber()).accountName(request.accountName())
                .status("PENDING").createdAt(now()).build());
        entries.save(OwnerWalletEntry.builder().ownerId(actor).reference("WITHDRAW-" + withdrawal.getId())
                .amount(request.amount().negate()).description("Giữ tiền cho yêu cầu rút") .createdAt(now()).build());
        return withdrawal;
    }
    @Transactional(readOnly = true)
    public List<Withdrawal> pending(String role) { requireAdmin(role); return withdrawals.findByStatusOrderByCreatedAtAsc("PENDING"); }
    @Transactional
    public Withdrawal process(UUID admin, String role, UUID id, String status, String transferReference) {
        requireAdmin(role);
        UUID ownerId = withdrawals.findOwnerId(id).orElseThrow(() -> new IllegalArgumentException("Không tìm thấy yêu cầu rút"));
        OwnerAccount account = lockedAccount(ownerId);
        Withdrawal w = withdrawals.lock(id).orElseThrow();
        if (!Set.of("PAID", "REJECTED").contains(status)) throw new IllegalArgumentException("Trạng thái rút tiền không hợp lệ");
        if (!"PENDING".equals(w.getStatus())) {
            if (status.equals(w.getStatus()) && (!"PAID".equals(status) || Objects.equals(transferReference, w.getTransferReference()))) return w;
            throw new IllegalStateException("Yêu cầu rút đã xử lý");
        }
        if ("PAID".equals(status) && (transferReference == null || transferReference.isBlank() || transferReference.length() > 100))
            throw new IllegalArgumentException("Cần mã giao dịch chuyển tiền thực tế");
        account.setReserved(account.getReserved().subtract(w.getAmount()));
        if ("REJECTED".equals(status)) {
            account.setAvailable(account.getAvailable().add(w.getAmount()));
            entries.save(OwnerWalletEntry.builder().ownerId(w.getOwnerId()).reference("RETURN-" + id).amount(w.getAmount())
                    .description("Hoàn số dư do từ chối yêu cầu rút").createdAt(now()).build());
        }
        w.setStatus(status); w.setTransferReference("PAID".equals(status) ? transferReference : null);
        w.setProcessedBy(admin); w.setProcessedAt(now()); return w;
    }
    private static void requireAdmin(String role) { if (!"ADMIN".equals(role)) throw new AccessDeniedException("Chỉ admin được xử lý rút tiền"); }
}
