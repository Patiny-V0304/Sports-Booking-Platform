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
@SpringBootTest(properties = {"spring.datasource.url=jdbc:h2:mem:identity;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
    "spring.datasource.driver-class-name=org.h2.Driver", "spring.jpa.database-platform=org.hibernate.dialect.H2Dialect",
    "spring.jpa.hibernate.ddl-auto=create-drop", "spring.jpa.show-sql=false"})
@AutoConfigureMockMvc
class IdentityContextTest {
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
}
