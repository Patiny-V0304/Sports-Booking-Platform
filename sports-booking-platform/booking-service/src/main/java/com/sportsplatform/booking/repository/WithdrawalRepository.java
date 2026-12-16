package com.sportsplatform.booking.repository;
import com.sportsplatform.booking.entity.Withdrawal;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import java.util.*;
public interface WithdrawalRepository extends JpaRepository<Withdrawal, UUID> {
    @Query("select w.ownerId from Withdrawal w where w.id = :id")
    Optional<UUID> findOwnerId(@Param("id") UUID id);
    @Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("select w from Withdrawal w where w.id = :id") Optional<Withdrawal> lock(@Param("id") UUID id);
    Optional<Withdrawal> findByRequestId(UUID requestId);
    List<Withdrawal> findByOwnerIdOrderByCreatedAtDesc(UUID ownerId);
    List<Withdrawal> findByStatusOrderByCreatedAtAsc(String status);
}
