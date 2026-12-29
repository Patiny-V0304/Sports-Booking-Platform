package com.sportsplatform.booking.service;

import com.sportsplatform.booking.repository.*;
import com.sportsplatform.booking.entity.Booking;
import com.sportsplatform.booking.messaging.RabbitMqConfig;
import com.sportsplatform.common.dto.BookingEventPayload;
import com.sportsplatform.common.enums.BookingStatus;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDateTime;

@Slf4j @Component @RequiredArgsConstructor
public class BookingMaintenance {
    private final BookingRepository bookings;
    private final BookingOutboxRepository outbox;
    private final BookingService service;
    private final RabbitTemplate rabbit;

    @Scheduled(fixedDelay = 30000, initialDelay = 30000)
    public void expireReservations() {
        var now = LocalDateTime.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh"));
        var cutoff = now.plusMinutes(Booking.CONFIRM_LEAD_MINUTES);
        bookings.expireRequests(now.minusMinutes(Booking.REQUEST_MINUTES),
                cutoff.toLocalDate(), cutoff.toLocalTime());
        for (var booking : bookings.findByStatusAndDepositDeadlineBefore(BookingStatus.PENDING, now)) {
            try { service.expirePendingBooking(booking.getId()); }
            catch (RuntimeException ex) { log.warn("Cannot expire booking {}; will retry", booking.getId(), ex); }
        }
    }

    @Scheduled(fixedDelay = 5000, initialDelay = 10000)
    @Transactional
    public void deliverEvents() {
        for (var event : outbox.findTop100ByPublishedFalseOrderByCreatedAtAsc()) {
            try {
                rabbit.invoke(operations -> {
                    operations.convertAndSend(RabbitMqConfig.BOOKING_EXCHANGE, event.getRoutingKey(),
                            new BookingEventPayload(event.getEventType(), event.getBookingId(), event.getBookingCode(),
                                    event.getBookerId(), event.getRefundAmount(), event.getMessage()));
                    operations.waitForConfirmsOrDie(5000);
                    return null;
                });
                event.setPublished(true);
                outbox.save(event);
            } catch (RuntimeException ex) {
                log.warn("Outbox delivery failed; retaining event {} for retry", event.getId(), ex);
                break;
            }
        }
    }
}
