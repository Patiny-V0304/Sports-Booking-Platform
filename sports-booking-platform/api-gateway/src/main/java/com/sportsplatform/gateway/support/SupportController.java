package com.sportsplatform.gateway.support;

import com.sportsplatform.common.dto.ApiResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import reactor.core.publisher.Mono;

import java.util.HashMap;
import java.util.Map;

// Local WebFlux endpoint. Only public topic codes and search filters leave this controller.
@RestController
@RequestMapping("/api/v1/support")
@CrossOrigin(originPatterns = {"${app.support.origin}", "${app.support.alternate-origin}"})
public class SupportController {
    private final SupportAi ai;
    private final Map<String, Integer> counts = new HashMap<>();
    private long minute;
    private int total;

    public SupportController(SupportAi ai) {
        this.ai = ai;
    }

    public record Question(@NotBlank @Size(max = 500) String message, SupportAi.Topic previousTopic) {}

    @PostMapping("/chat")
    public Mono<ApiResponse<SupportAi.Intent>> chat(@Valid @RequestBody Question question, ServerHttpRequest request) {
        if (!ai.enabled()) return Mono.just(ApiResponse.success("Hướng dẫn có sẵn", null));
        var address = request.getRemoteAddress();
        if (!allow(address == null ? "unknown" : address.getHostString(), System.currentTimeMillis() / 60000)) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS);
        }
        return ai.interpret(question)
                .map(intent -> ApiResponse.success("Đã hiểu câu hỏi", intent))
                .defaultIfEmpty(ApiResponse.success("Hướng dẫn có sẵn", null));
    }

    // Bound both model spend and map size. Never trust a client-supplied forwarding header.
    synchronized boolean allow(String ip, long currentMinute) {
        if (minute != currentMinute) {
            minute = currentMinute;
            total = 0;
            counts.clear();
        }
        if (total >= 60 || counts.getOrDefault(ip, 0) >= 10) return false;
        counts.merge(ip, 1, Integer::sum);
        total++;
        return true;
    }
}
