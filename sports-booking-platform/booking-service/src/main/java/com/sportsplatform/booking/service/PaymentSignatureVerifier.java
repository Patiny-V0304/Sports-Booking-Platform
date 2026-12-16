package com.sportsplatform.booking.service;

import com.sportsplatform.booking.dto.PaymentWebhookRequest;
import com.sportsplatform.common.security.AccessDeniedException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;

/** Application callback contract; not a VNPay/MoMo provider adapter. */
@Component
public class PaymentSignatureVerifier {
    private final String secret;
    public PaymentSignatureVerifier(@Value("${app.payment.webhook-secret:}") String secret) { this.secret = secret; }

    public void verify(PaymentWebhookRequest request, String signature) {
        if (secret == null || secret.isBlank() || signature == null) {
            throw new AccessDeniedException("Webhook thanh toán chưa được cấu hình hoặc thiếu chữ ký");
        }
        try {
            String canonical = request.bookingCode() + "|" + request.gatewayTxnRef() + "|" + request.responseCode()
                    + "|" + request.amount().setScale(2, java.math.RoundingMode.UNNECESSARY).toPlainString();
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] expected = mac.doFinal(canonical.getBytes(StandardCharsets.UTF_8));
            if (!MessageDigest.isEqual(expected, HexFormat.of().parseHex(signature))) {
                throw new AccessDeniedException("Chữ ký thanh toán không hợp lệ");
            }
        } catch (AccessDeniedException ex) { throw ex; }
        catch (Exception ex) { throw new AccessDeniedException("Chữ ký thanh toán không hợp lệ"); }
    }
}
