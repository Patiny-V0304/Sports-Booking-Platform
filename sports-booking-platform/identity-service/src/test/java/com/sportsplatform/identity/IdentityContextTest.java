package com.sportsplatform.identity;
import com.sportsplatform.identity.repository.*;
import com.sportsplatform.identity.entity.*;
import com.sportsplatform.common.enums.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.http.MediaType;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
@SpringBootTest(properties = {"app.reset-from=test@example.com", "spring.datasource.url=jdbc:h2:mem:identity;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
    "spring.datasource.driver-class-name=org.h2.Driver", "spring.jpa.database-platform=org.hibernate.dialect.H2Dialect",
    "spring.jpa.hibernate.ddl-auto=create-drop", "spring.jpa.show-sql=false"})
@AutoConfigureMockMvc
class IdentityContextTest {
    @org.springframework.test.context.bean.override.mockito.MockitoBean
    org.springframework.mail.javamail.JavaMailSender mail;
    @Autowired com.sportsplatform.identity.service.PasswordRecovery recovery;
    @Autowired MockMvc http;
    @Autowired UserRepository users;
    @Autowired SportProfileRepository sports;
    @Test void existingMixedCaseEmailCanStillBeUsedToLogIn() {
        users.save(User.builder().phone("0907654321").email("Legacy@Example.com").fullName("Legacy")
            .role(RoleEnum.PLAYER).passwordHash("hash").status("ACTIVE").build());
        org.assertj.core.api.Assertions.assertThat(users.findByPhoneOrEmail("legacy@example.com", "legacy@example.com")).isPresent();
    }
    @Test void sportProfilesNeverExposePasswordOrUserEntity() throws Exception {
        User user = users.save(User.builder().phone("0901234567").email("player@test.com").fullName("Test")
            .role(RoleEnum.PLAYER).passwordHash("private-hash").status("ACTIVE").build());
        sports.save(SportProfile.builder().user(user).sportType(SportTypeEnum.BADMINTON).skillLevel(SkillLevelEnum.NEWBIE).build());
        http.perform(get("/api/v1/users/me").header("X-User-Id", user.getId())
            .header("X-Internal-Key", "local-development-internal-key-change-me"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.sportProfiles[0].user").doesNotExist())
            .andExpect(jsonPath("$.data.passwordHash").doesNotExist());
    }

    @Test void recoveryIsSingleUseAndRateLimited() {
        var u = users.save(User.builder().phone("0900000101").email("otp@example.org").fullName("Test")
                .role(RoleEnum.PLAYER).passwordHash("old").build());
        recovery.request(u.getEmail());
        recovery.request(u.getEmail());
        var sent = org.mockito.ArgumentCaptor.forClass(org.springframework.mail.SimpleMailMessage.class);
        org.mockito.Mockito.verify(mail, org.mockito.Mockito.timeout(4000).times(1)).send(sent.capture());
        var code = sent.getValue().getText().replaceAll("[^0-9]", "").substring(0, 6);
        org.assertj.core.api.Assertions.assertThat(recovery.reset(u.getEmail(), code, "next-password")).isTrue();
        org.assertj.core.api.Assertions.assertThat(recovery.reset(u.getEmail(), code, "reuse-password")).isFalse();
        var updated = users.findById(u.getId()).orElseThrow();
        org.assertj.core.api.Assertions.assertThat(updated.getSessionVersion()).isOne();
        org.assertj.core.api.Assertions.assertThat(updated.getResetCodeHash()).isNull();
    }

    @Test void failedAttemptsPersistAndExpiredCodesAreRejected() {
        var u = users.save(User.builder().phone("0900000102").email("limit@example.org").fullName("Test")
                .role(RoleEnum.PLAYER).passwordHash("old").build());
        recovery.request(u.getEmail());
        for (int i=0; i<5; i++) org.assertj.core.api.Assertions.assertThat(
                recovery.reset(u.getEmail(), "invalid", "another-password")).isFalse();
        u = users.findById(u.getId()).orElseThrow();
        org.assertj.core.api.Assertions.assertThat(u.getResetCodeHash()).isNull();
        u.setResetCodeHash("expired");
        u.setResetRequestedAt(java.time.Instant.now().minusSeconds(301));
        users.save(u);
        org.assertj.core.api.Assertions.assertThat(recovery.reset(u.getEmail(), "123456", "another-password")).isFalse();
        org.assertj.core.api.Assertions.assertThat(users.findById(u.getId()).orElseThrow().getResetCodeHash()).isNull();
    }

    @Test void adminSearchAndVietQrDoNotLeakPrivateFieldsToTheRoster() throws Exception {
        var user = users.save(User.builder().phone("0900000199").email("roster@example.org").fullName("Thanh Vy")
                .role(RoleEnum.PLAYER).passwordHash("old").build());
        var key = "local-development-internal-key-change-me";
        http.perform(put("/api/v1/users/me/vietqr").header("X-Internal-Key", key).header("X-User-Id", user.getId())
                .contentType(MediaType.APPLICATION_JSON).content("""
                        {"bankName":"Bank","bankAccountNo":"123456","vietqrImageUrl":"https://example.org/pay"}
                        """)).andExpect(status().isOk());
        http.perform(get("/api/v1/users/me").header("X-Internal-Key", key).header("X-User-Id", user.getId()))
                .andExpect(jsonPath("$.data.vietqrImageUrl").value("https://example.org/pay"));
        for (var q : java.util.List.of("THANH VY", "0900000199", "roster@example.org")) {
            http.perform(get("/api/v1/admin/users").header("X-Internal-Key", key)
                    .header("X-User-Role","ADMIN").param("q", q))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.total").value(1))
                .andExpect(jsonPath("$.data.items[0].bankAccountNo").doesNotExist())
                .andExpect(jsonPath("$.data.items[0].passwordHash").doesNotExist());
        }
        http.perform(post("/api/v1/internal/users/cards").header("X-Internal-Key",key)
                .param("sportType","BADMINTON").contentType(MediaType.APPLICATION_JSON)
                .content("[\""+user.getId()+"\"]"))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].fullName").value("Thanh Vy"))
            .andExpect(jsonPath("$[0].vietqrImageUrl").doesNotExist()).andExpect(jsonPath("$[0].phone").doesNotExist());
    }

    @Autowired com.sportsplatform.identity.service.SessionService sessions;
    @Autowired com.sportsplatform.identity.repository.LoginSessionRepository sessionRepo;

    @Test void refreshRotatesAndReplayRevokesOnlyItsSession() {
        var u = users.save(User.builder().phone("0900000201").email("rotation@example.org").fullName("Test")
                .role(RoleEnum.PLAYER).passwordHash("old").build());
        var first = sessions.open(u);
        var other = sessions.open(u);
        var sid = first.data().sessionId();
        org.assertj.core.api.Assertions.assertThat(sessionRepo.findById(sid).orElseThrow().getRefreshHash())
                .isNotEqualTo(first.secret());
        var second = sessions.refresh(sid,first.secret());
        org.assertj.core.api.Assertions.assertThat(second.secret()).isNotEqualTo(first.secret());
        org.assertj.core.api.Assertions.assertThat(sessions.refresh(sid, first.secret())).isNull();
        org.assertj.core.api.Assertions.assertThat(sessions.refresh(sid,second.secret())).isNull();
        org.assertj.core.api.Assertions.assertThat(sessions.active(sid,u.getId(),0)).isFalse();
        org.assertj.core.api.Assertions.assertThat(sessions.active(other.data().sessionId(),u.getId(),0)).isTrue();
        sessions.revoke(other.data().sessionId(),u.getId());
        org.assertj.core.api.Assertions.assertThat(sessions.refresh(other.data().sessionId(),other.secret())).isNull();
    }

    @Test void logoutAllInvalidatesRefreshAndAccess() {
        var u = users.save(User.builder().phone("0900000202").email("logout@example.org").fullName("Test")
                .role(RoleEnum.PLAYER).passwordHash("old").build());
        var issued = sessions.open(u);
        sessions.revokeAll(u.getId());
        org.assertj.core.api.Assertions.assertThat(sessions.refresh(issued.data().sessionId(),issued.secret())).isNull();
        org.assertj.core.api.Assertions.assertThat(users.findById(u.getId()).orElseThrow().getSessionVersion()).isOne();
    }
}
