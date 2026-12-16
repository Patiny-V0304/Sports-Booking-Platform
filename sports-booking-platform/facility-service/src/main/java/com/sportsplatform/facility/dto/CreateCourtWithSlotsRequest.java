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
        @NotBlank(message = "Tên sân con không được để trống")
        String courtName,
        @NotNull(message = "Môn thể thao không được để trống")
        SportTypeEnum sportType,
        @NotEmpty(message = "Danh sách khung giờ không được để trống")
        List<@NotNull @jakarta.validation.Valid SlotItem> slots
) {
    public record SlotItem(
            @NotNull @jakarta.validation.constraints.FutureOrPresent LocalDate playDate,
            @NotNull LocalTime startTime,
            @NotNull LocalTime endTime,
            @NotNull @jakarta.validation.constraints.Positive BigDecimal price
    ) {}
}
