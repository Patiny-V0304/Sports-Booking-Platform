package com.sportsplatform.facility.dto;
import com.sportsplatform.facility.entity.Facility;
import java.math.BigDecimal;
import java.util.UUID;
public record FacilityView(UUID id, String name, String address, BigDecimal latitude,
        BigDecimal longitude, Boolean isOutdoor, BigDecimal ratingAvg) {
    public static FacilityView of(Facility f) {
        return new FacilityView(f.getId(), f.getName(), f.getAddress(), f.getLatitude(), f.getLongitude(),
                f.getIsOutdoor(), f.getRatingAvg());
    }
}
