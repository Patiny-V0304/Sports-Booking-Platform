package com.sportsplatform.facility.dto;

import com.sportsplatform.common.enums.SportTypeEnum;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

public record CreateCourtWithSlotsRequest(
        @jakarta.validation.constraints.Size(max=50) @NotBlank(message = "Tên sân con không được để trống")
        String courtName,
        @NotNull(message = "Môn thể thao không được để trống")
        SportTypeEnum sportType,
        @jakarta.validation.constraints.Size(max=1500) @NotEmpty(message = "Danh sách khung giờ không được để trống")
        List<@NotNull @jakarta.validation.Valid SlotItem> slots
) {
    public record SlotItem(
            @NotNull @jakarta.validation.constraints.FutureOrPresent LocalDate playDate,
            @NotNull LocalTime startTime,
            @NotNull LocalTime endTime,
            @NotNull @jakarta.validation.constraints.DecimalMin("40000") @jakarta.validation.constraints.Digits(integer=10, fraction=0) BigDecimal price
    ) {}
}
