package com.sportsplatform.facility.repository;

import com.sportsplatform.facility.entity.FacilityReview;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.UUID;
import java.util.List;
import org.springframework.data.domain.Pageable;

public interface FacilityReviewRepository extends JpaRepository<FacilityReview, UUID> {
    boolean existsByBookingId(UUID bookingId);

    List<FacilityReview> findByUserIdOrderByCreatedAtDesc(UUID userId);

    @Query("select r from FacilityReview r where r.facility.id = ?1 and (?2 is null or r.starRating = ?2) " +
            "order by r.createdAt desc, r.id desc")
    List<FacilityReview> latest(UUID facilityId, Integer stars, Pageable page);

    interface VoteCount {
        int getStars();
        long getVotes();
    }

    @Query("select r.starRating as stars, count(r) as votes from FacilityReview r where r.facility.id = ?1 group by r.starRating")
    List<VoteCount> distribution(UUID facilityId);

    @Query("SELECT COALESCE(AVG(r.starRating), 0) FROM FacilityReview r WHERE r.facility.id = :facilityId")
    Double calculateAverageRating(@Param("facilityId") UUID facilityId);
}
