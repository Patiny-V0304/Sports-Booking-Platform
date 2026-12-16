package com.sportsplatform.matchmaking;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
@SpringBootTest(properties = {"spring.datasource.url=jdbc:h2:mem:matchmaking;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
    "spring.datasource.driver-class-name=org.h2.Driver", "spring.jpa.database-platform=org.hibernate.dialect.H2Dialect",
    "spring.jpa.hibernate.ddl-auto=create-drop", "spring.jpa.show-sql=false", "spring.rabbitmq.listener.simple.auto-startup=false"})
class MatchmakingContextTest { @Test void contextLoads() {} }
