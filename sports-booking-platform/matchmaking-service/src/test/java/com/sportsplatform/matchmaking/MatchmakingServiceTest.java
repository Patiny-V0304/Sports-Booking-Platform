package com.sportsplatform.matchmaking;
import com.sportsplatform.matchmaking.service.MatchmakingService;
import com.sportsplatform.matchmaking.repository.*;
import com.sportsplatform.matchmaking.entity.*;
import com.sportsplatform.matchmaking.client.*;
import com.sportsplatform.matchmaking.dto.*;
import com.sportsplatform.common.enums.*;
import com.sportsplatform.common.security.AccessDeniedException;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;
import java.time.*;
import java.util.*;
import static org.mockito.Mockito.*;
import static org.assertj.core.api.Assertions.*;
@ExtendWith(MockitoExtension.class)
class MatchmakingServiceTest {
    @Mock TeamLobbyRepository lobbies;
    @Mock LobbyMemberRepository members;
    @Mock AnonymousPlayerReviewRepository reviews;
    @Mock BookingClient bookings;
    @Mock FacilityClient facilities;
    @Mock IdentityClient identity;
    @InjectMocks MatchmakingService service;
    UUID host = UUID.randomUUID(), player = UUID.randomUUID(), lobbyId = UUID.randomUUID(), bookingId = UUID.randomUUID();
    TeamLobby lobby;
    @BeforeEach void setup() {
        lobby = TeamLobby.builder().id(lobbyId).hostId(host).bookingId(bookingId).playDate(LocalDate.now().plusDays(1))
            .startTime(LocalTime.of(18,0)).endTime(LocalTime.of(19,0)).status("OPEN").maxRecruits(2).currentRecruits(0).build();
    }
    private BookingInfoDto booking(BookingStatus status) {
        return new BookingInfoDto(bookingId, "BK-TEST", host, UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
            SportTypeEnum.BADMINTON, "Sân Nhà", lobby.getPlayDate(), lobby.getStartTime(), lobby.getEndTime(), true, status);
    }
    @Test void cancelledLobbyCannotApproveMembers() {
        lobby.setStatus("CANCELLED");
        when(lobbies.findLockedById(lobbyId)).thenReturn(Optional.of(lobby));
        assertThatThrownBy(() -> service.approveOrRejectMember(host, lobbyId, player, "APPROVED")).isInstanceOf(IllegalStateException.class);
        verifyNoInteractions(members);
    }
    @Test void fullLobbyCannotOverRecruit() {
        lobby.setStatus("FULL"); lobby.setCurrentRecruits(2);
        when(lobbies.findLockedById(lobbyId)).thenReturn(Optional.of(lobby));
        when(members.findByLobbyIdAndUserId(lobbyId, player)).thenReturn(Optional.of(LobbyMember.builder().joinStatus("PENDING_APPROVAL").build()));
        assertThatThrownBy(() -> service.approveOrRejectMember(host, lobbyId, player, "APPROVED")).isInstanceOf(IllegalStateException.class);
        assertThat(lobby.getCurrentRecruits()).isEqualTo(2);
    }
    @Test void paidMemberCannotDowngradePaymentStatus() {
        when(lobbies.findLockedById(lobbyId)).thenReturn(Optional.of(lobby));
        var member = LobbyMember.builder().joinStatus("APPROVED").roleInLobby("MEMBER").paymentStatus("PAID").build();
        when(members.findByLobbyIdAndUserId(lobbyId, player)).thenReturn(Optional.of(member));
        assertThatThrownBy(() -> service.reportTransferredToHost(player, lobbyId)).isInstanceOf(IllegalStateException.class);
        assertThat(member.getPaymentStatus()).isEqualTo("PAID");
    }
    @Test void completedBookingOwnerCanReviewWithoutLobby() {
        var completed = booking(BookingStatus.COMPLETED);
        var request = new PostMatchReviewRequest(bookingId, null, new PostMatchReviewRequest.FacilityReviewItem(4, "Tốt"), null);
        when(bookings.getBookingById(bookingId)).thenReturn(booking(BookingStatus.CHECKED_IN), completed);
        assertThatThrownBy(() -> service.submitPostMatchReviews(host, request)).isInstanceOf(IllegalStateException.class);
        verifyNoInteractions(facilities);
        service.submitPostMatchReviews(host, request);
        verify(facilities).submitFacilityReview(completed.facilityId(), new FacilityReviewInternalRequest(bookingId, host, 4, "Tốt"));
        assertThatThrownBy(() -> service.submitPostMatchReviews(host, new PostMatchReviewRequest(bookingId, null, null, null)))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test void nonParticipantCannotSubmitFacilityReview() {
        when(bookings.getBookingById(bookingId)).thenReturn(booking(BookingStatus.COMPLETED));
        assertThatThrownBy(() -> service.submitPostMatchReviews(player, new PostMatchReviewRequest(bookingId, null,
            new PostMatchReviewRequest.FacilityReviewItem(5, "Test"), null))).isInstanceOf(AccessDeniedException.class);
        verifyNoInteractions(facilities, identity, reviews);
    }
    @Test void reviewLobbyMustBelongToBooking() {
        when(bookings.getBookingById(bookingId)).thenReturn(booking(BookingStatus.COMPLETED));
        lobby.setBookingId(UUID.randomUUID());
        when(lobbies.findLockedById(lobbyId)).thenReturn(Optional.of(lobby));
        assertThatThrownBy(() -> service.submitPostMatchReviews(host, new PostMatchReviewRequest(bookingId, lobbyId,
            new PostMatchReviewRequest.FacilityReviewItem(5, null), null)))
            .isInstanceOf(IllegalArgumentException.class);
        verifyNoInteractions(facilities, identity, reviews);
    }
    @Test void arbitraryPlayerCannotBeReviewedOrPenalized() {
        UUID target = UUID.randomUUID();
        when(bookings.getBookingById(bookingId)).thenReturn(booking(BookingStatus.COMPLETED));
        when(lobbies.findLockedById(lobbyId)).thenReturn(Optional.of(lobby));
        when(members.findByLobbyIdAndUserId(lobbyId, host)).thenReturn(Optional.of(LobbyMember.builder().joinStatus("APPROVED").build()));
        when(members.findByLobbyIdAndUserId(lobbyId, target)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.submitPostMatchReviews(host, new PostMatchReviewRequest(bookingId, lobbyId, null,
            List.of(new PostMatchReviewRequest.PlayerReviewItem(target, SkillLevelEnum.NEWBIE, true)))))
            .isInstanceOf(AccessDeniedException.class);
        verifyNoInteractions(identity, reviews);
    }
}
