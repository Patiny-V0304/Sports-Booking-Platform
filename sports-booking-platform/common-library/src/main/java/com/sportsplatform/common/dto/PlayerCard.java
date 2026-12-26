package com.sportsplatform.common.dto;

import com.sportsplatform.common.enums.SkillLevelEnum;
import java.util.UUID;

public record PlayerCard(UUID userId, String fullName, SkillLevelEnum skillLevel, Integer reliabilityScore) {}
