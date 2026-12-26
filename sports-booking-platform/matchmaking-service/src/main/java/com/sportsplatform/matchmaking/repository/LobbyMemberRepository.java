package com.sportsplatform.matchmaking.repository;

import com.sportsplatform.matchmaking.entity.LobbyMember;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface LobbyMemberRepository extends JpaRepository<LobbyMember, UUID> {
    List<LobbyMember> findByLobbyId(UUID lobbyId);
    Optional<LobbyMember> findByLobbyIdAndUserId(UUID lobbyId, UUID userId);
    boolean existsByLobbyIdAndUserId(UUID lobbyId, UUID userId);

    List<LobbyMember> findByUserId(UUID userId);

    interface Pending {
        UUID getLobbyId();
        long getTotal();
    }

    @org.springframework.data.jpa.repository.Query("""
            select m.lobby.id as lobbyId, count(m) as total from LobbyMember m
            where m.lobby.hostId = :host and m.joinStatus = 'PENDING_APPROVAL'
              and m.lobby.status in ('OPEN', 'FULL')
            group by m.lobby.id
            """)
    List<Pending> pendingFor(@org.springframework.data.repository.query.Param("host") UUID host);
}
