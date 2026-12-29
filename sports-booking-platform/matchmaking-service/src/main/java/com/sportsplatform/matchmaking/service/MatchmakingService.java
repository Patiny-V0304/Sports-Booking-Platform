package com.sportsplatform.matchmaking.service;

import com.sportsplatform.common.enums.BookingStatus;
import com.sportsplatform.common.enums.SportTypeEnum;
import com.sportsplatform.matchmaking.client.BookingClient;
import com.sportsplatform.matchmaking.client.FacilityClient;
import com.sportsplatform.matchmaking.client.IdentityClient;
import com.sportsplatform.matchmaking.dto.*;
import com.sportsplatform.matchmaking.entity.AnonymousPlayerReview;
import com.sportsplatform.matchmaking.entity.LobbyMember;
import com.sportsplatform.matchmaking.entity.TeamLobby;
import com.sportsplatform.matchmaking.repository.AnonymousPlayerReviewRepository;
import com.sportsplatform.matchmaking.repository.LobbyMemberRepository;
import com.sportsplatform.matchmaking.repository.TeamLobbyRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;
import com.sportsplatform.common.security.AccessPolicy;
import com.sportsplatform.common.security.AccessDeniedException;

@Service
@RequiredArgsConstructor
public class MatchmakingService {
    private static final ZoneId PLAY_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private final TeamLobbyRepository teamLobbyRepository;
    private final LobbyMemberRepository lobbyMemberRepository;
    private final AnonymousPlayerReviewRepository reviewRepository;
    private final BookingClient bookingClient;
    private final FacilityClient facilityClient;
    private final IdentityClient identityClient;

    /**
     * 1. Chủ phòng (Host) mở phòng ghép kèo từ đơn đặt sân đã BOOKED
     */
    @Transactional
    public TeamLobby createLobby(UUID hostId, CreateLobbyRequest req) {
        if (teamLobbyRepository.findByBookingId(req.bookingId()).isPresent()) {
            throw new IllegalStateException("Đơn đặt sân này đã được mở phòng ghép kèo trước đó");
        }

        // Gọi sang Booking Service kiểm tra đơn đặt sân
        BookingInfoDto booking = bookingClient.getBookingById(req.bookingId());
        if (!booking.bookerId().equals(hostId)) {
            throw new IllegalStateException("Bạn không phải người đứng tên đơn đặt sân này");
        }
        if (booking.status() != BookingStatus.BOOKED) {
            throw new IllegalStateException("Chỉ đơn đặt sân đã thanh toán cọc (BOOKED) mới được mở phòng");
        }

        if (!Boolean.TRUE.equals(booking.hasMatchmaking()) || booking.sportType() != req.sportType()) {
            throw new IllegalArgumentException("Đơn phải bật ghép kèo và có cùng môn thể thao");
        }
        if (!LocalDateTime.of(booking.playDate(), booking.startTime()).isAfter(LocalDateTime.now(PLAY_ZONE))) {
            throw new IllegalStateException("Không thể tạo phòng cho trận đấu đã bắt đầu");
        }
        TeamLobby lobby = TeamLobby.builder()
                .bookingId(booking.id())
                .hostId(hostId)
                .facilityId(booking.facilityId())
                .facilityName(booking.facilityName())
                .sportType(req.sportType())
                .playDate(booking.playDate())
                .startTime(booking.startTime())
                .endTime(booking.endTime())
                .maxRecruits(req.maxRecruits())
                .currentRecruits(0)
                .requiredSkillLevel(req.requiredSkillLevel())
                .shareAmountPerPerson(req.shareAmountPerPerson())
                .hostVietqrUrl(req.hostVietqrUrl())
                .status("OPEN")
                .build();
        teamLobbyRepository.save(lobby);

        // Ghi nhận Host là thành viên gốc của phòng
        LobbyMember hostMember = LobbyMember.builder()
                .lobby(lobby)
                .userId(hostId)
                .roleInLobby("HOST")
                .joinStatus("APPROVED")
                .paymentStatus("PAID")
                .paidConfirmedAt(LocalDateTime.now(PLAY_ZONE))
                .build();
        lobbyMemberRepository.save(hostMember);

        return lobby;
    }

    /**
     * 2. Tìm kiếm danh sách phòng ghép kèo đang mở (OPEN)
     */
    public List<TeamLobby> getOpenLobbies(SportTypeEnum sportType) {
        List<TeamLobby> lobbies = sportType == null
                ? teamLobbyRepository.findByStatusOrderByPlayDateAscStartTimeAsc("OPEN")
                : teamLobbyRepository.findByStatusAndSportTypeOrderByPlayDateAscStartTimeAsc("OPEN", sportType);
        var now = LocalDateTime.now(PLAY_ZONE);
        return lobbies.stream().filter(lobby -> LocalDateTime.of(lobby.getPlayDate(), lobby.getStartTime())
                .isAfter(now)).toList();
    }

    @Transactional(readOnly = true)
    public List<TeamLobby> getMyLobbies(UUID userId) {
        var lobbies = teamLobbyRepository.findMyLobbies(userId);
        var index = lobbies.stream().collect(java.util.stream.Collectors.toMap(TeamLobby::getId, l -> l));
        for (var m : lobbyMemberRepository.findByUserId(userId)) {
            var lobby = index.get(m.getLobby().getId());
            if (lobby != null) {
                lobby.setMyJoinStatus(m.getJoinStatus());
                lobby.setMyPaymentStatus(m.getPaymentStatus());
            }
        }
        for (var pending : lobbyMemberRepository.pendingFor(userId)) {
            var lobby = index.get(pending.getLobbyId());
            if (lobby != null && isActive(lobby)) lobby.setPendingApplicants(pending.getTotal());
        }
        return lobbies;
    }

    @Transactional(readOnly = true)
    public LobbyMember getMyMembership(UUID userId, UUID lobbyId) {
        var member = lobbyMemberRepository.findByLobbyIdAndUserId(lobbyId, userId)
                .orElseThrow(() -> new IllegalArgumentException("Bạn chưa tham gia phòng này"));
        var lobby = member.getLobby();
        member.setHostVietqrUrl(null);
        if ("APPROVED".equals(member.getJoinStatus()) && "UNPAID".equals(member.getPaymentStatus())
                && lobby.getShareAmountPerPerson().signum() > 0 && isActive(lobby)) {
            member.setHostVietqrUrl(lobby.getHostVietqrUrl());
        }
        return member;
    }

    @Transactional(readOnly = true)
    public List<LobbyMember> getMembers(UUID actorId, UUID lobbyId) {
        TeamLobby lobby = teamLobbyRepository.findById(lobbyId).orElseThrow(() -> new IllegalArgumentException("Không tìm thấy phòng"));
        AccessPolicy.requireOwner(actorId, lobby.getHostId());
        return lobbyMemberRepository.findByLobbyId(lobbyId);
    }

    /**
     * 3. Người chơi lẻ (Member) gửi yêu cầu xin vào phòng
     */
    @Transactional
    public LobbyMember requestJoinLobby(UUID memberUserId, UUID lobbyId) {
        TeamLobby lobby = teamLobbyRepository.findLockedById(lobbyId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy phòng ghép kèo"));

        requireFutureLobby(lobby);
        if (!"OPEN".equals(lobby.getStatus()) || lobby.getCurrentRecruits() >= lobby.getMaxRecruits()) {
            throw new IllegalStateException("Phòng ghép kèo đã đủ số lượng thành viên cố định (FULL)");
        }
        if (lobbyMemberRepository.existsByLobbyIdAndUserId(lobbyId, memberUserId)) {
            throw new IllegalStateException("Bạn đã gửi yêu cầu hoặc đã ở trong phòng này");
        }

        LobbyMember member = LobbyMember.builder()
                .lobby(lobby)
                .userId(memberUserId)
                .roleInLobby("MEMBER")
                .joinStatus("PENDING_APPROVAL")
                .paymentStatus("UNPAID")
                .build();
        return lobbyMemberRepository.save(member);
    }

    /**
     * 4. Chủ phòng (Host) Duyệt hoặc Từ chối thành viên
     */
    @Transactional
    public LobbyMember approveOrRejectMember(UUID hostId, UUID lobbyId, UUID memberUserId, String decision) {
        TeamLobby lobby = teamLobbyRepository.findLockedById(lobbyId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy phòng ghép kèo"));

        AccessPolicy.requireOwner(hostId, lobby.getHostId());
        requireFutureLobby(lobby);

        LobbyMember member = lobbyMemberRepository.findByLobbyIdAndUserId(lobbyId, memberUserId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy yêu cầu tham gia của người chơi này"));

        if (!"PENDING_APPROVAL".equals(member.getJoinStatus())) {
            throw new IllegalStateException("Yêu cầu này đã được xử lý trước đó");
        }

        if ("APPROVED".equalsIgnoreCase(decision)) {
            if (!"OPEN".equals(lobby.getStatus()) || lobby.getCurrentRecruits() >= lobby.getMaxRecruits()) {
                throw new IllegalStateException("Phòng đã đủ số lượng người tuyển");
            }
            member.setJoinStatus("APPROVED");
            lobby.setCurrentRecruits(lobby.getCurrentRecruits() + 1);
            if (lobby.getCurrentRecruits() >= lobby.getMaxRecruits()) {
                lobby.setStatus("FULL");
            }
            teamLobbyRepository.save(lobby);
        } else if ("REJECTED".equalsIgnoreCase(decision)) {
            member.setJoinStatus("REJECTED");
        } else {
            throw new IllegalArgumentException("Quyết định chỉ nhận APPROVED hoặc REJECTED");
        }

        return lobbyMemberRepository.save(member);
    }

    /**
     * 5. Thành viên bấm "Báo đã chuyển khoản" sau khi quét mã VietQR của Host
     */
    @Transactional
    public LobbyMember reportTransferredToHost(UUID memberUserId, UUID lobbyId) {
        TeamLobby lobby = teamLobbyRepository.findLockedById(lobbyId).orElseThrow(() -> new IllegalArgumentException("Không tìm thấy phòng"));
        requireFutureLobby(lobby);
        LobbyMember member = lobbyMemberRepository.findByLobbyIdAndUserId(lobbyId, memberUserId)
                .orElseThrow(() -> new IllegalArgumentException("Bạn không phải thành viên của phòng này"));

        if (!"APPROVED".equals(member.getJoinStatus())) {
            throw new IllegalStateException("Bạn phải được Chủ phòng duyệt vào đội trước khi báo chuyển khoản");
        }

        if (!"MEMBER".equals(member.getRoleInLobby()) || !"UNPAID".equals(member.getPaymentStatus())) {
            throw new IllegalStateException("Khoản chia sẻ đã được báo hoặc đã được xác nhận");
        }
        if (lobby.getShareAmountPerPerson().signum() <= 0) throw new IllegalStateException("Kèo miễn phí");
        member.setPaymentStatus("REPORTED_PAID");
        return lobbyMemberRepository.save(member);
    }

    /**
     * 6. Chủ phòng bấm "Đã nhận tiền" từ thành viên -> Chuyển sang PAID
     */
    @Transactional
    public LobbyMember confirmPaymentReceived(UUID hostId, UUID lobbyId, UUID memberUserId) {
        TeamLobby lobby = teamLobbyRepository.findLockedById(lobbyId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy phòng ghép kèo"));

        AccessPolicy.requireOwner(hostId, lobby.getHostId());
        LobbyMember member = lobbyMemberRepository.findByLobbyIdAndUserId(lobbyId, memberUserId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy thành viên trong phòng"));

        if (!"MEMBER".equals(member.getRoleInLobby()) || !"REPORTED_PAID".equals(member.getPaymentStatus())) {
            throw new IllegalStateException("Thành viên phải được duyệt và đã báo chuyển khoản");
        }
        member.setPaymentStatus("PAID");
        member.setPaidConfirmedAt(LocalDateTime.now(PLAY_ZONE));
        return lobbyMemberRepository.save(member);
    }

    /**
     * 7. Đánh giá sân (1-5 sao) & Đánh giá ẩn danh thành viên sau trận đấu (SHA-256)
     */
    @Transactional
    public void submitPostMatchReviews(UUID reviewerId, PostMatchReviewRequest req) {
        if (req.facilityReview() == null && (req.anonymousPlayerReviews() == null || req.anonymousPlayerReviews().isEmpty())) {
            throw new IllegalArgumentException("Hãy chọn nội dung đánh giá");
        }
        BookingInfoDto booking = bookingClient.getBookingById(req.bookingId());
        if (booking.status() != BookingStatus.COMPLETED) {
            throw new IllegalStateException("Chỉ được phép gửi đánh giá sau khi trận đấu đã hoàn tất (COMPLETED)");
        }

        TeamLobby lobby = null;
        if (req.lobbyId() != null) {
            lobby = teamLobbyRepository.findLockedById(req.lobbyId())
                    .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy phòng ghép kèo"));
            if (!lobby.getBookingId().equals(booking.id())) throw new IllegalArgumentException("Phòng không thuộc đơn đặt sân này");
            requireApprovedMember(lobby.getId(), reviewerId);
        } else AccessPolicy.requireOwner(reviewerId, booking.bookerId());

        if (req.facilityReview() != null) AccessPolicy.requireOwner(reviewerId, booking.bookerId());
        if (req.anonymousPlayerReviews() != null && !req.anonymousPlayerReviews().isEmpty()) {
            if (lobby == null) throw new IllegalArgumentException("Thiếu mã phòng ghép kèo");
            if ("CLOSED".equals(lobby.getStatus())) throw new IllegalStateException("Kèo đã giải tán");
            String hash = sha256Hash(lobby.getId() + ":" + reviewerId);
            java.util.Set<UUID> targets = new java.util.HashSet<>();
            for (PostMatchReviewRequest.PlayerReviewItem item : req.anonymousPlayerReviews()) {
                if (item.targetUserId().equals(reviewerId) || !targets.add(item.targetUserId())) {
                    throw new IllegalArgumentException("Không được tự đánh giá hoặc gửi trùng thành viên");
                }
                if (!item.isNoShow() && item.votedSkillLevel() == null)
                    throw new IllegalArgumentException("Hãy chọn trình độ của người chơi");
                requireApprovedMember(lobby.getId(), item.targetUserId());
                if (reviewRepository.existsByLobbyIdAndReviewerHashAndTargetUserId(lobby.getId(), hash, item.targetUserId())) {
                    throw new IllegalStateException("Bạn đã đánh giá thành viên này rồi");
                }
            }
            for (PostMatchReviewRequest.PlayerReviewItem item : req.anonymousPlayerReviews()) {
                reviewRepository.save(AnonymousPlayerReview.builder().lobby(lobby).reviewerHash(hash)
                        .targetUserId(item.targetUserId()).votedSkillLevel(item.isNoShow() ? null : item.votedSkillLevel()).isNoShow(item.isNoShow()).build());
                if (item.isNoShow()) identityClient.adjustReliability(item.targetUserId(), -15, "TEAM_NO_SHOW", booking.id());
            }
        }
        if (req.facilityReview() != null) {
            try {
                facilityClient.submitFacilityReview(booking.facilityId(), new FacilityReviewInternalRequest(
                        booking.id(), reviewerId, req.facilityReview().starRating(), req.facilityReview().comment()));
            } catch (feign.FeignException.Conflict duplicate) {
                throw new IllegalStateException("Bạn đã đánh giá sân cho vé này rồi.");
            }
        }
    }

    private void requireFutureLobby(TeamLobby lobby) {
        if (!isActive(lobby)) {
            throw new IllegalStateException("Phòng đã đóng hoặc trận đấu đã bắt đầu");
        }
    }

    private void requireApprovedMember(UUID lobbyId, UUID userId) {
        LobbyMember member = lobbyMemberRepository.findByLobbyIdAndUserId(lobbyId, userId)
                .orElseThrow(() -> new AccessDeniedException("Người chơi không thuộc phòng"));
        if (!"APPROVED".equals(member.getJoinStatus())) throw new AccessDeniedException("Người chơi chưa được duyệt vào phòng");
    }

    private String sha256Hash(String input) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hashBytes = digest.digest(input.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hashBytes);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("Không thể khởi tạo thuật toán SHA-256", e);
        }
    }

    private boolean isActive(TeamLobby lobby) {
        return java.util.Set.of("OPEN", "FULL").contains(lobby.getStatus())
                && LocalDateTime.of(lobby.getPlayDate(), lobby.getStartTime()).isAfter(LocalDateTime.now(PLAY_ZONE));
    }

    public record Participant(UUID userId, String roleInLobby, String joinStatus, String paymentStatus,
            com.sportsplatform.common.dto.PlayerCard profile, boolean reviewed) {}

    @Transactional(readOnly = true)
    public List<Participant> roster(UUID actor, UUID id) {
        var lobby = teamLobbyRepository.findById(id).orElseThrow(() -> new IllegalArgumentException("Không tìm thấy kèo"));
        boolean host = actor.equals(lobby.getHostId());
        if (!host) {
            requireApprovedMember(id, actor);
            if (java.util.Set.of("CLOSED", "CANCELLED").contains(lobby.getStatus()))
                throw new AccessDeniedException("Kèo đã đóng");
        }
        var members = lobbyMemberRepository.findByLobbyId(id).stream()
                .filter(m -> host || "APPROVED".equals(m.getJoinStatus())).toList();
        var cards = new java.util.HashMap<UUID, com.sportsplatform.common.dto.PlayerCard>();
        var ids = members.stream().map(LobbyMember::getUserId).toList();
        for (int i = 0; i < ids.size(); i += 100) {
            identityClient.cards(ids.subList(i, Math.min(i + 100, ids.size())), lobby.getSportType())
                    .forEach(c -> cards.put(c.userId(), c));
        }
        String hash = sha256Hash(id + ":" + actor);
        return members.stream().map(m -> new Participant(m.getUserId(), m.getRoleInLobby(), m.getJoinStatus(),
                host || actor.equals(m.getUserId()) ? m.getPaymentStatus() : null, cards.get(m.getUserId()),
                "COMPLETED".equals(lobby.getStatus()) && reviewRepository
                        .existsByLobbyIdAndReviewerHashAndTargetUserId(id, hash, m.getUserId()))).toList();
    }

    @Transactional
    public void close(UUID actor, UUID id) {
        var lobby = teamLobbyRepository.findLockedById(id).orElseThrow(() -> new IllegalArgumentException("Không tìm thấy kèo"));
        AccessPolicy.requireOwner(actor, lobby.getHostId());
        requireFutureLobby(lobby);
        lobby.setStatus("CLOSED");
    }

    @Transactional
    public void changeMember(UUID actor, UUID id, UUID target, String action) {
        var lobby = teamLobbyRepository.findLockedById(id).orElseThrow(() -> new IllegalArgumentException("Không tìm thấy kèo"));
        if (!actor.equals(target)) AccessPolicy.requireOwner(actor, lobby.getHostId());
        if (target.equals(lobby.getHostId())) throw new IllegalStateException("Chủ kèo không thể rời đội");
        var member = lobbyMemberRepository.findByLobbyIdAndUserId(id, target)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy thành viên"));
        boolean approved = "APPROVED".equals(member.getJoinStatus());
        if ("leave".equals(action)) {
            requireFutureLobby(lobby);
            if (approved) {
                lobby.setCurrentRecruits(lobby.getCurrentRecruits() - 1);
                lobby.setStatus("OPEN");
            } else if (!"PENDING_APPROVAL".equals(member.getJoinStatus())) {
                throw new IllegalStateException("Thành viên đã rời đội");
            }
            member.setJoinStatus(actor.equals(target) ? "LEFT" : "KICKED");
            return;
        }
        if (approved && !java.util.Set.of("CANCELLED", "CLOSED").contains(lobby.getStatus()))
            throw new IllegalStateException("Chưa phát sinh hoàn tiền");
        if ("refund".equals(action) && "PAID".equals(member.getPaymentStatus())) {
            AccessPolicy.requireOwner(actor, lobby.getHostId());
            member.setPaymentStatus("REFUND_SENT");
        } else if ("received".equals(action) && "REFUND_SENT".equals(member.getPaymentStatus())) {
            AccessPolicy.requireOwner(actor, target);
            member.setPaymentStatus("REFUNDED");
        } else throw new IllegalStateException("Trạng thái hoàn tiền không hợp lệ");
    }
}
