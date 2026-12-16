package com.sportsplatform.booking.dto;

import jakarta.validation.constraints.NotNull;
import java.util.UUID;

public record CreateBookingRequest(
        @NotNull(message = "Mã khung giờ (slotId) không được để trống")
        UUID slotId,
        boolean hasMatchmaking,
        String voucherCode,
        String paymentGateway,
        @jakarta.validation.constraints.NotBlank @jakarta.validation.constraints.Size(max = 100) String contactName,
        @jakarta.validation.constraints.NotBlank @jakarta.validation.constraints.Pattern(regexp = "[+]?[0-9]{9,15}") String contactPhone,
        @jakarta.validation.constraints.Size(max = 500) String note
) {}
