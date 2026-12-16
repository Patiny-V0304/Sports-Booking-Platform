package com.sportsplatform.booking.service;

import com.fasterxml.jackson.databind.*;
import com.sportsplatform.booking.dto.MomoNotification;
import com.sportsplatform.booking.entity.MomoOrder;
import com.sportsplatform.common.security.AccessDeniedException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.net.URI;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.*;

@Component
public class MomoGateway {
    @Value("${app.payment.momo.partner-code:}") private String partner;
    @Value("${app.payment.momo.access-key:}") private String access;
    @Value("${app.payment.momo.secret-key:}") private String secret;
    @Value("${app.payment.momo.endpoint:https://test-payment.momo.vn}") private String endpoint;
    @Value("${app.payment.momo.ipn-url:}") private String ipn;
    @Value("${app.payment.momo.redirect-url:}") private String redirect;
    private final ObjectMapper json;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
    public MomoGateway(ObjectMapper json) { this.json = json; }

    public void requireConfigured() {
        if (partner.isBlank() || access.isBlank() || secret.isBlank() || ipn.isBlank() || redirect.isBlank())
            throw new IllegalStateException("Chưa cấu hình tài khoản đối tác MoMo. Vui lòng liên hệ quản trị viên.");
        if (!Set.of("https://test-payment.momo.vn", "https://payment.momo.vn").contains(endpoint))
            throw new IllegalStateException("Địa chỉ MoMo không hợp lệ");
    }
    public String mode() { return endpoint.equals("https://payment.momo.vn") ? "MOMO" : "MOMO_TEST"; }
    public String sign(String data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(data.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception ex) { throw new IllegalStateException("Không thể ký yêu cầu MoMo", ex); }
    }
    public void verify(MomoNotification n) {
        requireConfigured();
        String raw = "accessKey=" + access + "&amount=" + n.amount() + "&extraData=" + n.extraData()
                + "&message=" + n.message() + "&orderId=" + n.orderId() + "&orderInfo=" + n.orderInfo()
                + "&orderType=" + n.orderType() + "&partnerCode=" + n.partnerCode() + "&payType=" + n.payType()
                + "&requestId=" + n.requestId() + "&responseTime=" + n.responseTime()
                + "&resultCode=" + n.resultCode() + "&transId=" + n.transId();
        if (!partner.equals(n.partnerCode()) || !n.signature().matches("[a-fA-F0-9]{64}") || !MessageDigest.isEqual(
                sign(raw).getBytes(StandardCharsets.US_ASCII), n.signature().toLowerCase(Locale.ROOT).getBytes(StandardCharsets.US_ASCII)))
            throw new AccessDeniedException("Chữ ký thông báo MoMo không hợp lệ");
    }
    public JsonNode create(MomoOrder order) {
        requireConfigured();
        String info = "San Nha " + order.getId();
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("partnerCode", partner); body.put("requestId", order.getRequestId()); body.put("orderId", order.getId());
        body.put("amount", order.getAmount().longValueExact()); body.put("orderInfo", info); body.put("redirectUrl", redirect);
        body.put("ipnUrl", ipn); body.put("requestType", "captureWallet"); body.put("extraData", ""); body.put("lang", "vi");
        body.put("autoCapture", true);
        body.put("signature", sign("accessKey=" + access + "&amount=" + order.getAmount().longValueExact()
                + "&extraData=&ipnUrl=" + ipn + "&orderId=" + order.getId() + "&orderInfo=" + info
                + "&partnerCode=" + partner + "&redirectUrl=" + redirect + "&requestId=" + order.getRequestId() + "&requestType=captureWallet"));
        return send("/v2/gateway/api/create", body);
    }
    public JsonNode refund(String id, long amount, long transId) {
        requireConfigured();
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("partnerCode", partner); body.put("orderId", id); body.put("requestId", id);
        body.put("amount", amount); body.put("transId", transId); body.put("lang", "vi"); body.put("description", "");
        body.put("signature", sign("accessKey=" + access + "&amount=" + amount + "&description=&orderId=" + id
                + "&partnerCode=" + partner + "&requestId=" + id + "&transId=" + transId));
        return send("/v2/gateway/api/refund", body);
    }
    public JsonNode queryRefund(String id) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("partnerCode", partner); body.put("orderId", id); body.put("requestId", "Q-" + UUID.randomUUID()); body.put("lang", "vi");
        body.put("signature", sign("accessKey=" + access + "&orderId=" + id + "&partnerCode=" + partner + "&requestId=" + body.get("requestId")));
        return send("/v2/gateway/api/refund/query", body);
    }
    private JsonNode send(String path, Map<String, Object> body) {
        try {
            var request = HttpRequest.newBuilder(URI.create(endpoint + path)).timeout(Duration.ofSeconds(35))
                    .header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body))).build();
            var response = http.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) throw new IllegalStateException("MoMo tạm thời chưa phản hồi. Vui lòng thử lại.");
            JsonNode result = json.readTree(response.body());
            if (!result.has("resultCode") || !Objects.equals(result.path("partnerCode").asText(), partner)
                    || !Objects.equals(result.path("orderId").asText(), body.get("orderId"))
                    || !Objects.equals(result.path("requestId").asText(), body.get("requestId")))
                throw new IllegalStateException("Phản hồi MoMo không khớp yêu cầu");
            return result;
        } catch (InterruptedException ex) { Thread.currentThread().interrupt(); throw new IllegalStateException("Yêu cầu MoMo bị gián đoạn"); }
        catch (java.io.IOException ex) { throw new IllegalStateException("Chưa nhận được kết quả MoMo. Vui lòng kiểm tra lại sau."); }
    }
}
