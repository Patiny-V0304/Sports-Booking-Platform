package com.sportsplatform.gateway.filter;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.http.*;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;
import java.nio.charset.StandardCharsets;
import java.util.Set;
import java.util.UUID;

@Component
public class JwtAuthenticationFilter implements GlobalFilter, Ordered {
    @Value("${app.jwt.secret}") private String jwtSecret;
    @Value("${app.internal-key:local-development-internal-key-change-me}") private String internalKey;

    @Value("${services.identity-url:http://localhost:8081}") private String identityUrl;
    private final org.springframework.web.reactive.function.client.WebClient identity =
            org.springframework.web.reactive.function.client.WebClient.create();

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        exchange.getResponse().getHeaders().setCacheControl("no-store");
        exchange.getResponse().getHeaders().set("X-Content-Type-Options", "nosniff");
        exchange.getResponse().getHeaders().set("Referrer-Policy", "no-referrer");
        String path = exchange.getRequest().getURI().getPath();
        HttpMethod method = exchange.getRequest().getMethod();
        if (path.startsWith("/api/v1/internal/")) {
            return error(exchange, HttpStatus.FORBIDDEN, "Không cho phép truy cập API nội bộ");
        }
        if (isPublic(path, method)) return forward(exchange, chain, null, null, null);
        String auth = exchange.getRequest().getHeaders().getFirst(HttpHeaders.AUTHORIZATION);
        if (auth == null || !auth.startsWith("Bearer ")) {
            return error(exchange, HttpStatus.UNAUTHORIZED, "Vui lòng đăng nhập để tiếp tục");
        }
        Claims claims;
        try {
            claims = Jwts.parser().verifyWith(Keys.hmacShaKeyFor(jwtSecret.getBytes(StandardCharsets.UTF_8)))
                    .build().parseSignedClaims(auth.substring(7)).getPayload();
            UUID.fromString(claims.getSubject());
            UUID.fromString(claims.get("sid",String.class));
            if (!Set.of("PLAYER", "FACILITY_MANAGER", "ADMIN").contains(claims.get("role", String.class))) {
                throw new IllegalArgumentException("Invalid role");
            }
        } catch (Exception ex) {
            return error(exchange, HttpStatus.UNAUTHORIZED, "Phiên đăng nhập không hợp lệ hoặc đã hết hạn");
        }
        String role = claims.get("role", String.class);
        if (path.startsWith("/api/v1/admin/") && !"ADMIN".equals(role)) {
            return error(exchange, HttpStatus.FORBIDDEN, "Chức năng chỉ dành cho quản trị viên");
        }
        boolean managerRoute = path.equals("/api/v1/facilities/register")
                || path.equals("/api/v1/facilities/mine")
                || (HttpMethod.PUT.equals(method) && path.startsWith("/api/v1/facilities/"))
                || path.matches("/api/v1/facilities/[^/]+/courts(/.*)?")
                || path.startsWith("/api/v1/vouchers/")
                || path.equals("/api/v1/vouchers") || path.equals("/api/v1/bookings/owner-revenue")
                || path.equals("/api/v1/bookings/owner")
                || path.equals("/api/v1/bookings/verify-qr") || path.equals("/api/v1/bookings/check-in-preview")
                || path.startsWith("/api/v1/owner-wallet")
                || path.matches("/api/v1/bookings/[^/]+/(confirm|complete|no-show)");
        if (managerRoute && !Set.of("FACILITY_MANAGER", "ADMIN").contains(role)) {
            return error(exchange, HttpStatus.FORBIDDEN, "Chức năng chỉ dành cho chủ sân");
        }
        int version = claims.get("version") instanceof Integer v ? v : 0;
        return identity.get().uri(identityUrl + "/api/v1/internal/users/{id}/session?version={v}&role={role}&sid={sid}",
                        claims.getSubject(), version, role, claims.get("sid",String.class))
                .header("X-Internal-Key", internalKey).retrieve().bodyToMono(Boolean.class)
                .timeout(java.time.Duration.ofSeconds(4))
                .map(valid -> valid ? HttpStatus.OK : HttpStatus.UNAUTHORIZED)
                .defaultIfEmpty(HttpStatus.SERVICE_UNAVAILABLE)
                .onErrorReturn(HttpStatus.SERVICE_UNAVAILABLE)
                .flatMap(status -> switch (status) {
                    case OK -> forward(exchange, chain, claims.getSubject(), role, claims.get("sid",String.class));
                    case UNAUTHORIZED -> error(exchange, status, "Phiên đã hết hiệu lực. Vui lòng đăng nhập lại.");
                    default -> error(exchange, status, "Tạm thời không thể xác minh phiên đăng nhập");
                });
    }

    private boolean isPublic(String path, HttpMethod method) {
        if (HttpMethod.OPTIONS.equals(method)) return true;
        if (HttpMethod.POST.equals(method)) return Set.of("/api/v1/auth/login", "/api/v1/auth/register", "/api/v1/auth/refresh",
                "/api/v1/auth/forgot-password", "/api/v1/auth/reset-password").contains(path);
        return HttpMethod.GET.equals(method) && (path.equals("/api/v1/payments/config") || path.equals("/api/v1/facilities/nearby")
                || path.matches("/api/v1/facilities/[0-9a-fA-F-]{36}(/slots|/reviews)?")
                || path.equals("/api/v1/lobbies"));
    }

    private Mono<Void> forward(ServerWebExchange exchange, GatewayFilterChain chain, String userId, String role, String sid) {
        var request = exchange.getRequest().mutate().headers(headers -> {
            headers.remove("X-Session-Id");
            if (sid != null) headers.set("X-Session-Id",sid);
            headers.remove("X-User-Id");
            headers.remove("X-User-Role");
            headers.set("X-Internal-Key", internalKey);
            if (userId != null) { headers.set("X-User-Id", userId); headers.set("X-User-Role", role); }
        }).build();
        return chain.filter(exchange.mutate().request(request).build());
    }

    private Mono<Void> error(ServerWebExchange exchange, HttpStatus status, String message) {
        var response = exchange.getResponse();
        response.setStatusCode(status);
        response.getHeaders().setContentType(MediaType.APPLICATION_JSON);
        byte[] body = ("{\"status\":" + status.value() + ",\"message\":\"" + message + "\"}")
                .getBytes(StandardCharsets.UTF_8);
        return response.writeWith(Mono.just(response.bufferFactory().wrap(body)));
    }
    @Override public int getOrder() { return -1; }
}
