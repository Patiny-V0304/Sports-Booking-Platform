package com.sportsplatform.identity.dto;

import jakarta.validation.constraints.NotBlank;

public record UpdateVietQrRequest(
        @NotBlank(message = "Tên ngân hàng không được để trống")
        @jakarta.validation.constraints.Size(max = 50) String bankName,

        @NotBlank(message = "Số tài khoản không được để trống")
        @jakarta.validation.constraints.Pattern(regexp = "[0-9]{5,30}", message = "Số tài khoản gồm 5–30 chữ số") String bankAccountNo,

        @NotBlank(message = "URL ảnh mã VietQR không được để trống")
        @org.hibernate.validator.constraints.URL(protocol = "https") @jakarta.validation.constraints.Size(max = 500) String vietqrImageUrl
) {}