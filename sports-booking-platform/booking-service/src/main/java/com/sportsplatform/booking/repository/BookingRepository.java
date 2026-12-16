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
    List<Booking> findByStatusAndCreatedAtBefore(BookingStatus status, java.time.LocalDateTime cutoff);
    List<Booking> findByStatusAndDepositDeadlineBefore(BookingStatus status, java.time.LocalDateTime cutoff);
    Optional<Booking> findByBookingCode(String bookingCode);
    Optional<Booking> findByQrCheckinToken(String qrCheckinToken);
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    Optional<Booking> findLockedByQrCheckinToken(String qrCheckinToken);
    List<Booking> findByBookerIdOrderByCreatedAtDesc(UUID bookerId);
    List<Booking> findByFacilityIdOrderByCreatedAtDesc(UUID facilityId);
    List<Booking> findByFacilityIdAndStatus(UUID facilityId, BookingStatus status);
    List<Booking> findByOwnerIdAndRevenueSettledFalse(UUID ownerId);
}
