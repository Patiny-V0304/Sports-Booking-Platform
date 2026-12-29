package com.sportsplatform.booking;
import com.sportsplatform.booking.service.BookingService;
import com.sportsplatform.booking.client.*;
import com.sportsplatform.booking.dto.*;
import com.sportsplatform.booking.entity.*;
import com.sportsplatform.booking.repository.*;
import com.sportsplatform.common.dto.SlotLockResponse;
import com.sportsplatform.common.enums.*;
import com.sportsplatform.common.security.AccessDeniedException;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import static org.mockito.Mockito.*;
import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {"spring.datasource.url=jdbc:h2:mem:booking;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
    "spring.datasource.driver-class-name=org.h2.Driver", "spring.jpa.database-platform=org.hibernate.dialect.H2Dialect",
    "spring.jpa.hibernate.ddl-auto=create-drop", "spring.jpa.show-sql=false", "spring.rabbitmq.listener.simple.auto-startup=false",
    "app.scheduling.enabled=false", "app.payment.simulation-enabled=true", "app.payment.bank.bin=970423", "app.payment.bank.name=TPBank", "app.payment.bank.account-number=1234567890", "app.payment.bank.account-name=TEST RECEIVER"})
@AutoConfigureMockMvc
class BookingFlowTest {
    @Autowired BookingService service;
    @Autowired BookingRepository bookings;
    @Autowired BookingSlotRepository slotRecords;
    @Autowired com.sportsplatform.booking.service.SlotCoordinator coordinator;
    @Autowired com.sportsplatform.booking.service.BookingMaintenance maintenance;
    @Autowired VoucherRepository vouchers;
    @Autowired PaymentTransactionRepository payments;
    @Autowired BookingOutboxRepository outbox;
    @Autowired OwnerWalletEntryRepository entries;
    @Autowired OwnerAccountRepository accounts;
    @Autowired WithdrawalRepository withdrawals;
    @Autowired BankTransferOrderRepository bankOrders;
    @Autowired com.sportsplatform.booking.service.BankTransferService bank;
    @Autowired com.sportsplatform.booking.service.OwnerWalletService wallet;
    @Autowired MockMvc http;
    @Autowired org.springframework.jdbc.core.JdbcTemplate jdbc;
    @Autowired org.springframework.transaction.support.TransactionTemplate transactions;
    @MockitoBean FacilityClient facility;
    @MockitoBean IdentityClient identity;
    UUID player = UUID.randomUUID(), manager = UUID.randomUUID(), facilityId = UUID.randomUUID(), slotId = UUID.randomUUID();
    SlotLockResponse slot;
    @BeforeEach void setup() {
        slotRecords.deleteAll();
        bankOrders.deleteAll(); entries.deleteAll(); withdrawals.deleteAll(); accounts.deleteAll(); payments.deleteAll(); outbox.deleteAll(); bookings.deleteAll(); vouchers.deleteAll();
        slot = new SlotLockResponse(slotId, UUID.randomUUID(), facilityId, "Sân Nhà", "A1", SportTypeEnum.BADMINTON, false,
                LocalDate.now().plusDays(1), LocalTime.of(18,0), LocalTime.of(19,0), new BigDecimal("120000"));
        when(facility.getSlot(slotId)).thenReturn(slot);
        when(facility.getFacility(facilityId)).thenReturn(new FacilityInfo(facilityId, manager, false));
        when(facility.lockSlot(eq(slotId), eq(player), any())).thenReturn(slot);
    }
    private Booking create(String voucher) {
        Booking b = request(voucher);
        return service.confirmRequest(manager, "FACILITY_MANAGER", b.getId());
    }
    private Booking request(String voucher) {
        return (Booking) service.createBooking(player, new CreateBookingRequest(slotId, true, voucher, "Khach", "0901234567", null)).get("booking");
    }

    private Booking otherRequest(UUID target) {
        return (Booking) service.createBooking(UUID.randomUUID(), new CreateBookingRequest(
                target, false, null, "Khách khác", "0901234568", null)).get("booking");
    }

    @Test void rejectsLastMinuteRequestsAndMovingTooCloseToKickoff() {
        var start = LocalDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh")).plusMinutes(29);
        var near = new SlotLockResponse(UUID.randomUUID(), slot.courtId(), facilityId, "Sân Nhà", "A1",
                SportTypeEnum.BADMINTON, false, start.toLocalDate(), start.toLocalTime(), start.plusHours(1).toLocalTime(), slot.price());
        when(facility.getSlot(near.slotId())).thenReturn(near);
        assertThatThrownBy(() -> otherRequest(near.slotId())).hasMessageContaining("30 phút");
        var b = create(null);
        service.simulatePayment(player, b.getId());
        when(facility.lockSlot(eq(near.slotId()), eq(player), any())).thenReturn(near);
        assertThatThrownBy(() -> service.rescheduleBooking(player, b.getId(), near.slotId())).hasMessageContaining("120 phút");
        assertThat(service.getMyBooking(player, b.getId()).getSlotId()).isEqualTo(slotId);
    }

    @Test void boundaryBetweenCheckInAndNoShowDoesNotOverlap() {
        var b = readyForCheckIn();
        var start = LocalDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh")).minusMinutes(15);
        jdbc.update("update bookings set play_date=?, start_time=? where id=?", start.toLocalDate(), start.toLocalTime(), b.getId());
        assertThatThrownBy(() -> service.verifyQrCheckIn(manager, "FACILITY_MANAGER", b.getQrCheckinToken()))
                .isInstanceOf(IllegalStateException.class);
        assertThat(service.markNoShow(manager, "FACILITY_MANAGER", b.getId()).getStatus()).isEqualTo(BookingStatus.NO_SHOW);
    }

    @Test void staleRefundPreviewDoesNotCancelTheTicket() {
        var b = create(null);
        service.simulatePayment(player, b.getId());
        var preview = service.previewCancellation(player, "PLAYER", b.getId(), "USER_CANCEL");
        var start = LocalDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh")).plusMinutes(119);
        jdbc.update("update bookings set play_date=?, start_time=? where id=?", start.toLocalDate(), start.toLocalTime(), b.getId());
        assertThatThrownBy(() -> service.cancelBooking(player, "PLAYER", b.getId(),
                new CancelBookingRequest("USER_CANCEL", preview.estimatedRefundAmount()))).hasMessageContaining("Tiền hoàn");
        assertThat(service.getMyBooking(player, b.getId()).getStatus()).isEqualTo(BookingStatus.BOOKED);
    }

    @Test void reportsAndRejectionsAreVisibleOnTheTicketAndSearchableByAdmin() {
        var b = create(null);
        var id = (UUID) bank.create(player, b.getId()).get("orderId");
        bank.report(player, id);
        assertThat(service.getMyBookings(player).getFirst().getTransferStatus()).isEqualTo("REPORTED");
        assertThatThrownBy(() -> bank.lookup("PLAYER", b.getBookingCode())).isInstanceOf(AccessDeniedException.class);
        bank.review(manager, "ADMIN", id, new BankTransferReview("REJECTED", null, null, "Chưa thấy tiền"));
        assertThat(bank.lookup("ADMIN", " " + b.getBookingCode().toLowerCase() + " ")).singleElement()
                .satisfies(row -> assertThat(row).containsEntry("status", "REJECTED"));
        assertThat(service.getMyBooking(player, b.getId()).getTransferReviewNote()).isEqualTo("Chưa thấy tiền");
        bank.report(player, id);
        assertThat(service.getMyBooking(player, b.getId()).getTransferReviewNote()).isNull();
    }

    @Test void duplicateSubmissionAndConcurrentConfirmationsHaveOneWinner() throws Exception {
        var gate = new java.util.concurrent.CyclicBarrier(2);
        try (var workers = java.util.concurrent.Executors.newFixedThreadPool(2)) {
            java.util.concurrent.Callable<Boolean> submit = () -> {
                gate.await(10, java.util.concurrent.TimeUnit.SECONDS);
                try { request(null); return true; }
                catch (IllegalStateException duplicate) { return false; }
            };
            var first = workers.submit(submit);
            var second = workers.submit(submit);
            assertThat(List.of(first.get(), second.get())).containsExactlyInAnyOrder(true, false);
            var a = bookings.findAll().getFirst();
            var b = otherRequest(slotId);
            when(facility.lockSlot(eq(slotId), any(), any())).thenReturn(slot);
            var results = java.util.stream.Stream.of(a, b).map(candidate -> workers.submit(() -> {
                gate.await(10, java.util.concurrent.TimeUnit.SECONDS);
                try { service.confirmRequest(manager, "FACILITY_MANAGER", candidate.getId()); return true; }
                catch (IllegalStateException conflict) { return false; }
            })).toList();
            assertThat(List.of(results.get(0).get(), results.get(1).get())).containsExactlyInAnyOrder(true, false);
        }
        assertThat(bookings.findAll()).extracting(Booking::getStatus)
                .containsExactlyInAnyOrder(BookingStatus.PENDING, BookingStatus.EXPIRED);
        assertThat(bookings.findAll()).filteredOn(b -> b.getStatus() == BookingStatus.EXPIRED)
                .singleElement().satisfies(b -> assertThat(b.getCancelReason()).isEqualTo("SLOT_TAKEN"));
        verify(facility, times(1)).lockSlot(eq(slotId), any(), any());
    }

    @Test void waitingDeadlineStopsTwentyMinutesEarlyAndIsEnforcedBeforeSweep() {
        Booking a = request(null), b = otherRequest(slotId);
        var now = LocalDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh"));
        assertThat(a.getRequestDeadline()).isEqualTo(a.getCreatedAt().plusMinutes(30));
        jdbc.update("update bookings set created_at = ? where id = ?", now.minusMinutes(31), a.getId());
        jdbc.update("update bookings set play_date = ?, start_time = ? where id = ?", now.plusMinutes(19).toLocalDate(), now.plusMinutes(19).toLocalTime(), b.getId());
        for (var candidate : List.of(a, b)) {
            assertThatThrownBy(() -> service.confirmRequest(manager, "FACILITY_MANAGER", candidate.getId()))
                    .isInstanceOf(IllegalStateException.class).hasMessageContaining("hết hạn");
        }
        maintenance.expireReservations();
        assertThat(bookings.findAll()).allSatisfy(expired -> {
            assertThat(expired.getStatus()).isEqualTo(BookingStatus.EXPIRED);
            assertThat(expired.getCancelReason()).isEqualTo("REQUEST_TIMEOUT");
        });
        verify(facility, never()).lockSlot(any(), any(), any());
        assertThat(request(null).getStatus()).isEqualTo(BookingStatus.REQUESTED);
    }

    @Test void retryBeforeSweepPreservesTimeoutReasonOnOlderRequest() {
        Booking first = request(null);
        jdbc.update("update bookings set created_at = ? where id = ?", first.getCreatedAt().minusMinutes(31), first.getId());
        assertThat(create(null).getStatus()).isEqualTo(BookingStatus.PENDING);
        assertThat(bookings.findById(first.getId()).orElseThrow().getCancelReason()).isEqualTo("REQUEST_TIMEOUT");
    }

    @Test void cancellationRollbackKeepsSlotAndFailedReleaseIsRetried() {
        Booking booked = create(null);
        Runnable cancel = () -> service.cancelBooking(player, "PLAYER", booked.getId(), new CancelBookingRequest("USER_CANCEL"));
        transactions.executeWithoutResult(tx -> { cancel.run(); tx.setRollbackOnly(); });
        verify(facility, never()).updateSlotStatus(any(), eq("AVAILABLE"), any(), any());
        assertThat(slotRecords.findByReleaseReservationIdIsNotNull()).isEmpty();
        doThrow(new IllegalStateException("offline")).doNothing().when(facility)
                .updateSlotStatus(eq(slotId), eq("AVAILABLE"), eq(booked.getId()), any());
        cancel.run();
        assertThat(slotRecords.findByReleaseReservationIdIsNotNull()).hasSize(1);
        coordinator.retryReleases();
        coordinator.retryReleases();
        verify(facility, times(2)).updateSlotStatus(eq(slotId), eq("AVAILABLE"), eq(booked.getId()), any());
        assertThat(slotRecords.findByReleaseReservationIdIsNotNull()).isEmpty();
    }

    @Test void movingToAnotherSlotClosesItsRequestsAndReleasesOnlyTheOldSlot() {
        var original = create(null);
        service.simulatePayment(player, original.getId());
        UUID destination = UUID.randomUUID();
        var target = new SlotLockResponse(destination, slot.courtId(), facilityId, "Sân Nhà", "A1",
                SportTypeEnum.BADMINTON, false, slot.playDate(), LocalTime.of(19,0), LocalTime.of(20,0), slot.price());
        when(facility.getSlot(destination)).thenReturn(target);
        when(facility.lockSlot(eq(destination), eq(player), any())).thenReturn(target);
        var waiting = otherRequest(destination);
        service.rescheduleBooking(player, original.getId(), destination);
        assertThat(bookings.findById(waiting.getId()).orElseThrow().getCancelReason()).isEqualTo("SLOT_TAKEN");
        verify(facility).updateSlotStatus(eq(slotId), eq("AVAILABLE"), eq(original.getId()), any());
        verify(facility, never()).updateSlotStatus(eq(destination), eq("AVAILABLE"), any(), any());
    }
    @Test void createPayAndRetryDoesNotDoubleCharge() {
        Booking booking = create(null);
        assertThat(booking.getDepositAmount()).isEqualByComparingTo("40000");
        assertThat(booking.getStatus()).isEqualTo(BookingStatus.PENDING);
        service.simulatePayment(player, booking.getId());
        service.simulatePayment(player, booking.getId());
        assertThat(bookings.findById(booking.getId()).orElseThrow().getStatus()).isEqualTo(BookingStatus.BOOKED);
        assertThat(payments.count()).isEqualTo(1);
        assertThat(outbox.count()).isEqualTo(1);
    }
    private Booking readyForCheckIn() {
        Booking b = create(null);
        service.simulatePayment(player, b.getId());
        LocalDateTime now = LocalDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh"));
        jdbc.update("update bookings set play_date = ?, start_time = ?, end_time = ? where id = ?",
                now.toLocalDate(), now.toLocalTime(), LocalTime.MAX, b.getId());
        return bookings.findById(b.getId()).orElseThrow();
    }

    @Test void scanningOnlyPreviewsAndOwnerConfirmationUnlocksBalanceExactlyOnce() throws Exception {
        Booking b = readyForCheckIn();
        long previousEvents = outbox.count();
        http.perform(post("/api/v1/bookings/check-in-preview").contentType("application/json").content("{\"qrToken\":\"" + b.getQrCheckinToken() + "\"}")
                .header("X-Internal-Key", "local-development-internal-key-change-me")
                .header("X-User-Id", manager).header("X-User-Role", "FACILITY_MANAGER"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.status").value("BOOKED"));
        assertThat(bookings.findById(b.getId()).orElseThrow().getCheckedInAt()).isNull();
        assertThat(outbox.count()).isEqualTo(previousEvents);
        assertThatThrownBy(() -> bank.create(player, b.getId())).isInstanceOf(IllegalStateException.class);

        http.perform(post("/api/v1/bookings/verify-qr").contentType("application/json").content("{\"qrToken\":\"" + b.getQrCheckinToken() + "\"}")
                .header("X-Internal-Key", "local-development-internal-key-change-me")
                .header("X-User-Id", manager).header("X-User-Role", "FACILITY_MANAGER"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.status").value("CHECKED_IN"));
        Booking first = service.getMyBooking(player, b.getId());
        Booking retry = service.verifyQrCheckIn(manager, "FACILITY_MANAGER", b.getQrCheckinToken());
        assertThat(retry.getCheckedInAt()).isEqualTo(first.getCheckedInAt());
        assertThat(outbox.count()).isEqualTo(previousEvents + 1);
        assertThat(outbox.findAll().stream().filter(e -> "BOOKING_CHECKED_IN".equals(e.getEventType())))
            .singleElement().satisfies(e -> assertThat(e.getBookerId()).isEqualTo(player));
        assertThat(bank.create(player, b.getId()).get("amount").toString()).startsWith("80000");
        assertThatThrownBy(() -> bank.create(UUID.randomUUID(), b.getId())).isInstanceOf(AccessDeniedException.class);
        service.simulatePayment(player, b.getId());
        assertThat(service.getMyBooking(player, b.getId()).getBalancePaid()).isEqualByComparingTo("80000");
    }

    @Test void checkInPreviewAndConfirmationRequireTheActualFacilityManager() {
        Booking b = readyForCheckIn();
        for (String role : List.of("PLAYER", "FACILITY_MANAGER")) {
            UUID actor = role.equals("PLAYER") ? player : UUID.randomUUID();
            assertThatThrownBy(() -> service.previewQrCheckIn(actor, role, b.getQrCheckinToken()))
                .isInstanceOf(AccessDeniedException.class);
            assertThatThrownBy(() -> service.verifyQrCheckIn(actor, role, b.getQrCheckinToken()))
                .isInstanceOf(AccessDeniedException.class);
        }
        assertThat(bookings.findById(b.getId()).orElseThrow().getStatus()).isEqualTo(BookingStatus.BOOKED);
    }

    @Test void checkInRejectsInvalidUnpaidEarlyLateAndCancelledTickets() {
        Booking b = create(null);
        assertThatThrownBy(() -> service.previewQrCheckIn(manager, "FACILITY_MANAGER", "missing-token"))
            .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> service.verifyQrCheckIn(manager, "FACILITY_MANAGER", b.getQrCheckinToken()))
            .isInstanceOf(IllegalStateException.class);
        service.simulatePayment(player, b.getId());
        // The fixture is tomorrow, outside the arrival window.
        assertThatThrownBy(() -> service.previewQrCheckIn(manager, "FACILITY_MANAGER", b.getQrCheckinToken()))
            .isInstanceOf(IllegalStateException.class);
        jdbc.update("update bookings set play_date = ? where id = ?",
                LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")).minusDays(1), b.getId());
        assertThatThrownBy(() -> service.verifyQrCheckIn(manager, "FACILITY_MANAGER", b.getQrCheckinToken()))
            .isInstanceOf(IllegalStateException.class);
        jdbc.update("update bookings set status = 'CANCELLED' where id = ?", b.getId());
        assertThatThrownBy(() -> service.previewQrCheckIn(manager, "FACILITY_MANAGER", b.getQrCheckinToken()))
            .isInstanceOf(IllegalStateException.class);
        assertThat(bookings.findById(b.getId()).orElseThrow().getCheckedInAt()).isNull();
    }

    @Test void confirmationRollbackReleasesTheSameBookingAndReservation() {
        Booking b = request(null);
        transactions.executeWithoutResult(tx -> {
            service.confirmRequest(manager, "FACILITY_MANAGER", b.getId());
            tx.setRollbackOnly();
        });
        var reservation = org.mockito.ArgumentCaptor.forClass(UUID.class);
        verify(facility).updateSlotStatus(eq(slotId), eq("LOCKED"), eq(b.getId()), reservation.capture());
        verify(facility).updateSlotStatus(slotId, "AVAILABLE", b.getId(), reservation.getValue());
        assertThat(bookings.findById(b.getId()).orElseThrow().getStatus()).isEqualTo(BookingStatus.REQUESTED);
    }

    @Test void failedReleaseAfterConfirmationRollbackIsRetried() {
        Booking b = request(null);
        doThrow(new IllegalStateException("offline")).doNothing().when(facility)
                .updateSlotStatus(eq(slotId), eq("AVAILABLE"), eq(b.getId()), any());
        transactions.executeWithoutResult(tx -> {
            service.confirmRequest(manager, "FACILITY_MANAGER", b.getId());
            tx.setRollbackOnly();
        });
        var pending = slotRecords.findByReleaseReservationIdIsNotNull().getFirst();
        coordinator.retryReleases();
        verify(facility, times(2)).updateSlotStatus(slotId, "AVAILABLE", b.getId(), pending.getReleaseReservationId());
        assertThat(slotRecords.findByReleaseReservationIdIsNotNull()).isEmpty();
    }

    @Test void concurrentCheckInsPublishOneReminder() throws Exception {
        Booking b = readyForCheckIn();
        var start = new java.util.concurrent.CyclicBarrier(2);
        try (var workers = java.util.concurrent.Executors.newFixedThreadPool(2)) {
            java.util.concurrent.Callable<Booking> scan = () -> {
                start.await(10, java.util.concurrent.TimeUnit.SECONDS);
                return service.verifyQrCheckIn(manager, "FACILITY_MANAGER", b.getQrCheckinToken());
            };
            var first = workers.submit(scan);
            var second = workers.submit(scan);
            assertThat(first.get().getStatus()).isEqualTo(BookingStatus.CHECKED_IN);
            assertThat(second.get().getStatus()).isEqualTo(BookingStatus.CHECKED_IN);
        }
        assertThat(outbox.findAll()).filteredOn(e -> "BOOKING_CHECKED_IN".equals(e.getEventType())).hasSize(1);
    }

    @Test void otherPlayerCannotCancelReadOrPayBooking() {
        Booking booking = create(null);
        UUID other = UUID.randomUUID();
        assertThatThrownBy(() -> service.cancelBooking(other, "PLAYER", booking.getId(), new CancelBookingRequest("USER_CANCEL")))
            .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.getMyBooking(other, booking.getId())).isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.simulatePayment(other, booking.getId())).isInstanceOf(AccessDeniedException.class);
    }
    @Test void playerCannotClaimWeatherRefund() {
        Booking booking = create(null);
        assertThatThrownBy(() -> service.previewCancellation(player, "PLAYER", booking.getId(), "WEATHER_CANCEL"))
            .isInstanceOf(AccessDeniedException.class);
    }
    @Test void paymentAmountMustMatchDeposit() {
        Booking booking = create(null);
        assertThatThrownBy(() -> service.handlePaymentWebhook(new PaymentWebhookRequest(BigDecimal.ONE, booking.getBookingCode(), "TXN1", "00")))
            .isInstanceOf(IllegalArgumentException.class);
        assertThat(payments.count()).isZero();
    }
    @Test void expiredPaymentCannotConfirm() {
        Booking booking = create(null);
        jdbc.update("update bookings set deposit_deadline = ? where id = ?", LocalDateTime.now().minusMinutes(6), booking.getId());
        assertThatThrownBy(() -> service.simulatePayment(player, booking.getId())).isInstanceOf(IllegalStateException.class);
    }
    @Test void cancellationIsIdempotentlyGuardedAndRefundRemainsPending() {
        Booking booking = create(null); service.simulatePayment(player, booking.getId());
        var preview = service.previewCancellation(player, "PLAYER", booking.getId(), "USER_CANCEL");
        assertThat(preview.refundPercentage()).isEqualTo(100);
        service.cancelBooking(player, "PLAYER", booking.getId(), new CancelBookingRequest("USER_CANCEL"));
        assertThatThrownBy(() -> service.cancelBooking(player, "PLAYER", booking.getId(), new CancelBookingRequest("USER_CANCEL")))
            .isInstanceOf(IllegalStateException.class);
        assertThat(payments.findAll().stream().filter(p -> p.getTransactionType().equals("REFUND")).findFirst().orElseThrow().getStatus())
            .isEqualTo("PENDING");
    }
    @Test void expiryReleasesReservedVoucherExactlyOnce() {
        vouchers.save(Voucher.builder().code("TEST").issuerType("FACILITY").facilityId(facilityId).discountPercent(10)
            .maxDiscountAmount(new BigDecimal("20000")).validFrom(LocalDateTime.now().minusDays(1))
            .validTo(LocalDateTime.now().plusDays(1)).usageLimit(1).usedCount(0).build());
        Booking booking = create("TEST");
        assertThat(booking.getDepositAmount()).isEqualByComparingTo("40000");
        jdbc.update("update bookings set deposit_deadline = ? where id = ?", LocalDateTime.now().minusMinutes(6), booking.getId());
        service.expirePendingBooking(booking.getId()); service.expirePendingBooking(booking.getId());
        assertThat(bookings.findById(booking.getId()).orElseThrow().getStatus()).isEqualTo(BookingStatus.EXPIRED);
        assertThat(vouchers.findAll().getFirst().getUsedCount()).isZero();
    }
    @Test void otherManagerCannotCompleteBooking() {
        Booking booking = create(null);
        when(facility.getFacility(facilityId)).thenReturn(new FacilityInfo(facilityId, manager, false));
        assertThatThrownBy(() -> service.completeBooking(UUID.randomUUID(), "FACILITY_MANAGER", booking.getId()))
            .isInstanceOf(AccessDeniedException.class);
    }
    @Test void cannotMarkNoShowBeforeStart() {
        Booking booking = create(null); service.simulatePayment(player, booking.getId());
        when(facility.getFacility(facilityId)).thenReturn(new FacilityInfo(facilityId, manager, false));
        assertThatThrownBy(() -> service.markNoShow(manager, "FACILITY_MANAGER", booking.getId())).isInstanceOf(IllegalStateException.class);
        verifyNoInteractions(identity);
    }
    @Test void directServiceRequestsCannotSpoofForwardedIdentity() throws Exception {
        http.perform(get("/api/v1/bookings/mine").header("X-User-Id", player)).andExpect(status().isForbidden());
    }
    @Test void authenticatedHistorySerializesWithoutLazyProxyErrors() throws Exception {
        create(null);
        http.perform(get("/api/v1/bookings/mine").header("X-Internal-Key", "local-development-internal-key-change-me")
            .header("X-User-Id", player)).andExpect(status().isOk()).andExpect(jsonPath("$.data[0].facilityName").value("Sân Nhà"))
            .andExpect(jsonPath("$.data[0].reservationId").doesNotExist());
    }

    @Test void requestIsFreeAndDoesNotLockOrConsumeVoucher() {
        Booking b = request(null);
        assertThat(b.getStatus()).isEqualTo(BookingStatus.REQUESTED);
        assertThat(b.getDepositAmount()).isEqualByComparingTo("40000");
        assertThat(b.getRemainingAmount()).isEqualByComparingTo("80000");
        assertThat(b.getDepositDeadline()).isNull();
        verify(facility, never()).lockSlot(any(), any(), any());
        assertThatThrownBy(() -> service.simulatePayment(player, b.getId())).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> service.confirmRequest(player, "PLAYER", b.getId())).isInstanceOf(AccessDeniedException.class);
    }
    @Test void lateCancellationSplitsDepositEquallyAndOwnerCancellationRefundsAll() {
        Booking b = create(null); service.simulatePayment(player, b.getId());
        LocalDateTime start = LocalDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh")).plusMinutes(119);
        jdbc.update("update bookings set play_date=?, start_time=? where id=?", start.toLocalDate(), start.toLocalTime(), b.getId());
        assertThat(service.previewCancellation(player, "PLAYER", b.getId(), "USER_CANCEL").refundPercentage()).isZero();
        assertThat(service.previewCancellation(manager, "FACILITY_MANAGER", b.getId(), "OWNER_CANCEL").estimatedRefundAmount()).isEqualByComparingTo("40000");
        service.cancelBooking(player, "PLAYER", b.getId(), new CancelBookingRequest("USER_CANCEL"));
        assertThat(accounts.findById(manager).orElseThrow().getAvailable()).isEqualByComparingTo("20000");
        assertThat(bookings.findById(b.getId()).orElseThrow().getPlatformFee()).isEqualByComparingTo("20000");
    }
    @Test void ownerCancellationLateRefundsDepositWithoutRevenue() {
        Booking b = create(null); service.simulatePayment(player, b.getId());
        service.cancelBooking(manager, "FACILITY_MANAGER", b.getId(), new CancelBookingRequest("OWNER_CANCEL"));
        assertThat(entries.count()).isZero();
        assertThat(payments.findAll().stream().filter(p -> "REFUND".equals(p.getTransactionType())).map(PaymentTransaction::getAmount))
                .containsExactly(new BigDecimal("40000.00"));
    }
    @Test void noShowSplitsDepositOnlyOnce() {
        Booking b = create(null); service.simulatePayment(player, b.getId());
        LocalDateTime start = LocalDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh")).minusMinutes(16);
        jdbc.update("update bookings set play_date=?, start_time=? where id=?", start.toLocalDate(), start.toLocalTime(), b.getId());
        service.markNoShow(manager, "FACILITY_MANAGER", b.getId());
        assertThat(accounts.findById(manager).orElseThrow().getAvailable()).isEqualByComparingTo("20000");
        assertThatThrownBy(() -> service.markNoShow(manager, "FACILITY_MANAGER", b.getId())).isInstanceOf(IllegalStateException.class);
        assertThat(entries.count()).isEqualTo(1);
    }
    @Test void completionRequiresFullPaymentAndCreditsNinetyPercent() {
        Booking b = create(null); service.simulatePayment(player, b.getId());
        LocalDateTime start = LocalDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh")).minusHours(2);
        jdbc.update("update bookings set status='CHECKED_IN', play_date=?, start_time=?, end_time=? where id=?", start.toLocalDate(), start.toLocalTime(), start.plusHours(1).toLocalTime(), b.getId());
        assertThatThrownBy(() -> service.completeBooking(manager, "FACILITY_MANAGER", b.getId())).isInstanceOf(IllegalStateException.class);
        service.simulatePayment(player, b.getId());
        service.completeBooking(manager, "FACILITY_MANAGER", b.getId());
        assertThat(accounts.findById(manager).orElseThrow().getAvailable()).isEqualByComparingTo("108000");
        assertThat(bookings.findById(b.getId()).orElseThrow().getPlatformFee()).isEqualByComparingTo("12000");
    }
    @Test void withdrawalReservesBalanceAndRetriesCannotWithdrawTwice() {
        lateCredit();
        WithdrawalRequest r = new WithdrawalRequest(UUID.randomUUID(), new BigDecimal("15000"), "VCB", "123456789", "CHU SAN");
        Withdrawal w = wallet.request(manager, "FACILITY_MANAGER", r);
        wallet.request(manager, "FACILITY_MANAGER", r);
        assertThat(accounts.findById(manager).orElseThrow().getAvailable()).isEqualByComparingTo("5000");
        assertThat(accounts.findById(manager).orElseThrow().getReserved()).isEqualByComparingTo("15000");
        assertThatThrownBy(() -> wallet.request(manager, "FACILITY_MANAGER", new WithdrawalRequest(UUID.randomUUID(), new BigDecimal("10000"), "VCB", "123456789", "CHU SAN"))).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> wallet.process(player, "PLAYER", w.getId(), "PAID", "BANK1")).isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> wallet.process(player, "ADMIN", w.getId(), "PAID", "")).isInstanceOf(IllegalArgumentException.class);
        wallet.process(player, "ADMIN", w.getId(), "REJECTED", null);
        wallet.process(player, "ADMIN", w.getId(), "REJECTED", null);
        assertThat(accounts.findById(manager).orElseThrow().getAvailable()).isEqualByComparingTo("20000");
    }
    private void lateCredit() {
        Booking b = create(null); service.simulatePayment(player, b.getId());
        LocalDateTime start = LocalDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh")).plusHours(1);
        jdbc.update("update bookings set play_date=?, start_time=? where id=?", start.toLocalDate(), start.toLocalTime(), b.getId());
        service.cancelBooking(player, "PLAYER", b.getId(), new CancelBookingRequest("USER_CANCEL"));
    }

    @Test void paidWithdrawalClearsReserveWithoutReturningAvailableBalance() {
        lateCredit();
        var w = wallet.request(manager, "FACILITY_MANAGER", new WithdrawalRequest(UUID.randomUUID(), new BigDecimal("20000"), "VCB", "123456789", "CHU SAN"));
        wallet.process(player, "ADMIN", w.getId(), "PAID", "BANK-123");
        wallet.process(player, "ADMIN", w.getId(), "PAID", "BANK-123");
        var account = accounts.findById(manager).orElseThrow();
        assertThat(account.getAvailable()).isEqualByComparingTo("0");
        assertThat(account.getReserved()).isEqualByComparingTo("0");
        assertThatThrownBy(() -> wallet.process(player, "ADMIN", w.getId(), "REJECTED", null)).isInstanceOf(IllegalStateException.class);
    }

    @Test void vietQrReportDoesNotConfirmMoneyAndExtendsReviewOnlyOnce() {
        Booking b = create(null);
        var order = bank.create(player, b.getId()); UUID id = (UUID) order.get("orderId");
        assertThat(order.get("paymentMode")).isEqualTo("VIETQR_MANUAL");
        assertThat(order.get("qrCodeUrl").toString()).startsWith("000201010212").contains("970423").contains("QRIBFTTA");
        assertThat(bank.create(player, b.getId()).get("orderId")).isEqualTo(id);
        bank.report(player, id);
        var deadline = bookings.findById(b.getId()).orElseThrow().getDepositDeadline();
        bank.report(player, id);
        assertThat(bookings.findById(b.getId()).orElseThrow().getDepositDeadline()).isEqualTo(deadline);
        assertThat(bookings.findById(b.getId()).orElseThrow().getDepositPaid()).isEqualByComparingTo("0");
        assertThat(payments.count()).isZero();
        assertThatThrownBy(() -> bank.review(player, "PLAYER", id, new BankTransferReview("CONFIRMED", "BANK001", new BigDecimal("40000"), null))).isInstanceOf(AccessDeniedException.class);
    }
    @Test void adminVietQrReviewChecksAmountAndIsIdempotent() {
        Booking b = create(null); UUID id = (UUID) bank.create(player, b.getId()).get("orderId");
        bank.report(player, id);
        assertThatThrownBy(() -> bank.review(manager, "ADMIN", id, new BankTransferReview("CONFIRMED", "BANK002", BigDecimal.ONE, null))).isInstanceOf(IllegalArgumentException.class);
        var review = new BankTransferReview("CONFIRMED", "BANK002", new BigDecimal("40000"), null);
        bank.review(manager, "ADMIN", id, review); bank.review(manager, "ADMIN", id, review);
        assertThat(bookings.findById(b.getId()).orElseThrow().getStatus()).isEqualTo(BookingStatus.BOOKED);
        assertThat(bookings.findById(b.getId()).orElseThrow().getDepositPaid()).isEqualByComparingTo("40000");
        assertThat(payments.count()).isEqualTo(1);
    }
    @Test void lateVietQrReviewQueuesManualRefundWithoutRevivingBooking() {
        Booking b = create(null); UUID id = (UUID) bank.create(player, b.getId()).get("orderId");
        bank.report(player, id); service.cancelBooking(player, "PLAYER", b.getId(), new CancelBookingRequest("USER_CANCEL"));
        bank.review(manager, "ADMIN", id, new BankTransferReview("CONFIRMED", "BANK003", new BigDecimal("40000"), null));
        assertThat(bookings.findById(b.getId()).orElseThrow().getStatus()).isEqualTo(BookingStatus.CANCELLED);
        assertThat(entries.count()).isZero();
        var refund = payments.findByBookingIdAndTransactionType(b.getId(), "REFUND").getFirst();
        assertThat(refund.getStatus()).isEqualTo("PENDING");
        bank.confirmRefund(manager, "ADMIN", refund.getId(), "REFUNDBANK003");
        bank.confirmRefund(manager, "ADMIN", refund.getId(), "REFUNDBANK003");
        assertThat(service.getMyBooking(player, b.getId()).getRefundStatus()).isEqualTo("SUCCESS");
    }
    @Test void rejectingTransferDoesNotCreditAndCanBeReportedAgainWithoutMoreHoldTime() {
        Booking b = create(null); UUID id = (UUID) bank.create(player, b.getId()).get("orderId");
        assertThatThrownBy(() -> bank.report(UUID.randomUUID(), id)).isInstanceOf(AccessDeniedException.class);
        bank.report(player, id);
        var deadline = bookings.findById(b.getId()).orElseThrow().getDepositDeadline();
        bank.review(manager, "ADMIN", id, new BankTransferReview("REJECTED", null, null, "Not received"));
        bank.report(player, id);
        assertThat(bookings.findById(b.getId()).orElseThrow().getDepositDeadline()).isEqualTo(deadline);
        assertThat(payments.count()).isZero();
    }
    @Test void secondBankOrderCannotReuseOneBankTransaction() {
        Booking a = create(null), b = create(null);
        UUID first = (UUID) bank.create(player, a.getId()).get("orderId"), second = (UUID) bank.create(player, b.getId()).get("orderId");
        bank.report(player, first); bank.report(player, second);
        var review = new BankTransferReview("CONFIRMED", "BANK004", new BigDecimal("40000"), null);
        bank.review(manager, "ADMIN", first, review);
        assertThatThrownBy(() -> bank.review(manager, "ADMIN", second, review)).isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
        assertThat(bookings.findById(b.getId()).orElseThrow().getDepositPaid()).isEqualByComparingTo("0");
    }

    @Test void quoteMatchesBookingAndDoesNotConsumeVoucher() {
        var voucher = service.createVoucher(manager, "FACILITY_MANAGER", new CreateVoucherRequest(
                "EARLY", "FACILITY", facilityId, 20, new BigDecimal("15000"), LocalDateTime.now().plusDays(3), 1));
        var quote = service.previewPrice(slotId, "early");
        assertThat(quote.get("total")).isEqualByComparingTo("105000");
        assertThat(quote.get("remainingAmount")).isEqualByComparingTo("65000");
        assertThat(bookings.count()).isZero();
        assertThat(service.vouchers(manager, "FACILITY_MANAGER", facilityId).getFirst().getUsedCount()).isZero();
        var b = request("EARLY");
        assertThat(b.getRemainingAmount()).isEqualByComparingTo(quote.get("remainingAmount"));
        service.disableVoucher(manager, "FACILITY_MANAGER", voucher.getId());
        assertThatThrownBy(() -> service.previewPrice(slotId, "EARLY")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> service.confirmRequest(manager, "FACILITY_MANAGER", b.getId())).isInstanceOf(IllegalStateException.class);
    }

    @Test void platformDiscountIsCappedAndOnlyAdminCanStopIt() {
        var voucher = service.createVoucher(manager, "ADMIN", new CreateVoucherRequest(
                "ALL", "PLATFORM", null, 50, new BigDecimal("90000"), LocalDateTime.now().plusDays(3), 1));
        assertThat(service.previewPrice(slotId, "ALL").get("discount")).isEqualByComparingTo("12000");
        assertThatThrownBy(() -> service.disableVoucher(manager, "FACILITY_MANAGER", voucher.getId()))
            .isInstanceOf(AccessDeniedException.class);
        assertThat(service.vouchers(manager, "ADMIN", null)).extracting(v -> v.getId()).containsExactly(voucher.getId());
        service.disableVoucher(manager, "ADMIN", voucher.getId());
        assertThatThrownBy(() -> service.previewPrice(slotId, "ALL")).isInstanceOf(IllegalArgumentException.class);
    }

    @Test void reportKeepsCourtIdentifiersAndRequiresAnAdministrator() {
        var booking = request(null);
        var day = booking.getPlayDate();
        assertThatThrownBy(() -> service.report("FACILITY_MANAGER", day, day)).isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.report("ADMIN", day, day.minusDays(1))).isInstanceOf(IllegalArgumentException.class);
        var row = service.report("ADMIN", day, day).getFirst();
        assertThat(row.facilityId()).isEqualTo(facilityId);
        assertThat(row.courtId()).isEqualTo(booking.getCourtId());
        assertThat(row.revenueSettled()).isFalse();
    }

    @Test void changedTotalIsRejectedBeforeCreatingBooking() {
        var req = new CreateBookingRequest(slotId, false, null, "Khach", "0901234567", null, new BigDecimal("110000"));
        assertThatThrownBy(() -> service.createBooking(player, req)).isInstanceOf(IllegalStateException.class);
        assertThat(bookings.count()).isZero();
    }
}
