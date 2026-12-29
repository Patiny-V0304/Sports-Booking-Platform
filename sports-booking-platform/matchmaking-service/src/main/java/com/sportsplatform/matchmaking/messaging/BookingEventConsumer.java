package com.sportsplatform.matchmaking.messaging;

import com.sportsplatform.common.dto.BookingEventPayload;
import com.sportsplatform.matchmaking.repository.TeamLobbyRepository;
import com.sportsplatform.matchmaking.client.BookingClient;
import lombok.RequiredArgsConstructor;
import org.springframework.amqp.core.*;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.amqp.support.converter.*;
import org.springframework.context.annotation.*;
import org.springframework.transaction.annotation.Transactional;

@Configuration @RequiredArgsConstructor
public class BookingEventConsumer {
    private final TeamLobbyRepository lobbies;
    private final BookingClient bookings;
    @Bean public MessageConverter jsonMessageConverter() { return new Jackson2JsonMessageConverter(); }
    @Bean public TopicExchange bookingExchange() { return new TopicExchange("booking.events.exchange"); }
    @Bean public Queue matchmakingQueue() { return QueueBuilder.durable("matchmaking.booking.events.queue").build(); }
    @Bean public Binding bookingBinding(Queue matchmakingQueue, TopicExchange bookingExchange) {
        return BindingBuilder.bind(matchmakingQueue).to(bookingExchange).with("booking.event.#");
    }

    @Transactional
    @RabbitListener(queues = "matchmaking.booking.events.queue")
    public void handleBookingEvent(BookingEventPayload event) {
        lobbies.findLockedByBookingId(event.bookingId()).ifPresent(lobby -> {
            // Reconcile against the latest booking so delayed or repeated events cannot restore stale state.
            var booking = bookings.getBookingById(event.bookingId());
            if ("CLOSED".equals(lobby.getStatus())) return;
            switch (booking.status()) {
                case CANCELLED, EXPIRED, NO_SHOW -> lobby.setStatus("CANCELLED");
                case COMPLETED -> lobby.setStatus("COMPLETED");
                default -> { }
            }
            if ("BOOKING_RESCHEDULED".equals(event.eventType())
                    || !booking.playDate().equals(lobby.getPlayDate()) || !booking.startTime().equals(lobby.getStartTime())
                    || !booking.endTime().equals(lobby.getEndTime())) {
                lobby.setScheduleChanged(true);
            }
            lobby.setPlayDate(booking.playDate()); lobby.setStartTime(booking.startTime());
            lobby.setEndTime(booking.endTime()); lobby.setFacilityId(booking.facilityId());
            lobbies.save(lobby);
        });
    }
}
