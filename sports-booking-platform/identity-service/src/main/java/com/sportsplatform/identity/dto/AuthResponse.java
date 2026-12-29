package com.sportsplatform.identity.dto;

import com.sportsplatform.common.enums.RoleEnum;
import java.util.UUID;

public record AuthResponse(
        String accessToken,
        UUID userId,
        String fullName,
        RoleEnum role,
        Integer reliabilityScore,
        UUID sessionId
) {
    // Public selector for reloading a tab. It cannot authenticate without its HttpOnly cookie.
    public String getTabHint() { return hintFor(sessionId); }

    public static String hintFor(UUID sid) {
        try {
            byte[] digest = java.security.MessageDigest.getInstance("SHA-256")
                    .digest(sid.toString().getBytes(java.nio.charset.StandardCharsets.US_ASCII));
            return "tab-" + java.util.HexFormat.of().formatHex(digest, 0, 16);
        } catch (java.security.NoSuchAlgorithmException impossible) {
            throw new IllegalStateException(impossible);
        }
    }
}