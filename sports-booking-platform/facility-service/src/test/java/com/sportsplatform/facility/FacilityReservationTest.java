package com.sportsplatform.facility;
import com.sportsplatform.facility.entity.*;
import com.sportsplatform.facility.dto.CreateFacilityReviewRequest;
import com.sportsplatform.facility.repository.*;
import com.sportsplatform.facility.service.*;
import com.sportsplatform.common.enums.SportTypeEnum;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.annotation.*;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import static org.mockito.Mockito.*;
import static org.assertj.core.api.Assertions.*;

@DataJpaTest(properties = {"spring.jpa.database-platform=org.hibernate.dialect.H2Dialect", "spring.jpa.show-sql=false"})
@Import(FacilityService.class)
@Transactional(propagation = Propagation.NOT_SUPPORTED)
class FacilityReservationTest {
    @Autowired FacilityService service;
    @Autowired FacilityRepository facilities;
    @Autowired FacilityReviewRepository reviews;
    @Autowired CourtRepository courts;
    @Autowired CourtSlotRepository slots;
    @MockitoBean SlotLockService redis;
    CourtSlot slot;
    UUID reservation = UUID.randomUUID();
    @BeforeEach void setup() {
        reviews.deleteAll(); slots.deleteAll(); courts.deleteAll(); facilities.deleteAll();
        Facility facility = facilities.save(Facility.builder().managerId(UUID.randomUUID()).name("Test court")
            .address("Ho Chi Minh City").latitude(new BigDecimal("10.8")).longitude(new BigDecimal("106.7"))
            .businessLicenseUrl("https://example.com/license").status("ACTIVE").build());
        Court court = courts.save(Court.builder().facility(facility).courtName("A1").sportType(SportTypeEnum.BADMINTON).build());
        slot = slots.save(CourtSlot.builder().court(court).playDate(LocalDate.now().plusDays(1))
            .startTime(LocalTime.of(18, 0)).endTime(LocalTime.of(19, 0)).price(new BigDecimal("120000")).build());
        when(redis.tryLockSlot(any(), any())).thenReturn(true);
    }
    @Test void concurrentReviewsUpdateMeanAndPrivateHistory() throws Exception {
        var id = slot.getCourt().getFacility().getId();
        var a = new CreateFacilityReviewRequest(UUID.randomUUID(), UUID.randomUUID(), 5, "  Sân đẹp  ");
        var b = new CreateFacilityReviewRequest(UUID.randomUUID(), UUID.randomUUID(), 2, " ");
        assertThat(service.reviews(id, null, 0).total()).isZero();
        var start = new CyclicBarrier(2);
        try (var pool = Executors.newFixedThreadPool(2)) {
            var tasks = List.of(a, b).stream().map(r -> pool.submit(() -> {
                start.await(5, TimeUnit.SECONDS);
                service.addFacilityReview(id, r);
                return true;
            })).toList();
            for (var task : tasks) assertThat(task.get(10, TimeUnit.SECONDS)).isTrue();
        }
        assertThatThrownBy(() -> service.addFacilityReview(id, a)).isInstanceOf(IllegalStateException.class);
        var page = service.reviews(id, 5, 0);
        assertThat(page.counts()).containsExactly(0, 1, 0, 0, 1);
        assertThat(page.total()).isEqualTo(2);
        assertThat(page.ratingAvg()).isEqualByComparingTo("3.50");
        assertThat(page.items()).singleElement().satisfies(r -> assertThat(r.comment()).isEqualTo("Sân đẹp"));
        assertThat(service.myReviews(a.userId())).singleElement().satisfies(r -> assertThat(r.bookingId()).isEqualTo(a.bookingId()));
        assertThat(service.myReviews(b.userId()).getFirst().comment()).isNull();
        assertThat(service.myReviews(UUID.randomUUID())).isEmpty();
    }

    @Test void reviewPaginationAndVisibility() {
        var id = slot.getCourt().getFacility().getId();
        for (int n = 0; n < 6; n++) service.addFacilityReview(id,
                new CreateFacilityReviewRequest(UUID.randomUUID(), UUID.randomUUID(), 4, "Test " + n));
        var first = service.reviews(id, null, 0);
        var second = service.reviews(id, null, 1);
        assertThat(first.items()).hasSize(5).doesNotContainAnyElementsOf(second.items());
        assertThat(second.items()).hasSize(1);
        assertThatThrownBy(() -> service.reviews(id, 6, 0)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> service.reviews(id, 2, -1)).isInstanceOf(IllegalArgumentException.class);
        service.approveOrRejectFacility(id, "REJECTED");
        assertThatThrownBy(() -> service.reviews(id, null, 0)).isInstanceOf(IllegalArgumentException.class);
    }

    @Test void onlyOneConcurrentReservationSucceeds() throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch start = new CountDownLatch(1);
        try {
            List<Future<Boolean>> attempts = new ArrayList<>();
            for (int i = 0; i < 2; i++) attempts.add(pool.submit(() -> {
                start.await();
                try { service.lockSlotForBooking(slot.getId(), UUID.randomUUID(), UUID.randomUUID()); return true; }
                catch (IllegalStateException ex) { return false; }
            }));
            start.countDown();
            int successful = 0;
            for (Future<Boolean> attempt : attempts) if (attempt.get(10, TimeUnit.SECONDS)) successful++;
            assertThat(successful).isEqualTo(1);
            assertThat(slots.findById(slot.getId()).orElseThrow().getStatus()).isEqualTo("LOCKED");
        } finally { pool.shutdownNow(); }
    }
    @Test void staleCancellationCannotReleaseNewReservation() {
        service.lockSlotForBooking(slot.getId(), UUID.randomUUID(), reservation);
        service.updateSlotStatus(slot.getId(), "AVAILABLE", UUID.randomUUID(), UUID.randomUUID());
        assertThat(slots.findById(slot.getId()).orElseThrow().getStatus()).isEqualTo("LOCKED");
    }
    @Test void confirmationRequiresMatchingReservation() {
        service.lockSlotForBooking(slot.getId(), UUID.randomUUID(), reservation);
        assertThatThrownBy(() -> service.updateSlotStatus(slot.getId(), "BOOKED", UUID.randomUUID(), UUID.randomUUID()))
            .isInstanceOf(IllegalStateException.class);
    }
    @Test void expiredReservationCannotBeConfirmed() {
        service.lockSlotForBooking(slot.getId(), UUID.randomUUID(), reservation);
        CourtSlot held = slots.findById(slot.getId()).orElseThrow();
        held.setLockExpiresAt(LocalDateTime.now().minusSeconds(1)); slots.save(held);
        assertThatThrownBy(() -> service.updateSlotStatus(slot.getId(), "BOOKED", UUID.randomUUID(), reservation))
            .isInstanceOf(IllegalStateException.class);
    }
    @Test void awaitingDepositIsLockedUntilPaidOrReleasedByTheSameBooking() {
        UUID id = UUID.randomUUID();
        service.lockSlotForBooking(slot.getId(), UUID.randomUUID(), reservation);
        service.updateSlotStatus(slot.getId(), "LOCKED", id, reservation);
        service.updateSlotStatus(slot.getId(), "LOCKED", id, reservation);
        var held = slots.findById(slot.getId()).orElseThrow();
        assertThat(held.getStatus()).isEqualTo("LOCKED");
        assertThat(held.getCurrentBookingId()).isEqualTo(id);
        assertThat(held.getLockExpiresAt()).isNull();
        assertThatThrownBy(() -> service.getSlotForRequest(slot.getId())).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> service.updateSlotStatus(slot.getId(), "AVAILABLE", UUID.randomUUID(), reservation))
                .isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> service.updateSlotStatus(slot.getId(), "BOOKED", UUID.randomUUID(), reservation))
                .isInstanceOf(IllegalStateException.class);
        service.updateSlotStatus(slot.getId(), "BOOKED", id, reservation);
        assertThat(slots.findById(slot.getId()).orElseThrow().getStatus()).isEqualTo("BOOKED");
        assertThatThrownBy(() -> service.updateSlotStatus(slot.getId(), "LOCKED", id, reservation))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test void confirmIsIdempotentAndReleaseChecksBookingOwner() {
        UUID bookingId = UUID.randomUUID();
        service.lockSlotForBooking(slot.getId(), UUID.randomUUID(), reservation);
        service.updateSlotStatus(slot.getId(), "BOOKED", bookingId, reservation);
        service.updateSlotStatus(slot.getId(), "BOOKED", bookingId, reservation);
        assertThatThrownBy(() -> service.updateSlotStatus(slot.getId(), "AVAILABLE", UUID.randomUUID(), reservation))
            .isInstanceOf(IllegalStateException.class);
        service.updateSlotStatus(slot.getId(), "AVAILABLE", bookingId, reservation);
        assertThat(slots.findById(slot.getId()).orElseThrow().getStatus()).isEqualTo("AVAILABLE");
    }
    @Test void pastSlotsCannotBeReserved() {
        slot.setPlayDate(LocalDate.now().minusDays(1)); slots.save(slot);
        assertThatThrownBy(() -> service.lockSlotForBooking(slot.getId(), UUID.randomUUID(), reservation))
            .isInstanceOf(IllegalStateException.class);
    }
    @Test void nearbyQueryHandlesIdenticalCoordinates() {
        assertThat(service.findNearbyFacilities(10.8, 106.7, 1)).hasSize(1);
    }
    @Test void invalidCoordinatesAreRejected() {
        assertThatThrownBy(() -> service.findNearbyFacilities(Double.NaN, 106.7, 1)).isInstanceOf(IllegalArgumentException.class);
    }

    @Test void calendarEditsRespectOwnershipPriceAndReservations() {
        var f = slot.getCourt().getFacility();
        var court = slot.getCourt().getId();
        var actor = f.getManagerId();
        var price = new BigDecimal("80000");
        assertThatThrownBy(() -> service.editSlot(UUID.randomUUID(), f.getId(), court, slot.getId(), price, true))
                .isInstanceOf(com.sportsplatform.common.security.AccessDeniedException.class);
        assertThatThrownBy(() -> service.editSlot(actor, f.getId(), court, slot.getId(), BigDecimal.ONE, false))
                .isInstanceOf(IllegalArgumentException.class);
        service.editSlot(actor, f.getId(), court, slot.getId(), price, true);
        assertThatThrownBy(() -> service.getSlotForRequest(slot.getId())).isInstanceOf(IllegalStateException.class);
        service.editSlot(actor, f.getId(), court, slot.getId(), price, false);
        assertThat(service.getSlotForRequest(slot.getId()).price()).isEqualByComparingTo(price);
        service.lockSlotForBooking(slot.getId(), UUID.randomUUID(), reservation);
        assertThatThrownBy(() -> service.editSlot(actor, f.getId(), court, slot.getId(), price, true))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test void appendingAnOverlappingBatchCannotLeavePartialSlots() {
        var f = slot.getCourt().getFacility();
        var a = new com.sportsplatform.facility.dto.CreateCourtWithSlotsRequest.SlotItem(
                slot.getPlayDate(), LocalTime.of(16,0), LocalTime.of(17,0), slot.getPrice());
        var b = new com.sportsplatform.facility.dto.CreateCourtWithSlotsRequest.SlotItem(
                slot.getPlayDate(), LocalTime.of(17,0), LocalTime.of(18,30), slot.getPrice());
        assertThatThrownBy(() -> service.extendCalendar(f.getManagerId(), f.getId(), slot.getCourt().getId(), List.of(b,a)))
                .isInstanceOf(IllegalArgumentException.class);
        assertThat(slots.count()).isOne();
        service.extendCalendar(f.getManagerId(), f.getId(), slot.getCourt().getId(), List.of(a));
        assertThat(slots.count()).isEqualTo(2);
    }

    @Test void maintenanceRangeProtectsReservationsAndPreservesRates() {
        var court = slot.getCourt();
        var f = court.getFacility();
        var day = slot.getPlayDate();
        var next = slots.save(CourtSlot.builder().court(court).playDate(day.plusDays(1))
                .startTime(slot.getStartTime()).endTime(slot.getEndTime()).price(new BigDecimal("90000")).build());
        assertThatThrownBy(() -> service.maintenance(UUID.randomUUID(), f.getId(), court.getId(), day, day, true))
                .isInstanceOf(com.sportsplatform.common.security.AccessDeniedException.class);
        assertThat(service.maintenance(f.getManagerId(), f.getId(), court.getId(), day, day.plusDays(1), true)).isEqualTo(2);
        assertThat(service.capacity(f.getManagerId(), f.getId(), day, day.plusDays(1))).isZero();
        assertThatThrownBy(() -> service.getSlotForRequest(next.getId())).isInstanceOf(IllegalStateException.class);
        assertThat(service.maintenance(f.getManagerId(), f.getId(), court.getId(), day, day.plusDays(1), false)).isEqualTo(2);
        assertThat(service.getSlotForRequest(next.getId()).price()).isEqualByComparingTo("90000");
        service.lockSlotForBooking(next.getId(), UUID.randomUUID(), reservation);
        assertThatThrownBy(() -> service.maintenance(f.getManagerId(), f.getId(), court.getId(), day, day.plusDays(1), true))
                .isInstanceOf(IllegalStateException.class);
        assertThat(slots.findById(slot.getId()).orElseThrow().getStatus()).isEqualTo("AVAILABLE");
        assertThat(slots.findById(next.getId()).orElseThrow().getStatus()).isEqualTo("LOCKED");
    }
}
