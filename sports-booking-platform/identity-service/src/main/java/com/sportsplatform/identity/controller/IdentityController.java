package com.sportsplatform.identity.controller;

import com.sportsplatform.common.dto.ApiResponse;
import com.sportsplatform.identity.dto.*;
import com.sportsplatform.identity.entity.SportProfile;
import com.sportsplatform.identity.service.IdentityService;
import com.sportsplatform.identity.service.SessionService;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.http.CacheControl;
import java.time.Duration;
import java.time.Instant;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class IdentityController {

    private final IdentityService identityService;
    private final SessionService sessions;
    @org.springframework.beans.factory.annotation.Value("${app.session.secure:false}") private boolean secure;

    private String cookie(UUID sid, String token, Duration age) {
        return ResponseCookie.from("sn_rt_" + sid,token).path("/api/v1/auth")
                .httpOnly(true).secure(secure).sameSite("Strict").maxAge(age).build().toString();
    }

    private ResponseEntity<ApiResponse<AuthResponse>> signedIn(SessionService.Issued issued, HttpStatus status, String message) {
        var age = Duration.between(Instant.now(),issued.expiry());
        return ResponseEntity.status(status).cacheControl(CacheControl.noStore())
                .header(HttpHeaders.SET_COOKIE,cookie(issued.data().sessionId(),issued.secret(),age))
                .body(ApiResponse.success(message,issued.data()));
    }

    @PostMapping("/auth/register")
    public ResponseEntity<ApiResponse<AuthResponse>> register(@Valid @RequestBody RegisterRequest request) {
        return signedIn(sessions.open(identityService.register(request)),HttpStatus.CREATED,"Đăng ký tài khoản thành công");
    }

    @PostMapping("/auth/login")
    public ResponseEntity<ApiResponse<AuthResponse>> login(@Valid @RequestBody LoginRequest request) {
        return signedIn(sessions.open(identityService.login(request)),HttpStatus.OK,"Đăng nhập thành công");
    }

    private static java.util.Set<UUID> browserSessions(jakarta.servlet.http.HttpServletRequest request) {
        var ids = new java.util.HashSet<UUID>();
        var cookies = request.getCookies();
        if (cookies != null) for (var c : cookies) {
            if (!c.getName().startsWith("sn_rt_")) continue;
            try { ids.add(UUID.fromString(c.getName().substring(6))); }
            catch (IllegalArgumentException ignored) { /* Not an application session. */ }
        }
        return ids;
    }

    @PostMapping("/auth/refresh")
    public ResponseEntity<ApiResponse<AuthResponse>> refresh(@RequestHeader("X-Refresh-Session") String selector,
            jakarta.servlet.http.HttpServletRequest request) {
        UUID sid = browserSessions(request).stream()
                .filter(id -> id.toString().equals(selector) || AuthResponse.hintFor(id).equals(selector))
                .findFirst().orElse(null);
        if (sid == null) return ResponseEntity.status(HttpStatus.UNAUTHORIZED).cacheControl(CacheControl.noStore())
                .body(ApiResponse.error(401,"Phiên đã hết hạn. Vui lòng đăng nhập lại."));
        var c = org.springframework.web.util.WebUtils.getCookie(request,"sn_rt_" + sid);
        var issued = sessions.refresh(sid,c == null ? null : c.getValue());
        if (issued == null) return ResponseEntity.status(HttpStatus.UNAUTHORIZED).cacheControl(CacheControl.noStore())
                .header(HttpHeaders.SET_COOKIE,cookie(sid,"",Duration.ZERO))
                .body(ApiResponse.error(401,"Phiên đã hết hạn. Vui lòng đăng nhập lại."));
        return signedIn(issued,HttpStatus.OK,"Đã làm mới phiên");
    }

    @PostMapping("/auth/logout")
    public ResponseEntity<ApiResponse<Void>> logout(@RequestHeader("X-User-Id") UUID userId,
            @RequestHeader("X-Session-Id") UUID sid, @RequestParam(defaultValue="false") boolean all,
            jakarta.servlet.http.HttpServletRequest request) {
        var clear = new java.util.LinkedHashSet<UUID>();
        clear.add(sid);
        if (all) {
            clear.addAll(sessions.ownedCookies(userId, browserSessions(request)));
            sessions.revokeAll(userId);
        } else sessions.revoke(sid,userId);
        var response = ResponseEntity.ok().cacheControl(CacheControl.noStore());
        clear.forEach(id -> response.header(HttpHeaders.SET_COOKIE, cookie(id,"",Duration.ZERO)));
        return response.body(ApiResponse.success("Đã đăng xuất", null));
    }

    @GetMapping("/users/me")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getMyProfile(
            @RequestHeader("X-User-Id") UUID userId) {
        return ResponseEntity.ok(ApiResponse.success("Lấy hồ sơ thành công", identityService.getMyProfile(userId)));
    }

    @PutMapping("/users/me/vietqr")
    public ResponseEntity<ApiResponse<String>> updateVietQr(
            @RequestHeader("X-User-Id") UUID userId,
            @Valid @RequestBody UpdateVietQrRequest request) {
        identityService.updateVietQr(userId, request);
        return ResponseEntity.ok(ApiResponse.success("Cập nhật mã VietQR nhận tiền thành công", null));
    }

    @PutMapping("/profiles/sports")
    public ResponseEntity<ApiResponse<SportProfile>> updateSportProfile(
            @RequestHeader("X-User-Id") UUID userId,
            @Valid @RequestBody UpdateSportProfileRequest request) {
        SportProfile updated = identityService.updateSportProfile(userId, request);
        return ResponseEntity.ok(ApiResponse.success("Cập nhật hồ sơ thể thao thành công", updated));
    }

    // Endpoint nội bộ để các Microservice khác gọi sang cộng/trừ điểm uy tín
    @PostMapping("/internal/users/{userId}/reliability")
    public ResponseEntity<ApiResponse<Void>> adjustReliability(
            @PathVariable UUID userId,
            @RequestParam int delta,
            @RequestParam String reason,
            @RequestParam(required = false) UUID bookingId) {
        identityService.adjustReliabilityScore(userId, delta, reason, bookingId);
        return ResponseEntity.ok(ApiResponse.success("Đã cập nhật điểm uy tín", null));
    }

    @PostMapping("/internal/users/cards")
    public java.util.List<com.sportsplatform.common.dto.PlayerCard> cards(@RequestBody java.util.List<UUID> ids,
            @RequestParam com.sportsplatform.common.enums.SportTypeEnum sportType) {
        return identityService.cards(ids, sportType);
    }

    @GetMapping("/admin/users")
    public ApiResponse<Map<String, Object>> accounts(@RequestHeader("X-User-Role") String role,
            @RequestParam(defaultValue = "") String q, @RequestParam(defaultValue = "0") int page) {
        return ApiResponse.success("Danh sách tài khoản", identityService.accounts(role, q, page));
    }

    @PutMapping("/admin/users/{id}/status")
    public ApiResponse<IdentityService.Account> setStatus(@RequestHeader("X-User-Role") String role,
            @RequestHeader("X-User-Id") UUID actor, @PathVariable UUID id, @RequestParam String status) {
        return ApiResponse.success("Đã cập nhật tài khoản", identityService.setStatus(role, actor, id, status));
    }

    @GetMapping("/internal/users/{id}/session")
    public boolean validSession(@PathVariable UUID id, @RequestParam int version,
            @RequestParam String role, @RequestParam UUID sid) {
        return sessions.active(sid,id,version) && identityService.validSession(id, version, role);
    }
}
