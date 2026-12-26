package com.sportsplatform.facility.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;

public record RegisterFacilityRequest(
        @NotBlank(message = "Tên cụm sân không được để trống")
        @jakarta.validation.constraints.Size(max=150) String name,
        @NotBlank(message = "Địa chỉ không được để trống")
        String address,
        @NotNull(message = "Vĩ độ (latitude) không được để trống")
        @jakarta.validation.constraints.DecimalMin("-90") @jakarta.validation.constraints.DecimalMax("90") BigDecimal latitude,
        @NotNull(message = "Kinh độ (longitude) không được để trống")
        @jakarta.validation.constraints.DecimalMin("-180") @jakarta.validation.constraints.DecimalMax("180") BigDecimal longitude,
        @NotBlank(message = "URL giấy phép kinh doanh không được để trống")
        String businessLicenseUrl,
        boolean isOutdoor
) {}
