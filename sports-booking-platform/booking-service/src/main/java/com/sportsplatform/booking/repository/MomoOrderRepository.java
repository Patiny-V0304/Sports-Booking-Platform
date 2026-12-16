package com.sportsplatform.booking.repository;
import com.sportsplatform.booking.entity.MomoOrder;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import java.util.*;
public interface MomoOrderRepository extends JpaRepository<MomoOrder, String> {
    @Query("select o.bookingId from MomoOrder o where o.id = :id")
    Optional<UUID> findBookingId(@Param("id") String id);
    @Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("select o from MomoOrder o where o.id = :id") Optional<MomoOrder> lock(@Param("id") String id);
    Optional<MomoOrder> findFirstByBookingIdAndPurposeAndStatusInOrderByCreatedAtDesc(UUID bookingId, String purpose, Collection<String> statuses);
}
