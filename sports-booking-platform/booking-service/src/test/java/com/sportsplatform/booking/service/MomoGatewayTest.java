package com.sportsplatform.booking.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sportsplatform.booking.dto.MomoNotification;
import com.sportsplatform.common.security.AccessDeniedException;
import org.junit.jupiter.api.*;
import org.springframework.test.util.ReflectionTestUtils;
import static org.assertj.core.api.Assertions.*;

class MomoGatewayTest {
    MomoGateway gateway;
    static final String SIGNATURE = "b8ade2fc9bc16de33849fe36ca4acd552db0da54e9f501b32ee1bee0f73a1fbb";
    @BeforeEach void setup() {
        gateway = new MomoGateway(new ObjectMapper());
        ReflectionTestUtils.setField(gateway, "partner", "PARTNER");
        ReflectionTestUtils.setField(gateway, "access", "access-test");
        ReflectionTestUtils.setField(gateway, "secret", "momo-secret");
        ReflectionTestUtils.setField(gateway, "ipn", "https://example.com/api/v1/payments/momo/ipn");
        ReflectionTestUtils.setField(gateway, "redirect", "https://example.com/lich-dat");
        ReflectionTestUtils.setField(gateway, "endpoint", "https://test-payment.momo.vn");
    }
    MomoNotification notification(long amount, String signature) {
        return new MomoNotification("PARTNER", "SN-test", "req-test", amount, 999L, 0, "San Nha SN-test",
                "momo_wallet", "", "Successful", "qr", 1L, signature);
    }
    @Test void acceptsKnownSignatureUsingOfficialFieldOrder() { gateway.verify(notification(40000L, SIGNATURE)); }
    @Test void rejectsTamperedAmountAndMalformedSignature() {
        assertThatThrownBy(() -> gateway.verify(notification(40001L, SIGNATURE))).isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> gateway.verify(notification(40000L, "invalid"))).isInstanceOf(AccessDeniedException.class);
    }
    @Test void refusesMissingCredentialsAndUnknownEndpoint() {
        ReflectionTestUtils.setField(gateway, "partner", "");
        assertThatThrownBy(gateway::requireConfigured).isInstanceOf(IllegalStateException.class);
        ReflectionTestUtils.setField(gateway, "partner", "PARTNER");
        ReflectionTestUtils.setField(gateway, "endpoint", "https://example.com");
        assertThatThrownBy(gateway::requireConfigured).isInstanceOf(IllegalStateException.class);
    }
}
