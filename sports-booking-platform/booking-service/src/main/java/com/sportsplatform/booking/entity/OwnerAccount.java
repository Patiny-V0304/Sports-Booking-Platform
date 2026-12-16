package com.sportsplatform.booking.entity;
import jakarta.persistence.*;
import lombok.*;
import java.math.BigDecimal;
import java.util.UUID;
@Entity @Table(name = "owner_accounts") @Getter @Setter @NoArgsConstructor
public class OwnerAccount {
    @Id private UUID id;
    @Column(nullable = false) private BigDecimal available = BigDecimal.ZERO;
    @Column(nullable = false) private BigDecimal reserved = BigDecimal.ZERO;
    public OwnerAccount(UUID id) { this.id = id; }
}
