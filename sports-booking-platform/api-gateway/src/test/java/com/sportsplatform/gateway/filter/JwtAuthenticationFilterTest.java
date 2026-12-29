package com.sportsplatform.gateway.filter;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.*;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;
import org.springframework.mock.web.server.MockServerWebExchange;
import org.springframework.test.util.ReflectionTestUtils;
import reactor.core.publisher.Mono;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.atomic.AtomicBoolean;
import static org.assertj.core.api.Assertions.*;

class JwtAuthenticationFilterTest {
    private final String secret = "SportsBookingPlatformSecretKeyForJwtAuthentication2026SuperSecure";
    private JwtAuthenticationFilter filter;
    @BeforeEach void setup() {
        filter = new JwtAuthenticationFilter();
        ReflectionTestUtils.setField(filter, "jwtSecret", secret);
        ReflectionTestUtils.setField(filter, "internalKey", "trusted-key");
    }
    private String token(String role) {
        return Jwts.builder().subject(UUID.randomUUID().toString()).claim("role", role).claim("sid", UUID.randomUUID().toString())
            .expiration(new Date(System.currentTimeMillis() + 60000))
            .signWith(Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8))).compact();
    }
    @Test void guestCannotReadPrivateLobbies() {
        var exchange = MockServerWebExchange.from(MockServerHttpRequest.get("/api/v1/lobbies/mine"));
        filter.filter(exchange, e -> { throw new AssertionError("must not forward"); }).block();
        assertThat(exchange.getResponse().getStatusCode().value()).isEqualTo(401);
    }
    @Test void publicRequestsStripSpoofedIdentityAndReplaceInternalKey() {
        var exchange = MockServerWebExchange.from(MockServerHttpRequest.get("/api/v1/lobbies")
            .header("X-User-Id", "spoofed").header("X-User-Role", "ADMIN").header("X-Internal-Key", "spoofed"));
        AtomicBoolean called = new AtomicBoolean();
        filter.filter(exchange, e -> {
            assertThat(e.getRequest().getHeaders().getFirst("X-User-Id")).isNull();
            assertThat(e.getRequest().getHeaders().getFirst("X-User-Role")).isNull();
            assertThat(e.getRequest().getHeaders().getFirst("X-Internal-Key")).isEqualTo("trusted-key");
            called.set(true); return Mono.empty();
        }).block();
        assertThat(called).isTrue();
    }
    @Test void playerCannotUseOwnerOperations() {
        for (String path : List.of("/api/v1/bookings/check-in-preview", "/api/v1/bookings/verify-qr", "/api/v1/vouchers",
                "/api/v1/bookings/" + UUID.randomUUID() + "/complete")) {
            var exchange = MockServerWebExchange.from(MockServerHttpRequest.post(path).header("Authorization", "Bearer " + token("PLAYER")));
            filter.filter(exchange, e -> { throw new AssertionError("must not forward"); }).block();
            assertThat(exchange.getResponse().getStatusCode().value()).isEqualTo(403);
        }
    }
    @Test void invalidJwtReturns401() {
        var exchange = MockServerWebExchange.from(MockServerHttpRequest.get("/api/v1/bookings/mine").header("Authorization", "Bearer garbage"));
        filter.filter(exchange, e -> Mono.empty()).block();
        assertThat(exchange.getResponse().getStatusCode().value()).isEqualTo(401);
    }
    @Test void managerCannotUseAdminOperations() {
        var exchange = MockServerWebExchange.from(MockServerHttpRequest.put("/api/v1/admin/facilities/123/approval")
            .header("Authorization", "Bearer " + token("FACILITY_MANAGER")));
        filter.filter(exchange, e -> Mono.empty()).block();
        assertThat(exchange.getResponse().getStatusCode().value()).isEqualTo(403);
    }
    @Test void internalEndpointsAreAlwaysRejected() {
        var exchange = MockServerWebExchange.from(MockServerHttpRequest.get("/api/v1/internal/bookings/123")
            .header("Authorization", "Bearer " + token("ADMIN")));
        filter.filter(exchange, e -> Mono.empty()).block();
        assertThat(exchange.getResponse().getStatusCode().value()).isEqualTo(403);
    }

    @Test void revokedSessionIsRejectedByGateway() throws Exception {
        var server = com.sun.net.httpserver.HttpServer.create(new java.net.InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/api/v1/internal/users/", e -> {
            if (!"trusted-key".equals(e.getRequestHeaders().getFirst("X-Internal-Key"))) throw new AssertionError();
            e.getResponseHeaders().add("Content-Type", "application/json");
            e.sendResponseHeaders(200, 5);
            e.getResponseBody().write("false".getBytes(StandardCharsets.UTF_8));
            e.close();
        });
        server.start();
        try {
            ReflectionTestUtils.setField(filter, "identityUrl", "http://127.0.0.1:" + server.getAddress().getPort());
            var exchange = MockServerWebExchange.from(MockServerHttpRequest.get("/api/v1/users/me")
                    .header("Authorization", "Bearer " + token("PLAYER")));
            filter.filter(exchange, e -> { throw new AssertionError("must not forward"); }).block();
            assertThat(exchange.getResponse().getStatusCode().value()).isEqualTo(401);
        } finally { server.stop(0); }
    }

    @Test void loginLimiterUsesRollingWindowAndPeerAddress() {
        var limiter = new LoginRateLimitFilter(2,60);
        assertThat(limiter.retryAfter("a",1000)).isZero();
        assertThat(limiter.retryAfter("a",2000)).isZero();
        assertThat(limiter.retryAfter("a",3000)).isEqualTo(58);
        assertThat(limiter.retryAfter("b",3000)).isZero();
        assertThat(limiter.retryAfter("a",61000)).isZero();
        for (int i=0;i<3;i++) {
            var exchange = MockServerWebExchange.from(MockServerHttpRequest.post("/api/v1/auth/login")
                    .remoteAddress(new java.net.InetSocketAddress("127.0.0.1",9000+i)));
            limiter.filter(exchange, e -> Mono.empty()).block();
            if (i == 2) {
                assertThat(exchange.getResponse().getStatusCode().value()).isEqualTo(429);
                assertThat(exchange.getResponse().getHeaders().getFirst("Retry-After")).isNotBlank();
            } else assertThat(exchange.getResponse().getStatusCode()).isNull();
        }
    }

    @Test void productionRequiresSeparateKeysAndOneHttpsOrigin() {
        var env = new org.springframework.mock.env.MockEnvironment()
                .withProperty("app.jwt.secret", "a".repeat(40))
                .withProperty("app.internal-key", "a".repeat(40))
                .withProperty("FRONTEND_ORIGIN", "https://app.example.org");
        org.assertj.core.api.Assertions.assertThatThrownBy(() -> new ProductionSettings(env))
                .isInstanceOf(IllegalStateException.class);
        env.setProperty("app.internal-key", "b".repeat(40));
        new ProductionSettings(env);
        for (var invalid : java.util.List.of("http://example.org", "https://*.example.org", "https://example.org/path")) {
            env.setProperty("FRONTEND_ORIGIN", invalid);
            org.assertj.core.api.Assertions.assertThatThrownBy(() -> new ProductionSettings(env))
                    .isInstanceOf(IllegalStateException.class);
        }
    }
}
