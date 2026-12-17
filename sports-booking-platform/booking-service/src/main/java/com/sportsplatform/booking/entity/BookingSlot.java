package com.sportsplatform.booking.entity;

import jakarta.persistence.*;
import lombok.Getter;
import java.util.UUID;

/** One local lock per slot. A release stays here until facility-service acknowledges it. */
@Entity
@Table(name = "booking_slots")
@Getter
public class BookingSlot {
    @Id private UUID slotId;
    private UUID releaseBookingId;
    private UUID releaseReservationId;

    public void queueRelease(UUID bookingId, UUID reservationId) {
        releaseBookingId = bookingId;
        releaseReservationId = reservationId;
    }
}
