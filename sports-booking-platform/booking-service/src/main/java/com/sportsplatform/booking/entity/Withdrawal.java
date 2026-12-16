package com.sportsplatform.booking.entity;
import jakarta.persistence.*;
import lombok.*;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;
@Entity @Table(name = "withdrawals") @Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class Withdrawal {
    @Id @GeneratedValue(strategy = GenerationType.UUID) private UUID id;
    @Column(nullable = false) private UUID ownerId;
    @Column(nullable = false, unique = true) private UUID requestId;
    @Column(nullable = false) private BigDecimal amount;
    private String bankName;
    private String accountNumber;
    private String accountName;
    @Column(nullable = false) private String status;
    @Column(unique = true) private String transferReference;
    private UUID processedBy;
    private LocalDateTime createdAt;
    private LocalDateTime processedAt;
}
