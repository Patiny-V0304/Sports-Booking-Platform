package com.sportsplatform.matchmaking.repository;

import com.sportsplatform.common.enums.SportTypeEnum;
import com.sportsplatform.matchmaking.entity.TeamLobby;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface TeamLobbyRepository extends JpaRepository<TeamLobby, UUID> {
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @org.springframework.data.jpa.repository.Query("select l from TeamLobby l where l.id = :id")
    Optional<TeamLobby> findLockedById(@org.springframework.data.repository.query.Param("id") UUID id);
    @org.springframework.data.jpa.repository.Query("select distinct l from TeamLobby l, LobbyMember m where m.lobby = l and m.userId = :userId")
    List<TeamLobby> findMyLobbies(@org.springframework.data.repository.query.Param("userId") UUID userId);
    Optional<TeamLobby> findByBookingId(UUID bookingId);
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    Optional<TeamLobby> findLockedByBookingId(UUID bookingId);
    List<TeamLobby> findByStatusOrderByPlayDateAscStartTimeAsc(String status);
    List<TeamLobby> findByStatusAndSportTypeOrderByPlayDateAscStartTimeAsc(String status, SportTypeEnum sportType);
}
