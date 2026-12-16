package com.sportsplatform.booking.entity;
import jakarta.persistence.*;
import lombok.*;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

@Entity @Table(name = "bank_transfer_orders") @Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class BankTransferOrder {
    @Id @GeneratedValue(strategy = GenerationType.UUID) private UUID id;
    @Column(nullable = false) private UUID bookingId;
    @Column(nullable = false, unique = true, length = 25) private String reference;
    @Column(nullable = false) private String purpose;
    @Column(nullable = false) private BigDecimal amount;
    @Column(nullable = false) private String status;
    private String bankBin;
    private String bankName;
    private String accountNumber;
    private String accountName;
    @Column(unique = true) private String bankTransactionRef;
    private UUID reviewedBy;
    private String reviewNote;
    private LocalDateTime createdAt;
    private LocalDateTime reportedAt;
    private LocalDateTime reviewedAt;
}
