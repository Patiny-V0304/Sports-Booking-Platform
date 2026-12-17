package com.sportsplatform.gateway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.web.reactive.context.ReactiveWebServerApplicationContext;
import org.springframework.context.ApplicationContext;
import static org.assertj.core.api.Assertions.*;
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "app.support.api-key=", "app.support.gemini-key=", "app.support.gemini-key-file="})
class GatewayContextTest {
    @Autowired ApplicationContext context;
    @Test void gatewayStartsAsReactiveApplication() {
        assertThat(context).isInstanceOf(ReactiveWebServerApplicationContext.class);
    }
}
