package com.sportsplatform.common.security;

import java.util.UUID;

public final class AccessPolicy {
    private AccessPolicy() {}

    public static void requireOwner(UUID actorId, UUID ownerId) {
        if (actorId == null || !actorId.equals(ownerId)) {
            throw new AccessDeniedException("Bạn không có quyền thực hiện thao tác này");
        }
    }

    public static void requireManager(String role) {
        if (!"FACILITY_MANAGER".equals(role) && !"ADMIN".equals(role)) {
            throw new AccessDeniedException("Chức năng này chỉ dành cho chủ sân hoặc quản trị viên");
        }
    }
}
