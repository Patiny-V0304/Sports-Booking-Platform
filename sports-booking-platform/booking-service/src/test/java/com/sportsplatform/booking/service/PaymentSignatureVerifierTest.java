package com.sportsplatform.booking.service;
import com.sportsplatform.booking.dto.PaymentWebhookRequest;
import com.sportsplatform.common.security.AccessDeniedException;
import org.junit.jupiter.api.Test;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.math.BigDecimal;
import java.util.HexFormat;
import static org.assertj.core.api.Assertions.*;
class PaymentSignatureVerifierTest {
    private final PaymentWebhookRequest request = new PaymentWebhookRequest(new BigDecimal("100000"), "BK-TEST", "TXN-1", "00");
    @Test void emptySecretFailsClosed() {
        assertThatThrownBy(() -> new PaymentSignatureVerifier("").verify(request, "00")).isInstanceOf(AccessDeniedException.class);
    }
    @Test void forgedSignatureIsRejected() {
        assertThatThrownBy(() -> new PaymentSignatureVerifier("test-key").verify(request, "bad-signature")).isInstanceOf(AccessDeniedException.class);
    }
    @Test void validHmacAcceptedButModifiedAmountRejected() throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec("test-key".getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        String signature = HexFormat.of().formatHex(mac.doFinal("BK-TEST|TXN-1|00|100000.00".getBytes(StandardCharsets.UTF_8)));
        var verifier = new PaymentSignatureVerifier("test-key");
        verifier.verify(request, signature);
        assertThatThrownBy(() -> verifier.verify(new PaymentWebhookRequest(new BigDecimal("1"), "BK-TEST", "TXN-1", "00"), signature))
            .isInstanceOf(AccessDeniedException.class);
    }
}
