package com.sportsplatform.booking.service;

import com.sportsplatform.booking.client.FacilityClient;
import com.sportsplatform.booking.entity.Booking;
import com.sportsplatform.booking.entity.BookingSlot;
import com.sportsplatform.booking.repository.BookingSlotRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import java.util.UUID;

@Service
@Slf4j
@RequiredArgsConstructor
public class SlotCoordinator {
    private final BookingSlotRepository slots;
    private final FacilityClient facility;

    // Serialize even the first two requests, when no booking row exists to lock yet.
    public BookingSlot lock(UUID slotId) {
        slots.ensureRow(slotId);
        return slots.lock(slotId);
    }

    public void releaseAfterCommit(Booking booking) {
        if (booking.getReservationId() == null) return;
        BookingSlot slot = lock(booking.getSlotId());
        slot.queueRelease(booking.getId(), booking.getReservationId());
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override public void afterCommit() { release(slot); }
        });
    }

    @Scheduled(fixedDelay = 15000, initialDelay = 15000)
    public void retryReleases() {
        slots.findByReleaseReservationIdIsNotNull().forEach(this::release);
    }

    // The failed transaction can no longer persist its own compensation.
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void queueFailedRollback(UUID slotId, UUID bookingId, UUID reservationId) {
        BookingSlot slot = lock(slotId);
        if (slot.getReleaseReservationId() == null) slot.queueRelease(bookingId, reservationId);
    }

    private void release(BookingSlot slot) {
        try {
            // Both services compare reservation IDs so a late retry cannot free a newer booking.
            facility.updateSlotStatus(slot.getSlotId(), "AVAILABLE", slot.getReleaseBookingId(), slot.getReleaseReservationId());
            slots.acknowledge(slot.getSlotId(), slot.getReleaseReservationId());
        } catch (RuntimeException ex) {
            log.warn("Slot {} release pending, will retry", slot.getSlotId(), ex);
        }
    }
}
