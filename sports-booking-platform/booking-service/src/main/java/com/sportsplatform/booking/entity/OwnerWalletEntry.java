package com.sportsplatform.booking.entity;
import jakarta.persistence.*;
import lombok.*;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;
@Entity @Table(name = "owner_wallet_entries") @Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class OwnerWalletEntry {
    @Id @GeneratedValue(strategy = GenerationType.UUID) private UUID id;
    @Column(nullable = false) private UUID ownerId;
    @Column(nullable = false, unique = true) private String reference;
    private String description;
    @Column(nullable = false) private BigDecimal amount;
    private LocalDateTime createdAt;
}
