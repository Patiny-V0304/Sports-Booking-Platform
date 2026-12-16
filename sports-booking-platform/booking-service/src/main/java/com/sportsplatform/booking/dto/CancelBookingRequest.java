package com.sportsplatform.booking.dto;

import jakarta.validation.constraints.NotBlank;

public record CancelBookingRequest(
        @NotBlank(message = "Lý do hủy không được để trống")
        @jakarta.validation.constraints.Pattern(regexp = "USER_CANCEL|OWNER_CANCEL|WEATHER_CANCEL")
        String cancelReason
) {}
