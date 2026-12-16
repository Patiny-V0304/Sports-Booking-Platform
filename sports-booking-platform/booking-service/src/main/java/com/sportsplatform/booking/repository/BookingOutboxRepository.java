package com.sportsplatform.booking.repository;
import com.sportsplatform.booking.entity.BookingOutboxEvent;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;
public interface BookingOutboxRepository extends JpaRepository<BookingOutboxEvent, UUID> {
    List<BookingOutboxEvent> findTop100ByPublishedFalseOrderByCreatedAtAsc();
}
