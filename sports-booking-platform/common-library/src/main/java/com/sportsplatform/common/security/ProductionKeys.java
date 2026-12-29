package com.sportsplatform.common.security;

/** Shared startup checks for the two services that issue or verify access tokens. */
public final class ProductionKeys {
    private ProductionKeys() {}

    public static void validate(String signing, String internal) {
        if (invalid(signing) || invalid(internal) || signing.equals(internal)) {
            throw new IllegalStateException("Configure distinct production JWT_SECRET and INTERNAL_API_KEY (32+ characters each)");
        }
    }

    private static boolean invalid(String key) {
        return key == null || key.strip().length() < 32 || key.startsWith("local-development-")
            || key.contains("change-me") || key.contains("$" + "{");
    }
}
