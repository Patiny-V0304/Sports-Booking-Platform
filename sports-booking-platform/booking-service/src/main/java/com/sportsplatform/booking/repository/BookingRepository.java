package com.sportsplatform.booking.repository;

import com.sportsplatform.booking.entity.Booking;
import com.sportsplatform.common.enums.BookingStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface BookingRepository extends JpaRepository<Booking, UUID> {
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @org.springframework.data.jpa.repository.Query("select b from Booking b where b.id = :id")
    Optional<Booking> findLockedById(@org.springframework.data.repository.query.Param("id") UUID id);
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @org.springframework.data.jpa.repository.Query("select b from Booking b where b.bookingCode = :code")
    Optional<Booking> findLockedByBookingCode(@org.springframework.data.repository.query.Param("code") String code);
    @org.springframework.data.jpa.repository.Query("select b.slotId from Booking b where b.id=?1 and b.status=REQUESTED")
    Optional<UUID> requestedSlot(UUID bookingId);

    boolean existsBySlotIdAndBookerIdAndStatusAndCreatedAtAfter(
            UUID slotId, UUID bookerId, BookingStatus status, java.time.LocalDateTime cutoff);

    @org.springframework.data.jpa.repository.Modifying(flushAutomatically = true)
    @org.springframework.data.jpa.repository.Query("update Booking b set b.status=EXPIRED, " +
            "b.cancelReason=case when b.createdAt<=?2 then 'REQUEST_TIMEOUT' else 'SLOT_TAKEN' end " +
            "where b.slotId=?1 and b.status=REQUESTED")
    int closeCompetingRequests(UUID slotId, java.time.LocalDateTime cutoff);

    @org.springframework.transaction.annotation.Transactional
    @org.springframework.data.jpa.repository.Modifying
    @org.springframework.data.jpa.repository.Query("update Booking b set b.status=EXPIRED, b.cancelReason='REQUEST_TIMEOUT' " +
            "where b.status=REQUESTED and (b.createdAt<=?1 or b.playDate<?2 or (b.playDate=?2 and b.startTime<=?3))")
    int expireRequests(java.time.LocalDateTime cutoff, java.time.LocalDate date, java.time.LocalTime time);
    List<Booking> findByStatusAndDepositDeadlineBefore(BookingStatus status, java.time.LocalDateTime cutoff);
    Optional<Booking> findByBookingCode(String bookingCode);
    Optional<Booking> findByQrCheckinToken(String qrCheckinToken);
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    Optional<Booking> findLockedByQrCheckinToken(String qrCheckinToken);
    List<Booking> findByBookerIdOrderByCreatedAtDesc(UUID bookerId);
    List<Booking> findByFacilityIdOrderByCreatedAtDesc(UUID facilityId);
    List<Booking> findByFacilityIdAndStatus(UUID facilityId, BookingStatus status);
    List<Booking> findByOwnerIdAndRevenueSettledFalse(UUID ownerId);

    List<Booking> findByPlayDateBetween(java.time.LocalDate from, java.time.LocalDate to);
}
