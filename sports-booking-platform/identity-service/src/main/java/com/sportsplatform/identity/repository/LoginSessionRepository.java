package com.sportsplatform.identity.repository;

import com.sportsplatform.identity.entity.LoginSession;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import java.util.*;

public interface LoginSessionRepository extends JpaRepository<LoginSession,UUID> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<LoginSession> findLockedById(UUID id);
    boolean existsByIdAndUserIdAndVersionAndRevokedFalseAndExpiresAtAfter(
            UUID id, UUID userId, int version, java.time.Instant now);
    List<LoginSession> findByUserIdAndIdIn(UUID userId, Collection<UUID> ids);
    List<LoginSession> findTop250ByExpiresAtBefore(java.time.Instant now);
}
