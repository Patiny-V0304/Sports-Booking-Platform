package com.sportsplatform.facility.repository;

import com.sportsplatform.facility.entity.Facility;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

public interface FacilityRepository extends JpaRepository<Facility, UUID> {
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("select f from Facility f where f.id = ?1")
    java.util.Optional<Facility> findLockedById(UUID id);

    List<Facility> findByStatus(String status);
    List<Facility> findByManagerId(UUID managerId);

    /**
     * Tìm cụm sân ACTIVE trong bán kính (km) bằng công thức mặt cầu Haversine (6371 km = bán kính Trái Đất)
     */
    @Query(value = """
            SELECT * FROM facilities f
            WHERE f.status = 'ACTIVE'
            AND (6371 * acos(LEAST(1.0, GREATEST(-1.0,
                cos(radians(:lat)) * cos(radians(CAST(f.latitude AS DOUBLE PRECISION))) *
                cos(radians(CAST(f.longitude AS DOUBLE PRECISION)) - radians(:lng)) +
                sin(radians(:lat)) * sin(radians(CAST(f.latitude AS DOUBLE PRECISION)))
            )))) <= :radiusKm
            """, nativeQuery = true)
    List<Facility> findNearbyActiveFacilities(
            @Param("lat") double lat,
            @Param("lng") double lng,
            @Param("radiusKm") double radiusKm);
}
