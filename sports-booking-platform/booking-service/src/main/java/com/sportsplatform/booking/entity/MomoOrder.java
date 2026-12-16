package com.sportsplatform.booking.entity;

import jakarta.persistence.*;
import lombok.*;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

@Entity @Table(name = "momo_orders") @Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class MomoOrder {
    @Id private String id;
    @Column(nullable = false) private UUID bookingId;
    @Column(nullable = false, unique = true) private String requestId;
    @Column(nullable = false) private String purpose;
    @Column(nullable = false) private BigDecimal amount;
    @Column(nullable = false) private String status;
    @Column(unique = true) private Long transId;
    @Column(length = 2000) private String payUrl;
    @Column(length = 2000) private String qrCodeUrl;
    private LocalDateTime createdAt;
}
