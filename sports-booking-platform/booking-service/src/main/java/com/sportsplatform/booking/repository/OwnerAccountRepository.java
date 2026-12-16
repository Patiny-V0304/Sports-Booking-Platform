package com.sportsplatform.booking.repository;
import com.sportsplatform.booking.entity.OwnerAccount;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import java.util.*;
public interface OwnerAccountRepository extends JpaRepository<OwnerAccount, UUID> {
    @Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("select a from OwnerAccount a where a.id = :id") Optional<OwnerAccount> lock(@Param("id") UUID id);
}
