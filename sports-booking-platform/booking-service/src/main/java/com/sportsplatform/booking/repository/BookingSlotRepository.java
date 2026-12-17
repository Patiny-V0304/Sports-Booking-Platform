package com.sportsplatform.booking.repository;

import com.sportsplatform.booking.entity.BookingSlot;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.*;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;
import java.util.UUID;

public interface BookingSlotRepository extends JpaRepository<BookingSlot, UUID> {
    @Modifying
    @Query(value = "insert into booking_slots(slot_id) values (?1) on conflict do nothing", nativeQuery = true)
    void ensureRow(UUID slotId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from BookingSlot s where s.slotId = ?1")
    BookingSlot lock(UUID slotId);

    List<BookingSlot> findByReleaseReservationIdIsNotNull();

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    @Modifying
    @Query("update BookingSlot s set s.releaseBookingId=null, s.releaseReservationId=null " +
           "where s.slotId=?1 and s.releaseReservationId=?2")
    void acknowledge(UUID slotId, UUID reservationId);
}
