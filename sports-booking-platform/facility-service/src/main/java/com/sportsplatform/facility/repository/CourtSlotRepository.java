package com.sportsplatform.facility.repository;

import com.sportsplatform.facility.entity.CourtSlot;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public interface CourtSlotRepository extends JpaRepository<CourtSlot, UUID> {
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @org.springframework.data.jpa.repository.Query("select s from CourtSlot s where s.id = :id")
    java.util.Optional<CourtSlot> findLockedById(@org.springframework.data.repository.query.Param("id") UUID id);
    List<CourtSlot> findByCourt_Facility_IdAndPlayDateOrderByStartTimeAsc(UUID facilityId, LocalDate playDate);

    List<CourtSlot> findByCourtIdAndPlayDateBetween(UUID courtId, LocalDate from, LocalDate to);

    long countByCourt_Facility_IdAndPlayDateBetweenAndStatusNot(UUID facilityId, LocalDate from, LocalDate to, String status);

    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    List<CourtSlot> findLockedByCourtIdAndPlayDateBetweenOrderByPlayDateAscStartTimeAsc(
            UUID courtId, LocalDate from, LocalDate to);
}
