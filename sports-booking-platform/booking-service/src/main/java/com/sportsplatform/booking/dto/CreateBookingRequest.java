package com.sportsplatform.booking.dto;

import jakarta.validation.constraints.NotNull;
import java.util.UUID;

public record CreateBookingRequest(
        @NotNull(message = "Mã khung giờ (slotId) không được để trống")
        UUID slotId,
        boolean hasMatchmaking,
        String voucherCode,
        @jakarta.validation.constraints.NotBlank @jakarta.validation.constraints.Size(max = 100) String contactName,
        @jakarta.validation.constraints.NotBlank @jakarta.validation.constraints.Pattern(regexp = "[+]?[0-9]{9,15}") String contactPhone,
        @jakarta.validation.constraints.Size(max = 500) String note,
        @jakarta.validation.constraints.Positive java.math.BigDecimal expectedTotal
) {
    public CreateBookingRequest(UUID slotId, boolean hasMatchmaking, String voucherCode, String contactName,
                                String contactPhone, String note) {
        this(slotId, hasMatchmaking, voucherCode, contactName, contactPhone, note, null);
    }
}
