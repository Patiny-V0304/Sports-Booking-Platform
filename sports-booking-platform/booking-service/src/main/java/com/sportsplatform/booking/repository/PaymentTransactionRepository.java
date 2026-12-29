package com.sportsplatform.booking.repository;

import com.sportsplatform.booking.entity.PaymentTransaction;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface PaymentTransactionRepository extends JpaRepository<PaymentTransaction, UUID> {
    java.util.List<PaymentTransaction> findByBookingIdInAndTransactionType(java.util.Collection<UUID> ids, String type);
    java.util.List<PaymentTransaction> findByTransactionTypeAndGatewayNameAndStatus(String type, String gateway, String status);
    java.util.List<PaymentTransaction> findByBookingIdAndTransactionType(UUID bookingId, String type);
    java.util.List<PaymentTransaction> findByBookingIdAndTransactionTypeAndStatus(UUID bookingId, String type, String status);
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @org.springframework.data.jpa.repository.Query("select p from PaymentTransaction p where p.id = :id")
    java.util.Optional<PaymentTransaction> lock(@org.springframework.data.repository.query.Param("id") UUID id);
    java.util.Optional<PaymentTransaction> findByGatewayTxnRef(String gatewayTxnRef);
}
