package com.sportsplatform.booking.repository;

import com.sportsplatform.booking.entity.Voucher;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface VoucherRepository extends JpaRepository<Voucher, UUID> {
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    Optional<Voucher> findByCodeIgnoreCase(String code);

    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    Optional<Voucher> findLockedById(UUID id);
    java.util.List<Voucher> findByFacilityIdOrderByValidToDesc(UUID facilityId);
    java.util.List<Voucher> findByIssuerTypeOrderByValidToDesc(String issuerType);
}
