package com.sportsplatform.identity;
import com.sportsplatform.identity.service.IdentityService;
import com.sportsplatform.identity.dto.*;
import com.sportsplatform.identity.entity.User;
import com.sportsplatform.identity.repository.*;
import com.sportsplatform.identity.security.JwtUtil;
import com.sportsplatform.common.enums.RoleEnum;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;
import java.util.*;
import static org.mockito.Mockito.*;
import static org.assertj.core.api.Assertions.*;
@ExtendWith(MockitoExtension.class)
class IdentityServiceTest {
    @Mock UserRepository users;
    @Mock SportProfileRepository sports;
    @Mock ReliabilityLogRepository logs;
    @Mock PasswordEncoder passwords;
    @Mock JwtUtil jwt;
    @InjectMocks IdentityService service;
    @Test void registrationRejectsAdmin() {
        assertThatThrownBy(() -> service.register(new RegisterRequest("0901234567", "a@test.com", "password123", "Admin", RoleEnum.ADMIN)))
            .isInstanceOf(IllegalArgumentException.class);
        verifyNoInteractions(users, passwords, jwt);
    }
    @Test void registrationNormalizesEmailAndChecksCaseInsensitiveDuplicates() {
        when(users.existsByEmailIgnoreCase("A@Test.com")).thenReturn(true);
        assertThatThrownBy(() -> service.register(new RegisterRequest("0901234567", " A@Test.com ", "password123", "Player", RoleEnum.PLAYER)))
            .isInstanceOf(IllegalArgumentException.class);
        verify(users, never()).save(any());
    }
    @Test void cannotLogInWithBannedAccount() {
        User user = User.builder().status("BANNED").passwordHash("hash").build();
        when(users.findByPhoneOrEmail("a@test.com", "a@test.com")).thenReturn(Optional.of(user));
        when(passwords.matches("password123", "hash")).thenReturn(true);
        assertThatThrownBy(() -> service.login(new LoginRequest("a@test.com", "password123"))).isInstanceOf(IllegalStateException.class);
        verifyNoInteractions(jwt);
    }
    @Test void reliabilityRetriesDoNotApplySamePenaltyTwice() {
        UUID id = UUID.randomUUID(), booking = UUID.randomUUID();
        User user = User.builder().id(id).reliabilityScore(80).build();
        when(users.findLockedById(id)).thenReturn(Optional.of(user));
        when(logs.existsByUserIdAndReasonAndReferenceBookingId(id, "NO_SHOW", booking)).thenReturn(true);
        service.adjustReliabilityScore(id, -20, "NO_SHOW", booking);
        assertThat(user.getReliabilityScore()).isEqualTo(80);
        verify(users, never()).save(any()); verify(logs, never()).save(any());
    }

    @Test void banRevokesExistingSessionsEvenAfterReactivation() {
        var actor = UUID.randomUUID();
        var id = UUID.randomUUID();
        var player = User.builder().id(id).role(RoleEnum.PLAYER).build();
        when(users.findById(id)).thenReturn(Optional.of(player));
        when(users.findLockedById(id)).thenReturn(Optional.of(player));
        assertThat(service.validSession(id, 0, "PLAYER")).isTrue();
        assertThatThrownBy(() -> service.setStatus("PLAYER", actor, id, "BANNED"))
                .isInstanceOf(com.sportsplatform.common.security.AccessDeniedException.class);
        service.setStatus("ADMIN", actor, id, "BANNED");
        assertThat(service.validSession(id, 1, "PLAYER")).isFalse();
        service.setStatus("ADMIN", actor, id, "ACTIVE");
        assertThat(service.validSession(id, 0, "PLAYER")).isFalse();
        assertThat(service.validSession(id, 2, "PLAYER")).isTrue();
        player.setRole(RoleEnum.ADMIN);
        assertThatThrownBy(() -> service.setStatus("ADMIN", actor, id, "BANNED")).isInstanceOf(IllegalArgumentException.class);
    }
}
