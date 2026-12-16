package com.sportsplatform.booking.dto;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.util.UUID;
public record WithdrawalRequest(@NotNull UUID requestId,
        @NotNull @DecimalMin("1000") @Digits(integer = 10, fraction = 0) BigDecimal amount,
        @NotBlank @Size(max = 100) String bankName, @NotBlank @Pattern(regexp = "[0-9]{6,30}") String accountNumber,
        @NotBlank @Size(max = 100) String accountName) {}
