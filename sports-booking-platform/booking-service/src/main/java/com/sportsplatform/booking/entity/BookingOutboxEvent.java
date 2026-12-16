package com.sportsplatform.booking.entity;

import jakarta.persistence.*;
import lombok.*;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class BookingOutboxEvent {
    @Id @GeneratedValue(strategy = GenerationType.UUID) private UUID id;
    private String routingKey;
    private String eventType;
    private UUID bookingId;
    private String bookingCode;
    private UUID bookerId;
    private BigDecimal refundAmount;
    private String message;
    private boolean published;
    @Builder.Default private LocalDateTime createdAt = LocalDateTime.now();
}
