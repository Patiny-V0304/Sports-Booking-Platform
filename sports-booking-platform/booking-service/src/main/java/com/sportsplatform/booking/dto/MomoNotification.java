package com.sportsplatform.booking.dto;
import jakarta.validation.constraints.*;
public record MomoNotification(
        @NotBlank String partnerCode, @NotBlank String orderId, @NotBlank String requestId,
        @NotNull @Positive Long amount, @NotNull Long transId, @NotNull Integer resultCode,
        @NotBlank String orderInfo, @NotBlank String orderType, @NotNull String extraData,
        @NotNull String message, @NotBlank String payType, @NotNull Long responseTime, @NotBlank String signature) {}
