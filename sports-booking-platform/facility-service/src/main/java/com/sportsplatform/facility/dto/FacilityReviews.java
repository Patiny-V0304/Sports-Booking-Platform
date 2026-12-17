package com.sportsplatform.facility.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

public record FacilityReviews(BigDecimal ratingAvg, long total, long[] counts, int page, int pageSize, List<Item> items) {
    // Public reviews deliberately omit user and booking identifiers.
    public record Item(UUID id, int starRating, String comment, LocalDateTime createdAt) {}
    public record Mine(UUID bookingId, int starRating, String comment) {}
}
