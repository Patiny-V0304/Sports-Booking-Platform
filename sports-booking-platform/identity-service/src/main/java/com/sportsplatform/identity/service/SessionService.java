package com.sportsplatform.identity.service;

import com.sportsplatform.identity.dto.AuthResponse;
import com.sportsplatform.identity.entity.LoginSession;
import com.sportsplatform.identity.entity.User;
import com.sportsplatform.identity.repository.LoginSessionRepository;
import com.sportsplatform.identity.repository.UserRepository;
import com.sportsplatform.identity.security.JwtUtil;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.*;
import java.time.*;
import java.util.*;

@Service
@RequiredArgsConstructor
public class SessionService {
    private final LoginSessionRepository sessions;
    private final UserRepository users;
    private final JwtUtil jwt;
    private final SecureRandom random = new SecureRandom();

    @Value("${app.session.lifetime:7d}") private Duration lifetime;

    public record Issued(AuthResponse data, String secret, Instant expiry) {
        @Override public String toString() { return "Issued[redacted]"; }
    }

    private String randomToken() {
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private String hash(String token) {
        try {
            var sha = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(sha.digest(token.getBytes(StandardCharsets.US_ASCII)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private Issued issue(User user, LoginSession session, String token) {
        return new Issued(new AuthResponse(jwt.generateToken(user, session.getId()), user.getId(),
                user.getFullName(), user.getRole(), user.getReliabilityScore(), session.getId()), token, session.getExpiresAt());
    }

    @Transactional
    public Issued open(User user) {
        String token = randomToken();
        var session = sessions.save(new LoginSession(user, Instant.now().plus(lifetime), hash(token)));
        return issue(user, session, token);
    }

    @Transactional
    public Issued refresh(UUID id, String token) {
        if (token == null || token.length() != 43) return null;
        var session = sessions.findLockedById(id).orElse(null);
        if (session == null || session.isRevoked() || !session.getExpiresAt().isAfter(Instant.now())) return null;
        String current = hash(token);
        if (!MessageDigest.isEqual(current.getBytes(StandardCharsets.US_ASCII),
                session.getRefreshHash().getBytes(StandardCharsets.US_ASCII))) {
            // Only a known, previously used token can invalidate the whole session.
            if (session.getUsedHashes().contains(current)) session.revoke();
            return null;
        }
        User user = users.findById(session.getUserId()).orElse(null);
        if (user == null || !"ACTIVE".equals(user.getStatus()) || user.getSessionVersion() != session.getVersion()) {
            session.revoke();
            return null;
        }
        String next = randomToken();
        session.rotate(hash(next));
        return issue(user,session,next);
    }

    public boolean active(UUID sid, UUID userId, int version) {
        return sessions.existsByIdAndUserIdAndVersionAndRevokedFalseAndExpiresAtAfter(sid,userId,version,Instant.now());
    }

    @Transactional
    public void revoke(UUID id, UUID userId) {
        sessions.findLockedById(id).filter(s -> userId.equals(s.getUserId())).ifPresent(LoginSession::revoke);
    }

    @Transactional
    public void revokeAll(UUID userId) {
        var user = users.findLockedById(userId).orElseThrow();
        user.setSessionVersion(user.getSessionVersion()+1);
    }

    @Scheduled(fixedDelay = 3600000, initialDelay = 60000)
    @Transactional
    public void purgeExpired() {
        sessions.deleteAll(sessions.findTop250ByExpiresAtBefore(Instant.now()));
    }

    @Transactional(readOnly = true)
    public java.util.List<UUID> ownedCookies(UUID user, java.util.Set<UUID> cookies) {
        if (cookies.isEmpty()) return java.util.List.of();
        return sessions.findByUserIdAndIdIn(user, cookies).stream().map(LoginSession::getId).toList();
    }
}
