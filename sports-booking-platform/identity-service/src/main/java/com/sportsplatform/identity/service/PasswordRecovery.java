package com.sportsplatform.identity.service;

import com.sportsplatform.identity.repository.UserRepository;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.scheduling.annotation.Async;
import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionalEventListener;

import java.security.SecureRandom;
import java.time.Instant;

@Service
@EnableAsync
@lombok.RequiredArgsConstructor
public class PasswordRecovery {
    private final UserRepository users;
    private final PasswordEncoder passwords;
    private final ObjectProvider<JavaMailSender> mail;
    private final ApplicationEventPublisher events;
    private final SecureRandom random = new SecureRandom();

    @Value("${app.reset-from:${spring.mail.username:}}")
    private String sender;

    @Transactional
    public void request(String email) {
        if (mail.getIfAvailable() == null || sender == null || sender.isBlank())
            throw new IllegalStateException("Chưa cấu hình dịch vụ gửi email. Vui lòng liên hệ quản trị viên.");
        var user = users.findLockedByEmailIgnoreCase(email.trim()).orElse(null);
        if (user == null || !"ACTIVE".equals(user.getStatus())) return;
        Instant now = Instant.now();
        if (user.getResetRequestedAt() != null && now.isBefore(user.getResetRequestedAt().plusSeconds(60))) return;
        String code = String.format(java.util.Locale.ROOT, "%06d", random.nextInt(1_000_000));
        user.setResetRequestedAt(now);
        user.setResetCodeHash(passwords.encode(code));
        user.setResetAttempts(0);
        events.publishEvent(new ResetMail(user.getEmail(), code));
    }

    public record ResetMail(String email, String code) {
        @Override public String toString() { return "ResetMail[redacted]"; }
    }

    @Async
    @TransactionalEventListener
    public void send(ResetMail mailEvent) {
        var message = new SimpleMailMessage();
        message.setFrom(sender);
        message.setTo(mailEvent.email());
        message.setSubject("Đặt lại mật khẩu Sân Nhà");
        message.setText("Mã đặt lại mật khẩu của bạn là " + mailEvent.code()
                + ". Mã có hiệu lực 5 phút. Không chia sẻ mã này với người khác.");
        try {
            mail.getObject().send(message);
        } catch (org.springframework.mail.MailException ex) {
            org.slf4j.LoggerFactory.getLogger(getClass()).warn("Không gửi được email khôi phục tài khoản ({})", ex.getClass().getSimpleName());
        }
    }

    // Return a result so failed attempts commit before the controller reports the error.
    @Transactional
    public boolean reset(String email, String code, String password) {
        if (password.getBytes(java.nio.charset.StandardCharsets.UTF_8).length > 72)
            throw new IllegalArgumentException("Mật khẩu tối đa 72 byte UTF-8");
        var user = users.findLockedByEmailIgnoreCase(email.trim()).orElse(null);
        if (user == null || !"ACTIVE".equals(user.getStatus()) || user.getResetCodeHash() == null) return false;
        if (!Instant.now().isBefore(user.getResetRequestedAt().plusSeconds(300))) {
            user.invalidateReset();
            return false;
        }
        if (!passwords.matches(code, user.getResetCodeHash())) {
            user.setResetAttempts(user.getResetAttempts() + 1);
            if (user.getResetAttempts() >= 5) user.invalidateReset();
            return false;
        }
        user.setPasswordHash(passwords.encode(password));
        user.setSessionVersion(user.getSessionVersion() + 1);
        user.invalidateReset();
        return true;
    }
}
