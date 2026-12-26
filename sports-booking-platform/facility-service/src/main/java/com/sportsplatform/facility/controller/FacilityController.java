package com.sportsplatform.facility.controller;

import com.sportsplatform.common.dto.ApiResponse;
import com.sportsplatform.common.dto.SlotLockResponse;
import com.sportsplatform.facility.dto.*;
import com.sportsplatform.facility.dto.CreateCourtWithSlotsRequest.SlotItem;
import com.sportsplatform.facility.entity.Court;
import com.sportsplatform.facility.entity.Facility;
import com.sportsplatform.facility.service.FacilityService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class FacilityController {

    private final FacilityService facilityService;

    @GetMapping("/admin/facilities")
    public ApiResponse<List<Facility>> facilitiesForApproval(@RequestParam(defaultValue = "PENDING_APPROVAL") String status) {
        return ApiResponse.success("Danh sách cụm sân", facilityService.findByApprovalStatus(status));
    }

    @GetMapping("/facilities/mine")
    public ResponseEntity<ApiResponse<List<Facility>>> myFacilities(@RequestHeader("X-User-Id") UUID managerId) {
        return ResponseEntity.ok(ApiResponse.success("Cụm sân của bạn", facilityService.findManagedFacilities(managerId)));
    }

    @GetMapping("/facilities/{id}")
    public ResponseEntity<ApiResponse<FacilityView>> facility(@PathVariable UUID id) {
        return ResponseEntity.ok(ApiResponse.success("Thông tin cụm sân", FacilityView.of(facilityService.getActiveFacility(id))));
    }

    @GetMapping("/facilities/{id}/reviews")
    public ApiResponse<FacilityReviews> reviews(@PathVariable UUID id, @RequestParam(required = false) Integer stars,
                                                 @RequestParam(defaultValue = "0") int page) {
        return ApiResponse.success("Đánh giá sân", facilityService.reviews(id, stars, page));
    }

    @GetMapping("/facilities/reviews/mine")
    public ApiResponse<List<FacilityReviews.Mine>> myReviews(@RequestHeader("X-User-Id") UUID userId) {
        return ApiResponse.success("Đánh giá của bạn", facilityService.myReviews(userId));
    }

    @GetMapping("/internal/facilities/{id}")
    public Facility internalFacility(@PathVariable UUID id) { return facilityService.getFacility(id); }

    // 1. Chủ sân gửi hồ sơ đăng ký đối tác sân
    @PostMapping("/facilities/register")
    public ResponseEntity<ApiResponse<Facility>> registerFacility(
            @RequestHeader("X-User-Id") UUID managerId,
            @Valid @RequestBody RegisterFacilityRequest request) {
        Facility saved = facilityService.registerFacility(managerId, request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success("Đã gửi hồ sơ đăng ký cụm sân, chờ Admin duyệt", saved));
    }

    // 2. Admin phê duyệt hoặc từ chối hồ sơ cụm sân
    @PutMapping("/admin/facilities/{id}/approval")
    public ResponseEntity<ApiResponse<Facility>> approveFacility(
            @PathVariable UUID id,
            @RequestParam String status) {
        Facility updated = facilityService.approveOrRejectFacility(id, status);
        return ResponseEntity.ok(ApiResponse.success("Đã cập nhật trạng thái cụm sân: " + status, updated));
    }

    // 3. Tìm cụm sân xung quanh theo GPS (Public cho cả Guest và Player)
    @GetMapping("/facilities/nearby")
    public ResponseEntity<ApiResponse<List<FacilityView>>> getNearbyFacilities(
            @RequestParam(defaultValue = "10.8018") double lat,
            @RequestParam(defaultValue = "106.7144") double lng,
            @RequestParam(defaultValue = "10.0") double radiusKm) {
        return ResponseEntity.ok(ApiResponse.success(
                "Danh sách cụm sân trong bán kính " + radiusKm + " km",
                facilityService.findNearbyFacilities(lat, lng, radiusKm).stream().map(FacilityView::of).toList()));
    }

    // 4. Chủ sân thêm sân con và cấu hình khung giờ + giá tiền
    @PostMapping("/facilities/{id}/courts")
    public ResponseEntity<ApiResponse<Court>> createCourtWithSlots(
            @RequestHeader("X-User-Id") UUID managerId,
            @PathVariable UUID id,
            @Valid @RequestBody CreateCourtWithSlotsRequest request) {
        Court court = facilityService.createCourtAndSlots(managerId, id, request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success("Tạo sân con và cấu hình khung giờ thành công", court));
    }

    // 5. Xem trạng thái khung giờ trống/kín của cụm sân theo ngày
    @GetMapping("/facilities/{id}/slots")
    public ResponseEntity<ApiResponse<List<SlotViewResponse>>> getSlotsByDate(
            @PathVariable UUID id,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate playDate) {
        return ResponseEntity.ok(ApiResponse.success(
                "Lịch sân ngày " + playDate,
                facilityService.getFacilitySlotsByDate(id, playDate)));
    }

    // 6. [INTERNAL API] Booking Service gọi sang để khóa tạm Slot trên Redis (TTL 5 phút)
    @GetMapping("/internal/slots/{slotId}")
    public SlotLockResponse slotInfo(@PathVariable UUID slotId) { return facilityService.getSlotForRequest(slotId); }

    @PostMapping("/internal/slots/{slotId}/lock")
    public ResponseEntity<SlotLockResponse> lockSlot(
            @PathVariable UUID slotId,
            @RequestParam UUID userId,
            @RequestParam UUID reservationId) {
        return ResponseEntity.ok(facilityService.lockSlotForBooking(slotId, userId, reservationId));
    }

    // 7. [INTERNAL API] Booking Service gọi sang để cập nhật trạng thái BOOKED / AVAILABLE
    @PutMapping("/internal/slots/{slotId}/status")
    public ResponseEntity<Void> updateSlotStatus(
            @PathVariable UUID slotId,
            @RequestParam String status,
            @RequestParam(required = false) UUID bookingId,
            @RequestParam UUID reservationId) {
        facilityService.updateSlotStatus(slotId, status, bookingId, reservationId);
        return ResponseEntity.ok().build();
    }

    // 8. [INTERNAL API] Lưu đánh giá 1-5 sao cho cụm sân sau trận đấu
    @PostMapping("/internal/facilities/{id}/reviews")
    public ResponseEntity<Void> addReview(
            @PathVariable UUID id,
            @Valid @RequestBody CreateFacilityReviewRequest request) {
        facilityService.addFacilityReview(id, request);
        return ResponseEntity.status(HttpStatus.CREATED).build();
    }

    @PutMapping("/facilities/{id}")
    public ApiResponse<Void> update(@RequestHeader("X-User-Id") UUID actor, @PathVariable UUID id,
                                    @Valid @RequestBody RegisterFacilityRequest request) {
        facilityService.updateFacility(actor, id, request);
        return ApiResponse.success("Đã lưu cụm sân", null);
    }

    @GetMapping("/facilities/{id}/courts")
    public ApiResponse<List<Court>> courts(@RequestHeader("X-User-Id") UUID actor, @PathVariable UUID id) {
        return ApiResponse.success("Các sân con", facilityService.courts(actor, id));
    }

    public record Rename(@jakarta.validation.constraints.NotBlank @jakarta.validation.constraints.Size(max=50) String name) {}
    public record Schedule(@jakarta.validation.constraints.NotEmpty @jakarta.validation.constraints.Size(max=1500)
            List<@jakarta.validation.constraints.NotNull @Valid SlotItem> slots) {}
    public record Rate(@jakarta.validation.constraints.NotNull @jakarta.validation.constraints.Digits(integer=10, fraction=0)
                       java.math.BigDecimal price, @jakarta.validation.constraints.NotNull Boolean maintenance) {}

    @PutMapping("/facilities/{id}/courts/{court}")
    public ApiResponse<Void> rename(@RequestHeader("X-User-Id") UUID actor, @PathVariable UUID id,
                                    @PathVariable UUID court, @Valid @RequestBody Rename request) {
        facilityService.renameCourt(actor, id, court, request.name());
        return ApiResponse.success("Đã đổi tên sân", null);
    }

    @PostMapping("/facilities/{id}/courts/{court}/slots")
    public ApiResponse<Void> extend(@RequestHeader("X-User-Id") UUID actor, @PathVariable UUID id,
                                    @PathVariable UUID court, @Valid @RequestBody Schedule request) {
        facilityService.extendCalendar(actor, id, court, request.slots());
        return ApiResponse.success("Đã bổ sung lịch", null);
    }

    @PutMapping("/facilities/{id}/courts/{court}/slots/{slot}")
    public ApiResponse<Void> edit(@RequestHeader("X-User-Id") UUID actor, @PathVariable UUID id, @PathVariable UUID court,
                                 @PathVariable UUID slot, @Valid @RequestBody Rate request) {
        facilityService.editSlot(actor, id, court, slot, request.price(), request.maintenance());
        return ApiResponse.success("Đã cập nhật ca", null);
    }

    @GetMapping("/facilities/{facility}/courts/capacity")
    public ApiResponse<Long> capacity(@RequestHeader("X-User-Id") UUID actor, @PathVariable UUID facility,
            @RequestParam java.time.LocalDate from, @RequestParam java.time.LocalDate to) {
        return ApiResponse.success("Số ca kinh doanh", facilityService.capacity(actor, facility, from, to));
    }

    public record Maintenance(@jakarta.validation.constraints.NotNull LocalDate from,
            @jakarta.validation.constraints.NotNull LocalDate to,
            @jakarta.validation.constraints.NotNull Boolean maintenance) {}

    @PutMapping("/facilities/{id}/courts/{court}/maintenance")
    public ApiResponse<Integer> maintenance(@RequestHeader("X-User-Id") UUID actor, @PathVariable UUID id,
            @PathVariable UUID court, @Valid @RequestBody Maintenance request) {
        return ApiResponse.success("Đã cập nhật lịch bảo trì",
                facilityService.maintenance(actor, id, court, request.from(), request.to(), request.maintenance()));
    }
}
