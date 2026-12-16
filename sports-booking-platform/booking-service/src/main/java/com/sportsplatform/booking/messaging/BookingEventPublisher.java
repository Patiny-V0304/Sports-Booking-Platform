package com.sportsplatform.booking.messaging;
import com.sportsplatform.common.dto.BookingEventPayload;
import com.sportsplatform.booking.entity.BookingOutboxEvent;
import com.sportsplatform.booking.repository.BookingOutboxRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component @RequiredArgsConstructor
public class BookingEventPublisher {
    private final BookingOutboxRepository outbox;
    public void publishBookingEvent(String suffix, BookingEventPayload payload) {
        outbox.save(BookingOutboxEvent.builder().routingKey("booking.event." + suffix)
                .eventType(payload.eventType()).bookingId(payload.bookingId()).bookingCode(payload.bookingCode())
                .bookerId(payload.bookerId()).refundAmount(payload.refundAmount()).message(payload.message()).build());
    }
}
