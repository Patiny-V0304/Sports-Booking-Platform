package com.sportsplatform.matchmaking.dto;

import com.sportsplatform.common.enums.SkillLevelEnum;
import com.sportsplatform.common.enums.SportTypeEnum;
import com.sportsplatform.matchmaking.entity.TeamLobby;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.UUID;

public record PublicLobby(UUID id, String facilityName, SportTypeEnum sportType, LocalDate playDate,
        LocalTime startTime, LocalTime endTime, Integer maxRecruits, Integer currentRecruits,
        SkillLevelEnum requiredSkillLevel, BigDecimal shareAmountPerPerson, String status) {
    public static PublicLobby from(TeamLobby l) {
        return new PublicLobby(l.getId(), l.getFacilityName(), l.getSportType(), l.getPlayDate(), l.getStartTime(),
                l.getEndTime(), l.getMaxRecruits(), l.getCurrentRecruits(), l.getRequiredSkillLevel(),
                l.getShareAmountPerPerson(), l.getStatus());
    }
}
