package com.sportsplatform.matchmaking.config;

import feign.RequestInterceptor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class InternalClientConfig {
    @Bean
    RequestInterceptor internalAuthentication(
            @Value("${app.internal-key:local-development-internal-key-change-me}") String internalKey) {
        return template -> template.header("X-Internal-Key", internalKey);
    }
}

