package com.sportsplatform.identity.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import java.time.Instant;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;

@Entity
@Table(name = "login_sessions", indexes = @Index(name = "idx_login_expiry",columnList = "expires_at"))
@Getter
@NoArgsConstructor
public class LoginSession {
    @Id @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @Column(name = "user_id", nullable = false)
    private UUID userId;
    @Column(nullable = false)
    private int version;
    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;
    @Column(nullable = false)
    private boolean revoked;
    @Column(name = "refresh_hash", length = 64, nullable = false)
    private String refreshHash;
    @ElementCollection
    @CollectionTable(name = "used_refresh_tokens", joinColumns = @JoinColumn(name = "session_id"))
    @Column(name = "token_hash", length = 64, nullable = false)
    private Set<String> usedHashes = new HashSet<>();

    public LoginSession(User user, Instant expiresAt, String hash) {
        this.userId = user.getId();
        this.version = user.getSessionVersion();
        this.expiresAt = expiresAt;
        this.refreshHash = hash;
    }
    public void rotate(String nextHash) {
        usedHashes.add(refreshHash);
        refreshHash = nextHash;
    }
    public void revoke() { revoked = true; }
}
