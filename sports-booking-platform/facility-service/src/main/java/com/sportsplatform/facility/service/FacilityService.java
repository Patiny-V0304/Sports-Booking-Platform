package com.sportsplatform.facility.service;

import com.sportsplatform.common.dto.SlotLockResponse;
import com.sportsplatform.facility.dto.*;
import com.sportsplatform.facility.entity.Court;
import com.sportsplatform.facility.entity.CourtSlot;
import com.sportsplatform.facility.entity.Facility;
import com.sportsplatform.facility.entity.FacilityReview;
import com.sportsplatform.facility.repository.CourtRepository;
import com.sportsplatform.facility.repository.CourtSlotRepository;
import com.sportsplatform.facility.repository.FacilityRepository;
import com.sportsplatform.facility.repository.FacilityReviewRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import com.sportsplatform.common.security.AccessPolicy;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class FacilityService {

    private final FacilityRepository facilityRepository;
    private final CourtRepository courtRepository;
    private final CourtSlotRepository courtSlotRepository;
    private final FacilityReviewRepository facilityReviewRepository;
    private final SlotLockService slotLockService;

    @Transactional
    public Facility registerFacility(UUID managerId, RegisterFacilityRequest req) {
        Facility facility = Facility.builder()
                .managerId(managerId)
                .name(req.name())
                .address(req.address())
                .latitude(req.latitude())
                .longitude(req.longitude())
                .businessLicenseUrl(req.businessLicenseUrl())
                .isOutdoor(req.isOutdoor())
                .status("PENDING_APPROVAL")
                .build();
        return facilityRepository.save(facility);
    }

    @Transactional
    public Facility approveOrRejectFacility(UUID facilityId, String status) {
        Facility facility = facilityRepository.findById(facilityId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy cụm sân"));
        if (!"ACTIVE".equals(status) && !"REJECTED".equals(status)) {
            throw new IllegalArgumentException("Trạng thái duyệt chỉ nhận ACTIVE hoặc REJECTED");
        }
        facility.setStatus(status);
        return facilityRepository.save(facility);
    }

    public Facility getFacility(UUID id) {
        return facilityRepository.findById(id).orElseThrow(() -> new IllegalArgumentException("Không tìm thấy cụm sân"));
    }

    public Facility getActiveFacility(UUID id) {
        Facility facility = getFacility(id);
        if (!"ACTIVE".equals(facility.getStatus())) throw new IllegalArgumentException("Cụm sân chưa hoạt động");
        return facility;
    }

    public List<Facility> findManagedFacilities(UUID managerId) { return facilityRepository.findByManagerId(managerId); }

    public List<Facility> findByApprovalStatus(String status) {
        if (!java.util.Set.of("PENDING_APPROVAL", "ACTIVE", "REJECTED").contains(status)) {
            throw new IllegalArgumentException("Trạng thái không hợp lệ");
        }
        return facilityRepository.findByStatus(status);
    }

    public List<Facility> findNearbyFacilities(double lat, double lng, double radiusKm) {
        if (!Double.isFinite(lat) || !Double.isFinite(lng) || !Double.isFinite(radiusKm)
                || lat < -90 || lat > 90 || lng < -180 || lng > 180 || radiusKm <= 0 || radiusKm > 100) {
            throw new IllegalArgumentException("Tọa độ không hợp lệ hoặc bán kính phải trong khoảng 0–100 km");
        }
        return facilityRepository.findNearbyActiveFacilities(lat, lng, radiusKm);
    }

    @Transactional
    public Court createCourtAndSlots(UUID managerId, UUID facilityId, CreateCourtWithSlotsRequest req) {
        Facility facility = facilityRepository.findById(facilityId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy cụm sân"));

        AccessPolicy.requireOwner(managerId, facility.getManagerId());
        if (!"ACTIVE".equals(facility.getStatus())) {
            throw new IllegalStateException("Cụm sân chưa được Admin phê duyệt (ACTIVE)");
        }

        Court court = Court.builder()
                .facility(facility)
                .courtName(req.courtName())
                .sportType(req.sportType())
                .status("ACTIVE")
                .build();
        courtRepository.save(court);

        List<CreateCourtWithSlotsRequest.SlotItem> input = req.slots();
        for (int i = 0; i < input.size(); i++) {
            var item = input.get(i);
            if (!item.endTime().isAfter(item.startTime())
                    || !LocalDateTime.of(item.playDate(), item.startTime()).isAfter(LocalDateTime.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh")))) {
                throw new IllegalArgumentException("Khung giờ phải ở tương lai và giờ kết thúc phải sau giờ bắt đầu");
            }
            for (int j = 0; j < i; j++) {
                var other = input.get(j);
                if (item.playDate().equals(other.playDate()) && item.startTime().isBefore(other.endTime())
                        && other.startTime().isBefore(item.endTime())) {
                    throw new IllegalArgumentException("Các khung giờ của một sân không được chồng lấn");
                }
            }
        }
        List<CourtSlot> slots = new ArrayList<>();
        for (CreateCourtWithSlotsRequest.SlotItem item : req.slots()) {
            slots.add(CourtSlot.builder()
                    .court(court)
                    .playDate(item.playDate())
                    .startTime(item.startTime())
                    .endTime(item.endTime())
                    .price(item.price())
                    .status("AVAILABLE")
                    .build());
        }
        courtSlotRepository.saveAll(slots);
        return court;
    }

    @Transactional(readOnly = true)
    public List<SlotViewResponse> getFacilitySlotsByDate(UUID facilityId, LocalDate playDate) {
        getActiveFacility(facilityId);
        List<CourtSlot> slots = courtSlotRepository
                .findByCourt_Facility_IdAndPlayDateOrderByStartTimeAsc(facilityId, playDate);

        return slots.stream().map(slot -> {
            // Only the provisional lock has a local expiry. Attached holds follow the booking deadline.
            String effectiveStatus = slot.getStatus();
            if ("LOCKED".equals(effectiveStatus) && slot.getLockExpiresAt() != null
                    && !slot.getLockExpiresAt().isAfter(LocalDateTime.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh")))) effectiveStatus = "AVAILABLE";
            if (!LocalDateTime.of(slot.getPlayDate(), slot.getStartTime()).isAfter(LocalDateTime.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh")))
                    && "AVAILABLE".equals(effectiveStatus)) effectiveStatus = "UNAVAILABLE";
            return new SlotViewResponse(
                    slot.getId(),
                    slot.getCourt().getId(),
                    slot.getCourt().getCourtName(),
                    slot.getCourt().getSportType(),
                    slot.getPlayDate(),
                    slot.getStartTime(),
                    slot.getEndTime(),
                    slot.getPrice(),
                    effectiveStatus
            );
        }).toList();
    }

    /**
     * API Nội bộ: Khóa tạm Slot trên Redis trong 5 phút khi Người chơi bấm "Đặt sân"
     */
    @Transactional(readOnly = true)
    public SlotLockResponse getSlotForRequest(UUID slotId) {
        CourtSlot slot = courtSlotRepository.findById(slotId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy khung giờ sân"));
        var court = slot.getCourt();
        var facility = court.getFacility();
        var now = LocalDateTime.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh"));
        boolean expired = "LOCKED".equals(slot.getStatus()) && slot.getLockExpiresAt() != null && !slot.getLockExpiresAt().isAfter(now);
        if ((!"AVAILABLE".equals(slot.getStatus()) && !expired) || !"ACTIVE".equals(court.getStatus())
                || !"ACTIVE".equals(facility.getStatus()) || !LocalDateTime.of(slot.getPlayDate(), slot.getStartTime()).isAfter(now)) {
            throw new IllegalStateException("Khung giờ không còn nhận yêu cầu");
        }
        return new SlotLockResponse(slot.getId(), court.getId(), facility.getId(), facility.getName(), court.getCourtName(),
                court.getSportType(), Boolean.TRUE.equals(facility.getIsOutdoor()), slot.getPlayDate(), slot.getStartTime(), slot.getEndTime(), slot.getPrice());
    }

    @Transactional
    public SlotLockResponse lockSlotForBooking(UUID slotId, UUID userId, UUID reservationId) {
        CourtSlot slot = courtSlotRepository.findLockedById(slotId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy khung giờ sân"));
        LocalDateTime now = LocalDateTime.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh"));
        boolean expired = "LOCKED".equals(slot.getStatus()) && slot.getLockExpiresAt() != null
                && !slot.getLockExpiresAt().isAfter(now);
        if (!"AVAILABLE".equals(slot.getStatus()) && !expired) {
            throw new IllegalStateException("Khung giờ đã được đặt hoặc đang giữ chỗ");
        }
        Court court = slot.getCourt();
        Facility facility = court.getFacility();
        if (!"ACTIVE".equals(court.getStatus()) || !"ACTIVE".equals(facility.getStatus())
                || !LocalDateTime.of(slot.getPlayDate(), slot.getStartTime()).isAfter(now)) {
            throw new IllegalStateException("Sân không hoạt động hoặc khung giờ đã qua");
        }
        if (!slotLockService.tryLockSlot(slotId, reservationId)) {
            throw new IllegalStateException("Khung giờ đang được giữ chỗ thanh toán");
        }
        slot.setStatus("LOCKED");
        slot.setReservationId(reservationId);
        slot.setLockExpiresAt(now.plusMinutes(5));
        courtSlotRepository.save(slot);
        // A database rollback must not leave an orphan Redis reservation.
        org.springframework.transaction.support.TransactionSynchronizationManager.registerSynchronization(
                new org.springframework.transaction.support.TransactionSynchronization() {
                    @Override public void afterCompletion(int status) {
                        if (status == STATUS_ROLLED_BACK) slotLockService.unlockSlot(slotId, reservationId);
                    }
                });
        return new SlotLockResponse(slot.getId(), court.getId(), facility.getId(), facility.getName(),
                court.getCourtName(), court.getSportType(), Boolean.TRUE.equals(facility.getIsOutdoor()), slot.getPlayDate(),
                slot.getStartTime(), slot.getEndTime(), slot.getPrice());
    }

    @Transactional
    public void updateSlotStatus(UUID slotId, String status, UUID bookingId, UUID reservationId) {
        CourtSlot slot = courtSlotRepository.findLockedById(slotId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy khung giờ sân"));
        if (!"LOCKED".equals(status) && !"BOOKED".equals(status) && !"AVAILABLE".equals(status)) {
            throw new IllegalArgumentException("Trạng thái chỉ nhận LOCKED, BOOKED hoặc AVAILABLE");
        }
        if (!"AVAILABLE".equals(status)) {
            if (bookingId == null) throw new IllegalArgumentException("Thiếu mã đơn đặt sân");
            boolean attached = bookingId.equals(slot.getCurrentBookingId()) && reservationId.equals(slot.getReservationId());
            if (attached && status.equals(slot.getStatus())) return;
            boolean provisional = slot.getCurrentBookingId() == null && slot.getLockExpiresAt() != null
                    && slot.getLockExpiresAt().isAfter(LocalDateTime.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh")));
            if (!"LOCKED".equals(slot.getStatus()) || !reservationId.equals(slot.getReservationId()) || !(attached || provisional)) {
                throw new IllegalStateException("Giữ chỗ đã hết hạn hoặc thuộc về đơn khác");
            }
            // A reported deposit can extend the review window. Booking-service owns that deadline.
            slot.setStatus(status);
            slot.setCurrentBookingId(bookingId);
            slot.setLockExpiresAt(null);
        } else {
            // Stale failures/cancellations cannot release another customer's reservation.
            if (!reservationId.equals(slot.getReservationId())) return;
            if (slot.getCurrentBookingId() != null && !slot.getCurrentBookingId().equals(bookingId)) {
                throw new IllegalStateException("Khung giờ thuộc về đơn đặt sân khác");
            }
            slot.setStatus("AVAILABLE");
            slot.setCurrentBookingId(null);
            slot.setReservationId(null);
            slot.setLockExpiresAt(null);
        }
        courtSlotRepository.save(slot);
        slotLockService.unlockSlot(slotId, reservationId);
    }

    /**
     * API Nội bộ: Ghi nhận đánh giá 1-5 sao và tính lại điểm trung bình sao của cụm sân
     */
    @Transactional
    public void addFacilityReview(UUID facilityId, CreateFacilityReviewRequest req) {
        // Serialize updates of the cached mean, including simultaneous reviews from different players.
        Facility facility = facilityRepository.findLockedById(facilityId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy cụm sân"));
        if (facilityReviewRepository.existsByBookingId(req.bookingId())) {
            throw new IllegalStateException("Đơn đặt sân này đã được đánh giá trước đó");
        }

        FacilityReview review = FacilityReview.builder()
                .facility(facility)
                .bookingId(req.bookingId())
                .userId(req.userId())
                .starRating(req.starRating())
                .comment(req.comment() == null || req.comment().isBlank() ? null : req.comment().strip())
                .build();
        facilityReviewRepository.save(review);

        Double avg = facilityReviewRepository.calculateAverageRating(facilityId);
        facility.setRatingAvg(BigDecimal.valueOf(avg).setScale(2, RoundingMode.HALF_UP));
        facilityRepository.save(facility);
    }

    @Transactional(readOnly = true, isolation = org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
    public FacilityReviews reviews(UUID facilityId, Integer stars, int page) {
        int size = 5;
        if (page < 0 || page > Integer.MAX_VALUE / size || (stars != null && (stars < 1 || stars > 5))) {
            throw new IllegalArgumentException("Trang hoặc mức sao không hợp lệ");
        }
        Facility facility = getActiveFacility(facilityId);
        long[] counts = new long[5];
        long total = 0;
        for (var row : facilityReviewRepository.distribution(facilityId)) {
            counts[row.getStars() - 1] = row.getVotes();
            total += row.getVotes();
        }
        var items = facilityReviewRepository.latest(facilityId, stars, org.springframework.data.domain.PageRequest.of(page, size))
                .stream().map(r -> new FacilityReviews.Item(r.getId(), r.getStarRating(), r.getComment(), r.getCreatedAt())).toList();
        return new FacilityReviews(facility.getRatingAvg(), total, counts, page, size, items);
    }

    @Transactional(readOnly = true)
    public List<FacilityReviews.Mine> myReviews(UUID userId) {
        return facilityReviewRepository.findByUserIdOrderByCreatedAtDesc(userId).stream()
                .map(r -> new FacilityReviews.Mine(r.getBookingId(), r.getStarRating(), r.getComment())).toList();
    }
}
