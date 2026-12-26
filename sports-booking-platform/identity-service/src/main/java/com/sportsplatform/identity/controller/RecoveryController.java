package com.sportsplatform.identity.controller;

import com.sportsplatform.common.dto.ApiResponse;
import com.sportsplatform.identity.service.PasswordRecovery;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/auth")
@lombok.RequiredArgsConstructor
public class RecoveryController {
    private final PasswordRecovery recovery;

    public record Forgot(@NotBlank @Email @Size(max = 254) String email) {}
    public record Reset(@NotBlank @Email @Size(max = 254) String email, @NotBlank @Pattern(regexp = "[0-9]{6}") String code,
                        @NotBlank @Size(min = 8, max = 72) String password) {}

    @PostMapping("/forgot-password")
    public ApiResponse<Void> forgot(@Valid @RequestBody Forgot form) {
        recovery.request(form.email());
        return ApiResponse.success("Nếu email hợp lệ, mã xác thực sẽ được gửi đến hộp thư.", null);
    }

    @PostMapping("/reset-password")
    public ApiResponse<Void> reset(@Valid @RequestBody Reset form) {
        if (!recovery.reset(form.email(), form.code(), form.password()))
            throw new IllegalArgumentException("Mã không hợp lệ hoặc đã hết hạn");
        return ApiResponse.success("Đã đặt lại mật khẩu", null);
    }
}
