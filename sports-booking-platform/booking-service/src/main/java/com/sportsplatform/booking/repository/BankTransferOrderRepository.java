package com.sportsplatform.booking.repository;
import com.sportsplatform.booking.entity.BankTransferOrder;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import java.util.*;
public interface BankTransferOrderRepository extends JpaRepository<BankTransferOrder, UUID> {
    @Query("select o.bookingId from BankTransferOrder o where o.id = :id")
    Optional<UUID> findBookingId(@Param("id") UUID id);
    @Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("select o from BankTransferOrder o where o.id = :id") Optional<BankTransferOrder> lock(@Param("id") UUID id);
    Optional<BankTransferOrder> findFirstByBookingIdAndPurposeOrderByCreatedAtDesc(UUID bookingId, String purpose);
    List<BankTransferOrder> findByBookingIdInOrderByCreatedAtAsc(Collection<UUID> bookingIds);
    List<BankTransferOrder> findByStatusOrderByReportedAtAsc(String status);
}
