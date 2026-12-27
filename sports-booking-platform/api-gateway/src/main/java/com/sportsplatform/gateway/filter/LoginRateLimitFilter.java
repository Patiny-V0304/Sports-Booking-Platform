package com.sportsplatform.gateway.filter;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.http.*;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.util.*;

@Component
public class LoginRateLimitFilter implements GlobalFilter, Ordered {
    private final Map<String, Deque<Long>> attempts = new HashMap<>();
    private final int limit;
    private final long windowMs;
    private final Clock clock = Clock.systemUTC();
    private long nextPurge;

    public LoginRateLimitFilter(@Value("${app.login.max-attempts:10}") int limit,
                                @Value("${app.login.window-seconds:60}") int seconds) {
        if (limit < 1 || seconds < 1) throw new IllegalArgumentException("Invalid login limit");
        this.limit = limit;
        windowMs = seconds * 1000L;
    }

    synchronized long retryAfter(String key, long now) {
        if (now >= nextPurge) {
            attempts.values().removeIf(q -> q.isEmpty() || q.peekLast() <= now - windowMs);
            nextPurge = now + Math.min(10000L,windowMs);
        }
        if (attempts.size() >= 50000 && !attempts.containsKey(key)) return 10;
        var times = attempts.computeIfAbsent(key, k -> new ArrayDeque<>());
        while (!times.isEmpty() && times.peekFirst() <= now - windowMs) times.removeFirst();
        if (times.size() >= limit) return (times.peekFirst() + windowMs - now + 999) / 1000;
        times.addLast(now);
        return 0;
    }

    @Override public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        var request = exchange.getRequest();
        if (request.getMethod() != HttpMethod.POST || !"/api/v1/auth/login".equals(request.getURI().getPath())) {
            return chain.filter(exchange);
        }
        var address = request.getRemoteAddress();
        String key = address == null ? "unknown" : address.getHostString();
        long seconds = retryAfter(key,clock.millis());
        if (seconds == 0) return chain.filter(exchange);
        var response = exchange.getResponse();
        response.setStatusCode(HttpStatus.TOO_MANY_REQUESTS);
        response.getHeaders().set(HttpHeaders.RETRY_AFTER,Long.toString(seconds));
        response.getHeaders().setContentType(MediaType.APPLICATION_JSON);
        String body = "{\"status\":429,\"message\":\"Đăng nhập quá nhiều lần. Thử lại sau " + seconds + " giây.\"}";
        return response.writeWith(Mono.just(response.bufferFactory().wrap(body.getBytes(StandardCharsets.UTF_8))));
    }
    @Override public int getOrder() { return -2; }
}
