package com.sportsplatform.booking.dto;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
public record BankTransferReview(@NotBlank @Pattern(regexp = "CONFIRMED|REJECTED") String status,
        @Size(max = 100) String bankTransactionRef, @Digits(integer = 10, fraction = 0) BigDecimal receivedAmount,
        @Size(max = 250) String note) {}
