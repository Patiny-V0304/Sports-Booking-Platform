package com.sportsplatform.identity;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@ActiveProfiles("prod")
@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:sessionCookie;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
    "spring.datasource.username=sa", "spring.datasource.password=",
    "spring.datasource.driver-class-name=org.h2.Driver",
    "spring.jpa.database-platform=org.hibernate.dialect.H2Dialect",
    "spring.jpa.hibernate.ddl-auto=create-drop",
    "app.internal-key=local-fixture-for-http-cookie-contract-tests",
    "app.jwt.secret=test-only-signing-material-for-local-cookie-integration-tests"
})
@AutoConfigureMockMvc
class SessionCookieTest {
    @Autowired MockMvc http;
    @Autowired ObjectMapper json;

    private MockHttpServletRequestBuilder auth(String action) {
        return post("/api/v1/auth/" + action).secure(true)
            .header("X-Internal-Key", "local-fixture-for-http-cookie-contract-tests").contentType(MediaType.APPLICATION_JSON);
    }

    private record Session(String user, String sid, Cookie cookie) {}

    private Cookie checkedCookie(MockHttpServletResponse response, String sid) throws Exception {
        var cookie = response.getCookie("sn_rt_" + sid);
        assertThat(cookie).isNotNull();
        assertThat(cookie.isHttpOnly()).isTrue();
        assertThat(cookie.getSecure()).isTrue();
        assertThat(cookie.getPath()).isEqualTo("/api/v1/auth");
        assertThat(cookie.getDomain()).isNull();
        assertThat(response.getHeader(HttpHeaders.SET_COOKIE)).containsIgnoringCase("SameSite=Strict");
        assertThat(response.getHeader(HttpHeaders.CACHE_CONTROL)).contains("no-store");
        return cookie;
    }

    private Session issued(MockHttpServletResponse response) throws Exception {
        var data = json.readTree(response.getContentAsByteArray()).required("data");
        String sid = data.required("sessionId").asText();
        var cookie = checkedCookie(response, sid);
        assertThat(cookie.getMaxAge()).isBetween(1, 7 * 24 * 3600);
        assertThat(cookie.getValue()).isNotBlank();
        assertThat(data.has("refreshToken")).isFalse();
        assertThat(response.getContentAsString().contains(cookie.getValue())).isFalse();
        return new Session(data.required("userId").asText(), sid, cookie);
    }

    private Session register(String email, String phone) throws Exception {
        return issued(http.perform(auth("register").content("""
            {"email":"%s","phone":"%s","password":"example-test-only","fullName":"Test Player","role":"PLAYER"}
            """.formatted(email, phone))).andExpect(status().isCreated()).andReturn().getResponse());
    }

    private MockHttpServletRequestBuilder refresh(Session session) {
        return auth("refresh").header("X-Refresh-Session", session.sid()).cookie(session.cookie());
    }

    private void logout(Session session, boolean all) throws Exception {
        var response = http.perform(auth("logout").header("X-User-Id", session.user())
                .header("X-Session-Id", session.sid()).param("all", Boolean.toString(all)).cookie(session.cookie()))
            .andExpect(status().isOk()).andReturn().getResponse();
        assertThat(checkedCookie(response, session.sid()).getMaxAge()).isZero();
    }

    private void expectExpired(Session session) throws Exception {
        var rejected = http.perform(refresh(session)).andExpect(status().isUnauthorized()).andReturn().getResponse();
        assertThat(checkedCookie(rejected, session.sid()).getMaxAge()).isZero();
    }

    @Test void refreshRotatesSecureCookieAndLogoutExpiresIt() throws Exception {
        var first = register("single@example.org", "0900000301");
        var next = issued(http.perform(refresh(first)).andExpect(status().isOk()).andReturn().getResponse());
        assertThat(next.sid()).isEqualTo(first.sid());
        assertThat(next.cookie().getValue().equals(first.cookie().getValue())).isFalse();
        assertThat(next.cookie().getMaxAge()).isLessThanOrEqualTo(first.cookie().getMaxAge());
        logout(next, false);
        expectExpired(next);
    }

    @Test void logoutAllInvalidatesOtherSessionAndExpiresItsCookieOnNextRefresh() throws Exception {
        var first = register("multiple@example.org", "0900000302");
        var second = issued(http.perform(auth("login").content("""
            {"phoneOrEmail":"multiple@example.org","password":"example-test-only"}
            """)).andExpect(status().isOk()).andReturn().getResponse());
        assertThat(second.user()).isEqualTo(first.user());
        assertThat(second.sid()).isNotEqualTo(first.sid());
        logout(second, true);
        expectExpired(first);
        expectExpired(second);
    }

    @Test void tabHintRestoresOnlyTheMatchingCookie() throws Exception {
        var a = register("tab-one@example.org", "0900000303");
        var b = register("tab-two@example.org", "0900000304");
        String hint = com.sportsplatform.identity.dto.AuthResponse.hintFor(java.util.UUID.fromString(a.sid()));
        http.perform(auth("refresh").header("X-Refresh-Session", hint).cookie(b.cookie()))
            .andExpect(status().isUnauthorized());
        var restored = issued(http.perform(auth("refresh").header("X-Refresh-Session", hint)
                .cookie(b.cookie(), a.cookie())).andExpect(status().isOk()).andReturn().getResponse());
        assertThat(restored.sid()).isEqualTo(a.sid());
    }

    @Test void logoutAllClearsOnlyCookiesForTheSignedInAccount() throws Exception {
        var first = register("tabs@example.org", "0900000305");
        var second = issued(http.perform(auth("login").content("""
            {"phoneOrEmail":"tabs@example.org","password":"example-test-only"}
            """)).andExpect(status().isOk()).andReturn().getResponse());
        var other = register("separate@example.org", "0900000306");
        var response = http.perform(auth("logout").param("all","true")
                .header("X-User-Id", first.user()).header("X-Session-Id",first.sid())
                .cookie(first.cookie(),other.cookie(),second.cookie()))
            .andExpect(status().isOk()).andReturn().getResponse();
        assertThat(checkedCookie(response, first.sid()).getMaxAge()).isZero();
        assertThat(checkedCookie(response, second.sid()).getMaxAge()).isZero();
        assertThat(response.getCookie(other.cookie().getName())).isNull();
        http.perform(refresh(other)).andExpect(status().isOk());
        expectExpired(second);
    }
}
