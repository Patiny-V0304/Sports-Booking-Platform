package com.sportsplatform.facility;
import com.sportsplatform.facility.entity.*;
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
    @Autowired CourtRepository courts;
    @Autowired CourtSlotRepository slots;
    @MockitoBean SlotLockService redis;
    CourtSlot slot;
    UUID reservation = UUID.randomUUID();
    @BeforeEach void setup() {
        slots.deleteAll(); courts.deleteAll(); facilities.deleteAll();
        Facility facility = facilities.save(Facility.builder().managerId(UUID.randomUUID()).name("Test court")
            .address("Ho Chi Minh City").latitude(new BigDecimal("10.8")).longitude(new BigDecimal("106.7"))
            .businessLicenseUrl("https://example.com/license").status("ACTIVE").build());
        Court court = courts.save(Court.builder().facility(facility).courtName("A1").sportType(SportTypeEnum.BADMINTON).build());
        slot = slots.save(CourtSlot.builder().court(court).playDate(LocalDate.now().plusDays(1))
            .startTime(LocalTime.of(18, 0)).endTime(LocalTime.of(19, 0)).price(new BigDecimal("120000")).build());
        when(redis.tryLockSlot(any(), any())).thenReturn(true);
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
}
